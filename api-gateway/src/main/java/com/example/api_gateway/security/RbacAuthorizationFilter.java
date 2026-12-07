package com.example.api_gateway.security;

import org.springframework.cloud.gateway.filter.GatewayFilterChain;
import org.springframework.cloud.gateway.filter.GlobalFilter;
import org.springframework.core.Ordered;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import org.springframework.web.server.ServerWebExchange;
import reactor.core.publisher.Mono;

@Component
public class RbacAuthorizationFilter implements GlobalFilter, Ordered {

    @Override
    public int getOrder() {
        // Se ejecuta inmediatamente despues de JwtAuthenticationFilter (-100)
        return -90;
    }

    @Override
    public Mono<Void> filter(ServerWebExchange exchange, GatewayFilterChain chain) {
        HttpMethod method = exchange.getRequest().getMethod();
        if (HttpMethod.OPTIONS.equals(method)) {
            return chain.filter(exchange);
        }

        String path = exchange.getRequest().getURI().getPath();
        if (!isProtectedResource(path)) {
            return chain.filter(exchange);
        }

        JwtPayload payload = exchange.getAttribute(JwtAuthenticationFilter.JWT_PAYLOAD_ATTR);
        if (payload == null) {
            return JwtAuthenticationFilter.writeJsonError(
                exchange,
                HttpStatus.UNAUTHORIZED,
                "No autorizado",
                "Sesión autenticada requerida."
            );
        }

        if (!isAuthorized(payload.role(), method, path)) {
            return JwtAuthenticationFilter.writeJsonError(
                exchange,
                HttpStatus.FORBIDDEN,
                "Acceso denegado",
                String.format(
                    "El rol %s no tiene permisos para ejecutar %s sobre %s.",
                    payload.role(),
                    method.name(),
                    path
                )
            );
        }

        return chain.filter(exchange);
    }

    private static boolean isProtectedResource(String path) {
        return path.startsWith("/api/clientes")
            || path.startsWith("/api/productos")
            || path.startsWith("/api/facturas");
    }

    private static boolean isAuthorized(String role, HttpMethod method, String path) {
        if (AuthUserStore.ROLE_ADMIN.equals(role)) {
            return true;
        }
        if (AuthUserStore.ROLE_USER.equals(role)) {
            if (HttpMethod.GET.equals(method)) {
                return true;
            }
            if (HttpMethod.POST.equals(method) && path.startsWith("/api/facturas")) {
                return true;
            }
            return false;
        }
        return false;
    }
}
