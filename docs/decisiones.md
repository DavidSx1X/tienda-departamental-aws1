# Documento de decisiones de diseño

Proyecto Final · Tienda Departamental en AWS · Bases de Datos en la Nube (UPV)
Docente: Luis Roberto Flores de la Fuente
Equipo: David Salvador Contreras Grimaldo, Ulises Gael Zamarripa Villanueva y Angel Thomas Nuñez Hernandez

## 1. Principio general

La tienda se dividió en tres servicios independientes. Cada uno es dueño de su base de datos y ningún servicio consulta la base de otro: se comunican únicamente por su API HTTP a través de las IP privadas de la VPC. Cada tipo de base de datos se asignó al problema para el que es más adecuado:

| Servicio | Base de datos | Problema que resuelve | Por qué esa base |
| --- | --- | --- | --- |
| Catálogo y reseñas | MongoDB 7 | Productos con atributos distintos según su tipo; reseñas que crecen sin límite | Modelo de documentos flexible, validado con `$jsonSchema`; un producto completo se lee en una sola operación |
| Caché del catálogo | Redis 7 (sin persistencia) | Lecturas repetidas del catálogo | Acceso en memoria con TTL nativo; si se pierde, se reconstruye desde MongoDB |
| Carrito y sesiones | Redis 7 (AOF) | Datos efímeros, de escritura frecuente y con expiración | Estructuras HASH con `EXPIRE`; operaciones atómicas por campo |
| Órdenes e inventario | PostgreSQL 16 | Compra que debe ser todo o nada, sin inventario negativo | Transacciones ACID, llaves foráneas, `CHECK` y candados de fila |

## 2. Qué dato vive en cada base de datos

| Dato | Dónde vive | Justificación |
| --- | --- | --- |
| Producto (nombre, marca, precio, categoría, atributos por tipo) | MongoDB `productos` | Los atributos cambian por tipo: un refrigerador tiene capacidad y eficiencia; una camisa, talla y material. En SQL obligaría a muchas columnas nulas o a un modelo EAV difícil de consultar. |
| Árbol de categorías | MongoDB `categorias` | Patrón de ancestros: filtrar "todo lo de Línea blanca" es una consulta con índice sobre un arreglo. |
| Reseñas | MongoDB `resenas` | Crecen sin límite y se consultan paginadas; viven en su propia colección. |
| Existencias (inventario) | PostgreSQL `inventario` | Se modifican dentro de la transacción de compra; requieren consistencia fuerte. El catálogo las consulta en vivo por API. |
| Clientes y contraseñas (bcrypt) | PostgreSQL `clientes` | Se ligan con llave foránea a las órdenes; el correo es único. |
| Órdenes y renglones | PostgreSQL `ordenes`, `orden_detalle` | Registro contable: debe ser exacto, auditable e íntegro. |
| Movimientos de inventario | PostgreSQL `movimientos_inventario` | Bitácora de entradas y salidas; cada salida se liga a una orden. |
| Sesión de usuario | Redis del carrito `sesion:{token}` | Dato temporal: expira a los 30 min sin actividad. |
| Carrito | Redis del carrito `carrito:{cliente_id}` | Cambia en cada clic; no necesita transacciones complejas; expira a los 7 días. |
| Copias de lectura del catálogo | Redis de caché `cat:v1:*` | Aceleran lecturas; pueden perderse sin consecuencia. |

El identificador común entre servicios es el **SKU**. No hay llave foránea entre bases de datos distintas: la coherencia se mantiene por API (por ejemplo, el carrito valida contra el catálogo y la compra contra el inventario).

## 3. Embeber o referenciar (MongoDB)

| Relación | Decisión | Motivo |
| --- | --- | --- |
| Producto → categoría | **Embebida** (`categoria: {slug, nombre, ruta}`) | Se muestra siempre con el producto y casi nunca cambia. `ruta` permite filtrar por categoría padre con el índice `ix_categoria_precio`. |
| Producto → atributos | **Embebidos** (`atributos: {...}`) | Pertenecen solo a ese producto y se leen juntos. Su forma se valida por tipo con `anyOf`. |
| Producto → reseñas | **Referenciadas** (`resenas.producto_sku`) más **patrón subset** | Las reseñas crecen sin límite (un documento no debe crecer indefinidamente). El producto guarda solo `calificacion {promedio, total}` y hasta 3 `resenas_recientes`, para que el detalle se lea en una sola operación. |
| Producto → existencias | **Fuera de MongoDB** | Las existencias cambian con cada compra y deben ser exactas: viven en PostgreSQL y se consultan en vivo. |
| Orden → nombre y precio del producto | **Copia (snapshot) en `orden_detalle`** | Si mañana cambia el precio en el catálogo, el historial muestra lo que el cliente realmente pagó. |

