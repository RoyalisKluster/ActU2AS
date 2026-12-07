package com.example.api_gateway.security;

import org.springframework.cloud.gateway.filter.GatewayFilterChain;
import org.springframework.cloud.gateway.filter.GlobalFilter;
import org.springframework.core.Ordered;
import org.springframework.core.io.buffer.DataBuffer;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;
import org.springframework.web.server.ServerWebExchange;
import reactor.core.publisher.Mono;

import java.nio.charset.StandardCharsets;

@Component
public class JwtAuthenticationFilter implements GlobalFilter, Ordered {

    public static final String JWT_PAYLOAD_ATTR = "jwtPayload";

    private final JwtService jwtService;

    public JwtAuthenticationFilter(JwtService jwtService) {
        this.jwtService = jwtService;
    }

    @Override
    public int getOrder() {
        return -100;
    }

    @Override
    public Mono<Void> filter(ServerWebExchange exchange, GatewayFilterChain chain) {
        if (HttpMethod.OPTIONS.equals(exchange.getRequest().getMethod())) {
            return chain.filter(exchange);
        }

        String path = exchange.getRequest().getURI().getPath();
        if (!requiresAuthentication(path)) {
            return chain.filter(exchange);
        }

        String authHeader = exchange.getRequest().getHeaders().getFirst(HttpHeaders.AUTHORIZATION);
        if (authHeader == null || !authHeader.startsWith("Bearer ")) {
            return writeJsonError(
                exchange,
                HttpStatus.UNAUTHORIZED,
                "No autorizado",
                "Debe proporcionar un token JWT válido en el encabezado Authorization: Bearer <token>."
            );
        }

        String token = authHeader.substring(7).trim();
        try {
            JwtPayload payload = jwtService.verifyToken(token);
            exchange.getAttributes().put(JWT_PAYLOAD_ATTR, payload);
            // El encabezado Authorization se conserva intacto para que cada microservicio
            // valide también el JWT de forma independiente (defensa en profundidad).
            return chain.filter(exchange);
        } catch (IllegalArgumentException ex) {
            return writeJsonError(
                exchange,
                HttpStatus.UNAUTHORIZED,
                "No autorizado",
                ex.getMessage()
            );
        }
    }

    private static boolean requiresAuthentication(String path) {
        return path.startsWith("/api/clientes")
            || path.startsWith("/api/productos")
            || path.startsWith("/api/facturas");
    }

    static Mono<Void> writeJsonError(
        ServerWebExchange exchange,
        HttpStatus status,
        String error,
        String message
    ) {
        exchange.getResponse().setStatusCode(status);
        exchange.getResponse().getHeaders().setContentType(MediaType.APPLICATION_JSON);
        String body = String.format(
            "{\"status\":%d,\"error\":\"%s\",\"mensaje\":\"%s\"}",
            status.value(),
            escape(error),
            escape(message)
        );
        DataBuffer buffer = exchange.getResponse()
            .bufferFactory()
            .wrap(body.getBytes(StandardCharsets.UTF_8));
        return exchange.getResponse().writeWith(Mono.just(buffer));
    }

    private static String escape(String text) {
        return text == null ? "" : text.replace("\\", "\\\\").replace("\"", "\\\"");
    }
}
