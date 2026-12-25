package com.insureai.controller;

import com.insureai.security.AuthUser;
import com.insureai.service.RealtimeEventService;
import org.springframework.http.MediaType;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

import java.util.Map;

@RestController
@RequestMapping("/api/events")
public class EventsController {
    private final RealtimeEventService events;

    public EventsController(RealtimeEventService events) {
        this.events = events;
    }

    @GetMapping(value = "/stream", produces = MediaType.TEXT_EVENT_STREAM_VALUE)
    public SseEmitter stream(Authentication auth) {
        AuthUser me = (AuthUser) auth.getPrincipal();
        return events.subscribe(me.getId(), me.getRole());
    }

    @GetMapping("/stats")
    public Map<String, Object> stats() {
        return Map.of("activeConnections", events.connectedCount());
    }
}