## 4. Qué se cachea, con qué llave y con qué TTL

Patrón **cache-aside**: el servicio de catálogo busca primero en Redis. Si no está (MISS), consulta MongoDB, guarda el resultado con TTL y lo devuelve. Cada respuesta indica su origen en el encabezado `X-Cache` (`HIT`, `MISS` o `BYPASS`).

| Qué se cachea | Llave | TTL | Invalidación |
| --- | --- | --- | --- |
| Detalle de producto | `cat:v1:producto:{sku}` | 600 s (10 min) | `DEL` al actualizar o dar de baja el producto |
| Listado filtrado (categoría, precio, texto, página) | `cat:v1:lista:{version}:{hash_filtros}` | 120 s (2 min) | `INCR cat:v1:listas:version`: las llaves de la versión anterior dejan de usarse y expiran solas |
| Primera página de reseñas | `cat:v1:resenas:{sku}:p1` | 300 s (5 min) | `DEL` al registrar una reseña |

Qué **no** se cachea y por qué:

- **Existencias:** cambian con cada compra; mostrar un dato viejo provocaría ventas sin inventario. El detalle las pide en vivo al servicio de órdenes (con 1 s de límite; si no responde, se muestran como `null`).
- **Carrito y órdenes:** son datos del cliente que deben ser exactos.

Los TTL se eligieron según qué tan seguido cambia cada dato: los listados combinan muchos productos y se renuevan más rápido; el detalle de un producto cambia poco y se invalida explícitamente al editarlo.

Configuración del Redis de caché: `maxmemory 64mb`, `maxmemory-policy allkeys-lru` y sin persistencia (`save ""`, `appendonly no`), porque todo su contenido se puede reconstruir desde MongoDB. El Redis del carrito, en cambio, usa `appendonly yes` (`appendfsync everysec`) y `noeviction`: perder un carrito sí afecta al cliente.

## 5. Tolerancia a fallos

| Falla | Comportamiento |
| --- | --- |
| Se cae el Redis de caché | El catálogo responde desde MongoDB con `X-Cache: BYPASS` (timeout de 0.3 s hacia Redis); el health check pasa a `degradado` con HTTP 200. Al volver Redis, la caché se llena sola. |
| Se cae MongoDB | El catálogo responde un error controlado (`503`) en formato `{"error": {"codigo", "mensaje"}}`. |
| El servicio de órdenes no responde al catálogo | El detalle se entrega con `existencias: null` en lugar de colgarse. |
| El catálogo no responde al carrito | El checkout se rechaza con `503 SERVICIO_NO_DISPONIBLE` y el carrito se conserva. |
| Órdenes rechaza la compra (sin existencias) | El carrito devuelve el `409` y **no** se vacía. |
| Doble clic en "Confirmar compra" | Candado `checkout:lock:{cliente}` (`SET NX EX 30`) más `clave_idempotencia` única en PostgreSQL. |

## 6. Seguridad e infraestructura

- VPC `10.0.0.0/16` con subred pública (`10.0.1.0/24`: gateway con Nginx, bastión SSH e instancia NAT) y subred privada (`10.0.2.0/24`: los tres servicios sin IP pública).
- Solo el puerto 80 del gateway está abierto a internet; el SSH (22) se limita a la IP del administrador.
- Los puertos de las APIs (3001–3003) solo aceptan tráfico desde el Security Group del gateway y de los otros servicios. Los puertos de las bases de datos se publican únicamente en `127.0.0.1` dentro de cada EC2.
- Las contraseñas se generan al desplegar y viven en archivos `.env` que nunca se suben al repositorio (solo `.env_example`). Las contraseñas de clientes se guardan con bcrypt.
- El servicio de órdenes se conecta con un usuario de base de datos con permisos mínimos (`APP_DB_USER`), no con el administrador.
- Instancias t3.micro (Amazon Linux 2023) en `us-east-1`; todo se elimina al final con `infra/aws/99_borrar_infra.sh`.
