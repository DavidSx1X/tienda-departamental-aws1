# Reporte final — Proyecto Final: Solución de Tienda Departamental

Universidad Politécnica de Victoria · Ingeniería en Tecnologías de la Información e Innovación Digital
Materia: Bases de Datos en la Nube · Docente: Luis Roberto Flores de la Fuente · Diciembre de 2026

| Integrante | Roles | Módulos |
| --- | --- | --- |
| David Salvador Contreras Grimaldo | 1 + 5: infraestructura, seguridad, despliegue, integración, API y pruebas | `infra/`, `pruebas/`, `panel/` |
| Ulises Gael Zamarripa Villanueva | 2: capa relacional | `servicios/ordenes/` |
| Angel Thomas Nuñez Hernandez | 3 + 4: capa de documentos y capa de caché | `servicios/catalogo/`, `servicios/carrito/` |

## 1. Resumen

Se diseñó, implementó y desplegó en AWS una tienda departamental dividida en tres servicios independientes. Cada uno es dueño de su base de datos: **MongoDB** para el catálogo (productos con atributos variables y reseñas), **Redis** para el carrito, las sesiones y la caché del catálogo, y **PostgreSQL** para las órdenes y el inventario. Los servicios se comunican solo por API, tienen health check y responden con errores controlados ante fallas.

## 2. Entregables y dónde encontrarlos

| Entregable | Ubicación |
| --- | --- |
| Aplicación funcionando en EC2 | `http://<IP_GATEWAY>/api/{catalogo,carrito,ordenes}/` · Swagger en `/api/<servicio>/docs` |
| Código fuente con historial por integrante | Este repositorio (ramas `feat/*` y pull requests) |
| Diagrama de arquitectura | `docs/diagrama_arquitectura.png` |
| Documento de decisiones | `docs/decisiones.md` |
| Modelos de datos | `docs/modelos/postgresql.md`, `docs/modelos/mongodb.md`, `docs/modelos/redis.md` |
| Prueba de rendimiento | `docs/pruebas/rendimiento.md` · script `pruebas/rendimiento_cache.py` |
| Prueba de fallos | `docs/pruebas/fallos.md` |
| Comprobación de bases de datos y conexiones | `pruebas/comprobar_todo.sh` (sección 3.4) |
| Prueba de concurrencia | `docs/pruebas/concurrencia.md` · scripts `pruebas/prueba_concurrencia_bd.sh` y `pruebas/prueba_concurrencia_api.py` |
| Pruebas funcionales de la API | `pruebas/postman/`: colección general (25 peticiones) y colección del video (36 peticiones; el ensayo en AWS pasó 41 de 41 verificaciones) |
| Panel de pruebas y modelado | `panel/` (`python panel/servidor_panel.py`) |

## 3. Arquitectura

![Diagrama de arquitectura](diagrama_arquitectura.png)

| Componente | Ubicación | Puerto |
| --- | --- | --- |
| Gateway Nginx + bastión SSH + NAT | Subred pública 10.0.1.0/24 · 10.0.1.10 | 80 (internet), 22 (solo IP del equipo) |
| Servicio de catálogo + MongoDB 7 + Redis de caché | Subred privada 10.0.2.0/24 · 10.0.2.10 | 3001 (solo gateway y carrito) |
| Servicio de carrito + Redis 7 | 10.0.2.20 | 3002 (solo gateway) |
| Servicio de órdenes + PostgreSQL 16 | 10.0.2.30 | 3003 (gateway, carrito y catálogo) |

Instancias t3.micro con Amazon Linux 2023 en `us-east-1`. Las bases de datos corren en Docker y solo escuchan en `127.0.0.1` dentro de su instancia; ningún Security Group abre los puertos 5432, 27017 o 6379.

### 3.1 Tecnologías utilizadas

