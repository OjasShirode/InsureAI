package com.insureai.service;

import com.insureai.model.Models.NotificationRecord;
import com.insureai.repository.FirebaseRtdbService;
import org.springframework.stereotype.Service;

import java.time.Instant;
import java.util.Comparator;
import java.util.List;
import java.util.UUID;

@Service
public class NotificationService {
    private static final String COLLECTION = "notifications";
    private final FirebaseRtdbService db;
    private final RealtimeEventService events;

    public NotificationService(FirebaseRtdbService db, RealtimeEventService events) {
        this.db = db;
        this.events = events;
    }

    public NotificationRecord notify(String userId, String title, String message, String type, String relatedClaimId) {
        NotificationRecord n = new NotificationRecord();
        n.id = "ntf-" + UUID.randomUUID().toString().substring(0, 8);
        n.userId = userId;
        n.title = title;
        n.message = message;
        n.type = type;
        n.relatedClaimId = relatedClaimId;
        n.read = false;
        n.createdAt = Instant.now().toString();
        db.put(COLLECTION, n.id, n);

        events.sendToUser(userId, "notification", java.util.Map.of(
                "type", "NOTIFICATION",
                "notification", n
        ));
        return n;
    }

    public List<NotificationRecord> getForUser(String userId) {
        return db.getAll(COLLECTION, NotificationRecord.class).stream()
                .filter(n -> userId.equals(n.userId))
                .sorted(Comparator.comparing((NotificationRecord n) -> n.createdAt == null ? "" : n.createdAt).reversed())
                .toList();
    }

    public boolean markRead(String id, String userId) {
        var opt = db.getById(COLLECTION, id, NotificationRecord.class);
        if (opt.isEmpty()) return false;
        NotificationRecord n = opt.get();
        if (!userId.equals(n.userId)) return false;
        n.read = true;
        db.put(COLLECTION, id, n);
        return true;
    }

    public int markAllRead(String userId) {
        int count = 0;
        for (NotificationRecord n : getForUser(userId)) {
            if (!n.read) {
                n.read = true;
                db.put(COLLECTION, n.id, n);
                count++;
            }
        }
        return count;
    }
}
