package com.insureai.controller;

import com.insureai.model.Models.UserRecord;
import com.insureai.repository.FirebaseRtdbService;
import com.insureai.security.AuthUser;
import com.insureai.security.FirebaseAuthService;
import com.insureai.security.JwtService;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.web.bind.annotation.*;

import java.time.Instant;
import java.util.*;

@RestController
@RequestMapping("/api")
public class AuthController {
    private final FirebaseRtdbService db;
    private final JwtService jwtService;
    private final FirebaseAuthService firebaseAuth;
    private final PasswordEncoder encoder;

    public AuthController(FirebaseRtdbService db, JwtService jwtService, FirebaseAuthService firebaseAuth, PasswordEncoder encoder) {
        this.db = db;
        this.jwtService = jwtService;
        this.firebaseAuth = firebaseAuth;
        this.encoder = encoder;
    }

    @PostMapping("/auth/register")
    public ResponseEntity<?> register(@RequestBody Map<String, String> body) {
        String name = trim(body.get("name"));
        String email = trim(body.get("email")).toLowerCase();
        String password = body.getOrDefault("password", "");
        String phone = trim(body.get("phone"));
        String address = trim(body.get("address"));
        String role = trim(body.get("role")).toUpperCase();
        String department = trim(body.get("department"));

        if (role.isBlank()) {
            role = "CUSTOMER";
        }
        if (!Set.of("CUSTOMER", "EMPLOYEE", "ADMIN").contains(role)) {
            return ResponseEntity.badRequest().body(Map.of("error", "Role must be CUSTOMER, EMPLOYEE, or ADMIN."));
        }

        if (name.isBlank() || email.isBlank() || password.length() < 6) {
            return ResponseEntity.badRequest().body(Map.of("error", "Name, valid email, and password (min 6 chars) are required."));
        }
        if (findByEmail(email).isPresent()) {
            return ResponseEntity.status(HttpStatus.CONFLICT).body(Map.of("error", "An account with this email already exists."));
        }

        String uid = "usr-" + UUID.randomUUID().toString().substring(0, 8);
        String provider = "local";
        var fbRes = firebaseAuth.signUp(email, password);
        if (fbRes.isPresent() && fbRes.get().get("localId") != null) {
            uid = String.valueOf(fbRes.get().get("localId"));
            provider = "firebase";
        }

        UserRecord u = new UserRecord();
        u.id = uid;
        u.name = name;
        u.email = email;
        u.passwordHash = encoder.encode(password);
        u.phone = phone;
        u.address = address;
        u.role = role;
        u.department = department.isBlank()
                ? ("EMPLOYEE".equals(role) ? "Claims Investigation" : ("ADMIN".equals(role) ? "Operations" : ""))
                : department;
        u.status = "ACTIVE";
        u.provider = provider;
        u.createdAt = Instant.now().toString();
        db.put("users", u.id, u);

        String token = jwtService.generateToken(u.id, u.email, u.name, u.role, provider);
        return ResponseEntity.status(HttpStatus.CREATED).body(Map.of("token", token, "user", safeUser(u)));
    }

