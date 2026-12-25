package com.insureai.security;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.insureai.config.AppProperties;
import org.springframework.stereotype.Service;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.Map;
import java.util.Optional;

/**
 * Firebase Authentication REST API client (Identity Toolkit).
 * Activated automatically when FIREBASE_WEB_API_KEY is configured.
 */
@Service
public class FirebaseAuthService {
    private final AppProperties props;
    private final ObjectMapper mapper = new ObjectMapper();
    private final HttpClient httpClient = HttpClient.newBuilder()
            .version(HttpClient.Version.HTTP_1_1)
            .connectTimeout(Duration.ofSeconds(8))
            .build();

    public FirebaseAuthService(AppProperties props) {
        this.props = props;
    }

    public boolean isConfigured() {
        return props.getFirebase().isAuthConfigured();
    }

    public String getModeLabel() {
        return isConfigured() ? "FIREBASE_AUTH_LIVE" : "LOCAL_JWT_FALLBACK";
    }

    public Optional<Map<String, Object>> signUp(String email, String password) {
        if (!isConfigured()) return Optional.empty();
        return post("accounts:signUp", Map.of(
                "email", email,
                "password", password,
                "returnSecureToken", true
        ));
    }

    public Optional<Map<String, Object>> signIn(String email, String password) {
        if (!isConfigured()) return Optional.empty();
        return post("accounts:signInWithPassword", Map.of(
                "email", email,
                "password", password,
                "returnSecureToken", true
        ));
    }

    public Optional<Map<String, Object>> lookupIdToken(String idToken) {
        if (!isConfigured()) return Optional.empty();
        return post("accounts:lookup", Map.of("idToken", idToken));
    }

    public boolean sendPasswordReset(String email) {
        if (!isConfigured()) return false;
        return post("accounts:sendOobCode", Map.of(
                "requestType", "PASSWORD_RESET",
                "email", email
        )).isPresent();
    }

    private Optional<Map<String, Object>> post(String action, Map<String, Object> body) {
        try {
            String key = props.getFirebase().getWebApiKey();
            String url = "https://identitytoolkit.googleapis.com/v1/" + action + "?key=" + key;
            HttpRequest req = HttpRequest.newBuilder(URI.create(url))
                    .timeout(Duration.ofSeconds(10))
                    .header("Content-Type", "application/json")
                    .POST(HttpRequest.BodyPublishers.ofString(mapper.writeValueAsString(body)))
                    .build();
            HttpResponse<String> resp = httpClient.send(req, HttpResponse.BodyHandlers.ofString());
            if (resp.statusCode() >= 200 && resp.statusCode() < 300) {
                return Optional.of(mapper.readValue(resp.body(), new TypeReference<>() {}));
            }
            return Optional.empty();
        } catch (Exception e) {
            return Optional.empty();
        }
    }
}
