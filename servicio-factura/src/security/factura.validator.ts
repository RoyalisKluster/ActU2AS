import { BadRequestException } from '@nestjs/common';
import { Factura } from '../models/factura.model.js';

const CODIGO_FACTURA_PATTERN = /^[0-9]{1,20}$/;
const ISO_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}(?:T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z?)?$/;
const CREATE_ALLOWED_FIELDS = new Set([
  'codigo',
  'fecha',
  'cod_cliente',
  'descuento',
  'iva',
  'total',
  'total_a_pagar',
  'detalles_factura',
]);
const UPDATE_ALLOWED_FIELDS = new Set(['fecha', 'descuento', 'iva']);
const ADD_DETAIL_ALLOWED_FIELDS = new Set(['cod_producto', 'cantidad']);
const UPDATE_DETAIL_ALLOWED_FIELDS = new Set(['cod_producto', 'cantidad']);

function assertNoMongoOperators(value: unknown, path = 'body'): void {
  if (Array.isArray(value)) {
    for (let i = 0; i < value.length; i++) {
      assertNoMongoOperators(value[i], `${path}[${i}]`);
    }
    return;
  }
  if (value && typeof value === 'object') {
    for (const [key, nested] of Object.entries(value as Record<string, unknown>)) {
      if (key.startsWith('$') || key.includes('.') || key === '__proto__' || key === 'constructor') {
        throw new BadRequestException(
          `Clave no permitida detectada en ${path}: '${key}' (posible inyección NoSQL o contaminación de prototipo).`,
        );
      }
      assertNoMongoOperators(nested, `${path}.${key}`);
    }
  }
}

function assertAllowedObject(
  input: unknown,
  allowedFields: Set<string>,
): Record<string, unknown> {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    throw new BadRequestException('El cuerpo de la solicitud debe ser un objeto JSON válido.');
  }
  assertNoMongoOperators(input);
  const obj = input as Record<string, unknown>;
  for (const key of Object.keys(obj)) {
    if (!allowedFields.has(key)) {
      throw new BadRequestException(`Campo no permitido en la solicitud: '${key}'.`);
    }
  }
  return obj;
}

export function validateFacturaCodigo(raw: unknown): string {
  if (typeof raw !== 'string') {
    throw new BadRequestException('El código de factura debe ser una cadena numérica.');
  }
  const cleaned = raw.trim();
  if (!CODIGO_FACTURA_PATTERN.test(cleaned)) {
    throw new BadRequestException(
      'El código de factura debe contener solo dígitos (entre 1 y 20 caracteres).',
    );
  }
  return cleaned;
}

export function validatePositiveInt(raw: unknown, fieldName: string, max = 1_000_000_000): number {
  const num = typeof raw === 'number' ? raw : Number(raw);
  if (!Number.isInteger(num) || num <= 0 || num > max) {
    throw new BadRequestException(
      `El campo '${fieldName}' debe ser un entero positivo válido.`,
    );
  }
  return num;
}

function validateMoney(raw: unknown, fieldName: string): number {
  if (typeof raw !== 'number' || !Number.isFinite(raw) || raw < 0 || raw > 1_000_000) {
    throw new BadRequestException(
      `El campo '${fieldName}' debe ser un monto numérico válido entre 0 y 1000000.`,
    );
  }
  return Math.round((raw + Number.EPSILON) * 100) / 100;
}

function validateIsoDate(raw: unknown): string {
  if (typeof raw !== 'string') {
    throw new BadRequestException("El campo 'fecha' debe ser una fecha en formato ISO (YYYY-MM-DD).");
  }
  const cleaned = raw.trim();
  if (!ISO_DATE_PATTERN.test(cleaned) || Number.isNaN(Date.parse(cleaned))) {
    throw new BadRequestException("El campo 'fecha' no tiene un formato de fecha válido.");
  }
  return cleaned;
}

export function validateCreateFactura(input: unknown): Factura {
  const obj = assertAllowedObject(input, CREATE_ALLOWED_FIELDS);

  const codigo = validateFacturaCodigo(obj['codigo']);
  const fecha = validateIsoDate(obj['fecha']);
  const cod_cliente = validatePositiveInt(obj['cod_cliente'], 'cod_cliente');
  const descuento = obj['descuento'] === undefined ? 0 : validateMoney(obj['descuento'], 'descuento');
  const iva = obj['iva'] === undefined ? 0 : validateMoney(obj['iva'], 'iva');

  // Impedir manipulación manual de totales calculados por el servidor
  if (obj['total'] !== undefined && obj['total'] !== 0) {
    throw new BadRequestException(
      "El campo 'total' se calcula automáticamente en el servidor y no puede fijarse manualmente.",
    );
  }
  if (obj['total_a_pagar'] !== undefined && obj['total_a_pagar'] !== 0) {
    throw new BadRequestException(
      "El campo 'total_a_pagar' se calcula automáticamente en el servidor y no puede fijarse manualmente.",
    );
  }
  if (
    obj['detalles_factura'] !== undefined &&
    (!Array.isArray(obj['detalles_factura']) || obj['detalles_factura'].length > 0)
  ) {
    throw new BadRequestException(
      'Los detalles deben registrarse mediante POST /api/facturas/:codigo/detalles para validar precios en el servidor.',
    );
  }

  return {
    codigo,
    fecha,
    cod_cliente,
    descuento,
    iva,
    total: 0,
    total_a_pagar: 0,
    detalles_factura: [],
  };
}

export function validateUpdateFactura(input: unknown): {
  fecha?: string;
  descuento?: number;
  iva?: number;
} {
  const obj = assertAllowedObject(input, UPDATE_ALLOWED_FIELDS);
  if (Object.keys(obj).length === 0) {
    throw new BadRequestException(
      'Debe proporcionar al menos un campo modificable (fecha, descuento o iva).',
    );
  }

  const cambios: { fecha?: string; descuento?: number; iva?: number } = {};
  if (obj['fecha'] !== undefined) {
    cambios.fecha = validateIsoDate(obj['fecha']);
  }
  if (obj['descuento'] !== undefined) {
    cambios.descuento = validateMoney(obj['descuento'], 'descuento');
  }
  if (obj['iva'] !== undefined) {
    cambios.iva = validateMoney(obj['iva'], 'iva');
  }
  return cambios;
}

export function validateAddDetalle(input: unknown): {
  cod_producto: number;
  cantidad: number;
} {
  const obj = assertAllowedObject(input, ADD_DETAIL_ALLOWED_FIELDS);
  return {
    cod_producto: validatePositiveInt(obj['cod_producto'], 'cod_producto'),
    cantidad: validatePositiveInt(obj['cantidad'], 'cantidad', 10_000),
  };
}

export function validateUpdateDetalle(input: unknown): {
  cod_producto?: number;
  cantidad?: number;
} {
  const obj = assertAllowedObject(input, UPDATE_DETAIL_ALLOWED_FIELDS);
  if (Object.keys(obj).length === 0) {
    throw new BadRequestException(
      'Debe proporcionar al menos un campo válido del detalle (cod_producto o cantidad).',
    );
  }
  const cambios: { cod_producto?: number; cantidad?: number } = {};
  if (obj['cod_producto'] !== undefined) {
    cambios.cod_producto = validatePositiveInt(obj['cod_producto'], 'cod_producto');
  }
  if (obj['cantidad'] !== undefined) {
    cambios.cantidad = validatePositiveInt(obj['cantidad'], 'cantidad', 10_000);
  }
  return cambios;
}
