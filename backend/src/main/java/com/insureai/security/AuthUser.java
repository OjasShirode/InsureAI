package com.insureai.security;

import java.security.Principal;

public class AuthUser implements Principal {
    private final String id;
    private final String email;
    private final String name;
    private final String role;
    private final String provider;

    public AuthUser(String id, String email, String name, String role, String provider) {
        this.id = id;
        this.email = email;
        this.name = name;
        this.role = role;
        this.provider = provider;
    }

    public String getId() { return id; }
    public String getEmail() { return email; }
    @Override
    public String getName() { return name; }
    public String getRole() { return role; }
    public String getProvider() { return provider; }
}
