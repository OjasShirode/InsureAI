package com.insureai.service;

import org.springframework.stereotype.Service;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

import java.io.IOException;
import java.time.Instant;
import java.util.*;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.CopyOnWriteArrayList;

/**
 * Real-time Server-Sent Events (SSE) broker with relationship-scoped delivery.
 *
 * Customers only receive events tied to their own account/policies/claims.
 * Investigators receive events for claims assigned to them (plus new queue alerts).
 * Administrators receive platform-wide live operational events.
 */
@Service
public class RealtimeEventService {
    private static class ClientConnection {
        final String userId;
        final String role;
        final SseEmitter emitter;

        ClientConnection(String userId, String role, SseEmitter emitter) {
            this.userId = userId;
            this.role = role;
            this.emitter = emitter;
        }
    }

    private final Map<String, CopyOnWriteArrayList<ClientConnection>> byUser = new ConcurrentHashMap<>();

    public SseEmitter subscribe(String userId, String role) {
        SseEmitter emitter = new SseEmitter(30 * 60 * 1000L); // 30 minutes; browser auto-reconnects
        ClientConnection conn = new ClientConnection(userId, role, emitter);

        byUser.computeIfAbsent(userId, k -> new CopyOnWriteArrayList<>()).add(conn);

        Runnable cleanup = () -> removeConnection(conn);
        emitter.onCompletion(cleanup);
        emitter.onTimeout(cleanup);
        emitter.onError(e -> cleanup.run());

        // Send instant connection confirmation
        sendToConnection(conn, "connected", Map.of(
                "type", "CONNECTED",
                "userId", userId,
                "role", role,
                "timestamp", Instant.now().toString()
        ));
        return emitter;
    }

    public int connectedCount() {
        return byUser.values().stream().mapToInt(List::size).sum();
    }

    public void sendToUser(String userId, String eventName, Map<String, Object> payload) {
        if (userId == null || userId.isBlank()) return;
        List<ClientConnection> conns = byUser.get(userId);
        if (conns == null || conns.isEmpty()) return;
        Map<String, Object> enriched = enrich(payload);
        for (ClientConnection c : conns) {
            sendToConnection(c, eventName, enriched);
        }
    }

    public void sendToUsersAndAdmins(Collection<String> targetUserIds, String eventName, Map<String, Object> payload) {
        Set<String> recipients = new LinkedHashSet<>();
        if (targetUserIds != null) {
            for (String uid : targetUserIds) {
                if (uid != null && !uid.isBlank()) recipients.add(uid);
            }
        }
        // Always include connected Admins for operational visibility
        for (var entry : byUser.entrySet()) {
            for (ClientConnection c : entry.getValue()) {
                if ("ADMIN".equalsIgnoreCase(c.role)) {
                    recipients.add(entry.getKey());
                    break;
                }
            }
        }
        Map<String, Object> enriched = enrich(payload);
        for (String uid : recipients) {
            List<ClientConnection> conns = byUser.get(uid);
            if (conns == null) continue;
            for (ClientConnection c : conns) {
                sendToConnection(c, eventName, enriched);
            }
        }
    }

    public void sendToAdmins(String eventName, Map<String, Object> payload) {
        sendToUsersAndAdmins(List.of(), eventName, payload);
    }

    private Map<String, Object> enrich(Map<String, Object> payload) {
        Map<String, Object> m = new LinkedHashMap<>();
        if (payload != null) m.putAll(payload);
        m.putIfAbsent("timestamp", Instant.now().toString());
        return m;
    }

    private void sendToConnection(ClientConnection conn, String eventName, Map<String, Object> data) {
        try {
            conn.emitter.send(SseEmitter.event().name(eventName).data(data));
        } catch (IOException | IllegalStateException e) {
            removeConnection(conn);
        }
    }

    private void removeConnection(ClientConnection conn) {
        List<ClientConnection> list = byUser.get(conn.userId);
        if (list != null) {
            list.remove(conn);
            if (list.isEmpty()) {
                byUser.remove(conn.userId);
            }
        }
    }
}
