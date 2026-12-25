package com.insureai.service;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.insureai.config.AppProperties;
import com.insureai.model.Models.ClaimRecord;
import org.springframework.stereotype.Service;

import java.io.ByteArrayOutputStream;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.*;

@Service
public class AiClientService {
    private final AppProperties props;
    private final ObjectMapper mapper = new ObjectMapper();
    private final HttpClient httpClient = HttpClient.newBuilder()
            .version(HttpClient.Version.HTTP_1_1)
            .connectTimeout(Duration.ofSeconds(5))
            .build();

    public AiClientService(AppProperties props) {
        this.props = props;
    }

    public Map<String, Object> checkHealth() {
        try {
            HttpRequest req = HttpRequest.newBuilder(URI.create(baseUrl() + "/health"))
                    .timeout(Duration.ofSeconds(3)).GET().build();
            HttpResponse<String> resp = httpClient.send(req, HttpResponse.BodyHandlers.ofString());
            if (resp.statusCode() == 200) {
                Map<String, Object> body = mapper.readValue(resp.body(), new TypeReference<>() {});
                body.put("connected", true);
                return body;
            }
        } catch (Exception ignored) {}
        return Map.of("connected", false, "status", "OFFLINE_FALLBACK");
    }

    public Map<String, Object> analyzeDocument(String fileName, String contentType, byte[] bytes, Map<String, Object> claimContext) {
        try {
            String boundary = "----InsureAIBoundary" + UUID.randomUUID().toString().replace("-", "");
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            String ctxJson = mapper.writeValueAsString(claimContext == null ? Map.of() : claimContext);

            // claimContextJson field
            out.write(("--" + boundary + "\r\n").getBytes(StandardCharsets.UTF_8));
            out.write("Content-Disposition: form-data; name=\"claimContextJson\"\r\n\r\n".getBytes(StandardCharsets.UTF_8));
            out.write((ctxJson + "\r\n").getBytes(StandardCharsets.UTF_8));

            // file field
            out.write(("--" + boundary + "\r\n").getBytes(StandardCharsets.UTF_8));
            out.write(("Content-Disposition: form-data; name=\"file\"; filename=\"" + fileName.replace("\"", "_") + "\"\r\n").getBytes(StandardCharsets.UTF_8));
            String safeCt = (contentType == null || contentType.isBlank()) ? "application/octet-stream" : contentType;
            out.write(("Content-Type: " + safeCt + "\r\n\r\n").getBytes(StandardCharsets.UTF_8));
            out.write(bytes);
            out.write(("\r\n--" + boundary + "--\r\n").getBytes(StandardCharsets.UTF_8));

            HttpRequest req = HttpRequest.newBuilder(URI.create(baseUrl() + "/ai/document/analyze"))
                    .timeout(Duration.ofSeconds(15))
                    .header("Content-Type", "multipart/form-data; boundary=" + boundary)
                    .POST(HttpRequest.BodyPublishers.ofByteArray(out.toByteArray()))
                    .build();
            HttpResponse<String> resp = httpClient.send(req, HttpResponse.BodyHandlers.ofString());
            if (resp.statusCode() >= 200 && resp.statusCode() < 300) {
                return mapper.readValue(resp.body(), new TypeReference<>() {});
            }
        } catch (Exception ignored) {}

        return fallbackDocAnalysis(fileName);
    }

    public Map<String, Object> askPolicyAssistant(String question, String policyType, Map<String, Object> policyContext) {
        try {
            Map<String, Object> payload = new LinkedHashMap<>();
            payload.put("question", question);
            payload.put("policyType", policyType == null ? "ALL" : policyType);
            if (policyContext != null) payload.put("policyContext", policyContext);

            HttpRequest req = HttpRequest.newBuilder(URI.create(baseUrl() + "/ai/policy/ask"))
                    .timeout(Duration.ofSeconds(20))
                    .header("Content-Type", "application/json")
                    .POST(HttpRequest.BodyPublishers.ofString(mapper.writeValueAsString(payload)))
                    .build();
            HttpResponse<String> resp = httpClient.send(req, HttpResponse.BodyHandlers.ofString());
            if (resp.statusCode() >= 200 && resp.statusCode() < 300) {
                return mapper.readValue(resp.body(), new TypeReference<>() {});
            }
        } catch (Exception ignored) {}

        return Map.of(
                "answer", "The Python AI policy assistant service is currently offline. Please start `ai-service` on port 8001 to query indexed policy clauses with RAG citations.",
                "grounded", false,
                "mode", "offline-fallback",
                "confidence", 0.0,
                "references", List.of()
        );
    }

