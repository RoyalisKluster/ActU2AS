# Sistema de Gestión y Facturación — Microservicios

Plataforma web y conjunto de servicios distribuidos para administrar **clientes**, **productos** y **facturación**, construida bajo una arquitectura de **microservicios con persistencia políglota**, enrutamiento centralizado mediante **API Gateway** y despliegue contenerizado con **Docker Compose**.

---

## Descripción General

El sistema separa cada dominio de negocio en un microservicio independiente con su propia base de datos (*Database per Service*), comunicados a través de una red privada de contenedores y expuestos al cliente web mediante un único punto de entrada:

- **Directorio de Clientes (`servicio-cliente`):** registro, consulta, actualización y eliminación de clientes persistidos en **PostgreSQL**.
- **Catálogo de Productos (`servicio-producto`):** administración de productos, precios y existencias persistidos en **SQLite**.
- **Módulo de Facturación (`servicio-factura`):** emisión y consulta de facturas con gestión de detalles en **MongoDB**, validando en tiempo real la existencia de clientes y productos contra los otros microservicios para calcular subtotales y totales en el servidor.
- **API Gateway (`api-gateway`):** punto único de entrada HTTP encargado de autenticación, autorización, limitación de solicitudes y enrutamiento hacia los servicios internos.
- **Aplicación Web (`frontend`):** interfaz SPA en **Angular** servida por **Nginx**, que centraliza la operación diaria sobre clientes, productos y facturas.

---

## Arquitectura y Stack Tecnológico

```text
                        ┌──────────────────────────────────────────────────────┐
                        │             Red privada: microservices-network        │
                        │                                                      │
[Navegador :8080] ────► │  [frontend] ──(/api/**)──► [api-gateway :3000]       │
                        │  Angular 22 + Nginx        Spring Cloud Gateway      │
                        │                                    │                 │
                        │            ┌───────────────────────┼─────────────────┴──────────────┐
                        │            ▼                       ▼                                ▼
                        │  [servicio-cliente :3001]  [servicio-producto :3002]   [servicio-factura :3003]
                        │  Bun · Fastify · Sequelize Python · FastAPI · SQLAlchemy Node · NestJS · Prisma
                        │            │                       │                     │       │          │
                        │            ▼                       ▼                     ▼       └──────────┘
                        │     [PostgreSQL 16]           [SQLite 3]           [MongoDB 8]  (consultas internas)
                        └──────────────────────────────────────────────────────┘
```

| Servicio | Stack Tecnológico | Almacenamiento / Volumen | Puerto Interno | Puerto Host |
|---|---|---|---|---|
| `frontend` | Angular 22.3 · Nginx 1.27 (Unprivileged) | — | `8080` | `8080` |
| `api-gateway` | Java 27 · Spring Boot 4.2.1 · Spring Cloud Gateway 2026 | — | `3000` | `3000` |
| `servicio-cliente` | Bun 1 · Fastify 5.12 · Sequelize 6.37 | PostgreSQL 16 (`postgres_data`) | `3001` | Privado |
| `servicio-producto` | Python 3.12 · FastAPI · SQLAlchemy · Pydantic | SQLite 3 (`producto_data`) | `3002` | Privado |
| `servicio-factura` | Node.js 26 · NestJS 12 · Prisma 8 | MongoDB 8 (`mongo_data`) | `3003` | Privado |

---

## Estructura del Repositorio

```text
microservices_jimenez_molina/
├── api-gateway/           # Puerta de enlace, autenticación JWT, RBAC y Rate Limiting
├── frontend/              # Aplicación web Angular y configuración de Nginx
├── servicio-cliente/      # API REST de clientes sobre Bun + Fastify + PostgreSQL
├── servicio-producto/     # API REST de productos sobre Python + FastAPI + SQLite
├── servicio-factura/      # API REST de facturas y detalles sobre NestJS + Prisma + MongoDB
├── docker-compose.yml     # Orquestación de contenedores, red privada y volúmenes
├── .env.example           # Plantilla de variables de entorno
├── seed.mjs               # Script de carga inicial única de datos de prueba
└── README.md
```

---

## Puesta en Marcha

### Requisitos previos
- **Docker** y **Docker Compose** (Docker Desktop en Windows/macOS o Docker Engine en Linux).
- **Node.js 20+** *(opcional, para ejecutar el script de datos de prueba `seed.mjs`)*.

### 1. Configurar variables de entorno
Crea el archivo `.env` en la raíz del proyecto a partir de la plantilla incluida:

```bash
cp .env.example .env
```

Completa los valores en `.env` (este archivo está ignorado en `.gitignore` para evitar exponer credenciales):

| Variable | Uso |
|---|---|
| `ENVIRONMENT` | Modo de ejecución (`production` o `development`) |
| `POSTGRES_DB`, `POSTGRES_USER`, `POSTGRES_PASSWORD` | Conexión y credenciales de PostgreSQL |
| `PRODUCTO_DATABASE_URL` | Ruta de la base SQLite (`sqlite:///./data/producto.db`) |
| `MONGO_DB` | Nombre de la base de datos en MongoDB (`factura`) |
| `JWT_SECRET`, `JWT_ISSUER`, `JWT_EXPIRATION_SECONDS` | Firma y vigencia de los tokens JWT (`JWT_SECRET` de al menos 32 caracteres) |
| `AUTH_ADMIN_USER`, `AUTH_ADMIN_PASSWORD` | Credenciales iniciales con rol `ADMINISTRADOR` |
| `AUTH_USER_USER`, `AUTH_USER_PASSWORD` | Credenciales iniciales con rol `USUARIO` |
| `RATE_LIMIT_LOGIN_PER_MIN`, `RATE_LIMIT_API_PER_MIN` | Cuotas de solicitudes por minuto en login y API |

