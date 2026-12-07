#!/usr/bin/env node
/**
 * Script de carga inicial de datos de prueba (ejecución única / idempotente).
 *
 * Inserta registros de prueba directamente en las 3 bases de datos de los contenedores:
 *   - PostgreSQL (contenedor `postgres`)          -> tabla `cliente`  (5 registros)
 *   - SQLite     (contenedor `servicio-producto`) -> tabla `producto` (6 registros)
 *   - MongoDB    (contenedor `mongodb`)           -> colección `Factura` (3 registros con detalles)
 *
 * Solo inserta datos la primera vez cuando las bases de datos están vacías.
 * Si ya existen registros, omite la carga sin duplicar información.
 *
 * Uso:
 *   node seed.mjs
 */

import { execFileSync } from 'node:child_process';

function dockerExec(container, args, stdin = undefined) {
  try {
    return execFileSync('docker', ['exec', '-i', container, ...args], {
      input: stdin,
      encoding: 'utf8',
      stdio: ['pipe', 'pipe', 'pipe'],
    }).trim();
  } catch (error) {
    const stderr = error?.stderr?.toString?.().trim() || error.message;
    throw new Error(
      `No se pudo ejecutar el comando en el contenedor "${container}". Verifica que los contenedores estén activos (docker compose up -d).\nDetalle: ${stderr}`,
    );
  }
}

function getPostgresCount() {
  const out = dockerExec('postgres', [
    'sh',
    '-c',
    'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -tAc "SELECT COUNT(*) FROM cliente;"',
  ]);
  return Number.parseInt(out, 10) || 0;
}

function getSqliteCount() {
  const py = [
    'import sqlite3',
    'con = sqlite3.connect("/app/data/producto.db")',
    'print(con.execute("SELECT COUNT(*) FROM producto").fetchone()[0])',
    'con.close()',
  ].join('\n');
  const out = dockerExec('servicio-producto', ['python', '-'], py);
  return Number.parseInt(out, 10) || 0;
}

function getMongoCount() {
  const out = dockerExec('mongodb', [
    'mongosh',
    '--quiet',
    'factura',
    '--eval',
    'print(db.Factura.countDocuments())',
  ]);
  const lines = out.split(/\r?\n/).filter(Boolean);
  return Number.parseInt(lines[lines.length - 1], 10) || 0;
}

function seedPostgres() {
  const sql = `
INSERT INTO cliente (nombre, direccion, telefono) VALUES
  ('Maria Fernanda Gonzalez', 'Av. Amazonas N34-120 y Naciones Unidas, Quito', '0998765432'),
  ('Carlos Andres Mendoza', 'Calle 9 de Octubre 415 y Boyaca, Guayaquil', '0987654321'),
  ('Ana Lucia Torres', 'Av. Solano 2-45 y Remigio Crespo, Cuenca', '0991122334'),
  ('Luis Alberto Herrera', 'Av. General Ruminahui 850, Sangolqui', '0984455667'),
  ('Sofia Valeria Ramirez', 'Av. 6 de Diciembre N26-80 y Orellana, Quito', '0993344556')
RETURNING codigo, nombre;
`;
  const out = dockerExec(
    'postgres',
    ['sh', '-c', 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -tAF "|"'],
    sql,
  );
  return out
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.includes('|'))
    .map((line) => {
      const [codigo, nombre] = line.split('|');
      return { codigo: Number(codigo), nombre };
    });
}

function seedSqlite() {
  const py = `
import json, sqlite3

productos = [
    ("Laptop Pro 15", "Computadora portatil 16GB RAM SSD 512GB", 950.0, 12),
    ("Mouse Inalambrico", "Mouse ergonomico optico USB recargable", 24.5, 40),
    ("Teclado Mecanico", "Teclado mecanico retroiluminado en espanol", 68.0, 25),
    ("Monitor 27 4K", "Monitor IPS 27 pulgadas resolucion UHD", 340.0, 10),
    ("Audifonos BT", "Audifonos inalambricos con cancelacion de ruido", 85.0, 30),
    ("SSD NVMe 1TB", "Unidad de estado solido M.2 PCIe Gen4 1TB", 92.0, 20),
]

con = sqlite3.connect("/app/data/producto.db")
cur = con.cursor()
creados = []
for nombre, descripcion, precio, stock in productos:
    cur.execute(
        "INSERT INTO producto (nombre, descripcion, precio, stock) VALUES (?, ?, ?, ?)",
        (nombre, descripcion, precio, stock),
    )
    creados.append({"codigo": cur.lastrowid, "nombre": nombre, "precio": precio, "stock": stock})
con.commit()
con.close()
print(json.dumps(creados))
`;
  const out = dockerExec('servicio-producto', ['python', '-'], py);
  return JSON.parse(out);
}