| Capa | Tecnología y versión | Uso |
| --- | --- | --- |
| Servicios (APIs) | Python 3.12, FastAPI 0.115, Uvicorn 0.32 | Los tres servicios REST con Swagger automático |
| Conectores | pymongo 4.10, redis-py 5.2, psycopg 3.2, httpx 0.28, bcrypt 4.2 | Acceso a las bases, llamadas entre servicios, contraseñas |
| Bases de datos | MongoDB 7, Redis 7 (dos instancias), PostgreSQL 16 | Catálogo; caché, sesiones y carritos; órdenes e inventario |
| Contenedores | Docker, Docker Compose | Cada servicio con su base de datos |
| Nube | AWS EC2, VPC, Security Groups, AWS CLI, CloudShell, Amazon Linux 2023 | Infraestructura creada y eliminada con scripts |
| Gateway | Nginx, iptables | Proxy inverso en el puerto 80 y NAT de la subred privada |
| Pruebas | Postman, Newman, Python, Bash | Pruebas funcionales, de rendimiento, de fallos y de concurrencia |
| Interfaces locales | HTML, CSS, JavaScript | Panel de pruebas y tienda web |
| Versiones | Git, GitHub | Ramas por integrante y pull requests |

### 3.2 Lenguajes por componente

| Lenguaje | Dónde se usa |
| --- | --- |
| Python | `servicios/*/app/main.py`, `pruebas/*.py`, `panel/`, `tienda-web/servidor_tienda.py` |
| SQL y PL/pgSQL | `servicios/ordenes/db/init/*.sql` (esquema, `confirmar_compra`, recomendaciones, semilla) |
| JavaScript | `servicios/catalogo/db/mongo-init/*.js` (mongosh), `panel/index.html`, `tienda-web/app.js` |
| Bash | `infra/aws/*.sh`, `infra/desplegar_servicios.sh`, `pruebas/*.sh` |
| HTML y CSS | `panel/`, `tienda-web/`, `docs/informe/` |
| Configuración | `docker-compose.yml`, `Dockerfile`, `infra/nginx/gateway.conf`, `redis/*.conf` |

### 3.3 Instancias y su función

| Instancia | Red | Qué ejecuta | Acceso permitido |
| --- | --- | --- | --- |
| `tienda-gateway` | Pública, 10.0.1.10 + IP pública | Nginx (puerta de entrada de las 3 APIs), bastión SSH, NAT | 80 desde internet; 22 solo IP del equipo |
| `tienda-catalogo` | Privada, 10.0.2.10 | API catálogo (3001), MongoDB 7, Redis 7 de caché | 3001 desde gateway y carrito; 22 desde gateway |
| `tienda-carrito` | Privada, 10.0.2.20 | API carrito (3002), Redis 7 con AOF | 3002 desde gateway; 22 desde gateway |
| `tienda-ordenes` | Privada, 10.0.2.30 | API órdenes (3003), PostgreSQL 16 | 3003 desde gateway, carrito y catálogo; 22 desde gateway |

Todas son t3.micro con Amazon Linux 2023 y 10 GB gp3 en `us-east-1`.

### 3.4 Creación y conexión de las bases de datos

El proyecto aplica el patrón *una base de datos por servicio*: cada servicio se conecta únicamente a su propia base, que corre en la misma instancia, y la comunicación entre servicios se realiza exclusivamente por HTTP. Ningún servicio accede de forma directa a la base de datos de otro.

**Creación.** Cada base de datos corre en un contenedor Docker definido en el `docker-compose.yml` de su servicio. La primera vez que se crea el contenedor, la imagen oficial ejecuta los scripts montados en `/docker-entrypoint-initdb.d`:

| Base | Scripts de inicialización | Qué crean |
| --- | --- | --- |
| PostgreSQL 16 | `servicios/ordenes/db/init/01…05` | Esquema `tienda` (tablas, llaves foráneas, `CHECK (existencias >= 0)`), función `confirmar_compra`, datos semilla, rol `ordenes_app` y existencias de los productos adicionales |
| MongoDB 7 | `servicios/catalogo/db/mongo-init/00…02` | Usuario `catalogo_app`, colecciones con validador `$jsonSchema`, índices, datos semilla y productos adicionales |
| Redis 7 (caché y carrito) | `redis/redis.conf` de cada servicio y `--requirepass` en `docker-compose.yml` | Contraseña desde `.env`, límite de memoria (64 MB caché, 128 MB carrito) y persistencia AOF solo en el carrito; las llaves se crean en tiempo de ejecución |

