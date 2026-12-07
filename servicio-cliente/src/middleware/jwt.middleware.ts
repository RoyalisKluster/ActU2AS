import { createHmac, timingSafeEqual } from "node:crypto";
import type { FastifyReply, FastifyRequest } from "fastify";

export interface AuthUser {
  username: string;
  role: string;
  issuer: string;
  iat: number;
  exp: number;
}

declare module "fastify" {
  interface FastifyRequest {
    authUser?: AuthUser;
  }
}

const JWT_SECRET = process.env.JWT_SECRET ?? "";
const JWT_ISSUER = process.env.JWT_ISSUER ?? "actu2as-api-gateway";

function getJwtSecret(): string {
  if (JWT_SECRET.trim().length < 32) {
    throw new Error("JWT_SECRET debe estar configurado con al menos 32 caracteres.");
  }
  return JWT_SECRET;
}

function decodeBase64UrlJson(segment: string): Record<string, unknown> {
  const json = Buffer.from(segment, "base64url").toString("utf8");
  const parsed = JSON.parse(json);
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new Error("Estructura JSON del token inválida.");
  }
  return parsed as Record<string, unknown>;
}

export function verifyJwtToken(token: string): AuthUser {
  const parts = token.split(".");
  if (parts.length !== 3) {
    throw new Error("Formato de token JWT inválido.");
  }

  const [headerPart, payloadPart, signaturePart] = parts;
  const header = decodeBase64UrlJson(headerPart);
  if (header.alg !== "HS256" || header.typ !== "JWT") {
    throw new Error("Algoritmo o tipo de token JWT no permitido.");
  }

  const expectedSig = createHmac("sha256", getJwtSecret())
    .update(`${headerPart}.${payloadPart}`)
    .digest();
  const providedSig = Buffer.from(signaturePart, "base64url");

  if (expectedSig.length !== providedSig.length || !timingSafeEqual(expectedSig, providedSig)) {
    throw new Error("Firma del token JWT inválida.");
  }

  const payload = decodeBase64UrlJson(payloadPart);
  const username = typeof payload.sub === "string" ? payload.sub : "";
  const role = typeof payload.role === "string" ? payload.role : "";
  const issuer = typeof payload.iss === "string" ? payload.iss : "";
  const iat = typeof payload.iat === "number" ? payload.iat : NaN;
  const exp = typeof payload.exp === "number" ? payload.exp : NaN;

  if (!username || !role || !Number.isFinite(iat) || !Number.isFinite(exp)) {
    throw new Error("Claims obligatorios incompletos en el token JWT.");
  }
  if (issuer !== JWT_ISSUER) {
    throw new Error("Emisor (iss) del token JWT no válido.");
  }
  if (exp <= Math.floor(Date.now() / 1000)) {
    throw new Error("El token JWT ha expirado.");
  }

  return { username, role, issuer, iat, exp };
}

export async function verifyJwtHook(req: FastifyRequest, reply: FastifyReply) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return reply.code(401).send({
      status: 401,
      error: "No autorizado",
      mensaje: "Token JWT Bearer requerido por servicio-cliente.",
    });
  }

  try {
    req.authUser = verifyJwtToken(authHeader.slice(7).trim());
  } catch (error: unknown) {
    const mensaje = error instanceof Error ? error.message : "Token JWT inválido.";
    return reply.code(401).send({
      status: 401,
      error: "No autorizado",
      mensaje,
    });
  }
}

export function requireRoles(...allowedRoles: string[]) {
  return async (req: FastifyRequest, reply: FastifyReply) => {
    const role = req.authUser?.role;
    if (!role) {
      return reply.code(401).send({
        status: 401,
        error: "No autorizado",
        mensaje: "Usuario no autenticado en servicio-cliente.",
      });
    }
    if (!allowedRoles.includes(role)) {
      return reply.code(403).send({
        status: 403,
        error: "Acceso denegado",
        mensaje: `El rol ${role} no tiene permisos para esta operación en servicio-cliente.`,
      });
    }
  };
}
