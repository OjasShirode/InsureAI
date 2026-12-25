package com.insureai.controller;

import com.insureai.model.Models.PolicyRecord;
import com.insureai.model.Models.UserRecord;
import com.insureai.repository.FirebaseRtdbService;
import com.insureai.security.AuthUser;
import com.insureai.service.RealtimeEventService;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.time.Instant;
import java.time.LocalDate;
import java.util.*;

@RestController
@RequestMapping("/api")
public class PolicyController {
    private final FirebaseRtdbService db;
    private final RealtimeEventService events;

    public PolicyController(FirebaseRtdbService db, RealtimeEventService events) {
        this.db = db;
        this.events = events;
    }

    @GetMapping("/policies")
    public List<PolicyRecord> listPolicies(Authentication auth, @RequestParam(required = false) String type, @RequestParam(required = false) String status) {
        AuthUser me = (AuthUser) auth.getPrincipal();
        return db.getAll("policies", PolicyRecord.class).stream()
                .filter(p -> "ADMIN".equals(me.getRole()) || "EMPLOYEE".equals(me.getRole()) || me.getId().equals(p.customerId))
                .filter(p -> type == null || type.isBlank() || "ALL".equalsIgnoreCase(type) || type.equalsIgnoreCase(p.policyType))
                .filter(p -> status == null || status.isBlank() || "ALL".equalsIgnoreCase(status) || status.equalsIgnoreCase(p.status))
                .sorted(Comparator.comparing((PolicyRecord p) -> p.status == null ? "" : p.status)
                        .thenComparing(p -> p.policyNumber == null ? "" : p.policyNumber))
                .toList();
    }

