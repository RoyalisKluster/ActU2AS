#!/usr/bin/env node
/**
 * Script de carga inicial de datos de prueba (idempotente / solo primera vez).
 *
 * - Inserta registros de prueba en los 3 microservicios a través del API Gateway:
 *     1. servicio-cliente  (PostgreSQL) -> 5 clientes
 *     2. servicio-producto (SQLite)     -> 6 productos
 *     3. servicio-factura  (MongoDB)    -> 3 facturas con sus detalles
 * - Lee las credenciales de administrador desde el archivo .env (sin hardcodear secretos).
 * - Antes de insertar, consulta los 3 servicios: si ya existen registros en cualquiera
 *   de ellos, omite la carga automáticamente para ejecutarse solo la primera vez.
 *
 * Uso:
 *   node seed.mjs
 */

import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

function loadEnvFile(filePath) {
  if (!existsSync(filePath)) return;
  const content = readFileSync(filePath, 'utf8');
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eqIdx = line.indexOf('=');
    if (eqIdx === -1) continue;
    const key = line.slice(0, eqIdx).trim();
    let value = line.slice(eqIdx + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (key && process.env[key] === undefined) {
      process.env[key] = value;
    }
  }
}

loadEnvFile(resolve(process.cwd(), '.env'));

const API_URL = (process.env.API_GATEWAY_URL || 'http://localhost:3000').replace(/\/+$/, '');
const ADMIN_USER = process.env.AUTH_ADMIN_USER || '';
const ADMIN_PASSWORD = process.env.AUTH_ADMIN_PASSWORD || '';

const CLIENTES_SEED = [
  {
    nombre: 'Maria Fernanda Gonzalez',
    direccion: 'Av. Amazonas N34-120 y Naciones Unidas, Quito',
    telefono: '0998765432',
  },
  {
    nombre: 'Carlos Andres Mendoza',
    direccion: 'Calle 9 de Octubre 415 y Boyaca, Guayaquil',
    telefono: '0987654321',
  },
  {
    nombre: 'Ana Lucia Torres',
    direccion: 'Av. Solano 2-45 y Remigio Crespo, Cuenca',
    telefono: '0991122334',
  },
  {
    nombre: 'Luis Alberto Herrera',
    direccion: 'Av. General Ruminahui 850, Sangolqui',
    telefono: '0984455667',
  },
  {
    nombre: 'Sofia Valeria Ramirez',
    direccion: 'Av. 6 de Diciembre N26-80 y Orellana, Quito',
    telefono: '0993344556',
  },
];

// Nota: el esquema de servicio-producto exige nombre entre 2 y 20 caracteres.
const PRODUCTOS_SEED = [
  {
    nombre: 'Laptop Pro 15',
    descripcion: 'Computadora portatil 16GB RAM SSD 512GB',
    precio: 950.0,
    stock: 12,
  },
  {
    nombre: 'Mouse Inalambrico',
    descripcion: 'Mouse ergonomico optico USB recargable',
    precio: 24.5,
    stock: 40,
  },
  {
    nombre: 'Teclado Mecanico',
    descripcion: 'Teclado mecanico retroiluminado en espanol',
    precio: 68.0,
    stock: 25,
  },
  {
    nombre: 'Monitor 27 4K',
    descripcion: 'Monitor IPS 27 pulgadas resolucion UHD',
    precio: 340.0,
    stock: 10,
  },
  {
    nombre: 'Audifonos BT',
    descripcion: 'Audifonos inalambricos con cancelacion de ruido',
    precio: 85.0,
    stock: 30,
  },
  {
    nombre: 'SSD NVMe 1TB',
    descripcion: 'Unidad de estado solido M.2 PCIe Gen4 1TB',
    precio: 92.0,
    stock: 20,
  },
];

