package com.example.api_gateway.security;

public record JwtPayload(
    String username,
    String role,
    String issuer,
    long issuedAt,
    long expiresAt
) {}
