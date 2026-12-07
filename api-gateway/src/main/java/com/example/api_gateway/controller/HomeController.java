package com.example.api_gateway.controller;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;
import java.util.Map;

@RestController
public class HomeController {

    @GetMapping("/")
    public Map<String, Object> inicio() {
        return Map.of(
            "mensaje", "API Gateway ejecutándose con éxito",
            "seguridad", "Autenticación JWT (HS256) y RBAC habilitados",
            "rutas", Map.of(
                "login", "POST /api/auth/login",
                "perfil", "GET /api/auth/me",
                "clientes", "/api/clientes",
                "productos", "/api/productos",
                "facturas", "/api/facturas"
            )
        );
    }
}
