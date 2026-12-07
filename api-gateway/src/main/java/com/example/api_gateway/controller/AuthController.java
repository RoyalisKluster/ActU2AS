package com.example.api_gateway.controller;

import com.example.api_gateway.security.AuthUserStore;
import com.example.api_gateway.security.JwtPayload;
import com.example.api_gateway.security.JwtService;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.Map;

@RestController
@RequestMapping("/api/auth")
public class AuthController {

    private final AuthUserStore userStore;
    private final JwtService jwtService;

    public AuthController(AuthUserStore userStore, JwtService jwtService) {
        this.userStore = userStore;
        this.jwtService = jwtService;
    }

    @PostMapping("/login")
    public ResponseEntity<Map<String, Object>> login(@RequestBody(required = false) Map<String, String> body) {
        String username = body != null ? body.get("username") : null;
        String password = body != null ? body.get("password") : null;

        if (username == null || username.isBlank() || password == null || password.isBlank()) {
            return ResponseEntity.status(HttpStatus.BAD_REQUEST).body(Map.of(
                "status", 400,
                "error", "Solicitud inválida",
                "mensaje", "Debe ingresar usuario y contraseña."
            ));
        }

        return userStore.authenticate(username, password)
            .map(account -> {
                String token = jwtService.generateToken(account.username(), account.role());
                return ResponseEntity.ok(Map.<String, Object>of(
                    "accessToken", token,
                    "tokenType", "Bearer",
                    "expiresIn", jwtService.getExpirationSeconds(),
                    "user", Map.of(
                        "username", account.username(),
                        "role", account.role()
                    )
                ));
            })
            .orElseGet(() -> ResponseEntity.status(HttpStatus.UNAUTHORIZED).body(Map.of(
                "status", 401,
                "error", "No autorizado",
                "mensaje", "Credenciales inválidas."
            )));
    }

    @GetMapping("/me")
    public ResponseEntity<Map<String, Object>> me(
        @RequestHeader(value = HttpHeaders.AUTHORIZATION, required = false) String authHeader
    ) {
        if (authHeader == null || !authHeader.startsWith("Bearer ")) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).body(Map.of(
                "status", 401,
                "error", "No autorizado",
                "mensaje", "Token Bearer requerido."
            ));
        }

        try {
            JwtPayload payload = jwtService.verifyToken(authHeader.substring(7).trim());
            return ResponseEntity.ok(Map.of(
                "username", payload.username(),
                "role", payload.role(),
                "issuer", payload.issuer(),
                "expiresAt", payload.expiresAt()
            ));
        } catch (IllegalArgumentException ex) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).body(Map.of(
                "status", 401,
                "error", "No autorizado",
                "mensaje", ex.getMessage()
            ));
        }
    }
}
