export interface ClienteSanitizado {
  nombre: string;
  direccion: string;
  telefono: string;
}

const ALLOWED_FIELDS = new Set(["nombre", "direccion", "telefono"]);
const DANGEROUS_PATTERN = /<[^>]*>|javascript:|on\w+\s*=|[\u0000-\u001F\u007F]/i;
const PHONE_PATTERN = /^[0-9+\-\s()]{7,20}$/;

function assertPlainObject(input: unknown): Record<string, unknown> {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    throw new Error("El cuerpo de la solicitud debe ser un objeto JSON válido.");
  }
  const obj = input as Record<string, unknown>;
  for (const key of Object.keys(obj)) {
    if (!ALLOWED_FIELDS.has(key)) {
      throw new Error(`Campo no permitido en cliente: '${key}'.`);
    }
  }
  return obj;
}

function sanitizeString(value: unknown, fieldName: string, minLen: number, maxLen: number): string {
  if (typeof value !== "string") {
    throw new Error(`El campo '${fieldName}' debe ser una cadena de texto.`);
  }
  const cleaned = value.trim().replace(/\s+/g, " ");
  if (cleaned.length < minLen || cleaned.length > maxLen) {
    throw new Error(`El campo '${fieldName}' debe tener entre ${minLen} y ${maxLen} caracteres.`);
  }
  if (DANGEROUS_PATTERN.test(cleaned)) {
    throw new Error(`El campo '${fieldName}' contiene caracteres o etiquetas HTML no permitidos.`);
  }
  return cleaned;
}

export function parsePositiveId(raw: unknown): number {
  const numeric = Number(raw);
  if (!Number.isInteger(numeric) || numeric <= 0) {
    throw new Error("El identificador del cliente debe ser un número entero positivo.");
  }
  return numeric;
}

export function validateCreateCliente(input: unknown): ClienteSanitizado {
  const obj = assertPlainObject(input);
  const nombre = sanitizeString(obj.nombre, "nombre", 2, 120);
  const direccion = sanitizeString(obj.direccion, "direccion", 3, 200);
  const telefono = sanitizeString(obj.telefono, "telefono", 7, 20);
  if (!PHONE_PATTERN.test(telefono)) {
    throw new Error("El campo 'telefono' debe contener solo dígitos y símbolos telefónicos válidos (7 a 20 caracteres).");
  }
  return { nombre, direccion, telefono };
}

export function validateUpdateCliente(input: unknown, partial = false): Partial<ClienteSanitizado> {
  const obj = assertPlainObject(input);
  const keys = Object.keys(obj);
  if (keys.length === 0) {
    throw new Error("Debe proporcionar al menos un campo válido para actualizar.");
  }
  if (!partial) {
    return validateCreateCliente(obj);
  }

  const sanitized: Partial<ClienteSanitizado> = {};
  if (obj.nombre !== undefined) {
    sanitized.nombre = sanitizeString(obj.nombre, "nombre", 2, 120);
  }
  if (obj.direccion !== undefined) {
    sanitized.direccion = sanitizeString(obj.direccion, "direccion", 3, 200);
  }
  if (obj.telefono !== undefined) {
    const telefono = sanitizeString(obj.telefono, "telefono", 7, 20);
    if (!PHONE_PATTERN.test(telefono)) {
      throw new Error("El campo 'telefono' debe contener solo dígitos y símbolos telefónicos válidos (7 a 20 caracteres).");
    }
    sanitized.telefono = telefono;
  }
  return sanitized;
}
