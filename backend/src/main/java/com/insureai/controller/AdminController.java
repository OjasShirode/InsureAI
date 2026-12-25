package com.insureai.controller;

import com.insureai.model.Models.*;
import com.insureai.repository.FirebaseRtdbService;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.web.bind.annotation.*;

import java.time.Instant;
import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.util.*;

@RestController
@RequestMapping("/api/admin")
@PreAuthorize("hasRole('ADMIN')")
public class AdminController {
    private final FirebaseRtdbService db;
    private final PasswordEncoder encoder;

    public AdminController(FirebaseRtdbService db, PasswordEncoder encoder) {
        this.db = db;
        this.encoder = encoder;
    }

    @GetMapping("/analytics")
    public Map<String, Object> getAnalytics() {
        List<UserRecord> users = db.getAll("users", UserRecord.class);
        List<PolicyRecord> policies = db.getAll("policies", PolicyRecord.class);
        List<ClaimRecord> claims = db.getAll("claims", ClaimRecord.class);

        long totalCustomers = users.stream().filter(u -> "CUSTOMER".equals(u.role)).count();
        long totalEmployees = users.stream().filter(u -> "EMPLOYEE".equals(u.role)).count();
        long activePolicies = policies.stream().filter(p -> "ACTIVE".equalsIgnoreCase(p.status)).count();
        long approved = claims.stream().filter(c -> "APPROVED".equals(c.status)).count();
        long rejected = claims.stream().filter(c -> "REJECTED".equals(c.status)).count();
        long pending = claims.size() - approved - rejected;
        long highRisk = claims.stream().filter(c -> "HIGH".equalsIgnoreCase(c.riskLevel)).count();
        long mediumRisk = claims.stream().filter(c -> "MEDIUM".equalsIgnoreCase(c.riskLevel)).count();
        long lowRisk = claims.stream().filter(c -> "LOW".equalsIgnoreCase(c.riskLevel)).count();

        double totalClaimedAmount = claims.stream().mapToDouble(c -> c.claimAmount).sum();

        // Strictly real monthly claim trends (last 6 months, zero fake baseline data)
        LocalDate now = LocalDate.now();
        DateTimeFormatter fmt = DateTimeFormatter.ofPattern("MMM");
        List<Map<String, Object>> monthlyTrends = new ArrayList<>();
        for (int i = 5; i >= 0; i--) {
            LocalDate m = now.minusMonths(i);
            String ym = m.toString().substring(0, 7);
            long realCount = claims.stream().filter(c -> c.createdAt != null && c.createdAt.startsWith(ym)).count();
            monthlyTrends.add(Map.of(
                    "month", m.format(fmt),
                    "claims", realCount,
                    "realClaims", realCount
            ));
        }

        // Claims by type
        Map<String, Long> byType = new LinkedHashMap<>();
        byType.put("MOTOR", claims.stream().filter(c -> "MOTOR".equalsIgnoreCase(c.claimType)).count());
        byType.put("HEALTH", claims.stream().filter(c -> "HEALTH".equalsIgnoreCase(c.claimType)).count());
        byType.put("HOME", claims.stream().filter(c -> "HOME".equalsIgnoreCase(c.claimType)).count());

        // Employee workload
        List<Map<String, Object>> workload = new ArrayList<>();
        for (UserRecord e : users.stream().filter(u -> "EMPLOYEE".equals(u.role)).toList()) {
            long assigned = claims.stream().filter(c -> e.id.equals(c.assignedEmployeeId)).count();
            long open = claims.stream().filter(c -> e.id.equals(c.assignedEmployeeId)
                    && !"APPROVED".equals(c.status) && !"REJECTED".equals(c.status)).count();
            long closed = assigned - open;
            workload.add(Map.of(
                    "id", e.id,
                    "name", e.name,
                    "department", e.department == null ? "Investigations" : e.department,
                    "assigned", assigned,
                    "open", open,
                    "closed", closed
            ));
        }

        Map<String, Object> res = new LinkedHashMap<>();
        res.put("totalCustomers", totalCustomers);
        res.put("totalEmployees", totalEmployees);
        res.put("totalPolicies", policies.size());
        res.put("activePolicies", activePolicies);
        res.put("totalClaims", claims.size());
        res.put("approvedClaims", approved);
        res.put("rejectedClaims", rejected);
        res.put("pendingClaims", pending);
        res.put("highRiskClaims", highRisk);
        res.put("mediumRiskClaims", mediumRisk);
        res.put("lowRiskClaims", lowRisk);
        res.put("totalClaimedAmount", totalClaimedAmount);
        res.put("monthlyTrends", monthlyTrends);
        res.put("claimsByType", byType);
        res.put("employeeWorkload", workload);
        return res;
    }

    @GetMapping("/users")
    public List<Map<String, Object>> listUsers(@RequestParam(required = false) String role) {
        return db.getAll("users", UserRecord.class).stream()
                .filter(u -> role == null || role.isBlank() || "ALL".equalsIgnoreCase(role) || role.equalsIgnoreCase(u.role))
                .sorted(Comparator.comparing((UserRecord u) -> u.role == null ? "" : u.role)
                        .thenComparing(u -> u.name == null ? "" : u.name))
                .map(AuthController::safeUser)
                .toList();
    }

    @PostMapping("/users")
    public ResponseEntity<?> createUser(@RequestBody Map<String, String> body) {
        String name = body.getOrDefault("name", "").trim();
        String email = body.getOrDefault("email", "").trim().toLowerCase();
        String role = body.getOrDefault("role", "EMPLOYEE").trim().toUpperCase();
        String password = body.getOrDefault("password", "Welcome@123");
        String dept = body.getOrDefault("department", "Claims Investigation").trim();

        if (name.isBlank() || email.isBlank()) {
            return ResponseEntity.badRequest().body(Map.of("error", "Name and email are required."));
        }
        boolean exists = db.getAll("users", UserRecord.class).stream().anyMatch(u -> email.equalsIgnoreCase(u.email));
        if (exists) {
            return ResponseEntity.status(HttpStatus.CONFLICT).body(Map.of("error", "User with this email already exists."));
        }

        UserRecord u = new UserRecord();
        u.id = "usr-" + UUID.randomUUID().toString().substring(0, 8);
        u.name = name;
        u.email = email;
        u.passwordHash = encoder.encode(password);
        u.phone = body.getOrDefault("phone", "");
        u.role = role;
        u.department = dept;
        u.status = "ACTIVE";
        u.provider = "local";
        u.createdAt = Instant.now().toString();
        db.put("users", u.id, u);
        return ResponseEntity.status(HttpStatus.CREATED).body(AuthController.safeUser(u));
    }

    @PatchMapping("/users/{id}/status")
    public ResponseEntity<?> updateUserStatus(@PathVariable String id, @RequestBody Map<String, String> body) {
        var opt = db.getById("users", id, UserRecord.class);
        if (opt.isEmpty()) return ResponseEntity.notFound().build();
        UserRecord u = opt.get();
        u.status = body.getOrDefault("status", "ACTIVE").toUpperCase();
        db.put("users", id, u);
        return ResponseEntity.ok(AuthController.safeUser(u));
    }
}
