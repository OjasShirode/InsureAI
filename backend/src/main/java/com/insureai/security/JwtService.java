package com.insureai.security;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.insureai.config.AppProperties;
import org.springframework.stereotype.Service;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.Base64;
import java.util.HashMap;
import java.util.Map;

@Service
public class JwtService {
    private final AppProperties props;
    private final ObjectMapper mapper = new ObjectMapper();
    private static final Base64.Encoder B64_ENC = Base64.getUrlEncoder().withoutPadding();
    private static final Base64.Decoder B64_DEC = Base64.getUrlDecoder();

    public JwtService(AppProperties props) {
        this.props = props;
    }

    public String generateToken(String userId, String email, String name, String role, String provider) {
        try {
            long now = System.currentTimeMillis();
            long exp = now + props.getJwt().getExpirationMs();

            Map<String, Object> header = Map.of("alg", "HS256", "typ", "JWT");
            Map<String, Object> payload = new HashMap<>();
            payload.put("sub", userId);
            payload.put("email", email);
            payload.put("name", name);
            payload.put("role", role);
            payload.put("provider", provider);
            payload.put("iat", now / 1000);
            payload.put("exp", exp / 1000);

            String h = B64_ENC.encodeToString(mapper.writeValueAsBytes(header));
            String p = B64_ENC.encodeToString(mapper.writeValueAsBytes(payload));
            String sig = sign(h + "." + p);
            return h + "." + p + "." + sig;
        } catch (Exception e) {
            throw new IllegalStateException("Failed to generate JWT", e);
        }
    }

    public AuthUser parseAndVerify(String token) {
        try {
            if (token == null || token.isBlank()) return null;
            String[] parts = token.split("\\.");
            if (parts.length != 3) return null;

            String expectedSig = sign(parts[0] + "." + parts[1]);
            if (!MessageDigest.isEqual(
                    expectedSig.getBytes(StandardCharsets.UTF_8),
                    parts[2].getBytes(StandardCharsets.UTF_8))) {
                return null;
            }

            byte[] payloadBytes = B64_DEC.decode(parts[1]);
            Map<String, Object> claims = mapper.readValue(payloadBytes, new TypeReference<>() {});
            Object expObj = claims.get("exp");
            if (expObj instanceof Number n) {
                if (n.longValue() < System.currentTimeMillis() / 1000) {
                    return null;
                }
            }
            return new AuthUser(
                    String.valueOf(claims.get("sub")),
                    String.valueOf(claims.get("email")),
                    String.valueOf(claims.get("name")),
                    String.valueOf(claims.get("role")),
                    String.valueOf(claims.getOrDefault("provider", "local-jwt"))
            );
        } catch (Exception e) {
            return null;
        }
    }

    private String sign(String data) throws Exception {
        Mac mac = Mac.getInstance("HmacSHA256");
        byte[] keyBytes = props.getJwt().getSecret().getBytes(StandardCharsets.UTF_8);
        mac.init(new SecretKeySpec(keyBytes, "HmacSHA256"));
        return B64_ENC.encodeToString(mac.doFinal(data.getBytes(StandardCharsets.UTF_8)));
    }
}
