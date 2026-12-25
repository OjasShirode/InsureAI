package com.insureai.controller;

import com.insureai.model.Models.ClaimRecord;
import com.insureai.model.Models.PolicyRecord;
import com.insureai.model.Models.UserRecord;
import com.insureai.repository.FirebaseRtdbService;
import com.insureai.security.FirebaseAuthService;
import com.insureai.service.AiClientService;
import com.insureai.service.RealtimeEventService;
import com.insureai.storage.SupabaseStorageService;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api")
public class HealthController {
    private final FirebaseRtdbService rtdb;
    private final FirebaseAuthService firebaseAuth;
    private final SupabaseStorageService storage;
    private final AiClientService aiClient;
    private final RealtimeEventService events;

    public HealthController(FirebaseRtdbService rtdb, FirebaseAuthService firebaseAuth,
                            SupabaseStorageService storage, AiClientService aiClient,
                            RealtimeEventService events) {
        this.rtdb = rtdb;
        this.firebaseAuth = firebaseAuth;
        this.storage = storage;
        this.aiClient = aiClient;
        this.events = events;
    }

    @GetMapping("/public/summary")
    public Map<String, Object> publicSummary() {
        List<PolicyRecord> policies = rtdb.getAll("policies", PolicyRecord.class);
        List<ClaimRecord> claims = rtdb.getAll("claims", ClaimRecord.class);
        List<UserRecord> users = rtdb.getAll("users", UserRecord.class);
        Map<String, Object> aiHealth = aiClient.checkHealth();

        long activePolicies = policies.stream().filter(p -> "ACTIVE".equalsIgnoreCase(p.status)).count();
        long approvedClaims = claims.stream().filter(c -> "APPROVED".equalsIgnoreCase(c.status)).count();
        long pendingClaims = claims.stream().filter(c -> !"APPROVED".equalsIgnoreCase(c.status) && !"REJECTED".equalsIgnoreCase(c.status)).count();
        long investigators = users.stream().filter(u -> "EMPLOYEE".equalsIgnoreCase(u.role) && "ACTIVE".equalsIgnoreCase(u.status)).count();

        Map<String, Object> res = new LinkedHashMap<>();
        res.put("activePolicies", activePolicies);
        res.put("totalClaims", claims.size());
        res.put("approvedClaims", approvedClaims);
        res.put("pendingClaims", pendingClaims);
        res.put("investigators", investigators);
        res.put("liveConnections", events.connectedCount());
        res.put("assistantOnline", Boolean.TRUE.equals(aiHealth.get("connected")));
        res.put("policySections", aiHealth.getOrDefault("indexedSections", 0));
        return res;
    }

    @GetMapping("/health")
    public Map<String, Object> health() {
        Map<String, Object> res = new LinkedHashMap<>();
        res.put("status", "UP");
        res.put("service", "insureai-spring-boot-backend");
        res.put("firebaseAuth", firebaseAuth.getModeLabel());
        res.put("firebaseRtdb", rtdb.getModeLabel());
        res.put("supabaseStorage", storage.getModeLabel());
        res.put("pythonAi", aiClient.checkHealth());
        return res;
    }
}
