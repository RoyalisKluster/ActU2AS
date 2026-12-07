import { createHmac, timingSafeEqual } from 'node:crypto';
import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';

export interface AuthUser {
  username: string;
  role: string;
  issuer: string;
  iat: number;
  exp: number;
}

export interface AuthenticatedRequest {
  headers: Record<string, string | string[] | undefined>;
  authUser?: AuthUser;
  authHeader?: string;
}

function decodeBase64UrlJson(segment: string): Record<string, unknown> {
  const raw = Buffer.from(segment, 'base64url').toString('utf8');
  const parsed = JSON.parse(raw);
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('Estructura JSON del token inválida.');
  }
  return parsed as Record<string, unknown>;
}

export function verifyJwtToken(token: string): AuthUser {
  const secret = (process.env['JWT_SECRET'] ?? '').trim();
  const expectedIssuer = process.env['JWT_ISSUER'] ?? 'actu2as-api-gateway';
  if (secret.length < 32) {
    throw new Error('JWT_SECRET debe estar configurado con al menos 32 caracteres.');
  }

  const parts = token.split('.');
  if (parts.length !== 3) {
    throw new Error('Formato de token JWT inválido.');
  }

  const [headerPart, payloadPart, signaturePart] = parts;
  const header = decodeBase64UrlJson(headerPart);
  if (header['alg'] !== 'HS256' || header['typ'] !== 'JWT') {
    throw new Error('Algoritmo o tipo de token JWT no permitido.');
  }

  const expectedSig = createHmac('sha256', secret)
    .update(`${headerPart}.${payloadPart}`)
    .digest();
  const providedSig = Buffer.from(signaturePart, 'base64url');

  if (
    expectedSig.length !== providedSig.length ||
    !timingSafeEqual(expectedSig, providedSig)
  ) {
    throw new Error('Firma del token JWT inválida.');
  }

  const payload = decodeBase64UrlJson(payloadPart);
  const username = typeof payload['sub'] === 'string' ? payload['sub'] : '';
  const role = typeof payload['role'] === 'string' ? payload['role'] : '';
  const issuer = typeof payload['iss'] === 'string' ? payload['iss'] : '';
  const iat = typeof payload['iat'] === 'number' ? payload['iat'] : NaN;
  const exp = typeof payload['exp'] === 'number' ? payload['exp'] : NaN;

  if (!username || !role || !Number.isFinite(iat) || !Number.isFinite(exp)) {
    throw new Error('Claims obligatorios incompletos en el token JWT.');
  }
  if (issuer !== expectedIssuer) {
    throw new Error('Emisor (iss) del token JWT no válido.');
  }
  if (exp <= Math.floor(Date.now() / 1000)) {
    throw new Error('El token JWT ha expirado.');
  }

  return { username, role, issuer, iat, exp };
}

@Injectable()
export class JwtAuthGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const rawHeader = request.headers['authorization'];
    const authHeader = Array.isArray(rawHeader) ? rawHeader[0] : rawHeader;

    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      throw new UnauthorizedException(
        'Token JWT Bearer requerido por servicio-factura.',
      );
    }

    const token = authHeader.slice(7).trim();
    try {
      request.authUser = verifyJwtToken(token);
      request.authHeader = authHeader;
      return true;
    } catch (error: unknown) {
      const mensaje =
        error instanceof Error ? error.message : 'Token JWT inválido.';
      throw new UnauthorizedException(mensaje);
    }
  }
}