### 2. Construir y levantar la arquitectura
```bash
docker compose up -d --build
```

Verifica que todos los contenedores estén en ejecución:
```bash
docker compose ps
```

### 3. Cargar datos iniciales de prueba (opcional)
Para poblar las bases de datos con un conjunto inicial de **5 clientes**, **6 productos** y **3 facturas con detalles**, ejecuta:

```bash
node seed.mjs
```

El script verifica primero si las tablas/colecciones ya contienen información; únicamente inserta los datos cuando las bases de datos están vacías, evitando duplicados en ejecuciones posteriores.

### 4. Acceder al sistema
- **Interfaz Web:** `http://localhost:8080`
- **API Gateway:** `http://localhost:3000`

---

## Referencia de la API REST

Todas las solicitudes pasan por el API Gateway (`http://localhost:3000` o vía proxy en `http://localhost:8080/api`):

| Dominio | Método | Ruta | Permisos |
|---|---|---|---|
| **Autenticación** | `POST` | `/api/auth/login` | Público |
| **Autenticación** | `GET` | `/api/auth/me` | `ADMINISTRADOR`, `USUARIO` |
| **Clientes** | `GET` | `/api/clientes`, `/api/clientes/:id` | `ADMINISTRADOR`, `USUARIO` |
| **Clientes** | `POST`, `PUT`, `PATCH`, `DELETE` | `/api/clientes`, `/api/clientes/:id` | `ADMINISTRADOR` |
| **Productos** | `GET` | `/api/productos`, `/api/productos/:codigo` | `ADMINISTRADOR`, `USUARIO` |
| **Productos** | `POST`, `PUT`, `PATCH`, `DELETE` | `/api/productos`, `/api/productos/:codigo` | `ADMINISTRADOR` |
| **Facturas** | `GET` | `/api/facturas`, `/api/facturas/:codigo` | `ADMINISTRADOR`, `USUARIO` |
| **Facturas** | `POST` | `/api/facturas`, `/api/facturas/:codigo/detalles` | `ADMINISTRADOR`, `USUARIO` |
| **Facturas** | `PATCH`, `DELETE` | `/api/facturas/:codigo`, `/api/facturas/:codigo/detalles/:codigoDetalle` | `ADMINISTRADOR` |

---

## Diseño de Seguridad

El proyecto incorpora controles de seguridad en profundidad a lo largo de todas las capas:

- **Autenticación JWT y defensa en profundidad:** el API Gateway autentica mediante contraseñas hasheadas con `PBKDF2WithHmacSHA256` y emite tokens JWT (`HS256`) verificados en tiempo constante. Cada microservicio valida el token de forma independiente y `servicio-factura` propaga el encabezado `Authorization` en sus llamadas internas a clientes y productos.
- **Control de acceso basado en roles (RBAC):** separación de permisos entre `ADMINISTRADOR` (gestión completa de clientes, productos y facturas) y `USUARIO` (consulta del catálogo y emisión de facturas), aplicada tanto en el Gateway como en los microservicios y reflejada en la interfaz web.
- **Limitación de solicitudes (*Rate Limiting*):** control de cuota por IP mediante ventana deslizante en `api-gateway` (con límite estricto en `/api/auth/login` y cuota general en `/api/**`, devolviendo `429 Too Many Requests` y `Retry-After`), complementado por `limit_req` en Nginx.
- **Validación y sanitización de entradas:** listas blancas de campos en `servicio-cliente`, rechazo de propiedades no declaradas (`extra="forbid"`) en `servicio-producto`, bloqueo de etiquetas HTML/XSS y operadores NoSQL (`$`, `.`, `__proto__`) en `servicio-factura`, y cálculo de totales controlado exclusivamente en el servidor.
- **Gestión de secretos por entorno:** las claves de bases de datos y firma JWT se inyectan exclusivamente desde `.env` mediante referencias obligatorias en `docker-compose.yml`.
- **Endurecimiento de contenedores y red:** red privada `microservices-network` sin puertos internos expuestos al host, ejecución con usuarios no-root en los 5 servicios de aplicación, `no-new-privileges:true`, eliminación de capacidades del kernel (`cap_drop: ALL`), límites de memoria/procesos y volúmenes persistentes para las tres bases de datos.

---

## Operación y Mantenimiento

```bash
# Ver logs en tiempo real de toda la plataforma o de un servicio específico
docker compose logs -f
docker compose logs -f api-gateway

# Detener los contenedores conservando los volúmenes de datos
docker compose down

# Reconstruir imágenes y reiniciar servicios tras cambios en el código
docker compose up -d --build
```

> Evita utilizar `docker compose down -v` en operación normal, ya que elimina los volúmenes persistentes `postgres_data`, `producto_data` y `mongo_data`.
