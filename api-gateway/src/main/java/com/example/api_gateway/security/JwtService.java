package com.example.api_gateway.security;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.MessageDigest;
import java.time.Instant;
import java.util.Base64;
import java.util.HashMap;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

@Service
public class JwtService {

    private static final String HMAC_ALGORITHM = "HmacSHA256";
    private static final Base64.Encoder BASE64_URL_ENCODER = Base64.getUrlEncoder().withoutPadding();
    private static final Base64.Decoder BASE64_URL_DECODER = Base64.getUrlDecoder();
    private static final Pattern JSON_PAIR_PATTERN =
        Pattern.compile("\"([^\"]+)\"\\s*:\\s*(?:\"((?:\\\\.|[^\"])*)\"|(-?\\d+))");

    private final byte[] secretBytes;
    private final String issuer;
    private final long expirationSeconds;

    public JwtService(
        @Value("${security.jwt.secret:}") String secret,
        @Value("${security.jwt.issuer:actu2as-api-gateway}") String issuer,
        @Value("${security.jwt.expiration-seconds:3600}") long expirationSeconds
    ) {
        if (secret == null || secret.trim().length() < 32) {
            throw new IllegalStateException(
                "JWT_SECRET debe estar definido y tener al menos 32 caracteres."
            );
        }
        this.secretBytes = secret.getBytes(StandardCharsets.UTF_8);
        this.issuer = issuer;
        this.expirationSeconds = expirationSeconds > 0 ? expirationSeconds : 3600L;
    }

    public long getExpirationSeconds() {
        return expirationSeconds;
    }

    public String generateToken(String username, String role) {
        long now = Instant.now().getEpochSecond();
        long exp = now + expirationSeconds;

        String headerJson = "{\"alg\":\"HS256\",\"typ\":\"JWT\"}";
        String payloadJson = String.format(
            "{\"sub\":\"%s\",\"role\":\"%s\",\"iss\":\"%s\",\"iat\":%d,\"exp\":%d}",
            escapeJson(username),
            escapeJson(role),
            escapeJson(issuer),
            now,
            exp
        );

        String headerPart = BASE64_URL_ENCODER.encodeToString(headerJson.getBytes(StandardCharsets.UTF_8));
        String payloadPart = BASE64_URL_ENCODER.encodeToString(payloadJson.getBytes(StandardCharsets.UTF_8));
        String signingInput = headerPart + "." + payloadPart;
        String signaturePart = BASE64_URL_ENCODER.encodeToString(sign(signingInput));

        return signingInput + "." + signaturePart;
    }

    public JwtPayload verifyToken(String token) {
        if (token == null || token.isBlank()) {
            throw new IllegalArgumentException("Token JWT ausente.");
        }

        String[] parts = token.split("\\.");
        if (parts.length != 3) {
            throw new IllegalArgumentException("Formato de token JWT inválido.");
        }

        String headerJson;
        String payloadJson;
        byte[] providedSignature;
        try {
            headerJson = new String(BASE64_URL_DECODER.decode(parts[0]), StandardCharsets.UTF_8);
            payloadJson = new String(BASE64_URL_DECODER.decode(parts[1]), StandardCharsets.UTF_8);
            providedSignature = BASE64_URL_DECODER.decode(parts[2]);
        } catch (IllegalArgumentException ex) {
            throw new IllegalArgumentException("Codificación Base64URL del token inválida.");
        }

        Map<String, String> header = parseFlatJson(headerJson);
        if (!"HS256".equals(header.get("alg")) || !"JWT".equals(header.get("typ"))) {
            throw new IllegalArgumentException("Algoritmo o tipo de token JWT no permitido.");
        }

        byte[] expectedSignature = sign(parts[0] + "." + parts[1]);
        if (!MessageDigest.isEqual(expectedSignature, providedSignature)) {
            throw new IllegalArgumentException("Firma del token JWT inválida.");
        }

        Map<String, String> claims = parseFlatJson(payloadJson);
        String sub = claims.get("sub");
        String role = claims.get("role");
        String iss = claims.get("iss");
        long iat = parseLongClaim(claims.get("iat"), "iat");
        long exp = parseLongClaim(claims.get("exp"), "exp");

        if (sub == null || sub.isBlank() || role == null || role.isBlank()) {
            throw new IllegalArgumentException("Claims obligatorios incompletos en el token JWT.");
        }
        if (!issuer.equals(iss)) {
            throw new IllegalArgumentException("Emisor (iss) del token JWT no válido.");
        }
        long now = Instant.now().getEpochSecond();
        if (exp <= now) {
            throw new IllegalArgumentException("El token JWT ha expirado.");
        }

        return new JwtPayload(sub, role, iss, iat, exp);
    }

    private byte[] sign(String data) {
        try {
            Mac mac = Mac.getInstance(HMAC_ALGORITHM);
            mac.init(new SecretKeySpec(secretBytes, HMAC_ALGORITHM));
            return mac.doFinal(data.getBytes(StandardCharsets.UTF_8));
        } catch (GeneralSecurityException ex) {
            throw new IllegalStateException("Error criptográfico al firmar/verificar JWT.", ex);
        }
    }

    private static long parseLongClaim(String raw, String name) {
        if (raw == null) {
            throw new IllegalArgumentException("Claim numérico faltante: " + name);
        }
        try {
            return Long.parseLong(raw);
        } catch (NumberFormatException ex) {
            throw new IllegalArgumentException("Claim numérico inválido: " + name);
        }
    }

    private static Map<String, String> parseFlatJson(String json) {
        Map<String, String> result = new HashMap<>();
        Matcher matcher = JSON_PAIR_PATTERN.matcher(json);
        while (matcher.find()) {
            String key = matcher.group(1);
            String value = matcher.group(2) != null ? unescapeJson(matcher.group(2)) : matcher.group(3);
            result.put(key, value);
        }
        return result;
    }

    private static String escapeJson(String input) {
        return input
            .replace("\\", "\\\\")
            .replace("\"", "\\\"");
    }

    private static String unescapeJson(String input) {
        return input
            .replace("\\\"", "\"")
            .replace("\\\\", "\\");
    }
}