Los datos se guardan en volúmenes de Docker, por lo que sobreviven a reinicios. El script `pruebas/reiniciar_datos.sh` elimina los volúmenes (`docker compose down -v`) y vuelve a levantar los contenedores para regresar al estado inicial.

**Conexión de cada API con su base.** Docker Compose crea una red interna por instancia, y la API localiza su base por el nombre del servicio (`postgres`, `mongo`, `redis`, `redis-cache`) en lugar de una IP:

| Servicio | Base | Conector | Conexión | Tiempo límite |
| --- | --- | --- | --- | --- |
| Órdenes | PostgreSQL | psycopg 3 | `host=postgres port=5432 dbname=ordenes user=ordenes_app` | 2 s |
| Catálogo | MongoDB | pymongo | `mongodb://catalogo_app@mongo:27017/catalogo?authSource=catalogo` | 2 s |
| Catálogo | Redis de caché | redis-py | `redis-cache:6379` con contraseña | 0.3 s (si falla, se atiende sin caché) |
| Carrito | Redis | redis-py | `redis:6379` con contraseña | 0.5 s |

- **Credenciales fuera del código:** se definen en el archivo `.env` de cada instancia (excluido del repositorio), Docker Compose las entrega como variables de entorno y el código las lee con `os.getenv`.
- **Privilegio mínimo:** la API de órdenes usa `ordenes_app`, que solo puede consultar, insertar, actualizar y ejecutar funciones en el esquema `tienda` (sin permisos para modificar la estructura); en MongoDB, `catalogo_app` solo tiene `readWrite` sobre la base `catalogo`.
- **Bases no expuestas:** los puertos 5432, 27017 y 6379 se publican únicamente en `127.0.0.1`, de modo que no son accesibles ni siquiera desde otras instancias de la VPC. La administración se realiza por SSH a través del gateway con `docker exec`.

**Conexión entre servicios.** El gateway Nginx es la única entrada pública y reenvía cada ruta a su servicio en la subred privada (`/api/catalogo/` → 10.0.2.10:3001, `/api/carrito/` → 10.0.2.20:3002, `/api/ordenes/` → 10.0.2.30:3003). Los servicios se llaman entre sí con `httpx` y un tiempo límite; si el destino no responde, devuelven un error 503 controlado.

| Origen | Destino | Para qué |
| --- | --- | --- |
| Carrito | Órdenes | Validar credenciales al iniciar sesión y confirmar la compra |
| Carrito | Catálogo | Obtener nombre y precio vigente al agregar un producto |
| Catálogo | Órdenes | Recomendaciones "quienes compraron esto también compraron" |

Los Security Groups restringen estas rutas: el catálogo solo acepta al gateway y al carrito; el carrito, solo al gateway; órdenes, al gateway, al carrito y al catálogo, y el puerto 22 solo se abre desde el gateway.

**Flujo de una compra.** (1) El carrito envía las credenciales a órdenes, que las valida contra el hash bcrypt en PostgreSQL; el carrito guarda la sesión en Redis (`sesion:{token}`, 30 min). (2) Al agregar un producto, el carrito consulta el catálogo (MongoDB con caché en Redis) y guarda la partida en `carrito:{cliente_id}`. (3) En el checkout, el carrito toma un candado (`SET NX EX 30`) contra el doble envío y llama a órdenes, que ejecuta `confirmar_compra` en una sola transacción: crea la orden y descuenta las existencias solo si alcanzan; en caso contrario responde 409. Finalmente, el carrito se vacía.

**Verificación.** El script `pruebas/comprobar_todo.sh` comprueba desde CloudShell el estado de las instancias y contenedores, la respuesta de cada base, que sus puertos solo escuchen en `127.0.0.1` y no sean alcanzables desde el gateway, las conexiones entre servicios y el flujo completo a través del gateway.

## 4. Funcionalidades mínimas

