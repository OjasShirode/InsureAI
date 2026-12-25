package com.insureai.storage;

import com.insureai.config.AppProperties;
import org.springframework.stereotype.Service;

import java.io.IOException;
import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Duration;

/**
 * Supabase Storage adapter for claim documents and accident photos.
 *
 * When SUPABASE_URL & SUPABASE_SERVICE_KEY are set, objects are uploaded/fetched
 * directly via the Supabase Storage REST API. Otherwise files are safely stored
 * under the local fallback bucket directory so uploads/downloads work immediately.
 */
@Service
public class SupabaseStorageService {
    private final AppProperties props;
    private final HttpClient httpClient = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(10)).build();

    public SupabaseStorageService(AppProperties props) {
        this.props = props;
    }

    public boolean isLiveSupabase() {
        return props.getSupabase().isConfigured();
    }

    public String getModeLabel() {
        return isLiveSupabase() ? "SUPABASE_STORAGE_LIVE" : "LOCAL_BUCKET_FALLBACK";
    }

    public record StoredObject(String provider, String storagePath, String publicOrProxyUrl) {}

    public StoredObject upload(String claimId, String docId, String originalFileName, String contentType, byte[] bytes) {
        String safeName = sanitize(originalFileName);
        String objectPath = "claims/" + claimId + "/" + docId + "_" + safeName;

        if (isLiveSupabase()) {
            try {
                String baseUrl = props.getSupabase().getUrl().replaceAll("/+$", "");
                String bucket = props.getSupabase().getBucket();
                String key = props.getSupabase().getServiceKey();
                String encodedPath = encodePath(objectPath);
                String endpoint = baseUrl + "/storage/v1/object/" + bucket + "/" + encodedPath;

                HttpRequest req = HttpRequest.newBuilder(URI.create(endpoint))
                        .timeout(Duration.ofSeconds(20))
                        .header("Authorization", "Bearer " + key)
                        .header("apikey", key)
                        .header("x-upsert", "true")
                        .header("Content-Type", contentType == null || contentType.isBlank() ? "application/octet-stream" : contentType)
                        .POST(HttpRequest.BodyPublishers.ofByteArray(bytes))
                        .build();
                HttpResponse<String> resp = httpClient.send(req, HttpResponse.BodyHandlers.ofString());
                if (resp.statusCode() >= 200 && resp.statusCode() < 300) {
                    String proxyUrl = "/api/claims/" + claimId + "/documents/" + docId + "/download";
                    return new StoredObject("SUPABASE_STORAGE", objectPath, proxyUrl);
                }
                throw new RuntimeException("Supabase Storage HTTP " + resp.statusCode() + ": " + resp.body());
            } catch (Exception e) {
                throw new RuntimeException("Supabase upload failed: " + e.getMessage(), e);
            }
        }

        try {
            Path target = Path.of(props.getSupabase().getLocalStoragePath(), objectPath);
            Files.createDirectories(target.getParent());
            Files.write(target, bytes);
            String proxyUrl = "/api/claims/" + claimId + "/documents/" + docId + "/download";
            return new StoredObject("LOCAL_BUCKET_FALLBACK", objectPath, proxyUrl);
        } catch (IOException e) {
            throw new RuntimeException("Local bucket write failed: " + e.getMessage(), e);
        }
    }

    public byte[] download(String provider, String storagePath) {
        if ("SUPABASE_STORAGE".equals(provider) && isLiveSupabase()) {
            try {
                String baseUrl = props.getSupabase().getUrl().replaceAll("/+$", "");
                String bucket = props.getSupabase().getBucket();
                String key = props.getSupabase().getServiceKey();
                String endpoint = baseUrl + "/storage/v1/object/authenticated/" + bucket + "/" + encodePath(storagePath);

                HttpRequest req = HttpRequest.newBuilder(URI.create(endpoint))
                        .timeout(Duration.ofSeconds(20))
                        .header("Authorization", "Bearer " + key)
                        .header("apikey", key)
                        .GET()
                        .build();
                HttpResponse<byte[]> resp = httpClient.send(req, HttpResponse.BodyHandlers.ofByteArray());
                if (resp.statusCode() >= 200 && resp.statusCode() < 300) {
                    return resp.body();
                }
                throw new RuntimeException("Supabase download HTTP " + resp.statusCode());
            } catch (Exception e) {
                throw new RuntimeException("Supabase download failed: " + e.getMessage(), e);
            }
        }

        try {
            Path target = Path.of(props.getSupabase().getLocalStoragePath(), storagePath);
            if (!Files.exists(target)) {
                throw new RuntimeException("Stored document not found: " + storagePath);
            }
            return Files.readAllBytes(target);
        } catch (IOException e) {
            throw new RuntimeException("Local bucket read failed: " + e.getMessage(), e);
        }
    }

    private String sanitize(String filename) {
        if (filename == null || filename.isBlank()) return "document.bin";
        return filename.replaceAll("[^a-zA-Z0-9._-]", "_");
    }

    private String encodePath(String path) {
        String[] segments = path.split("/");
        StringBuilder sb = new StringBuilder();
        for (int i = 0; i < segments.length; i++) {
            if (i > 0) sb.append("/");
            sb.append(URLEncoder.encode(segments[i], StandardCharsets.UTF_8));
        }
        return sb.toString();
    }
}