    public Map<String, Object> indexPolicySection(Map<String, Object> section) {
        try {
            HttpRequest req = HttpRequest.newBuilder(URI.create(baseUrl() + "/ai/policy/index"))
                    .timeout(Duration.ofSeconds(10))
                    .header("Content-Type", "application/json")
                    .POST(HttpRequest.BodyPublishers.ofString(mapper.writeValueAsString(section)))
                    .build();
            HttpResponse<String> resp = httpClient.send(req, HttpResponse.BodyHandlers.ofString());
            if (resp.statusCode() >= 200 && resp.statusCode() < 300) {
                return mapper.readValue(resp.body(), new TypeReference<>() {});
            }
        } catch (Exception ignored) {}
        return Map.of("status", "OFFLINE_FALLBACK", "indexedSections", 0);
    }

    public Map<String, Object> scoreRisk(ClaimRecord claim, double coverageLimit, List<ClaimRecord> existingClaims, Map<String, Object> ocrFindings) {
        try {
            Map<String, Object> claimMap = new LinkedHashMap<>();
            claimMap.put("claimId", claim.claimId);
            claimMap.put("policyNumber", claim.policyNumber);
            claimMap.put("customerId", claim.customerId);
            claimMap.put("claimType", claim.claimType);
            claimMap.put("claimAmount", claim.claimAmount);
            claimMap.put("incidentDate", claim.incidentDate);
            claimMap.put("incidentLocation", claim.incidentLocation);
            claimMap.put("description", claim.description);
            claimMap.put("coverageLimit", coverageLimit);

            List<Map<String, Object>> peers = new ArrayList<>();
            for (ClaimRecord p : existingClaims) {
                if (p.claimId != null && p.claimId.equals(claim.claimId)) continue;
                Map<String, Object> pm = new HashMap<>();
                pm.put("claimId", p.claimId);
                pm.put("policyNumber", p.policyNumber);
                pm.put("customerId", p.customerId);
                pm.put("claimType", p.claimType);
                pm.put("claimAmount", p.claimAmount);
                pm.put("incidentDate", p.incidentDate);
                pm.put("incidentLocation", p.incidentLocation);
                pm.put("description", p.description);
                peers.add(pm);
            }

            Map<String, Object> body = new LinkedHashMap<>();
            body.put("claim", claimMap);
            body.put("existingClaims", peers);
            body.put("ocrFindings", ocrFindings == null ? Map.of() : ocrFindings);

            HttpRequest req = HttpRequest.newBuilder(URI.create(baseUrl() + "/ai/risk/score"))
                    .timeout(Duration.ofSeconds(12))
                    .header("Content-Type", "application/json")
                    .POST(HttpRequest.BodyPublishers.ofString(mapper.writeValueAsString(body)))
                    .build();
            HttpResponse<String> resp = httpClient.send(req, HttpResponse.BodyHandlers.ofString());
            if (resp.statusCode() >= 200 && resp.statusCode() < 300) {
                return mapper.readValue(resp.body(), new TypeReference<>() {});
            }
        } catch (Exception ignored) {}

        return Map.of(
                "claimId", claim.claimId,
                "riskScore", 25,
                "riskLevel", "LOW",
                "checks", List.of(),
                "reasons", List.of("Python AI service unreachable; baseline rule check applied. Human review recommended."),
                "recommendedAction", "Standard employee review queue.",
                "disclaimer", "Illustrative score only. The risk score is a decision-support signal, not proof of fraud."
        );
    }

    private Map<String, Object> fallbackDocAnalysis(String fileName) {
        return Map.of(
                "filename", fileName,
                "extractionEngine", "offline-fallback",
                "warnings", List.of("Python AI OCR service is currently offline; document stored safely for manual employee review."),
                "extractedTextPreview", "",
                "extractedFields", Map.of("documentType", "SUPPORTING_DOCUMENT", "policyNumbers", List.of(), "dates", List.of(), "allAmounts", List.of()),
                "comparison", Map.of(
                        "verificationStatus", "NEEDS_MANUAL_REVIEW",
                        "inconsistencies", List.of(),
                        "missingFields", List.of("AI OCR unavailable — manual verification required"),
                        "requiresEmployeeReview", true,
                        "aiDecisionNote", "AI never automatically rejects a claim."
                )
        );
    }

    private String baseUrl() {
        return props.getAi().getServiceUrl().replaceAll("/+$", "");
    }
}