| Funcionalidad | Endpoint | Estado |
| --- | --- | --- |
| Listar catálogo y filtrar por categoría y precio | `GET /api/catalogo/productos?categoria=&precio_min=&precio_max=` | Cumplida |
| Detalle de un producto | `GET /api/catalogo/productos/{sku}` | Cumplida |
| Registrar y consultar reseñas | `POST` y `GET /api/catalogo/productos/{sku}/resenas` | Cumplida |
| Agregar, modificar y eliminar productos del carrito | `POST /api/carrito/carrito/items`, `PATCH` y `DELETE /api/carrito/carrito/items/{sku}` | Cumplida |
| Confirmar la compra (orden + inventario + vaciar carrito) | `POST /api/carrito/carrito/checkout` | Cumplida |
| Historial de compras de un cliente | `GET /api/ordenes/clientes/{id}/ordenes` | Cumplida |
| Health check por servicio | `GET /api/{servicio}/health` | Cumplida |
| Extra: "quienes compraron esto también compraron" | `GET /api/ordenes/productos/{sku}/recomendaciones` | Cumplida |

## 5. Decisiones de diseño

Ver `docs/decisiones.md`. En resumen:

- Los productos viven en MongoDB porque sus atributos cambian por tipo; `$jsonSchema` con `anyOf` garantiza los campos obligatorios de cada tipo.
- Las reseñas se **referencian** en su propia colección y el producto guarda un **resumen embebido** (promedio, total y las 3 más recientes).
- La caché usa cache-aside con TTL de 10 min (detalle), 2 min (listados) y 5 min (reseñas), con invalidación por `DEL` y por versión de listados. Las existencias nunca se cachean.
- El carrito y las sesiones viven en Redis con expiración (7 días y 30 min deslizantes).
- La compra es una transacción de PostgreSQL con descuento condicional, candado de fila, idempotencia y `CHECK (existencias >= 0)`.

## 6. Resultados de las pruebas

### 6.1 Rendimiento (100 peticiones con y sin caché)

| Escenario | Promedio (ms) | p95 (ms) | X-Cache |
| --- | --- | --- | --- |
| Con caché | 3.75 | 4.87 | HIT 100 |
| Sin caché | 14.47 | 48.22 | BYPASS 100 |

Con caché, el promedio es 3.86 veces más rápido (−74.1 %) y el p95 9.9 veces mejor. Ninguna petición falló con Redis apagado. Medición desde CloudShell (`us-east-1`), 100 peticiones por escenario, 2 de diciembre de 2026.

### 6.2 Fallos

Al apagar el Redis de caché, el catálogo siguió respondiendo 200 con `X-Cache: BYPASS` y su health check pasó a `degradado`; al encenderlo, se recuperó solo (`MISS` → `HIT`). En la repetición del 2 de diciembre, monitoreada cada segundo con el panel, Redis estuvo apagado 14 s (22:44:23–22:44:36) sin una sola respuesta de error, y la caché volvió a responder `HIT` 3 s después de encenderse. Detalle en `docs/pruebas/fallos.md`.

### 6.3 Concurrencia

Dos compras simultáneas de la última pieza de `SAR-TFL-24`: una confirmada (201), otra rechazada (409 `SIN_EXISTENCIAS`), inventario final 0 y una sola orden nueva. La segunda transacción esperó el candado de la fila y fue rechazada al reevaluar la condición. Detalle en `docs/pruebas/concurrencia.md`.

| Prueba en AWS | Confirmada | Rechazada | Existencias finales | Órdenes nuevas |
| --- | --- | --- | --- | --- |
| PostgreSQL (A mantiene la transacción 3 s) | Orden 5 | B esperó 3.05 s el candado y recibió `SIN_EXISTENCIAS` | 0 | 1 |
| API (envío simultáneo, 0.2 ms de diferencia) | Orden 7, HTTP 201 | HTTP 409 `SIN_EXISTENCIAS` en 44.8 ms | 0 | 1 |

### 6.4 Pruebas funcionales con Postman (video de la Entrega 2)

Las pruebas funcionales se grabaron en video ejecutando, en orden, la colección `pruebas/postman/Video_Entrega2.postman_collection.json` contra la aplicación desplegada en AWS (`base_url` = IP pública del gateway). Antes de grabar se ejecutó `pruebas/reiniciar_datos.sh` para partir de los datos semilla. Cada petición incluye pruebas automáticas de Postman (código HTTP y, cuando aplica, encabezado `X-Cache` o valores de la respuesta); en la grabación, las 36 peticiones respondieron como se esperaba y se aprobaron todas sus verificaciones automáticas (en el ensayo previo en AWS también se aprobaron las 41 de 41).

