# Estructura de llaves de Redis — Caché del catálogo y carrito

Responsable: Angel Thomas Nuñez Hernandez (capa de caché)
Código fuente: `servicios/carrito/redis/estructura_claves.redis`, `servicios/catalogo/redis/redis-cache.conf`, `servicios/carrito/redis/redis-carrito.conf`

Hay **dos instancias de Redis separadas**, una por servicio, porque cumplen funciones distintas.

| Instancia | EC2 | Función | Persistencia | Memoria |
| --- | --- | --- | --- | --- |
| `catalogo-redis-cache` | catálogo (10.0.2.10) | Caché cache-aside | Ninguna (`save ""`, `appendonly no`): todo se reconstruye desde MongoDB | `maxmemory 64mb`, `allkeys-lru` (desaloja lo menos usado) |
| `carrito-redis` | carrito (10.0.2.20) | Carritos y sesiones | AOF (`appendonly yes`, `appendfsync everysec`) + `save 300 10` | `maxmemory 128mb`, `noeviction` (nunca borra un carrito para hacer espacio) |

Ambas exigen contraseña (`requirepass`, leída del `.env`) y no publican su puerto fuera de la instancia.

## 1. Redis del carrito

| Llave | Tipo | Campos y valores | TTL | Operaciones |
| --- | --- | --- | --- | --- |
| `sesion:{token}` | HASH | `cliente_id`, `email`, `creada_en` | 1800 s (30 min), **deslizante** | `HSET` + `EXPIRE` al iniciar sesión; cada petición renueva el TTL; `DEL` al cerrar sesión |
| `carrito:{cliente_id}` | HASH | campo = SKU, valor = cantidad | 604800 s (7 días) | `HSET` agregar o cambiar cantidad, `HDEL` quitar, `HGETALL` consultar, `DEL` tras el checkout exitoso |
| `checkout:lock:{cliente_id}` | STRING | token de la sesión | 30 s | `SET ... NX EX 30`: evita dos confirmaciones simultáneas del mismo carrito |

Ejemplo:

```
HSET   sesion:9f8c2d1e-4b7a-4e33-a2c1-6b0f1d2e3a4b cliente_id 1 email mariana.lopez@correo.mx creada_en 2026-11-20T09:00:00-06:00
EXPIRE sesion:9f8c2d1e-4b7a-4e33-a2c1-6b0f1d2e3a4b 1800
HSET   carrito:1 REF-LG-GT32 1 CAM-OXF-AZM 2
EXPIRE carrito:1 604800
SET    checkout:lock:1 9f8c2d1e NX EX 30
```

El carrito guarda solo SKU y cantidad. Los precios se piden al catálogo cada vez que se consulta el carrito, así el total siempre está actualizado.

## 2. Redis de caché del catálogo (cache-aside)

| Llave | Tipo | Contenido | TTL | Invalidación |
| --- | --- | --- | --- | --- |
| `cat:v1:producto:{sku}` | STRING (JSON) | Detalle del producto, sin existencias | 600 s | `DEL` al actualizar o dar de baja |
| `cat:v1:lista:{version}:{hash}` | STRING (JSON) | Resultado de un listado; `hash` = SHA-1 (12 caracteres) de los filtros | 120 s | Cambio de versión |
| `cat:v1:resenas:{sku}:p1` | STRING (JSON) | Primera página de reseñas | 300 s | `DEL` al registrar una reseña |
| `cat:v1:listas:version` | STRING (entero) | Versión vigente de los listados | sin TTL | `INCR` en cada alta o cambio de producto |

Flujo de una lectura:

```
GET cat:v1:producto:REF-LG-GT32        -> existe: responde con X-Cache: HIT
                                       -> no existe: lee MongoDB, SET ... EX 600, responde con X-Cache: MISS
Redis no responde en 0.3 s             -> lee MongoDB y responde con X-Cache: BYPASS
```

Invalidación al actualizar el producto `REF-LG-GT32`:

```
DEL  cat:v1:producto:REF-LG-GT32 cat:v1:resenas:REF-LG-GT32:p1
INCR cat:v1:listas:version
```

Incrementar la versión es más barato y seguro que buscar y borrar todas las llaves de listados (no se usa `KEYS`). Las llaves de la versión anterior dejan de consultarse y expiran solas en 2 minutos.

El prefijo `v1` permite cambiar el formato de lo que se guarda en el futuro sin chocar con datos anteriores.

## 3. Verificación en AWS

```bash
# Llaves, contenido y TTL del carrito de un cliente (no muestra la contraseña)
~/tienda-departamental/pruebas/ver_redis_carrito.sh 2
```