async function apiRequest(path, { method = 'GET', token = '', body } = {}) {
  const headers = {};
  if (token) headers['Authorization'] = `Bearer ${token}`;
  if (body !== undefined) headers['Content-Type'] = 'application/json';

  let response;
  try {
    response = await fetch(`${API_URL}${path}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch (error) {
    throw new Error(
      `No se pudo conectar con el API Gateway en ${API_URL}. Verifica que Docker Compose esté ejecutándose (docker compose up -d).`,
    );
  }

  const text = await response.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = text;
  }

  if (!response.ok) {
    const detail =
      (data && typeof data === 'object' && (data.mensaje || data.message || data.detail)) ||
      text ||
      response.statusText;
    throw new Error(`HTTP ${response.status} en ${method} ${path}: ${detail}`);
  }
  return data;
}

async function main() {
  if (!ADMIN_USER || !ADMIN_PASSWORD) {
    console.error(
      'Error: Define AUTH_ADMIN_USER y AUTH_ADMIN_PASSWORD en el archivo .env antes de ejecutar este script.',
    );
    process.exit(1);
  }

  console.log(`Conectando con el API Gateway (${API_URL})...`);
  const login = await apiRequest('/api/auth/login', {
    method: 'POST',
    body: { username: ADMIN_USER, password: ADMIN_PASSWORD },
  });
  const token = login.accessToken;
  console.log(`Autenticado como "${login.user.username}" (${login.user.role}).`);

  // Verificación de primera ejecución (idempotencia real consultando las 3 BDs)
  const [clientesActuales, productosActuales, facturasActuales] = await Promise.all([
    apiRequest('/api/clientes', { token }),
    apiRequest('/api/productos', { token }),
    apiRequest('/api/facturas', { token }),
  ]);

  if (
    clientesActuales.length > 0 ||
    productosActuales.length > 0 ||
    facturasActuales.length > 0
  ) {
    console.log('\nCarga inicial omitida: ya existen registros en las bases de datos.');
    console.log(
      `Estado actual -> Clientes: ${clientesActuales.length} | Productos: ${productosActuales.length} | Facturas: ${facturasActuales.length}`,
    );
    console.log(
      'Este script solo inserta datos de prueba la primera vez sobre bases de datos vacías.',
    );
    return;
  }

  console.log('\nBases de datos vacías detectadas. Iniciando carga inicial de datos de prueba...\n');

  // 1. Insertar clientes (PostgreSQL)
  const clientesCreados = [];
  for (const cliente of CLIENTES_SEED) {
    const creado = await apiRequest('/api/clientes', {
      method: 'POST',
      token,
      body: cliente,
    });
    clientesCreados.push(creado);
    console.log(`  [PostgreSQL] Cliente #${creado.codigo}: ${creado.nombre}`);
  }

  // 2. Insertar productos (SQLite)
  const productosCreados = [];
  for (const producto of PRODUCTOS_SEED) {
    const creado = await apiRequest('/api/productos', {
      method: 'POST',
      token,
      body: producto,
    });
    productosCreados.push(creado);
    console.log(
      `  [SQLite]     Producto #${creado.codigo}: ${creado.nombre} ($${creado.precio.toFixed(2)}, stock: ${creado.stock})`,
    );
  }

  // 3. Insertar facturas y detalles (MongoDB + validación cruzada con JWT propagado)
  const facturasSeed = [
    {
      codigo: '1001',
      fecha: '2026-12-01',
      cod_cliente: clientesCreados[0].codigo,
      descuento: 20.0,
      iva: 115.0,
      detalles: [
        { cod_producto: productosCreados[0].codigo, cantidad: 1 },
        { cod_producto: productosCreados[1].codigo, cantidad: 2 },
      ],
    },
    {
      codigo: '1002',
      fecha: '2026-12-03',
      cod_cliente: clientesCreados[1].codigo,
      descuento: 10.0,
      iva: 58.0,
      detalles: [
        { cod_producto: productosCreados[2].codigo, cantidad: 2 },
        { cod_producto: productosCreados[3].codigo, cantidad: 1 },
      ],
    },
    {
      codigo: '1003',
      fecha: '2026-12-06',
      cod_cliente: clientesCreados[2].codigo,
      descuento: 0.0,
      iva: 32.0,
      detalles: [
        { cod_producto: productosCreados[4].codigo, cantidad: 1 },
        { cod_producto: productosCreados[5].codigo, cantidad: 2 },
      ],
    },
  ];

  for (const fac of facturasSeed) {
    await apiRequest('/api/facturas', {
      method: 'POST',
      token,
      body: {
        codigo: fac.codigo,
        fecha: fac.fecha,
        cod_cliente: fac.cod_cliente,
        descuento: fac.descuento,
        iva: fac.iva,
        total: 0,
        total_a_pagar: 0,
        detalles_factura: [],
      },
    });

    let facturaFinal = null;
    for (const det of fac.detalles) {
      facturaFinal = await apiRequest(`/api/facturas/${fac.codigo}/detalles`, {
        method: 'POST',
        token,
        body: det,
      });
    }
    console.log(
      `  [MongoDB]    Factura #${fac.codigo} (Cliente #${fac.cod_cliente}) -> ${fac.detalles.length} detalles | Total a pagar: $${Number(facturaFinal.total_a_pagar).toFixed(2)}`,
    );
  }

  console.log('\nCarga inicial completada exitosamente:');
  console.log(
    `  Clientes: ${clientesCreados.length} | Productos: ${productosCreados.length} | Facturas: ${facturasSeed.length}`,
  );
}

main().catch((error) => {
  console.error(`\nError durante la carga inicial: ${error.message}`);
  process.exit(1);
});