| Escena | Peticiones | Qué se demuestra | Resultado obtenido |
| --- | --- | --- | --- |
| 2 · Estado (David) | 01–04 | Health check del gateway y de los tres servicios | HTTP 200 en las cuatro |
| 3 · Órdenes e inventario (Ulises) | 05–11 | Existencias de `SAR-TFL-24`; compra de 50 piezas rechazada sin modificar el inventario; compra de la última pieza; historial de Mariana; recomendaciones de la pantalla | 409 y existencias = 1; luego 201 y existencias = 0; 200 en historial y recomendaciones |
| 4 · Catálogo y caché (Angel) | 12–21 | Filtro de línea blanca hasta $16,000 (`MISS` → `HIT`); detalle del refrigerador (`MISS` → `HIT`); cambio de precio con invalidación (`MISS`); producto inválido rechazado por `$jsonSchema`; registro y consulta de reseñas | `X-Cache` según el caso; 422 en el producto inválido; 201 y 200 en reseñas |
| 5 · Carrito y compra (Angel) | 22–31 | Sesión de Jorge en Redis; agregar, modificar y quitar partidas; total del carrito; checkout; carrito vacío; orden en el historial | 201/200 en cada paso; total $11,597; carrito vacío tras la compra |
| 6 · Prueba de fallo (David) | 32–36 | Redis de caché apagado: el catálogo sigue respondiendo (`BYPASS`); al encenderlo se recupera solo | 200 con `BYPASS`; después `MISS` → `HIT` |

| # | Petición | Método y ruta | Verificación (aprobada) |
| --- | --- | --- | --- |
| 01 | Salud del gateway | `GET /health` | 200 |
| 02 | Salud del catálogo | `GET /api/catalogo/health` | 200 |
| 03 | Salud del carrito | `GET /api/carrito/health` | 200 |
| 04 | Salud de órdenes | `GET /api/ordenes/health` | 200 |
| 05 | Existencias del sartén | `GET /api/ordenes/inventario/SAR-TFL-24` | 200, existencias = 1 |
| 06 | Comprar 50 sartenes | `POST /api/ordenes/ordenes` | 409 `SIN_EXISTENCIAS` |
| 07 | Existencias sin cambios | `GET /api/ordenes/inventario/SAR-TFL-24` | 200, existencias = 1 |
| 08 | Comprar el último sartén | `POST /api/ordenes/ordenes` | 201 |
| 09 | Existencias (agotado) | `GET /api/ordenes/inventario/SAR-TFL-24` | 200, existencias = 0 |
| 10 | Historial de Mariana | `GET /api/ordenes/clientes/1/ordenes` | 200 |
| 11 | Recomendaciones de la pantalla | `GET /api/ordenes/productos/TV-SAM-55CU/recomendaciones` | 200 |
| 12 | Línea blanca hasta $16,000 | `GET /api/catalogo/productos?categoria=linea-blanca&precio_max=16000` | 200, `MISS` |
| 13 | Mismo filtro otra vez | igual a la 12 | 200, `HIT` |
| 14 | Detalle del refrigerador | `GET /api/catalogo/productos/REF-LG-GT32` | 200, `MISS` |
| 15 | Detalle de la camisa | `GET /api/catalogo/productos/CAM-OXF-AZM` | 200 |
| 16 | Refrigerador otra vez | `GET /api/catalogo/productos/REF-LG-GT32` | 200, `HIT` |
| 17 | Cambiar precio del refrigerador | `PUT /api/catalogo/productos/REF-LG-GT32` | 200 |
| 18 | Refrigerador con precio nuevo | `GET /api/catalogo/productos/REF-LG-GT32` | 200, `MISS` (caché invalidada) |
| 19 | Refrigerador sin capacidad | `POST /api/catalogo/productos` | 422 (`$jsonSchema`) |
| 20 | Registrar reseña | `POST /api/catalogo/productos/TV-SAM-55CU/resenas` | 201 |
| 21 | Consultar reseñas | `GET /api/catalogo/productos/TV-SAM-55CU/resenas` | 200 |
| 22 | Iniciar sesión (Jorge) | `POST /api/carrito/sesiones` | 201, token |
| 23 | Agregar 1 lavadora | `POST /api/carrito/carrito/items` | 201 |
| 24 | Agregar 3 camisas | `POST /api/carrito/carrito/items` | 201 |
| 25 | Cambiar camisas a 2 | `PATCH /api/carrito/carrito/items/CAM-OXF-BLL` | 200 |
| 26 | Agregar 1 pantalla | `POST /api/carrito/carrito/items` | 201 |
| 27 | Quitar la pantalla | `DELETE /api/carrito/carrito/items/TV-SAM-55CU` | 200 |
| 28 | Ver carrito | `GET /api/carrito/carrito` | 200, total $11,597 |
| 29 | Confirmar compra | `POST /api/carrito/carrito/checkout` | 201 |
| 30 | Ver carrito | `GET /api/carrito/carrito` | 200, vacío |
| 31 | Historial de Jorge | `GET /api/ordenes/clientes/2/ordenes` | 200 |
| 32 | Catálogo con Redis apagado | `GET /api/catalogo/health` | 200 (`degradado`) |
| 33 | Laptop con Redis apagado | `GET /api/catalogo/productos/LAP-LEN-IP3` | 200, `BYPASS` |
| 34 | Catálogo con Redis encendido | `GET /api/catalogo/health` | 200 |
| 35 | Detalle de la laptop | `GET /api/catalogo/productos/LAP-LEN-IP3` | 200, `MISS` |
| 36 | Laptop otra vez | `GET /api/catalogo/productos/LAP-LEN-IP3` | 200, `HIT` |

