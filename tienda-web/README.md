# Tienda web — Almacenes Victoria

Interfaz de cliente con apariencia de aplicación para la tienda departamental del proyecto. Usa la API real de los tres servicios a través del gateway de AWS. Si AWS no responde, cambia sola a un **modo demo** que funciona en el navegador con los mismos datos semilla.

> Proyecto académico. El pago es **simulado**: los datos de la tarjeta solo se validan en el navegador, no se envían a ningún servidor y no se guardan.

## Cómo ejecutarla

Desde la raíz del repositorio (Python 3.8+, sin dependencias):

```bash
python tienda-web/servidor_tienda.py
```

Abrir `http://127.0.0.1:8090`. Para otro gateway: `--base http://IP_GATEWAY` o la variable `TIENDA_BASE_URL`. Para otro puerto: `--puerto`.

El servidor local sirve la página y reenvía `/api/...` al gateway sin modificar nada (método, cuerpo, token `Bearer`, código de respuesta y `X-Cache`), para evitar problemas de CORS en el navegador. Escucha solo en `127.0.0.1`.

## Qué usa de cada servicio

| Pantalla | Endpoints | Base de datos |
| --- | --- | --- |
| Catálogo, filtros y búsqueda | `GET /api/catalogo/categorias`, `GET /api/catalogo/productos?categoria=&precio_min=&precio_max=&q=` | MongoDB + caché Redis |
| Insignias de existencias | `GET /api/ordenes/inventario` | PostgreSQL |
| Detalle (atributos dinámicos, galería de 3 vistas) | `GET /api/catalogo/productos/{sku}` (muestra el `X-Cache`) | MongoDB + Redis + existencias de PostgreSQL |
| Reseñas | `GET` y `POST /api/catalogo/productos/{sku}/resenas` | MongoDB |
| "Quienes compraron esto también compraron" | `GET /api/ordenes/productos/{sku}/recomendaciones` | PostgreSQL |
| Inicio y cierre de sesión | `POST` y `DELETE /api/carrito/sesiones` | Redis (sesión con TTL de 30 min) |
| Carrito | `GET /api/carrito/carrito`, `POST /carrito/items`, `PATCH` y `DELETE /carrito/items/{sku}` | Redis (carrito con TTL de 7 días) |
| Pago simulado y confirmación | `POST /api/carrito/carrito/checkout` | Redis → PostgreSQL (transacción) |
| Mis pedidos | `GET /api/ordenes/clientes/{id}/ordenes` | PostgreSQL |

## Reglas de sesión

- Sin sesión se puede navegar y armar un **carrito de invitado** (en el navegador).
- **No se puede pagar ni entrar a `#/pago` sin iniciar sesión**: aparece un aviso y se abre el inicio de sesión o el registro. Al entrar, el carrito de invitado se pasa al carrito del cliente en Redis y se regresa al pago.
- Reseñas y pedidos también requieren sesión.
- Si el token expira (30 min sin actividad), se avisa y se pide entrar otra vez.

## Pago simulado

| Campo | Validación |
| --- | --- |
| Titular | Al menos 3 caracteres, solo letras |
| Número de tarjeta | Exactamente **17 dígitos**; se muestra en grupos `0000 0000 0000 0000 0` |
| Vencimiento | `MM/AA`, mes de 01 a 12, no vencida (último día del mes) y no más de 15 años adelante |
| CVV | 3 o 4 dígitos, campo oculto |

Al confirmar, los campos se borran de inmediato y se llama al checkout real: se crea la orden y se descuenta el inventario en PostgreSQL. El recibo muestra solo los últimos 4 dígitos y un número de autorización simulado.

## Registro de clientes

El backend actual **no tiene endpoint de registro**: solo existe `POST /clientes/autenticar`. La pantalla de registro valida los datos y llama a `POST /api/ordenes/clientes`; si el servidor responde 404 o 405, explica que el registro no está disponible y ofrece las cuentas de prueba o el modo demo. En el **modo demo** el registro sí funciona (la contraseña se guarda como hash SHA-256 en el navegador).

## Estilos

Tres paletas en `estilos.css`, que se cambian desde **Mi cuenta**: *Boutique frambuesa* (por defecto), *Medianoche y oro* y *Esmeralda y arena*. Las fotos de producto son ilustraciones SVG originales (`ilustraciones.js`), con tres vistas por artículo: frontal, detalle y en uso. No dependen de imágenes externas ni de logotipos de marcas.

## Archivos

| Archivo | Contenido |
| --- | --- |
| `servidor_tienda.py` | Servidor local y proxy hacia el gateway |
| `index.html` | Estructura de la aplicación |
| `estilos.css` | Estilos y paletas |
| `app.js` | Lógica: enrutador, vistas, sesión, carrito, pago simulado y animación del inicio de sesión |
| `ilustraciones.js` | Ilustraciones SVG de cada producto |
| `datos_demo.js` | Copia de los datos semilla para el modo demo |
