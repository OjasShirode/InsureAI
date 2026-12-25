package com.insureai.config;

import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.stereotype.Component;

@Component
@ConfigurationProperties(prefix = "insureai")
public class AppProperties {
    private Jwt jwt = new Jwt();
    private Cors cors = new Cors();
    private Firebase firebase = new Firebase();
    private Supabase supabase = new Supabase();
    private Ai ai = new Ai();

    public Jwt getJwt() { return jwt; }
    public void setJwt(Jwt jwt) { this.jwt = jwt; }
    public Cors getCors() { return cors; }
    public void setCors(Cors cors) { this.cors = cors; }
    public Firebase getFirebase() { return firebase; }
    public void setFirebase(Firebase firebase) { this.firebase = firebase; }
    public Supabase getSupabase() { return supabase; }
    public void setSupabase(Supabase supabase) { this.supabase = supabase; }
    public Ai getAi() { return ai; }
    public void setAi(Ai ai) { this.ai = ai; }

    public static class Jwt {
        private String secret;
        private long expirationMs = 86400000L;
        public String getSecret() { return secret; }
        public void setSecret(String secret) { this.secret = secret; }
        public long getExpirationMs() { return expirationMs; }
        public void setExpirationMs(long expirationMs) { this.expirationMs = expirationMs; }
    }

    public static class Cors {
        private String allowedOrigins = "http://localhost:4200";
        public String getAllowedOrigins() { return allowedOrigins; }
        public void setAllowedOrigins(String allowedOrigins) { this.allowedOrigins = allowedOrigins; }
    }

    public static class Firebase {
        private String webApiKey = "";
        private String databaseUrl = "";
        private String authToken = "";
        private String localStorePath = "./data/insureai-rtdb.json";
        public String getWebApiKey() { return webApiKey; }
        public void setWebApiKey(String webApiKey) { this.webApiKey = webApiKey; }
        public String getDatabaseUrl() { return databaseUrl; }
        public void setDatabaseUrl(String databaseUrl) { this.databaseUrl = databaseUrl; }
        public String getAuthToken() { return authToken; }
        public void setAuthToken(String authToken) { this.authToken = authToken; }
        public String getLocalStorePath() { return localStorePath; }
        public void setLocalStorePath(String localStorePath) { this.localStorePath = localStorePath; }
        public boolean isAuthConfigured() { return webApiKey != null && !webApiKey.isBlank(); }
        public boolean isRtdbConfigured() { return databaseUrl != null && !databaseUrl.isBlank(); }
    }

    public static class Supabase {
        private String url = "";
        private String serviceKey = "";
        private String bucket = "insureai-documents";
        private String localStoragePath = "./data/supabase-bucket";
        public String getUrl() { return url; }
        public void setUrl(String url) { this.url = url; }
        public String getServiceKey() { return serviceKey; }
        public void setServiceKey(String serviceKey) { this.serviceKey = serviceKey; }
        public String getBucket() { return bucket; }
        public void setBucket(String bucket) { this.bucket = bucket; }
        public String getLocalStoragePath() { return localStoragePath; }
        public void setLocalStoragePath(String localStoragePath) { this.localStoragePath = localStoragePath; }
        public boolean isConfigured() {
            return url != null && !url.isBlank() && serviceKey != null && !serviceKey.isBlank();
        }
    }

    public static class Ai {
        private String serviceUrl = "http://127.0.0.1:8001";
        public String getServiceUrl() { return serviceUrl; }
        public void setServiceUrl(String serviceUrl) { this.serviceUrl = serviceUrl; }
    }
}