    @GetMapping("/policies/{id}")
    public ResponseEntity<?> getPolicy(Authentication auth, @PathVariable String id) {
        AuthUser me = (AuthUser) auth.getPrincipal();
        var opt = db.getById("policies", id, PolicyRecord.class);
        if (opt.isEmpty()) return ResponseEntity.notFound().build();
        PolicyRecord p = opt.get();
        if ("CUSTOMER".equals(me.getRole()) && !me.getId().equals(p.customerId)) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).body(Map.of("error", "Access denied."));
        }
        return ResponseEntity.ok(p);
    }

    @GetMapping("/policies/validate/{policyNumber}")
    public ResponseEntity<?> validatePolicy(Authentication auth, @PathVariable String policyNumber) {
        AuthUser me = (AuthUser) auth.getPrincipal();
        var opt = db.getAll("policies", PolicyRecord.class).stream()
                .filter(p -> p.policyNumber != null && p.policyNumber.equalsIgnoreCase(policyNumber.trim()))
                .findFirst();
        if (opt.isEmpty()) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND).body(Map.of("valid", false, "reason", "Policy number not found."));
        }
        PolicyRecord p = opt.get();
        if ("CUSTOMER".equals(me.getRole()) && !me.getId().equals(p.customerId)) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).body(Map.of("valid", false, "reason", "Policy does not belong to your account."));
        }
        boolean activeStatus = "ACTIVE".equalsIgnoreCase(p.status);
        boolean notExpired = true;
        long daysRemaining = 0;
        try {
            if (p.expiryDate != null && !p.expiryDate.isBlank()) {
                LocalDate exp = LocalDate.parse(p.expiryDate.substring(0, 10));
                daysRemaining = java.time.temporal.ChronoUnit.DAYS.between(LocalDate.now(), exp);
                notExpired = !exp.isBefore(LocalDate.now());
            }
        } catch (Exception ignored) {}
        boolean valid = activeStatus && notExpired;
        Map<String, Object> res = new LinkedHashMap<>();
        res.put("valid", valid);
        res.put("daysRemaining", daysRemaining);
        res.put("policy", p);
        res.put("reason", valid ? "Policy is active and eligible for claims (" + daysRemaining + " days remaining)." : "Policy is expired or inactive.");
        return ResponseEntity.ok(res);
    }

    @PostMapping("/admin/policies")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<?> createPolicy(@RequestBody PolicyRecord req) {
        if (req.policyNumber == null || req.policyNumber.isBlank() || req.policyName == null || req.policyName.isBlank()) {
            return ResponseEntity.badRequest().body(Map.of("error", "Policy number and name are required."));
        }
        req.id = "pol-" + UUID.randomUUID().toString().substring(0, 8);
        req.policyNumber = req.policyNumber.trim().toUpperCase();
        req.policyType = (req.policyType == null ? "MOTOR" : req.policyType.trim().toUpperCase());
        req.status = (req.status == null || req.status.isBlank()) ? "ACTIVE" : req.status.trim().toUpperCase();
        req.createdAt = Instant.now().toString();
        if (req.customerId != null && !req.customerId.isBlank() && (req.customerName == null || req.customerName.isBlank())) {
            db.getById("users", req.customerId, UserRecord.class).ifPresent(u -> req.customerName = u.name);
        }
        db.put("policies", req.id, req);
        events.sendToUsersAndAdmins(
                req.customerId != null ? List.of(req.customerId) : List.of(),
                "policy",
                Map.of("action", "CREATED", "policyNumber", req.policyNumber, "status", req.status,
                        "summary", "New policy " + req.policyNumber + " (" + req.policyName + ") was assigned.")
        );
        return ResponseEntity.status(HttpStatus.CREATED).body(req);
    }

    @PutMapping("/admin/policies/{id}")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<?> updatePolicy(@PathVariable String id, @RequestBody PolicyRecord req) {
        var opt = db.getById("policies", id, PolicyRecord.class);
        if (opt.isEmpty()) return ResponseEntity.notFound().build();
        PolicyRecord existing = opt.get();
        if (req.policyName != null && !req.policyName.isBlank()) existing.policyName = req.policyName;
        if (req.policyType != null && !req.policyType.isBlank()) existing.policyType = req.policyType.toUpperCase();
        if (req.startDate != null) existing.startDate = req.startDate;
        if (req.expiryDate != null) existing.expiryDate = req.expiryDate;
        if (req.coverageLimit > 0) existing.coverageLimit = req.coverageLimit;
        if (req.annualPremium >= 0) existing.annualPremium = req.annualPremium;
        if (req.deductible >= 0) existing.deductible = req.deductible;
        if (req.status != null && !req.status.isBlank()) existing.status = req.status.toUpperCase();
        if (req.description != null) existing.description = req.description;
        if (req.coverageDetails != null && !req.coverageDetails.isEmpty()) existing.coverageDetails = req.coverageDetails;
        if (req.exclusions != null && !req.exclusions.isEmpty()) existing.exclusions = req.exclusions;
        if (req.requiredDocuments != null && !req.requiredDocuments.isEmpty()) existing.requiredDocuments = req.requiredDocuments;
        if (req.customerId != null && !req.customerId.isBlank()) {
            existing.customerId = req.customerId;
            db.getById("users", req.customerId, UserRecord.class).ifPresent(u -> existing.customerName = u.name);
        }
        db.put("policies", id, existing);
        events.sendToUsersAndAdmins(
                existing.customerId != null ? List.of(existing.customerId) : List.of(),
                "policy",
                Map.of("action", "UPDATED", "policyNumber", existing.policyNumber, "status", existing.status,
                        "summary", "Policy " + existing.policyNumber + " details were updated by Admin.")
        );
        return ResponseEntity.ok(existing);
    }

    @PatchMapping("/admin/policies/{id}/status")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<?> togglePolicyStatus(@PathVariable String id, @RequestBody Map<String, String> body) {
        var opt = db.getById("policies", id, PolicyRecord.class);
        if (opt.isEmpty()) return ResponseEntity.notFound().build();
        PolicyRecord p = opt.get();
        String newStatus = body.getOrDefault("status", "ACTIVE").toUpperCase();
        p.status = newStatus;
        db.put("policies", id, p);
        events.sendToUsersAndAdmins(
                p.customerId != null ? List.of(p.customerId) : List.of(),
                "policy",
                Map.of("action", "STATUS_CHANGED", "policyNumber", p.policyNumber, "status", p.status,
                        "summary", "Policy " + p.policyNumber + " is now " + p.status + ".")
        );
        return ResponseEntity.ok(p);
    }
}
