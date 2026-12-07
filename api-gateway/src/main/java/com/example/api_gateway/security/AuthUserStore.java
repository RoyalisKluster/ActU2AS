package com.example.api_gateway.security;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import java.util.Map;
import java.util.Optional;
import java.util.concurrent.ConcurrentHashMap;

@Service
public class AuthUserStore {

    public static final String ROLE_ADMIN = "ADMINISTRADOR";
    public static final String ROLE_USER = "USUARIO";

    public record UserAccount(String username, String passwordHash, String role) {}

    private final Map<String, UserAccount> users = new ConcurrentHashMap<>();
    private final PasswordHashService passwordHashService;

    public AuthUserStore(
        PasswordHashService passwordHashService,
        @Value("${security.auth.admin-user:admin}") String adminUser,
        @Value("${security.auth.admin-password:}") String adminPassword,
        @Value("${security.auth.user-user:usuario}") String standardUser,
        @Value("${security.auth.user-password:}") String standardPassword
    ) {
        this.passwordHashService = passwordHashService;
        if (adminPassword == null || adminPassword.isBlank() || standardPassword == null || standardPassword.isBlank()) {
            throw new IllegalStateException(
                "Las contraseñas de usuarios iniciales (AUTH_ADMIN_PASSWORD, AUTH_USER_PASSWORD) deben estar definidas en variables de entorno."
            );
        }
        register(adminUser, adminPassword, ROLE_ADMIN);
        register(standardUser, standardPassword, ROLE_USER);
    }

    private void register(String username, String rawPassword, String role) {
        String normalized = username.trim().toLowerCase();
        String hash = passwordHashService.hash(rawPassword);
        users.put(normalized, new UserAccount(normalized, hash, role));
    }

    public Optional<UserAccount> authenticate(String username, String rawPassword) {
        if (username == null || rawPassword == null) {
            return Optional.empty();
        }
        UserAccount account = users.get(username.trim().toLowerCase());
        if (account == null) {
            return Optional.empty();
        }
        return passwordHashService.verify(rawPassword, account.passwordHash())
            ? Optional.of(account)
            : Optional.empty();
    }
}
