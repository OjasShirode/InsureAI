package com.insureai.controller;

import com.insureai.model.Models.NotificationRecord;
import com.insureai.security.AuthUser;
import com.insureai.service.NotificationService;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/notifications")
public class NotificationController {
    private final NotificationService notifications;

    public NotificationController(NotificationService notifications) {
        this.notifications = notifications;
    }

    @GetMapping
    public List<NotificationRecord> list(Authentication auth) {
        AuthUser me = (AuthUser) auth.getPrincipal();
        return notifications.getForUser(me.getId());
    }

    @PatchMapping("/{id}/read")
    public ResponseEntity<?> markRead(Authentication auth, @PathVariable String id) {
        AuthUser me = (AuthUser) auth.getPrincipal();
        boolean ok = notifications.markRead(id, me.getId());
        return ok ? ResponseEntity.ok(Map.of("read", true)) : ResponseEntity.notFound().build();
    }

    @PostMapping("/read-all")
    public Map<String, Object> markAllRead(Authentication auth) {
        AuthUser me = (AuthUser) auth.getPrincipal();
        int updated = notifications.markAllRead(me.getId());
        return Map.of("updated", updated);
    }
}
