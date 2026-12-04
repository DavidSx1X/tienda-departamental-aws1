# Prueba de fallos: caída y recuperación del Redis de caché

Responsable: David Salvador Contreras Grimaldo (integración y pruebas)
Herramientas: CloudShell (SSH al EC2 de catálogo), colección de Postman `Video_Entrega2` (peticiones 32 a 36) y panel local (pestaña "Prueba de fallos").

## 1. Objetivo

Comprobar que, si falla una dependencia (el Redis de caché del catálogo), el sistema responde con un estado controlado en lugar de quedarse colgado, y que se recupera solo cuando la dependencia regresa.

## 2. Procedimiento

| Paso | Acción | Comando o petición |
| --- | --- | --- |
| 1 | Estado normal | `GET /api/catalogo/health` |
| 2 | Apagar el contenedor de Redis | `ssh catalogo 'docker stop catalogo-redis-cache'` |
| 3 | Revisar el health check | `GET /api/catalogo/health` |
| 4 | Consultar un producto | `GET /api/catalogo/productos/LAP-LEN-IP3` (ver encabezado `X-Cache`) |
| 5 | Encender Redis | `ssh catalogo 'docker start catalogo-redis-cache'` |
| 6 | Revisar el health check | `GET /api/catalogo/health` |
| 7 | Consultar el producto dos veces | `GET /api/catalogo/productos/LAP-LEN-IP3` ×2 |

## 3. Resultados observados (ensayo del 27 de noviembre de 2026 en AWS)

| Paso | Resultado |
| --- | --- |
| 2 | `docker stop` responde `catalogo-redis-cache` |
| 3 | HTTP **200** con `"status": "degradado"`, `"mongodb": "ok"`, `"redis_cache": "no disponible (se atiende sin caché)"` |
| 4 | HTTP **200**, producto completo, `X-Cache: BYPASS` |
| 5 | `docker start` responde `catalogo-redis-cache` |
| 6 | HTTP 200 con `"status": "ok"` y `"redis_cache": "ok"` |
| 7 | Primera consulta `X-Cache: MISS` (la caché estaba vacía), segunda `X-Cache: HIT` |

Respuesta del health check con Redis apagado:

```json
{"status":"degradado","servicio":"catalogo","dependencias":{"mongodb":"ok","redis_cache":"no disponible (se atiende sin caché)"},"uptime_s":186}
```

### Repetición con el panel de monitoreo (2 de diciembre de 2026, 22:44)

El panel consultó cada segundo, desde la laptop del equipo, el health check del catálogo y el detalle de `LAP-LEN-IP3` mientras se apagaba y encendía Redis desde CloudShell.

| Intervalo | Health del catálogo | `redis_cache` | Detalle HTTP | X-Cache |
| --- | --- | --- | --- | --- |
| Antes de 22:44:23 | ok | ok | 200 | HIT |
| 22:44:23 – 22:44:36 (Redis apagado) | **degradado** | no disponible (se atiende sin caché) | **200** en todas las consultas | **BYPASS** |
| 22:44:37 (Redis encendido) | ok | ok | 200 | **MISS** (caché vacía) |
| 22:44:40 en adelante | ok | ok | 200 | **HIT** |

Resultado: ninguna respuesta 5xx ni tiempo agotado durante la falla; recuperación automática unos segundos después de `docker start`, sin reiniciar el servicio.

Los tiempos de la columna del panel (entre 135 y 180 ms, con algunos picos cercanos a 1.15 s) incluyen la red doméstica hasta AWS. Los picos aparecen tanto con Redis encendido como apagado, por lo que no se deben a la caída de Redis.

Línea de tiempo del panel:

![Panel: línea de tiempo de la prueba de fallos](img/fallos_panel_linea_tiempo.png)

Comandos ejecutados en CloudShell (al final de la captura: `docker stop` y `docker start`):

![CloudShell: docker stop y docker start del Redis de caché](img/cloudshell_concurrencia_y_fallos.png)

## 4. Por qué el sistema no se cae

- El cliente de Redis del catálogo tiene un límite de **0.3 s** para conectar y para responder (`socket_connect_timeout` y `socket_timeout`). Si Redis no contesta, la función de caché devuelve "no hay dato" en lugar de lanzar un error.
- Cuando no se puede leer ni guardar en caché, el servicio consulta MongoDB y marca la respuesta como `BYPASS`.
- El health check distingue dependencias: si MongoDB funciona y solo Redis falla, el servicio sigue sirviendo (`degradado`, HTTP 200). Si MongoDB falla, responde `503` con un error controlado.
- Al regresar Redis no hace falta reiniciar nada: la siguiente lectura vuelve a llenar la caché (`MISS`) y las posteriores salen de memoria (`HIT`). Como el Redis de caché no tiene persistencia, regresa vacío, y eso no es un problema porque todo se reconstruye desde MongoDB.

## 5. Otras fallas controladas (comportamiento implementado)

| Falla | Respuesta |
| --- | --- |
| MongoDB no responde | `503 BD_NO_DISPONIBLE` |
| El servicio de órdenes no responde al catálogo | El detalle se entrega con `existencias: null` (límite de 1 s) |
| El catálogo no responde al carrito durante el checkout | `503 SERVICIO_NO_DISPONIBLE`; el carrito se conserva |
| Token de sesión ausente o expirado | `401 SIN_SESION` |

## 6. Conclusión

La caída del Redis de caché degrada el rendimiento, pero no la disponibilidad: el catálogo siguió respondiendo 200 con datos correctos durante la falla y se recuperó automáticamente al volver Redis, sin intervención manual y sin reiniciar el servicio.
