package com.example.api_gateway.security;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.Ordered;
import org.springframework.core.io.buffer.DataBuffer;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;
import org.springframework.web.server.ServerWebExchange;
import org.springframework.web.server.WebFilter;
import org.springframework.web.server.WebFilterChain;
import reactor.core.publisher.Mono;

import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.util.ArrayDeque;
import java.util.Deque;
import java.util.concurrent.ConcurrentHashMap;

@Component
public class RateLimitingWebFilter implements WebFilter, Ordered {

    private static final long WINDOW_MILLIS = 60_000L;
    private static final int MAX_TRACKED_KEYS = 5_000;

    private final int loginLimitPerMin;
    private final int apiLimitPerMin;
    private final ConcurrentHashMap<String, Deque<Long>> requestLogs = new ConcurrentHashMap<>();

    public RateLimitingWebFilter(
        @Value("${security.rate-limit.login-per-min:5}") int loginLimitPerMin,
        @Value("${security.rate-limit.api-per-min:60}") int apiLimitPerMin
    ) {
        this.loginLimitPerMin = Math.max(1, loginLimitPerMin);
        this.apiLimitPerMin = Math.max(1, apiLimitPerMin);
    }

    @Override
    public int getOrder() {
        return Ordered.HIGHEST_PRECEDENCE;
    }

    @Override
    public Mono<Void> filter(ServerWebExchange exchange, WebFilterChain chain) {
        if (HttpMethod.OPTIONS.equals(exchange.getRequest().getMethod())) {
            return chain.filter(exchange);
        }

        String path = exchange.getRequest().getURI().getPath();
        if (!path.startsWith("/api/")) {
            return chain.filter(exchange);
        }

        boolean isLogin = path.equals("/api/auth/login")
            && HttpMethod.POST.equals(exchange.getRequest().getMethod());
        int limit = isLogin ? loginLimitPerMin : apiLimitPerMin;
        String bucket = isLogin ? "login" : "api";
        String clientIp = extractClientIp(exchange);
        String key = bucket + ":" + clientIp;

        long now = System.currentTimeMillis();
        if (requestLogs.size() > MAX_TRACKED_KEYS) {
            pruneExpiredEntries(now);
        }

        Deque<Long> timestamps = requestLogs.computeIfAbsent(key, k -> new ArrayDeque<>());
        int remaining;
        long retryAfterSeconds = 0;
        boolean allowed;

        synchronized (timestamps) {
            while (!timestamps.isEmpty() && (now - timestamps.peekFirst()) >= WINDOW_MILLIS) {
                timestamps.pollFirst();
            }
            if (timestamps.size() >= limit) {
                allowed = false;
                remaining = 0;
                long oldest = timestamps.peekFirst() != null ? timestamps.peekFirst() : now;
                retryAfterSeconds = Math.max(1L, (WINDOW_MILLIS - (now - oldest) + 999L) / 1000L);
            } else {
                timestamps.addLast(now);
                allowed = true;
                remaining = Math.max(0, limit - timestamps.size());
            }
        }

        exchange.getResponse().getHeaders().set("X-RateLimit-Limit", String.valueOf(limit));
        exchange.getResponse().getHeaders().set("X-RateLimit-Remaining", String.valueOf(remaining));
        exchange.getResponse().getHeaders().set("X-RateLimit-Window", "60s");

        if (!allowed) {
            exchange.getResponse().setStatusCode(HttpStatus.TOO_MANY_REQUESTS);
            exchange.getResponse().getHeaders().setContentType(MediaType.APPLICATION_JSON);
            exchange.getResponse().getHeaders().set("Retry-After", String.valueOf(retryAfterSeconds));

            String body = String.format(
                "{\"status\":429,\"error\":\"Demasiadas solicitudes\",\"mensaje\":\"Límite de %d solicitudes por minuto excedido. Intenta nuevamente en %d segundos.\",\"retryAfterSeconds\":%d}",
                limit,
                retryAfterSeconds,
                retryAfterSeconds
            );
            DataBuffer buffer = exchange.getResponse()
                .bufferFactory()
                .wrap(body.getBytes(StandardCharsets.UTF_8));
            return exchange.getResponse().writeWith(Mono.just(buffer));
        }

        return chain.filter(exchange);
    }

    private String extractClientIp(ServerWebExchange exchange) {
        String forwardedFor = exchange.getRequest().getHeaders().getFirst("X-Forwarded-For");
        if (forwardedFor != null && !forwardedFor.isBlank()) {
            return forwardedFor.split(",")[0].trim();
        }
        String realIp = exchange.getRequest().getHeaders().getFirst("X-Real-IP");
        if (realIp != null && !realIp.isBlank()) {
            return realIp.trim();
        }
        InetSocketAddress remote = exchange.getRequest().getRemoteAddress();
        if (remote != null && remote.getAddress() != null) {
            return remote.getAddress().getHostAddress();
        }
        return "unknown";
    }

    private void pruneExpiredEntries(long now) {
        requestLogs.entrySet().removeIf(entry -> {
            Deque<Long> deque = entry.getValue();
            synchronized (deque) {
                while (!deque.isEmpty() && (now - deque.peekFirst()) >= WINDOW_MILLIS) {
                    deque.pollFirst();
                }
                return deque.isEmpty();
            }
        });
    }
}
