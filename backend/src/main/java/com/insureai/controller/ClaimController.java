package com.insureai.controller;

import com.insureai.model.Models.*;
import com.insureai.repository.FirebaseRtdbService;
import com.insureai.security.AuthUser;
import com.insureai.service.AiClientService;
import com.insureai.service.NotificationService;
import com.insureai.service.RealtimeEventService;
import com.insureai.storage.SupabaseStorageService;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.time.Instant;
import java.time.LocalDate;
import java.util.*;

@RestController
@RequestMapping("/api")
public class ClaimController {
    private final FirebaseRtdbService db;
    private final SupabaseStorageService storage;
    private final AiClientService aiClient;
    private final NotificationService notifications;
    private final RealtimeEventService events;

    public ClaimController(FirebaseRtdbService db, SupabaseStorageService storage,
                           AiClientService aiClient, NotificationService notifications,
                           RealtimeEventService events) {
        this.db = db;
        this.storage = storage;
        this.aiClient = aiClient;
        this.notifications = notifications;
        this.events = events;
    }

    @GetMapping("/claims")
    public List<ClaimRecord> listClaims(
            Authentication auth,
            @RequestParam(required = false) String status,
            @RequestParam(required = false) String riskLevel,
            @RequestParam(required = false) String search) {
        AuthUser me = (AuthUser) auth.getPrincipal();
        String q = search == null ? "" : search.trim().toLowerCase();

        return db.getAll("claims", ClaimRecord.class).stream()
                .filter(c -> "ADMIN".equals(me.getRole()) || "EMPLOYEE".equals(me.getRole()) || me.getId().equals(c.customerId))
                .filter(c -> status == null || status.isBlank() || "ALL".equalsIgnoreCase(status) || status.equalsIgnoreCase(c.status))
                .filter(c -> riskLevel == null || riskLevel.isBlank() || "ALL".equalsIgnoreCase(riskLevel) || riskLevel.equalsIgnoreCase(c.riskLevel))
                .filter(c -> q.isBlank()
                        || contains(c.claimId, q)
                        || contains(c.policyNumber, q)
                        || contains(c.customerName, q)
                        || contains(c.incidentLocation, q)
                        || contains(c.description, q))
                .sorted(Comparator.comparing((ClaimRecord c) -> c.createdAt == null ? "" : c.createdAt).reversed())
                .toList();
    }