Entre las peticiones 31 y 32 se apagó el contenedor `catalogo-redis-cache` desde CloudShell (`docker stop`), y entre la 33 y la 34 se volvió a encender (`docker start`). En la escena 5 se mostró además el contenido del carrito en Redis con `pruebas/ver_redis_carrito.sh`, sin exponer la contraseña.

## 7. Seguridad y costos

- Ningún archivo `.env`, llave `.pem` o archivo de salida de AWS está en el repositorio; cada servicio tiene su `.env_example` sin datos.
- Contraseñas de clientes con bcrypt; usuario de base de datos de la aplicación con permisos mínimos.
- Al terminar las presentaciones se ejecuta `infra/aws/99_borrar_infra.sh`, que elimina instancias, Security Groups, subredes y VPC.

## 8. Conclusiones generales

1. **Cada base de datos resolvió el problema para el que es más adecuada.** MongoDB permitió guardar productos con atributos distintos sin columnas vacías y, con `$jsonSchema`, sin perder control sobre los datos. Redis resolvió lo efímero y lo que se lee mucho (carrito, sesiones y caché). PostgreSQL garantizó lo que no puede fallar: la compra y el inventario.
2. **La separación en servicios exige diseñar los fallos.** Como ningún servicio lee la base de otro, cada llamada entre servicios necesita un límite de tiempo y una respuesta controlada. La prueba de fallos mostró que perder la caché solo degrada el rendimiento, no la disponibilidad.
3. **La caché aporta más estabilidad que velocidad pura.** El promedio mejoró 3.86 veces, pero el p95 mejoró 9.9 veces: con caché los tiempos son predecibles. Esa ganancia cuesta un posible desfase de hasta el TTL, que se controla con la invalidación al actualizar.
4. **La consistencia del inventario la garantiza la base de datos, no la aplicación.** El `UPDATE` condicional, el candado de fila y el `CHECK (existencias >= 0)` evitaron ventas dobles incluso con dos compras enviadas con 0.2 ms de diferencia.
5. **Mejoras para un entorno productivo:** usar servicios administrados (RDS PostgreSQL, ElastiCache y DocumentDB o MongoDB Atlas) con respaldos automáticos y réplicas; un balanceador con HTTPS en lugar de un solo gateway; varias instancias por servicio, y monitoreo con CloudWatch.

`[REVISAR Y AJUSTAR EN EQUIPO]`