    @PostMapping("/auth/login")
    public ResponseEntity<?> login(@RequestBody Map<String, String> body) {
        String email = trim(body.get("email")).toLowerCase();
        String password = body.getOrDefault("password", "");
        String expectedRole = trim(body.get("role")).toUpperCase();

        if (email.isBlank() || password.isBlank()) {
            return ResponseEntity.badRequest().body(Map.of("error", "Email and password are required."));
        }

        boolean firebaseVerified = false;
        if (firebaseAuth.isConfigured()) {
            var fbRes = firebaseAuth.signIn(email, password);
            if (fbRes.isPresent()) {
                firebaseVerified = true;
            }
        }

        var opt = findByEmail(email);
        if (opt.isEmpty()) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).body(Map.of("error", "Invalid email or password."));
        }
        UserRecord u = opt.get();
        if (!"ACTIVE".equalsIgnoreCase(u.status)) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).body(Map.of("error", "Account is deactivated. Contact administrator."));
        }
        if (!firebaseVerified && !encoder.matches(password, u.passwordHash)) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).body(Map.of("error", "Invalid email or password."));
        }
        if (!expectedRole.isBlank() && !expectedRole.equals("ANY") && !expectedRole.equalsIgnoreCase(u.role)) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).body(Map.of("error", "This account does not have " + expectedRole + " access."));
        }

        String token = jwtService.generateToken(u.id, u.email, u.name, u.role, firebaseVerified ? "firebase" : "local-jwt");
        return ResponseEntity.ok(Map.of("token", token, "user", safeUser(u)));
    }

    @PostMapping("/auth/firebase-exchange")
    public ResponseEntity<?> exchangeFirebaseToken(@RequestBody Map<String, String> body) {
        String idToken = trim(body.get("idToken"));
        if (idToken.isBlank() || !firebaseAuth.isConfigured()) {
            return ResponseEntity.badRequest().body(Map.of("error", "Firebase Auth is not configured or idToken is missing."));
        }
        var res = firebaseAuth.lookupIdToken(idToken);
        if (res.isEmpty()) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).body(Map.of("error", "Invalid Firebase ID token."));
        }
        @SuppressWarnings("unchecked")
        List<Map<String, Object>> users = (List<Map<String, Object>>) res.get().get("users");
        if (users == null || users.isEmpty()) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).body(Map.of("error", "Firebase user not found."));
        }
        String email = String.valueOf(users.get(0).get("email")).toLowerCase();
        String uid = String.valueOf(users.get(0).get("localId"));
        UserRecord u = findByEmail(email).orElseGet(() -> {
            UserRecord created = new UserRecord();
            created.id = uid;
            created.email = email;
            created.name = String.valueOf(users.get(0).getOrDefault("displayName", email.split("@")[0]));
            created.role = "CUSTOMER";
            created.status = "ACTIVE";
            created.provider = "firebase";
            created.createdAt = Instant.now().toString();
            db.put("users", created.id, created);
            return created;
        });
        String token = jwtService.generateToken(u.id, u.email, u.name, u.role, "firebase");
        return ResponseEntity.ok(Map.of("token", token, "user", safeUser(u)));
    }

    @PostMapping("/auth/forgot-password")
    public ResponseEntity<?> forgotPassword(@RequestBody Map<String, String> body) {
        String email = trim(body.get("email")).toLowerCase();
        if (email.isBlank()) {
            return ResponseEntity.badRequest().body(Map.of("error", "Email is required."));
        }
        if (firebaseAuth.isConfigured()) {
            firebaseAuth.sendPasswordReset(email);
            return ResponseEntity.ok(Map.of("message", "Password reset instructions sent via Firebase Authentication."));
        }
        var opt = findByEmail(email);
        if (opt.isEmpty()) {
            return ResponseEntity.ok(Map.of("message", "If an account exists for that email, a reset token has been generated."));
        }
        UserRecord u = opt.get();
        String resetToken = UUID.randomUUID().toString().substring(0, 8).toUpperCase();
        u.resetToken = resetToken;
        u.resetTokenExpiry = System.currentTimeMillis() + 30 * 60 * 1000L;
        db.put("users", u.id, u);
        return ResponseEntity.ok(Map.of(
                "message", "Password reset code generated (valid 30 minutes). Use it below to set a new password.",
                "resetCode", resetToken
        ));
    }

    @PostMapping("/auth/reset-password")
    public ResponseEntity<?> resetPassword(@RequestBody Map<String, String> body) {
        String email = trim(body.get("email")).toLowerCase();
        String resetToken = trim(body.get("resetToken")).toUpperCase();
        String newPassword = body.getOrDefault("newPassword", "");

        if (email.isBlank() || resetToken.isBlank() || newPassword.length() < 6) {
            return ResponseEntity.badRequest().body(Map.of("error", "Email, reset token, and new password (min 6 chars) are required."));
        }
        var opt = findByEmail(email);
        if (opt.isEmpty()) {
            return ResponseEntity.badRequest().body(Map.of("error", "Invalid reset request."));
        }
        UserRecord u = opt.get();
        if (u.resetToken == null || !u.resetToken.equalsIgnoreCase(resetToken)
                || u.resetTokenExpiry == null || u.resetTokenExpiry < System.currentTimeMillis()) {
            return ResponseEntity.badRequest().body(Map.of("error", "Reset token is invalid or expired."));
        }
        u.passwordHash = encoder.encode(newPassword);
        u.resetToken = null;
        u.resetTokenExpiry = null;
        db.put("users", u.id, u);
        return ResponseEntity.ok(Map.of("message", "Password updated successfully. You can now sign in."));
    }

    @GetMapping("/profile")
    public ResponseEntity<?> getProfile(Authentication auth) {
        AuthUser me = (AuthUser) auth.getPrincipal();
        return db.getById("users", me.getId(), UserRecord.class)
                .<ResponseEntity<?>>map(u -> ResponseEntity.ok(safeUser(u)))
                .orElse(ResponseEntity.notFound().build());
    }

    @PutMapping("/profile")
    public ResponseEntity<?> updateProfile(Authentication auth, @RequestBody Map<String, String> body) {
        AuthUser me = (AuthUser) auth.getPrincipal();
        var opt = db.getById("users", me.getId(), UserRecord.class);
        if (opt.isEmpty()) return ResponseEntity.notFound().build();
        UserRecord u = opt.get();
        if (body.containsKey("name") && !trim(body.get("name")).isBlank()) u.name = trim(body.get("name"));
        if (body.containsKey("phone")) u.phone = trim(body.get("phone"));
        if (body.containsKey("address")) u.address = trim(body.get("address"));
        db.put("users", u.id, u);
        return ResponseEntity.ok(safeUser(u));
    }

    private Optional<UserRecord> findByEmail(String email) {
        return db.getAll("users", UserRecord.class).stream()
                .filter(u -> u.email != null && u.email.equalsIgnoreCase(email))
                .findFirst();
    }

    public static Map<String, Object> safeUser(UserRecord u) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", u.id);
        m.put("name", u.name);
        m.put("email", u.email);
        m.put("phone", u.phone == null ? "" : u.phone);
        m.put("address", u.address == null ? "" : u.address);
        m.put("role", u.role);
        m.put("department", u.department == null ? "" : u.department);
        m.put("status", u.status);
        m.put("provider", u.provider);
        m.put("createdAt", u.createdAt);
        return m;
    }

    private String trim(String s) {
        return s == null ? "" : s.trim();
    }
}
