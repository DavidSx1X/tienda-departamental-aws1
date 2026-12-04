# Prueba de rendimiento: catálogo con caché y sin caché

Responsable: Angel Thomas Nuñez Hernandez (capa de caché y medición de tiempos)
Script: `pruebas/rendimiento_cache.py` (Python 3, solo biblioteca estándar)

## 1. Objetivo

Comparar el tiempo de respuesta del catálogo cuando la respuesta sale de Redis (caché) contra cuando sale directamente de MongoDB, con 100 peticiones al mismo endpoint en cada escenario.

## 2. Metodología

| Parámetro | Valor |
| --- | --- |
| Endpoint | `GET /api/catalogo/productos?categoria=linea-blanca&precio_max=16000` (listado filtrado, 3 productos) |
| Peticiones por escenario | 100, secuenciales (una termina antes de enviar la siguiente) |
| Origen de las peticiones | AWS CloudShell (`us-east-1`), a través del gateway Nginx |
| Escenario **con caché** | Redis de caché encendido; una petición previa de calentamiento. Respuestas esperadas: `X-Cache: HIT` |
| Escenario **sin caché** | Redis de caché apagado (`docker stop catalogo-redis-cache`). Cada petición consulta MongoDB. Respuestas esperadas: `X-Cache: BYPASS` |
| Métricas | Promedio, mediana, mínimo, máximo, percentil 95 (p95) y desviación estándar, en milisegundos |

Ejecución (CloudShell, con los alias SSH del proyecto):

```bash
python3 ~/tienda-departamental/pruebas/rendimiento_cache.py --controlar-redis
```

El script enciende Redis, calienta la caché, mide 100 peticiones con caché, apaga Redis, mide 100 peticiones sin caché, vuelve a encender Redis y guarda los resultados en `pruebas/resultados/rendimiento_<fecha>.json`, `.csv`, `.md` y `.svg` (gráfica).

El mismo experimento puede repetirse desde el panel local (`panel/`, pestaña "Prueba de rendimiento"); en ese caso los tiempos incluyen la latencia de internet hasta AWS.

## 3. Resultados

Fecha de la medición: 2 de diciembre de 2026, 22:33 (hora del centro de México) · Origen: AWS CloudShell (`us-east-1`)

| Escenario | Peticiones | Promedio (ms) | Mediana (ms) | Mín (ms) | Máx (ms) | p95 (ms) | X-Cache | HTTP |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Con caché (Redis) | 100 | 3.75 | 3.30 | 2.91 | 27.54 | 4.87 | HIT 100 | 200 ×100 |
| Sin caché (MongoDB) | 100 | 14.47 | 8.41 | 6.69 | 139.94 | 48.22 | BYPASS 100 | 200 ×100 |

| Comparación | Sin caché / con caché | Ahorro por petición |
| --- | --- | --- |
| Promedio | **3.86×** | 10.72 ms (−74.1 %) |
| Mediana | 2.55× | 5.11 ms (−60.8 %) |
| p95 | **9.90×** | 43.35 ms (−89.9 %) |

Gráfica: `pruebas/resultados/rendimiento_20261203_043358.svg`

![Tiempo de respuesta con y sin caché](../../pruebas/resultados/rendimiento_20261203_043358.svg)

Salida de la terminal:

```
$ python3 ~/tienda-departamental/pruebas/rendimiento_cache.py --controlar-redis
Gateway: http://184.198.172.136
Ruta:    /api/catalogo/productos?categoria=linea-blanca&precio_max=16000
Peticiones por escenario: 100

1) Redis de caché encendido y caché caliente
   docker start catalogo-redis-cache -> catalogo-redis-cache
2) Midiendo CON caché ...
3) Apagando el Redis de caché
   docker stop catalogo-redis-cache -> catalogo-redis-cache
4) Midiendo SIN caché (MongoDB directo) ...
5) Encendiendo de nuevo el Redis de caché
   docker start catalogo-redis-cache -> catalogo-redis-cache
   catálogo: redis_cache = ok

| Escenario | Peticiones | Promedio (ms) | Mediana (ms) | Mín (ms) | Máx (ms) | p95 (ms) | X-Cache | HTTP |
| Con caché (Redis) | 100 | 3.75 | 3.3 | 2.91 | 27.54 | 4.87 | HIT 100 | 200 ×100 |
| Sin caché (MongoDB) | 100 | 14.47 | 8.41 | 6.69 | 139.94 | 48.22 | BYPASS 100 | 200 ×100 |

Relación de promedios (sin caché / con caché): 3.86×; la caché cambia el tiempo promedio en -74.1 %.
```

## 4. Conclusiones

1. **La caché reduce el tiempo de respuesta en 74 %.** El promedio bajó de 14.47 ms a 3.75 ms (3.86 veces más rápido) y la mediana de 8.41 ms a 3.30 ms. Las 100 respuestas del escenario con caché fueron `HIT` y las 100 del escenario sin caché fueron `BYPASS`, así que la comparación mide exactamente el efecto de Redis.
2. **La mayor ganancia está en la estabilidad.** El p95 bajó de 48.22 ms a 4.87 ms (9.9 veces) y el máximo de 139.94 ms a 27.54 ms. Sin caché, cada petición depende de MongoDB (`count_documents` + `find` con orden por precio y conversión de Decimal128 y fechas a JSON), y algunas tardan mucho más que otras. Con caché, el servicio hace un solo `GET` en memoria y devuelve el JSON ya armado, con tiempos casi constantes.
3. **El piso de unos 3 ms es la red y el gateway.** El mínimo con caché (2.91 ms) corresponde al viaje CloudShell → Nginx → EC2 privado → Redis. Esa parte es común a ambos escenarios, por eso la mejora del tiempo total es de 3.86× aunque la consulta en sí se acelere más.
4. **MongoDB ya es rápido gracias al índice.** Sin caché, la mediana fue de solo 8.41 ms porque el filtro usa `ix_categoria_precio`. Con tres productos en el resultado la diferencia es moderada; con un catálogo más grande y más usuarios simultáneos, la ventaja de la caché crecería, porque Redis no depende del tamaño de la consulta.
5. **La caché no es un punto único de falla.** Con Redis apagado no hubo un solo error: las 100 peticiones respondieron 200 directamente desde MongoDB. Al encender Redis, el health check volvió a `ok` sin reiniciar el servicio.
6. **Costo de la caché.** Un listado puede mostrar datos con hasta 2 minutos de antigüedad (TTL), salvo cuando se modifica un producto, porque la invalidación por versión crea llaves nuevas de inmediato. Las existencias nunca se cachean.