    @GetMapping("/claims/{claimId}")
    public ResponseEntity<?> getClaim(Authentication auth, @PathVariable String claimId) {
        AuthUser me = (AuthUser) auth.getPrincipal();
        var opt = findClaimByCodeOrId(claimId);
        if (opt.isEmpty()) return ResponseEntity.notFound().build();
        ClaimRecord c = opt.get();
        if ("CUSTOMER".equals(me.getRole()) && !me.getId().equals(c.customerId)) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).body(Map.of("error", "Access denied."));
        }
        return ResponseEntity.ok(c);
    }

    @PostMapping("/claims")
    public ResponseEntity<?> submitClaim(Authentication auth, @RequestBody Map<String, Object> body) {
        AuthUser me = (AuthUser) auth.getPrincipal();
        String policyNumber = str(body.get("policyNumber")).toUpperCase();
        String claimType = str(body.get("claimType")).toUpperCase();
        String incidentDate = str(body.get("incidentDate"));
        String incidentLocation = str(body.get("incidentLocation"));
        String description = str(body.get("description"));
        double claimAmount;
        try {
            claimAmount = Double.parseDouble(str(body.get("claimAmount")));
        } catch (NumberFormatException e) {
            return ResponseEntity.badRequest().body(Map.of("error", "A valid positive claim amount is required."));
        }

        if (policyNumber.isBlank() || claimType.isBlank() || incidentDate.isBlank()
                || incidentLocation.isBlank() || description.isBlank() || claimAmount <= 0) {
            return ResponseEntity.badRequest().body(Map.of("error", "All required claim fields must be completed."));
        }

        // Validate policy exists, belongs to customer, is active & matches claim type
        var polOpt = db.getAll("policies", PolicyRecord.class).stream()
                .filter(p -> p.policyNumber != null && p.policyNumber.equalsIgnoreCase(policyNumber))
                .findFirst();
        if (polOpt.isEmpty()) {
            return ResponseEntity.badRequest().body(Map.of("error", "Policy number " + policyNumber + " was not found."));
        }
        PolicyRecord policy = polOpt.get();
        if ("CUSTOMER".equals(me.getRole()) && !me.getId().equals(policy.customerId)) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).body(Map.of("error", "This policy does not belong to your account."));
        }
        if (!"ACTIVE".equalsIgnoreCase(policy.status)) {
            return ResponseEntity.badRequest().body(Map.of("error", "Selected policy is not active (" + policy.status + ")."));
        }
        try {
            if (policy.expiryDate != null && LocalDate.parse(policy.expiryDate.substring(0, 10)).isBefore(LocalDate.now())) {
                return ResponseEntity.badRequest().body(Map.of("error", "Selected policy expired on " + policy.expiryDate + "."));
            }
        } catch (Exception ignored) {}
        if (!policy.policyType.equalsIgnoreCase(claimType)) {
            return ResponseEntity.badRequest().body(Map.of("error",
                    "Claim type (" + claimType + ") does not match policy coverage type (" + policy.policyType + ")."));
        }

        // Generate unique claim ID starting cleanly from INS-1001
        List<ClaimRecord> existingClaims = db.getAll("claims", ClaimRecord.class);
        int maxNum = 1000;
        for (ClaimRecord ec : existingClaims) {
            if (ec.claimId != null && ec.claimId.startsWith("INS-")) {
                try {
                    maxNum = Math.max(maxNum, Integer.parseInt(ec.claimId.substring(4)));
                } catch (NumberFormatException ignored) {}
            }
        }
        String newClaimCode = "INS-" + (maxNum + 1);
        String now = Instant.now().toString();

        // Pick least-loaded employee
        UserRecord assignee = pickEmployee(existingClaims);

        ClaimRecord c = new ClaimRecord();
        c.id = "clm-" + UUID.randomUUID().toString().substring(0, 8);
        c.claimId = newClaimCode;
        c.customerId = me.getId();
        c.customerName = me.getName();
        c.customerEmail = me.getEmail();
        c.policyId = policy.id;
        c.policyNumber = policy.policyNumber;
        c.policyName = policy.policyName;
        c.claimType = claimType;
        c.incidentDate = incidentDate;
        c.incidentLocation = incidentLocation;
        c.claimAmount = claimAmount;
        c.description = description;
        c.status = ClaimStatus.AI_RISK_ASSESSMENT.name();
        if (assignee != null) {
            c.assignedEmployeeId = assignee.id;
            c.assignedEmployeeName = assignee.name;
        }
        c.createdAt = now;
        c.updatedAt = now;
        c.timeline = new ArrayList<>();
        c.timeline.add(event("SUBMITTED", "Claim " + newClaimCode + " submitted for ₹" + String.format("%,.0f", claimAmount) + ".", me.getName(), me.getRole(), now));

        // Initial AI Risk Assessment
        Map<String, Object> risk = aiClient.scoreRisk(c, policy.coverageLimit, existingClaims, Map.of());
        applyRisk(c, risk);
        c.timeline.add(event("AI_RISK_ASSESSMENT", "Initial risk score: " + c.riskScore + "/100 (" + c.riskLevel + ").", "InsureAI Risk Engine", "SYSTEM", Instant.now().toString()));
        c.status = ClaimStatus.EMPLOYEE_INVESTIGATION.name();

        db.put("claims", c.id, c);

        notifications.notify(me.getId(), "Claim Submitted: " + c.claimId,
                "Your " + claimType + " claim for ₹" + String.format("%,.0f", claimAmount) + " has been submitted and assigned for verification.",
                "CLAIM_SUBMITTED", c.claimId);
        if (assignee != null) {
            notifications.notify(assignee.id, "New Claim Assigned: " + c.claimId,
                    c.riskLevel + " risk (" + c.riskScore + "/100) claim from " + me.getName() + " awaiting review.",
                    "STATUS_UPDATE", c.claimId);
        }

        broadcastClaimEvent(c, "SUBMITTED", me.getName(), me.getRole(),
                "New " + c.claimType + " claim " + c.claimId + " submitted by " + me.getName() + " (Risk " + c.riskScore + "/100).",
                assignee != null ? List.of(c.customerId, assignee.id) : List.of(c.customerId));

        return ResponseEntity.status(HttpStatus.CREATED).body(c);
    }

    @PostMapping(value = "/claims/{claimId}/documents", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ResponseEntity<?> uploadDocument(
            Authentication auth,
            @PathVariable String claimId,
            @RequestParam("file") MultipartFile file,
            @RequestParam(value = "category", defaultValue = "SUPPORTING_DOCUMENT") String category) {
        AuthUser me = (AuthUser) auth.getPrincipal();
        var opt = findClaimByCodeOrId(claimId);
        if (opt.isEmpty()) return ResponseEntity.notFound().build();
        ClaimRecord c = opt.get();
        if ("CUSTOMER".equals(me.getRole()) && !me.getId().equals(c.customerId)) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).body(Map.of("error", "Access denied."));
        }
        if (file.isEmpty()) {
            return ResponseEntity.badRequest().body(Map.of("error", "Uploaded file is empty."));
        }
        String origName = file.getOriginalFilename() == null ? "" : file.getOriginalFilename().toLowerCase();
        String ct = file.getContentType() == null ? "" : file.getContentType().toLowerCase();
        if (ct.startsWith("image/") || (!origName.endsWith(".pdf") && !origName.endsWith(".txt"))) {
            return ResponseEntity.badRequest().body(Map.of("error", "Only PDF and TXT documents are accepted. Image uploads are disabled."));
        }

        try {
            byte[] bytes = file.getBytes();
            String docId = "doc-" + UUID.randomUUID().toString().substring(0, 8);
            var stored = storage.upload(c.claimId, docId, file.getOriginalFilename(), file.getContentType(), bytes);

            Map<String, Object> claimCtx = Map.of(
                    "claimId", c.claimId,
                    "policyNumber", c.policyNumber,
                    "claimAmount", c.claimAmount,
                    "incidentDate", c.incidentDate,
                    "claimType", c.claimType
            );
            Map<String, Object> aiResult = aiClient.analyzeDocument(file.getOriginalFilename(), file.getContentType(), bytes, claimCtx);

            ClaimDocument doc = new ClaimDocument();
            doc.id = docId;
            doc.claimId = c.claimId;
            doc.fileName = file.getOriginalFilename();
            doc.contentType = file.getContentType();
            doc.sizeBytes = file.getSize();
            doc.storageProvider = stored.provider();
            doc.storagePath = stored.storagePath();
            doc.downloadUrl = stored.publicOrProxyUrl();
            doc.documentCategory = category;
            doc.uploadedAt = Instant.now().toString();
            doc.uploadedBy = me.getName();
            doc.aiAnalysis = aiResult;

            if (c.documents == null) c.documents = new ArrayList<>();
            c.documents.add(doc);

            // Recompute AI risk score combining latest OCR findings
            Map<String, Object> mergedOcr = mergeOcrFindings(c);
            double coverageLimit = db.getById("policies", c.policyId, PolicyRecord.class)
                    .map(p -> p.coverageLimit).orElse(0.0);
            List<ClaimRecord> allClaims = db.getAll("claims", ClaimRecord.class);
            Map<String, Object> updatedRisk = aiClient.scoreRisk(c, coverageLimit, allClaims, mergedOcr);
            applyRisk(c, updatedRisk);

            c.updatedAt = Instant.now().toString();
            if ("ADDITIONAL_DOCS_REQUESTED".equals(c.status)) {
                c.status = ClaimStatus.EMPLOYEE_INVESTIGATION.name();
            }

            @SuppressWarnings("unchecked")
            Map<String, Object> comp = (Map<String, Object>) aiResult.getOrDefault("comparison", Map.of());
            String verStatus = String.valueOf(comp.getOrDefault("verificationStatus", "NEEDS_MANUAL_REVIEW"));
            c.timeline.add(event("DOCUMENT_VERIFICATION",
                    "Uploaded " + doc.fileName + " (" + verStatus + "). Risk updated to " + c.riskScore + "/100 (" + c.riskLevel + ").",
                    me.getName(), me.getRole(), Instant.now().toString()));

            db.put("claims", c.id, c);

            if ("MISMATCH_FLAGGED".equals(verStatus)) {
                notifications.notify(c.customerId, "Document Difference Flagged: " + c.claimId,
                        "Uploaded document " + doc.fileName + " has a difference vs submitted details. An employee will verify it.",
                        "STATUS_UPDATE", c.claimId);
                if (c.assignedEmployeeId != null) {
                    notifications.notify(c.assignedEmployeeId, "OCR Mismatch on " + c.claimId,
                            doc.fileName + " flagged for verification. Updated risk score: " + c.riskScore + "/100.",
                            "STATUS_UPDATE", c.claimId);
                }
            }

            broadcastClaimEvent(c, "DOCUMENT_UPLOADED", me.getName(), me.getRole(),
                    me.getName() + " uploaded " + doc.fileName + " on " + c.claimId + " (" + verStatus + "). Risk: " + c.riskScore + "/100.",
                    recipientsForClaim(c));

            return ResponseEntity.status(HttpStatus.CREATED).body(Map.of("document", doc, "claim", c));
        } catch (Exception e) {
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR).body(Map.of("error", "Upload failed: " + e.getMessage()));
        }
    }

    @GetMapping("/claims/{claimId}/documents/{docId}/download")
    public ResponseEntity<byte[]> downloadDocument(Authentication auth, @PathVariable String claimId, @PathVariable String docId) {
        AuthUser me = (AuthUser) auth.getPrincipal();
        var opt = findClaimByCodeOrId(claimId);
        if (opt.isEmpty()) return ResponseEntity.notFound().build();
        ClaimRecord c = opt.get();
        if ("CUSTOMER".equals(me.getRole()) && !me.getId().equals(c.customerId)) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).build();
        }
        var docOpt = c.documents.stream().filter(d -> docId.equals(d.id)).findFirst();
        if (docOpt.isEmpty()) return ResponseEntity.notFound().build();
        ClaimDocument doc = docOpt.get();
        byte[] bytes = storage.download(doc.storageProvider, doc.storagePath);
        MediaType mt = MediaType.APPLICATION_OCTET_STREAM;
        try {
            if (doc.contentType != null && !doc.contentType.isBlank()) mt = MediaType.parseMediaType(doc.contentType);
        } catch (Exception ignored) {}
        return ResponseEntity.ok()
                .contentType(mt)
                .header(HttpHeaders.CONTENT_DISPOSITION, "inline; filename=\"" + doc.fileName + "\"")
                .body(bytes);
    }

    @PatchMapping("/employee/claims/{claimId}/review")
    @PreAuthorize("hasAnyRole('EMPLOYEE', 'ADMIN')")
    public ResponseEntity<?> reviewClaim(Authentication auth, @PathVariable String claimId, @RequestBody Map<String, String> body) {
        AuthUser me = (AuthUser) auth.getPrincipal();
        var opt = findClaimByCodeOrId(claimId);
        if (opt.isEmpty()) return ResponseEntity.notFound().build();
        ClaimRecord c = opt.get();

        String newStatus = str(body.get("status")).toUpperCase();
        String remarks = str(body.get("remarks"));
        String decisionReason = str(body.get("decisionReason"));
        String docRequest = str(body.get("additionalDocsRequest"));

        if (("APPROVED".equals(newStatus) || "REJECTED".equals(newStatus)) && decisionReason.isBlank()) {
            return ResponseEntity.badRequest().body(Map.of("error", "A mandatory decision reason is required to approve or reject a claim."));
        }

        if (!remarks.isBlank()) c.investigationRemarks = remarks;
        if (!decisionReason.isBlank()) c.decisionReason = decisionReason;
        if (!docRequest.isBlank()) c.additionalDocsRequest = docRequest;
        if (!newStatus.isBlank()) c.status = newStatus;
        c.assignedEmployeeId = me.getId();
        c.assignedEmployeeName = me.getName();
        c.updatedAt = Instant.now().toString();

        String note = !decisionReason.isBlank() ? decisionReason : (!docRequest.isBlank() ? docRequest : remarks);
        if (note.isBlank()) note = "Claim status updated to " + c.status;
        c.timeline.add(event(c.status, note, me.getName(), me.getRole(), Instant.now().toString()));
        db.put("claims", c.id, c);

        // Notify customer
        if ("ADDITIONAL_DOCS_REQUESTED".equals(newStatus)) {
            notifications.notify(c.customerId, "Additional Documents Requested: " + c.claimId,
                    docRequest.isBlank() ? "Please upload additional supporting documents." : docRequest,
                    "DOC_REQUEST", c.claimId);
        } else if ("APPROVED".equals(newStatus) || "REJECTED".equals(newStatus)) {
            notifications.notify(c.customerId, "Claim " + newStatus + ": " + c.claimId,
                    "Decision by " + me.getName() + ": " + decisionReason,
                    "DECISION", c.claimId);
        } else {
            notifications.notify(c.customerId, "Claim Updated: " + c.claimId,
                    "Status is now " + c.status.replace('_', ' ') + ".",
                    "STATUS_UPDATE", c.claimId);
        }

        broadcastClaimEvent(c, "REVIEWED", me.getName(), me.getRole(),
                me.getName() + " updated " + c.claimId + " to " + c.status.replace('_', ' ') + (note.isBlank() ? "" : ": " + note),
                recipientsForClaim(c));

        return ResponseEntity.ok(c);
    }

    @GetMapping("/employee/investigators")
    @PreAuthorize("hasAnyRole('EMPLOYEE', 'ADMIN')")
    public List<Map<String, Object>> listInvestigators() {
        return db.getAll("users", UserRecord.class).stream()
                .filter(u -> ("EMPLOYEE".equalsIgnoreCase(u.role) || "ADMIN".equalsIgnoreCase(u.role))
                        && "ACTIVE".equalsIgnoreCase(u.status))
                .map(AuthController::safeUser)
                .toList();
    }

    @PatchMapping("/employee/claims/{claimId}/assign")
    @PreAuthorize("hasAnyRole('EMPLOYEE', 'ADMIN')")
    public ResponseEntity<?> assignClaim(Authentication auth, @PathVariable String claimId, @RequestBody Map<String, String> body) {
        AuthUser me = (AuthUser) auth.getPrincipal();
        var opt = findClaimByCodeOrId(claimId);
        if (opt.isEmpty()) return ResponseEntity.notFound().build();
        String empId = str(body.get("employeeId"));
        var empOpt = db.getById("users", empId, UserRecord.class);
        if (empOpt.isEmpty()) {
            return ResponseEntity.badRequest().body(Map.of("error", "Target investigator not found."));
        }
        UserRecord emp = empOpt.get();
        ClaimRecord c = opt.get();
        String previousEmpId = c.assignedEmployeeId;
        c.assignedEmployeeId = emp.id;
        c.assignedEmployeeName = emp.name;
        c.updatedAt = Instant.now().toString();
        c.timeline.add(event("REASSIGNED", "Claim reassigned to " + emp.name + " by " + me.getName() + ".", me.getName(), me.getRole(), c.updatedAt));
        db.put("claims", c.id, c);
        notifications.notify(emp.id, "Claim Assigned: " + c.claimId,
                me.getName() + " assigned " + c.riskLevel + " risk claim " + c.claimId + " (" + c.claimType + ") to you.",
                "STATUS_UPDATE", c.claimId);
        List<String> targets = new ArrayList<>(recipientsForClaim(c));
        if (previousEmpId != null && !previousEmpId.isBlank()) targets.add(previousEmpId);
        broadcastClaimEvent(c, "REASSIGNED", me.getName(), me.getRole(),
                c.claimId + " reassigned to investigator " + emp.name + ".", targets);
        return ResponseEntity.ok(c);
    }

    @GetMapping(value = "/employee/claims/export", produces = "text/csv")
    @PreAuthorize("hasAnyRole('EMPLOYEE', 'ADMIN')")
    public ResponseEntity<byte[]> exportClaimsCsv() {
        List<ClaimRecord> list = db.getAll("claims", ClaimRecord.class).stream()
                .sorted(Comparator.comparing((ClaimRecord c) -> c.createdAt == null ? "" : c.createdAt).reversed())
                .toList();
        StringBuilder sb = new StringBuilder();
        sb.append("Claim ID,Customer,Policy Number,Type,Incident Date,Location,Amount (INR),Risk Score,Risk Level,Status,Assigned To\n");
        for (ClaimRecord c : list) {
            sb.append(csv(c.claimId)).append(',')
              .append(csv(c.customerName)).append(',')
              .append(csv(c.policyNumber)).append(',')
              .append(csv(c.claimType)).append(',')
              .append(csv(c.incidentDate)).append(',')
              .append(csv(c.incidentLocation)).append(',')
              .append(String.format("%.0f", c.claimAmount)).append(',')
              .append(c.riskScore).append(',')
              .append(csv(c.riskLevel)).append(',')
              .append(csv(c.status)).append(',')
              .append(csv(c.assignedEmployeeName)).append('\n');
        }
        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"insureai-claims-report.csv\"")
                .contentType(MediaType.parseMediaType("text/csv; charset=utf-8"))
                .body(sb.toString().getBytes(java.nio.charset.StandardCharsets.UTF_8));
    }

    @PostMapping("/employee/claims/{claimId}/reassess")
    @PreAuthorize("hasAnyRole('EMPLOYEE', 'ADMIN')")
    public ResponseEntity<?> reassessRisk(@PathVariable String claimId) {
        var opt = findClaimByCodeOrId(claimId);
        if (opt.isEmpty()) return ResponseEntity.notFound().build();
        ClaimRecord c = opt.get();
        double limit = db.getById("policies", c.policyId, PolicyRecord.class).map(p -> p.coverageLimit).orElse(0.0);
        Map<String, Object> risk = aiClient.scoreRisk(c, limit, db.getAll("claims", ClaimRecord.class), mergeOcrFindings(c));
        applyRisk(c, risk);
        c.updatedAt = Instant.now().toString();
        db.put("claims", c.id, c);
        broadcastClaimEvent(c, "RISK_REASSESSED", "InsureAI Risk Engine", "SYSTEM",
                "AI risk score refreshed for " + c.claimId + ": " + c.riskScore + "/100 (" + c.riskLevel + ").",
                recipientsForClaim(c));
        return ResponseEntity.ok(c);
    }

    private Optional<ClaimRecord> findClaimByCodeOrId(String claimId) {
        return db.getAll("claims", ClaimRecord.class).stream()
                .filter(c -> claimId.equalsIgnoreCase(c.claimId) || claimId.equalsIgnoreCase(c.id))
                .findFirst();
    }

    private UserRecord pickEmployee(List<ClaimRecord> existingClaims) {
        List<UserRecord> employees = db.getAll("users", UserRecord.class).stream()
                .filter(u -> "EMPLOYEE".equalsIgnoreCase(u.role) && "ACTIVE".equalsIgnoreCase(u.status))
                .toList();
        if (employees.isEmpty()) return null;
        return employees.stream()
                .min(Comparator.comparingLong(e -> existingClaims.stream()
                        .filter(c -> e.id.equals(c.assignedEmployeeId)
                                && !"APPROVED".equals(c.status) && !"REJECTED".equals(c.status))
                        .count()))
                .orElse(employees.get(0));
    }

    @SuppressWarnings("unchecked")
    private Map<String, Object> mergeOcrFindings(ClaimRecord c) {
        List<Map<String, Object>> inconsistencies = new ArrayList<>();
        List<String> missing = new ArrayList<>();
        if (c.documents != null) {
            for (ClaimDocument d : c.documents) {
                if (d.aiAnalysis == null) continue;
                Object compObj = d.aiAnalysis.get("comparison");
                if (compObj instanceof Map<?, ?> comp) {
                    Object incObj = comp.get("inconsistencies");
                    if (incObj instanceof List<?> incList) {
                        for (Object item : incList) {
                            if (item instanceof Map<?, ?> im) inconsistencies.add((Map<String, Object>) im);
                        }
                    }
                    Object missObj = comp.get("missingFields");
                    if (missObj instanceof List<?> missList) {
                        for (Object m : missList) missing.add(String.valueOf(m));
                    }
                }
            }
        }
        return Map.of("inconsistencies", inconsistencies, "missingFields", missing);
    }

    private void applyRisk(ClaimRecord c, Map<String, Object> risk) {
        c.riskAssessment = risk;
        Object sc = risk.get("riskScore");
        if (sc instanceof Number n) c.riskScore = n.intValue();
        c.riskLevel = String.valueOf(risk.getOrDefault("riskLevel", "LOW"));
    }

    private WorkflowEvent event(String status, String note, String actor, String role, String ts) {
        WorkflowEvent e = new WorkflowEvent();
        e.status = status;
        e.note = note;
        e.actorName = actor;
        e.actorRole = role;
        e.timestamp = ts;
        return e;
    }

    private boolean contains(String haystack, String needle) {
        return haystack != null && haystack.toLowerCase().contains(needle);
    }

    private String str(Object o) {
        return o == null ? "" : String.valueOf(o).trim();
    }

    private List<String> recipientsForClaim(ClaimRecord c) {
        List<String> list = new ArrayList<>();
        if (c.customerId != null && !c.customerId.isBlank()) list.add(c.customerId);
        if (c.assignedEmployeeId != null && !c.assignedEmployeeId.isBlank()) list.add(c.assignedEmployeeId);
        return list;
    }

    private void broadcastClaimEvent(ClaimRecord c, String action, String actorName, String actorRole, String summary, List<String> targets) {
        Map<String, Object> payload = new LinkedHashMap<>();
        payload.put("action", action);
        payload.put("claimId", c.claimId);
        payload.put("status", c.status);
        payload.put("riskScore", c.riskScore);
        payload.put("riskLevel", c.riskLevel);
        payload.put("actorName", actorName);
        payload.put("actorRole", actorRole);
        payload.put("customerName", c.customerName);
        payload.put("assignedEmployeeName", c.assignedEmployeeName == null ? "" : c.assignedEmployeeName);
        payload.put("summary", summary);
        events.sendToUsersAndAdmins(targets, "claim", payload);
    }

    private String csv(String s) {
        if (s == null) return "";
        String escaped = s.replace("\"", "\"\"");
        return "\"" + escaped + "\"";
    }
}