function seedMongo(clientes, productos) {
  const facturas = [
    {
      codigo: '1001',
      fecha: '2026-12-01T00:00:00.000Z',
      cod_cliente: clientes[0].codigo,
      descuento: 20,
      iva: 115,
      detalles: [
        { codigo: 1, cod_producto: productos[0].codigo, cantidad: 1, precio: productos[0].precio },
        { codigo: 2, cod_producto: productos[1].codigo, cantidad: 2, precio: productos[1].precio },
      ],
    },
    {
      codigo: '1002',
      fecha: '2026-12-03T00:00:00.000Z',
      cod_cliente: clientes[1].codigo,
      descuento: 10,
      iva: 58,
      detalles: [
        { codigo: 1, cod_producto: productos[2].codigo, cantidad: 2, precio: productos[2].precio },
        { codigo: 2, cod_producto: productos[3].codigo, cantidad: 1, precio: productos[3].precio },
      ],
    },
    {
      codigo: '1003',
      fecha: '2026-12-06T00:00:00.000Z',
      cod_cliente: clientes[2].codigo,
      descuento: 0,
      iva: 32,
      detalles: [
        { codigo: 1, cod_producto: productos[4].codigo, cantidad: 1, precio: productos[4].precio },
        { codigo: 2, cod_producto: productos[5].codigo, cantidad: 2, precio: productos[5].precio },
      ],
    },
  ];

  const docs = facturas.map((f) => {
    const detalles_factura = f.detalles.map((d) => ({
      codigo: d.codigo,
      cod_producto: d.cod_producto,
      cantidad: d.cantidad,
      subtotal: Math.round((d.cantidad * d.precio + Number.EPSILON) * 100) / 100,
    }));
    const total =
      Math.round(
        (detalles_factura.reduce((acc, d) => acc + d.subtotal, 0) + Number.EPSILON) * 100,
      ) / 100;
    const total_a_pagar = Math.round((total - f.descuento + f.iva + Number.EPSILON) * 100) / 100;
    return {
      codigo: f.codigo,
      fecha: f.fecha,
      cod_cliente: f.cod_cliente,
      descuento: f.descuento,
      iva: f.iva,
      total,
      total_a_pagar,
      detalles_factura,
    };
  });

  const js = `
const raw = ${JSON.stringify(docs)};
const docs = raw.map(d => ({ ...d, fecha: new Date(d.fecha) }));
db.Factura.insertMany(docs);
print(docs.length);
`;
  dockerExec('mongodb', ['mongosh', '--quiet', 'factura'], js);
  return docs;
}

function main() {
  console.log('Verificando estado inicial de las bases de datos...');
  const clientesCount = getPostgresCount();
  const productosCount = getSqliteCount();
  const facturasCount = getMongoCount();

  if (clientesCount > 0 || productosCount > 0 || facturasCount > 0) {
    console.log('\nCarga inicial omitida: las bases de datos ya contienen registros.');
    console.log(
      `Estado actual -> Clientes: ${clientesCount} | Productos: ${productosCount} | Facturas: ${facturasCount}`,
    );
    console.log(
      'Este script solo inserta datos de prueba la primera vez sobre bases de datos vacías.',
    );
    return;
  }

  console.log('\nBases de datos vacías detectadas. Insertando registros de prueba...\n');

  const clientes = seedPostgres();
  for (const c of clientes) {
    console.log(`  [PostgreSQL] Cliente #${c.codigo}: ${c.nombre}`);
  }

  const productos = seedSqlite();
  for (const p of productos) {
    console.log(
      `  [SQLite]     Producto #${p.codigo}: ${p.nombre} ($${Number(p.precio).toFixed(2)}, stock: ${p.stock})`,
    );
  }

  const facturas = seedMongo(clientes, productos);
  for (const f of facturas) {
    console.log(
      `  [MongoDB]    Factura #${f.codigo} (Cliente #${f.cod_cliente}) -> ${f.detalles_factura.length} detalles | Total a pagar: $${Number(f.total_a_pagar).toFixed(2)}`,
    );
  }

  console.log('\nCarga inicial completada exitosamente:');
  console.log(
    `  Clientes: ${clientes.length} | Productos: ${productos.length} | Facturas: ${facturas.length}`,
  );
}

try {
  main();
} catch (error) {
  console.error(`\nError durante la carga inicial: ${error.message}`);
  process.exit(1);
}
