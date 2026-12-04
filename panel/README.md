# Panel local de pruebas y modelado

Página ligera para la demostración: revisa el health check de los tres servicios, ejecuta la prueba de rendimiento, monitorea la prueba de fallos, lanza la prueba de concurrencia y muestra el modelado completo (PostgreSQL, MongoDB y Redis) con los archivos reales del repositorio.

## Requisitos

- Python 3.8 o superior. No necesita instalar paquetes: solo usa la biblioteca estándar.
- Que el gateway de AWS esté encendido y accesible por HTTP (puerto 80).

## Uso

Desde la raíz del repositorio:

```bash
python panel/servidor_panel.py
```

Abrir `http://127.0.0.1:8080` en el navegador.

## Configuración (sin secretos)

La URL del gateway se toma, en este orden, de:

1. El parámetro `--base http://IP_GATEWAY`.
2. La variable de entorno `TIENDA_BASE_URL`.
3. El archivo `panel/config.json` (copiar de `config.example.json`; está en `.gitignore`).
4. El valor por defecto, `http://184.198.172.136`.

También se puede cambiar en la barra superior de la página. El puerto del panel se cambia con `--puerto` o con `PANEL_PUERTO`.

El panel no pide ni guarda contraseñas. Solo usa los endpoints públicos de la API. Las acciones que requieren SSH (apagar o encender Redis, reiniciar datos) se muestran como comandos para copiar y ejecutar en CloudShell.

## Qué hace cada pestaña

| Pestaña | Qué muestra |
| --- | --- |
| Estado | `GET /api/<servicio>/health` de catálogo, carrito y órdenes, y los comandos de preparación. |
| Prueba de rendimiento | N peticiones secuenciales al catálogo. Calcula promedio, mediana, mínimo, máximo y p95, cuenta los `X-Cache` y compara con caché contra sin caché en una gráfica. |
| Prueba de fallos | Monitoreo cada segundo del health y del detalle de un producto mientras se apaga y enciende el Redis de caché. Muestra la transición a `degradado`/`BYPASS` y la recuperación (`MISS` → `HIT`). |
| Prueba de concurrencia | Dos compras simultáneas de todas las piezas restantes de un SKU. Muestra los códigos 201 y 409, el inventario final y la explicación transaccional. |
| Modelo PostgreSQL | Diagrama entidad-relación, reglas, índices y archivos SQL. |
| Modelo MongoDB | Colecciones, reglas `$jsonSchema` (`anyOf` por tipo), índices y documentos reales consultados en vivo. |
| Modelo Redis | Llaves, tipos, TTL e invalidación de los dos Redis. |
| Explorador de API | Envía cualquier petición al gateway (con token Bearer opcional). |

El servidor escucha solo en `127.0.0.1`, así que no es accesible desde otras computadoras de la red.
