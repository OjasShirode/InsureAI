package com.insureai.repository;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.DeserializationFeature;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.SerializationFeature;
import com.insureai.config.AppProperties;
import org.springframework.stereotype.Service;

import java.io.File;
import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Duration;
import java.util.*;
import java.util.concurrent.locks.ReentrantReadWriteLock;

/**
 * Firebase Realtime Database adapter.
 *
 * When FIREBASE_DATABASE_URL is configured, all reads/writes go directly to the
 * Firebase Realtime Database REST API. Otherwise, an identical JSON tree is
 * persisted locally to disk so the application runs immediately out of the box.
 */
@Service
public class FirebaseRtdbService {
    private final AppProperties props;
    private final ObjectMapper mapper;
    private final HttpClient httpClient;
    private final ReentrantReadWriteLock lock = new ReentrantReadWriteLock();
    private Map<String, Map<String, Object>> localStore = new LinkedHashMap<>();

    public FirebaseRtdbService(AppProperties props) {
        this.props = props;
        this.mapper = new ObjectMapper()
                .enable(SerializationFeature.INDENT_OUTPUT)
                .configure(DeserializationFeature.FAIL_ON_UNKNOWN_PROPERTIES, false);
        this.httpClient = HttpClient.newBuilder()
                .version(HttpClient.Version.HTTP_1_1)
                .connectTimeout(Duration.ofSeconds(8))
                .build();
        if (!isLiveFirebase()) {
            loadLocalStore();
        }
    }

    public boolean isLiveFirebase() {
        return props.getFirebase().isRtdbConfigured();
    }

    public String getModeLabel() {
        return isLiveFirebase() ? "FIREBASE_RTDB_LIVE" : "LOCAL_RTDB_EMULATOR";
    }

    private String buildUrl(String path) {
        String base = props.getFirebase().getDatabaseUrl().replaceAll("/+$", "");
        String cleanPath = path.replaceAll("^/+", "");
        String url = base + "/" + cleanPath + ".json";
        String token = props.getFirebase().getAuthToken();
        if (token != null && !token.isBlank()) {
            url += "?auth=" + token;
        }
        return url;
    }

    public <T> List<T> getAll(String collection, Class<T> type) {
        if (isLiveFirebase()) {
            try {
                HttpRequest req = HttpRequest.newBuilder(URI.create(buildUrl(collection)))
                        .timeout(Duration.ofSeconds(10)).GET().build();
                HttpResponse<String> resp = httpClient.send(req, HttpResponse.BodyHandlers.ofString());
                if (resp.statusCode() >= 200 && resp.statusCode() < 300) {
                    String body = resp.body();
                    if (body == null || body.isBlank() || body.equals("null")) return new ArrayList<>();
                    Map<String, Object> raw = mapper.readValue(body, new TypeReference<>() {});
                    List<T> result = new ArrayList<>();
                    for (Object val : raw.values()) {
                        result.add(mapper.convertValue(val, type));
                    }
                    return result;
                }
            } catch (Exception e) {
                throw new RuntimeException("Firebase RTDB read failed for " + collection + ": " + e.getMessage(), e);
            }
            return new ArrayList<>();
        }

        lock.readLock().lock();
        try {
            Map<String, Object> bucket = localStore.getOrDefault(collection, Collections.emptyMap());
            List<T> result = new ArrayList<>();
            for (Object val : bucket.values()) {
                result.add(mapper.convertValue(val, type));
            }
            return result;
        } finally {
            lock.readLock().unlock();
        }
    }

    public <T> Optional<T> getById(String collection, String id, Class<T> type) {
        if (isLiveFirebase()) {
            try {
                HttpRequest req = HttpRequest.newBuilder(URI.create(buildUrl(collection + "/" + id)))
                        .timeout(Duration.ofSeconds(10)).GET().build();
                HttpResponse<String> resp = httpClient.send(req, HttpResponse.BodyHandlers.ofString());
                if (resp.statusCode() >= 200 && resp.statusCode() < 300) {
                    String body = resp.body();
                    if (body == null || body.isBlank() || body.equals("null")) return Optional.empty();
                    return Optional.of(mapper.readValue(body, type));
                }
                return Optional.empty();
            } catch (Exception e) {
                throw new RuntimeException("Firebase RTDB get failed: " + e.getMessage(), e);
            }
        }

        lock.readLock().lock();
        try {
            Map<String, Object> bucket = localStore.get(collection);
            if (bucket == null || !bucket.containsKey(id)) return Optional.empty();
            return Optional.of(mapper.convertValue(bucket.get(id), type));
        } finally {
            lock.readLock().unlock();
        }
    }

    public void put(String collection, String id, Object record) {
        Map<String, Object> asMap = mapper.convertValue(record, new TypeReference<>() {});
        if (isLiveFirebase()) {
            try {
                String json = mapper.writeValueAsString(asMap);
                HttpRequest req = HttpRequest.newBuilder(URI.create(buildUrl(collection + "/" + id)))
                        .timeout(Duration.ofSeconds(10))
                        .header("Content-Type", "application/json")
                        .PUT(HttpRequest.BodyPublishers.ofString(json))
                        .build();
                HttpResponse<String> resp = httpClient.send(req, HttpResponse.BodyHandlers.ofString());
                if (resp.statusCode() < 200 || resp.statusCode() >= 300) {
                    throw new RuntimeException("HTTP " + resp.statusCode() + ": " + resp.body());
                }
                return;
            } catch (Exception e) {
                throw new RuntimeException("Firebase RTDB write failed: " + e.getMessage(), e);
            }
        }

        lock.writeLock().lock();
        try {
            localStore.computeIfAbsent(collection, k -> new LinkedHashMap<>()).put(id, asMap);
            saveLocalStore();
        } finally {
            lock.writeLock().unlock();
        }
    }

    public void delete(String collection, String id) {
        if (isLiveFirebase()) {
            try {
                HttpRequest req = HttpRequest.newBuilder(URI.create(buildUrl(collection + "/" + id)))
                        .timeout(Duration.ofSeconds(10)).DELETE().build();
                httpClient.send(req, HttpResponse.BodyHandlers.ofString());
                return;
            } catch (Exception e) {
                throw new RuntimeException("Firebase RTDB delete failed: " + e.getMessage(), e);
            }
        }
        lock.writeLock().lock();
        try {
            Map<String, Object> bucket = localStore.get(collection);
            if (bucket != null) {
                bucket.remove(id);
                saveLocalStore();
            }
        } finally {
            lock.writeLock().unlock();
        }
    }

    private void loadLocalStore() {
        try {
            Path path = Path.of(props.getFirebase().getLocalStorePath());
            if (Files.exists(path)) {
                String content = Files.readString(path);
                if (!content.isBlank()) {
                    localStore = mapper.readValue(content, new TypeReference<>() {});
                }
            }
        } catch (IOException e) {
            localStore = new LinkedHashMap<>();
        }
    }

    private void saveLocalStore() {
        try {
            File file = new File(props.getFirebase().getLocalStorePath());
            File parent = file.getParentFile();
            if (parent != null && !parent.exists()) parent.mkdirs();
            mapper.writeValue(file, localStore);
        } catch (IOException e) {
            throw new RuntimeException("Failed to persist local RTDB store", e);
        }
    }
}
