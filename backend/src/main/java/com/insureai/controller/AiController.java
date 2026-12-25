package com.insureai.controller;

import com.insureai.model.Models.PolicyRecord;
import com.insureai.repository.FirebaseRtdbService;
import com.insureai.service.AiClientService;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.util.HashMap;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/ai")
public class AiController {
    private final AiClientService aiClient;
    private final FirebaseRtdbService db;

    public AiController(AiClientService aiClient, FirebaseRtdbService db) {
        this.aiClient = aiClient;
        this.db = db;
    }

    @PostMapping("/assistant/ask")
    public ResponseEntity<?> askPolicyAssistant(@RequestBody Map<String, String> body) {
        String question = body.getOrDefault("question", "").trim();
        if (question.isBlank()) {
            return ResponseEntity.badRequest().body(Map.of("error", "Please enter a question."));
        }
        String policyType = body.getOrDefault("policyType", "ALL").toUpperCase();
        String policyNumber = body.getOrDefault("policyNumber", "").trim();

        Map<String, Object> policyContext = null;
        if (!policyNumber.isBlank()) {
            var opt = db.getAll("policies", PolicyRecord.class).stream()
                    .filter(p -> p.policyNumber != null && p.policyNumber.equalsIgnoreCase(policyNumber))
                    .findFirst();
            if (opt.isPresent()) {
                PolicyRecord p = opt.get();
                policyType = p.policyType;
                policyContext = new HashMap<>();
                policyContext.put("policyNumber", p.policyNumber);
                policyContext.put("policyName", p.policyName);
                policyContext.put("coverageLimit", p.coverageLimit);
                policyContext.put("expiryDate", p.expiryDate);
            }
        }
        return ResponseEntity.ok(aiClient.askPolicyAssistant(question, policyType, policyContext));
    }

    @PostMapping("/policy/index")
    @PreAuthorize("hasAnyRole('EMPLOYEE', 'ADMIN')")
    public ResponseEntity<?> indexPolicySection(@RequestBody Map<String, Object> body) {
        String policyType = String.valueOf(body.getOrDefault("policyType", "MOTOR")).trim().toUpperCase();
        String sectionId = String.valueOf(body.getOrDefault("sectionId", "")).trim();
        String sectionTitle = String.valueOf(body.getOrDefault("sectionTitle", "")).trim();
        String content = String.valueOf(body.getOrDefault("content", "")).trim();
        if (sectionId.isBlank() || sectionTitle.isBlank() || content.isBlank()) {
            return ResponseEntity.badRequest().body(Map.of("error", "Section ID, title, and content are required."));
        }
        Map<String, Object> payload = new HashMap<>();
        payload.put("policyType", policyType);
        payload.put("policyCode", String.valueOf(body.getOrDefault("policyCode", "CUSTOM-" + policyType)));
        payload.put("policyTitle", String.valueOf(body.getOrDefault("policyTitle", "Custom " + policyType + " Policy Clause")));
        payload.put("sectionId", sectionId);
        payload.put("sectionTitle", sectionTitle);
        payload.put("content", content);
        Object kw = body.get("keywords");
        payload.put("keywords", kw instanceof List<?> list ? list : List.of());
        return ResponseEntity.ok(aiClient.indexPolicySection(payload));
    }

    @PostMapping("/document/preview")
    public ResponseEntity<?> previewDocument(
            @RequestParam("file") MultipartFile file,
            @RequestParam(value = "policyNumber", defaultValue = "") String policyNumber,
            @RequestParam(value = "claimAmount", defaultValue = "0") double claimAmount,
            @RequestParam(value = "incidentDate", defaultValue = "") String incidentDate) {
        try {
            Map<String, Object> ctx = new HashMap<>();
            ctx.put("policyNumber", policyNumber);
            if (claimAmount > 0) ctx.put("claimAmount", claimAmount);
            ctx.put("incidentDate", incidentDate);
            return ResponseEntity.ok(aiClient.analyzeDocument(file.getOriginalFilename(), file.getContentType(), file.getBytes(), ctx));
        } catch (Exception e) {
            return ResponseEntity.internalServerError().body(Map.of("error", e.getMessage()));
        }
    }
}
