# Servicio de facturación

Aplicación web en Angular y CSS para consultar clientes, productos y facturas. La interfaz usa una barra de navegación superior, buscador de funciones y pantallas independientes para los listados y los formularios de alta/edición, con un diseño aquamarine y blanco.

## Funcionalidades

- **Clientes:** listado con búsqueda, registro y actualización de nombre, dirección y teléfono.
- **Productos:** listado con búsqueda, registro, edición y eliminación; validación de nombre, precio y existencias.
- **Facturación:** selección de cliente y productos, cantidades, fecha, descuento e IVA; cálculo automático de subtotal y total; consulta de facturas y sus detalles.
- **Validaciones y mensajes:** se informan los errores del servidor, problemas de conexión y resultados de las operaciones.

El servicio de facturas espera un código numérico y calcula el total al agregar cada detalle. En este formulario, descuento e IVA se envían como **montos**, de acuerdo con el cálculo que realiza el microservicio.

## API Gateway

El frontend consume exclusivamente rutas del API Gateway, usando URLs relativas bajo `/api`:

- `/api/clientes`
- `/api/productos`
- `/api/facturas`

En desarrollo, el proxy de Angular reenvía `/api` a `http://localhost:3000`. En Docker, Nginx reenvía esas solicitudes al servicio `api-gateway` dentro de la red de Compose; el navegador no se conecta directamente a los microservicios.

## Ejecución local

Desde `frontend`:

```bash
npm ci
npm start
```

Abre `http://localhost:4200`. El API Gateway debe estar disponible en `http://localhost:3000`.

## Ejecución con Docker Compose

Desde la carpeta raíz del repositorio:

```bash
docker compose up --build
```

Abre `http://localhost:8080`. El frontend se construye como una aplicación estática y se sirve con Nginx. El API Gateway continúa disponible en `http://localhost:3000`.
