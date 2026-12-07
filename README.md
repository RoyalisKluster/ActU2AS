# Arquitectura de Microservicios Segura y Contenerizada — `microservices_jimenez_molina`

Aplicación distribuida basada en **microservicios heterogéneos**, **API Gateway**, **aplicación web SPA**, **persistencia políglota (Database per Service)**, **Docker Compose** y **6 medidas de seguridad** integradas de extremo a extremo para la gestión de **Clientes, Productos y Facturas**.

---

## Tabla de Contenidos
1. [Arquitectura y Tecnologías](#arquitectura-y-tecnologías)
2. [Estructura del Proyecto](#estructura-del-proyecto)
3. [Requisitos Previos](#requisitos-previos)
4. [Configuración de Variables de Entorno](#configuración-de-variables-de-entorno)
5. [Despliegue con Docker Compose](#despliegue-con-docker-compose)
6. [Carga Inicial de Datos de Prueba (Solo Primera Vez)](#carga-inicial-de-datos-de-prueba-solo-primera-vez)
7. [Acceso a la Aplicación y Endpoints API](#acceso-a-la-aplicación-y-endpoints-api)
8. [Medidas de Seguridad Implementadas (Paso 19)](#medidas-de-seguridad-implementadas-paso-19)
9. [Pruebas de Verificación](#pruebas-de-verificación)
10. [Comandos Útiles de Docker](#comandos-útiles-de-docker)

---

## Arquitectura y Tecnologías

Todos los contenedores se ejecutan sobre la red privada `microservices-network` (`driver: bridge`). Únicamente el **Frontend** (`:8080`) y el **API Gateway** (`:3000`) publican puertos al host; los microservicios y las bases de datos permanecen aislados dentro de la red privada.

| Componente | Tecnología y Versión | Base de Datos / Volumen | Puerto Interno | Expuesto al Host | Usuario Contenedor |
|---|---|---|---|---|---|
| **Frontend Web** (`frontend`) | Angular 22.3 + Nginx 1.27 Unprivileged | — | `8080` | `8080:8080` | `nginx` (`uid 101`) |
| **API Gateway** (`api-gateway`) | Spring Boot 4.2.1 · Spring Cloud Gateway 2026 · Java 27 | — | `3000` | `3000:3000` | `appuser` (`uid 1001`) |
| **Servicio Cliente** (`servicio-cliente`) | Bun 1 · Fastify 5.12 · Sequelize 6.37 | PostgreSQL 16 (`postgres_data`) | `3001` | No | `bun` (`uid 1000`) |
| **Servicio Producto** (`servicio-producto`) | Python 3.12 · FastAPI · SQLAlchemy · Pydantic | SQLite 3 (`producto_data`) | `3002` | No | `appuser` (`uid 1001`) |
| **Servicio Factura** (`servicio-factura`) | Node 26 · NestJS 12 · Prisma 8 | MongoDB 8 (`mongo_data`) | `3003` | No | `node` (`uid 1000`) |

### Flujo de comunicación
```text
[Navegador :8080] ──► [Frontend (Angular + Nginx)] ──(/api/**)──► [API Gateway :3000]
                                                                        │
                        ┌───────────────────────┬───────────────────────┴───────────────────────┐
                        ▼ (Bearer JWT)          ▼ (Bearer JWT)                                  ▼ (Bearer JWT)
             [servicio-cliente :3001]   [servicio-producto :3002]                    [servicio-factura :3003]
                        │                       │                                     │    │              │
                        ▼                       ▼                                     │    │ (JWT interno)│
                [PostgreSQL 16]             [SQLite 3]                  [MongoDB 8] ◄─┘    └──────────────┘
```

---

## Estructura del Proyecto

```text
microservices_jimenez_molina/
├── api-gateway/           # Spring Cloud Gateway WebFlux (JWT, RBAC, Rate Limiting, enrutamiento)
├── frontend/              # Aplicación web Angular 22 + Nginx Unprivileged (Login, CRUD, UI RBAC)
├── servicio-cliente/      # Microservicio de Clientes (Bun + Fastify + Sequelize + PostgreSQL)
├── servicio-producto/     # Microservicio de Productos (Python + FastAPI + SQLAlchemy + SQLite)
├── servicio-factura/      # Microservicio de Facturas (NestJS + Prisma 8 + MongoDB)
├── docker-compose.yml     # Orquestación endurecida de los 7 contenedores, volúmenes y red privada
├── .env.example           # Plantilla de variables de entorno y secretos
├── seed.mjs               # Script idempotente para cargar datos de prueba solo la primera vez
└── README.md              # Documentación principal del proyecto
```

---

## Requisitos Previos

- **Docker Desktop** (con soporte para `docker compose`)
- **Node.js 20+** (opcional, únicamente para ejecutar `node seed.mjs`)
- **Git**

---

## Configuración de Variables de Entorno

El archivo `.env` **no está versionado en Git** (excluido por `.gitignore`). Antes de levantar los contenedores, crea tu `.env` a partir de la plantilla:

```bash
cp .env.example .env
```

Edita `.env` y asigna valores seguros a las variables obligatorias:

| Variable | Descripción | Ejemplo / Requisito |
|---|---|---|
| `ENVIRONMENT` | Entorno de ejecución (`production` o `development`) | `production` |
| `POSTGRES_DB` | Nombre de la base de datos PostgreSQL | `cliente` |
| `POSTGRES_USER` | Usuario de PostgreSQL | `cliente_app` |
| `POSTGRES_PASSWORD` | Contraseña de PostgreSQL (obligatoria) | Clave robusta |
| `PRODUCTO_DATABASE_URL` | Ruta de SQLite en el volumen persistente | `sqlite:///./data/producto.db` |
| `MONGO_DB` | Nombre de la base de datos MongoDB | `factura` |
| `JWT_SECRET` | Secreto compartido para firma `HS256` | **Mínimo 32 caracteres** |
| `JWT_ISSUER` | Emisor esperado en el claim `iss` | `actu2as-api-gateway` |
| `JWT_EXPIRATION_SECONDS` | Vigencia del token JWT en segundos | `3600` |
| `AUTH_ADMIN_USER` / `AUTH_ADMIN_PASSWORD` | Credenciales del rol `ADMINISTRADOR` | Definidas en `.env` |
| `AUTH_USER_USER` / `AUTH_USER_PASSWORD` | Credenciales del rol `USUARIO` | Definidas en `.env` |
| `RATE_LIMIT_LOGIN_PER_MIN` | Límite de intentos en `/api/auth/login` por IP/min | `5` |
| `RATE_LIMIT_API_PER_MIN` | Límite general en `/api/**` por IP/min | `60` |

---

## Despliegue con Docker Compose

Desde la carpeta raíz `microservices_jimenez_molina/`:

1. **Validar la configuración:**
   ```bash
   docker compose config --quiet
   ```
2. **Construir las imágenes y levantar todos los servicios:**
   ```bash
   docker compose up -d --build
   ```
3. **Verificar que los 7 contenedores estén activos:**
   ```bash
   docker compose ps
   ```

---

## Carga Inicial de Datos de Prueba (Solo Primera Vez)

El repositorio incluye [seed.mjs](./seed.mjs) en la raíz del proyecto para poblar automáticamente las tres bases de datos a través del API Gateway:
- **PostgreSQL (`servicio-cliente`):** 5 clientes de prueba.
- **SQLite (`servicio-producto`):** 6 productos de prueba.
- **MongoDB (`servicio-factura`):** 3 facturas con sus respectivos detalles (validando clientes, productos y cálculo de totales en el servidor con propagación de JWT).

### Ejecución
Con los contenedores levantados (`docker compose up -d`), ejecuta:

```bash
node seed.mjs
```

### Comportamiento de ejecución única (idempotente)
- **Primera vez (bases de datos vacías):** autentica al usuario `ADMINISTRADOR` configurado en `.env` e inserta todos los registros iniciales en los 3 servicios.
- **Ejecuciones posteriores:** el script consulta previamente `/api/clientes`, `/api/productos` y `/api/facturas`; si detecta registros existentes, **omite la inserción sin crear duplicados** y muestra el conteo actual.

---

## Acceso a la Aplicación y Endpoints API

- **Aplicación Web (Frontend Angular):** `http://localhost:8080`
- **API Gateway:** `http://localhost:3000`

### Endpoints disponibles (a través del API Gateway)

| Servicio | Método | Endpoint | Acceso / Roles |
|---|---|---|---|
| **Auth** | `POST` | `/api/auth/login` | Público (con Rate Limit estricto) |
| **Auth** | `GET` | `/api/auth/me` | Autenticado (`ADMINISTRADOR`, `USUARIO`) |
| **Clientes** | `GET` | `/api/clientes` · `/api/clientes/:id` | `ADMINISTRADOR`, `USUARIO` |
| **Clientes** | `POST` / `PUT` / `PATCH` / `DELETE` | `/api/clientes` · `/api/clientes/:id` | Solo `ADMINISTRADOR` |
| **Productos** | `GET` | `/api/productos` · `/api/productos/:codigo` | `ADMINISTRADOR`, `USUARIO` |
| **Productos** | `POST` / `PUT` / `PATCH` / `DELETE` | `/api/productos` · `/api/productos/:codigo` | Solo `ADMINISTRADOR` |
| **Facturas** | `GET` | `/api/facturas` · `/api/facturas/:codigo` | `ADMINISTRADOR`, `USUARIO` |
| **Facturas** | `POST` | `/api/facturas` · `/api/facturas/:codigo/detalles` | `ADMINISTRADOR`, `USUARIO` |
| **Facturas** | `PATCH` / `DELETE` | `/api/facturas/:codigo` · `/api/facturas/:codigo/detalles/:id` | Solo `ADMINISTRADOR` |

---

## Medidas de Seguridad Implementadas (Paso 19)

| N.º | Medida | Tipo | Componentes | Resumen Técnico |
|---|---|---|---|---|
| **#1** | **Autenticación mediante JWT** | Obligatoria | Gateway, 3 microservicios, Frontend | Tokens estándar RFC 7519 (`HS256`, verificación de firma en tiempo constante, `iss`, `iat`, `exp`) y contraseñas hasheadas con `PBKDF2WithHmacSHA256` (120 000 iteraciones). **Defensa en profundidad:** cada microservicio valida el JWT de forma independiente y `servicio-factura` propaga el encabezado `Authorization: Bearer <token>` hacia cliente y producto. |
| **#2** | **Autorización basada en roles (RBAC)** | Obligatoria | Gateway, 3 microservicios, Frontend | Control de permisos diferenciado para `ADMINISTRADOR` y `USUARIO` en `RbacAuthorizationFilter` y replicado en los guards/middlewares de cada microservicio (`403 Forbidden`), además de interfaz adaptada por rol en Angular. |
| **#3** | **Limitación de solicitudes (Rate Limiting)** | Adicional | API Gateway, Nginx | `RateLimitingWebFilter` con ventana deslizante de 60 s (`5 req/min` en login y `60 req/min` en API) devolviendo `429 Too Many Requests`, `Retry-After` y `X-RateLimit-*`, reforzado con `limit_req` en Nginx. |
| **#4** | **Validación y sanitización de datos** | Adicional | 3 microservicios, Frontend | Listas blancas contra *mass assignment*, bloqueo de etiquetas HTML/XSS, `extra="forbid"` en Pydantic, bloqueo recursivo de operadores NoSQL (`$`, `.`, `__proto__`) y cálculo de totales protegido en servidor. |
| **#5** | **Gestión segura de secretos y credenciales** | Adicional | Docker Compose, `.env`, `.gitignore` | Eliminación de claves hardcodeadas; variables obligatorias `${VAR:?...}` cargadas desde `.env` (ignorado por Git) y plantillas `.env.example` limpias. |
| **#9** | **Protección de contenedores y redes Docker** | Adicional | 5 Dockerfiles, `.dockerignore`, Docker Compose | Ejecución con usuarios no-root en todos los servicios de aplicación, `no-new-privileges:true`, `cap_drop: ALL`, límites `mem_limit`/`pids_limit`, volumen persistente `producto_data` y red privada sin puertos internos expuestos. |

---

## Pruebas de Verificación

```bash
# 1. Acceso sin token -> 401 Unauthorized
curl -i http://localhost:3000/api/clientes

# 2. Autenticación JWT -> 200 OK (retorna accessToken)
curl -s -X POST http://localhost:3000/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"username":"admin","password":"TU_PASSWORD_ADMIN"}'

# 3. Verificar usuarios no-root en los contenedores
docker exec api-gateway id
docker exec servicio-cliente id
docker exec servicio-producto id
docker exec servicio-factura id
docker exec frontend id

# 4. Verificar Zero-Trust interno (llamada directa sin JWT -> 401)
docker exec servicio-factura node -e "fetch('http://servicio-cliente:3001/api/clientes').then(async r=>console.log(r.status, await r.text()))"
```

---

## Comandos Útiles de Docker

```bash
# Levantar en segundo plano reconstruyendo imágenes
docker compose up -d --build

# Ver estado de contenedores y puertos publicados
docker compose ps

# Ver registros en tiempo real de todos o de un servicio específico
docker compose logs -f
docker compose logs -f api-gateway

# Detener los contenedores conservando los datos persistentes
docker compose down
```

> **Importante:** Evita ejecutar `docker compose down -v` en uso habitual, ya que elimina los volúmenes persistentes de PostgreSQL (`postgres_data`), SQLite (`producto_data`) y MongoDB (`mongo_data`).
