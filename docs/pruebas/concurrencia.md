# Prueba de concurrencia: dos compras simultáneas del último artículo

Responsable: Ulises Gael Zamarripa Villanueva (capa relacional)
Scripts: `pruebas/prueba_concurrencia_bd.sh` (nivel base de datos) y `pruebas/prueba_concurrencia_api.py` (nivel API)

## 1. Objetivo

Demostrar que, si dos clientes intentan comprar al mismo tiempo la última pieza de un producto, solo una compra se confirma, la otra se rechaza sin dejar datos a medias y el inventario nunca queda en negativo.

Producto de prueba: `SAR-TFL-24` (sartén T-fal), que en los datos semilla tiene **1 pieza**.

## 2. Prueba A — Nivel base de datos

`prueba_concurrencia_bd.sh` abre dos transacciones que llaman a `tienda.confirmar_compra()`:

- **Compra A** (cliente 1) descuenta la pieza y deja su transacción abierta 3 segundos (`pg_sleep(3)`) antes del `COMMIT`.
- **Compra B** (cliente 2) arranca 0.5 s después, mientras A todavía no confirma.

Ejecución (CloudShell; se conecta por SSH al contenedor de PostgreSQL y no muestra contraseñas):

```bash
~/tienda-departamental/pruebas/prueba_concurrencia_bd.sh
```

Resultado esperado:

```
Compra B (cliente 2): ERROR:  SIN_EXISTENCIAS: SAR-TFL-24      [~2500 ms]
Compra A (cliente 1): orden N                                  [~3000 ms]
Existencias finales:   0
Órdenes nuevas con SAR-TFL-24: 1
RESULTADO: CORRECTO
```

El tiempo de B (~2.5 s) es la evidencia de que **esperó el candado de la fila** hasta que A confirmó, y solo entonces fue rechazada.

Salida real en AWS (2 de diciembre de 2026, después de `reiniciar_datos.sh`):

```
$ ~/tienda-departamental/pruebas/prueba_concurrencia_bd.sh
== Prueba de concurrencia en PostgreSQL (remoto) · SKU SAR-TFL-24
Existencias iniciales: 1
Órdenes previas con SAR-TFL-24: 0

Compra A (cliente 1): orden 5                                                      [3511 ms]
Compra B (cliente 2): ERROR:  SIN_EXISTENCIAS: SAR-TFL-24                          [3045 ms]

Existencias finales:   0
Órdenes nuevas con SAR-TFL-24: 1
RESULTADO: CORRECTO — B esperó el candado de la fila y fue rechazada; el inventario no quedó negativo.
```

Lectura de los tiempos (incluyen unos 0.5 s de la conexión SSH desde CloudShell):

| Compra | Inicio | Duración | Interpretación |
| --- | --- | --- | --- |
| A | 0.0 s | 3.51 s | Descuenta la pieza, mantiene la transacción abierta 3 s y confirma (orden 5) |
| B | 0.5 s | 3.05 s | Su `UPDATE` se bloquea en la fila de `SAR-TFL-24`; termina justo cuando A confirma (0.5 s + 3.05 s ≈ 3.5 s) y entonces es rechazada |

Si B no hubiera esperado el candado, habría terminado en menos de un segundo. Que su fin coincida con el `COMMIT` de A demuestra que PostgreSQL serializó el acceso a la fila.

## 3. Prueba B — Nivel API (flujo completo)

`prueba_concurrencia_api.py` envía dos `POST /api/ordenes/ordenes` en el mismo instante (dos hilos sincronizados con una barrera), cada uno pidiendo todas las piezas restantes.

```bash
python3 ~/tienda-departamental/pruebas/prueba_concurrencia_api.py
```

También se puede lanzar desde el panel local (pestaña "Prueba de concurrencia").

Resultado esperado: una respuesta **201** (`CONFIRMADA`), otra **409** (`SIN_EXISTENCIAS`), existencias finales 0 y una sola orden nueva.

Salida real en AWS (inmediatamente después de la prueba A; `--reabastecer 1` regresó la pieza vendida por medio de `POST /inventario/SAR-TFL-24/entradas`):

```
$ python3 ~/tienda-departamental/pruebas/prueba_concurrencia_api.py --reabastecer 1
SKU SAR-TFL-24: existencias iniciales = 1
Las 2 compras se enviaron con 0.2 ms de diferencia

  Cliente 1 pide 1 -> HTTP 201  orden 7 CONFIRMADA  [43.8 ms]
  Cliente 2 pide 1 -> HTTP 409  SIN_EXISTENCIAS  [44.8 ms]

Existencias finales: 0
Órdenes nuevas registradas: 1
RESULTADO: CORRECTO — una compra confirmada, la otra rechazada, inventario en 0
```

Las dos peticiones salieron con 0.2 ms de diferencia y llegaron al servicio prácticamente al mismo tiempo. El cliente 1 obtuvo la pieza (orden 7) y el cliente 2 recibió `409 SIN_EXISTENCIAS` en 44.8 ms: el rechazo es inmediato y controlado, sin dejar la petición colgada. La orden 6 no existe porque el identificador lo consumió la transacción rechazada de la prueba A (las secuencias no retroceden con `ROLLBACK`).

> Para repetir las pruebas: `reiniciar_datos.sh` deja `SAR-TFL-24` con 1 pieza; también se puede usar `--reabastecer 1` en la prueba vía API.

## 4. Por qué el inventario nunca queda negativo

1. **Verificación y descuento en una sola sentencia.** La función no hace un `SELECT` para revisar existencias y luego un `UPDATE` (entre ambos, otra transacción podría vender la pieza). Hace todo en un `UPDATE` condicional:
   ```sql
   UPDATE inventario
      SET existencias = existencias - 1
    WHERE sku = 'SAR-TFL-24' AND existencias >= 1;
   ```
2. **Candado exclusivo de fila.** El `UPDATE` de A bloquea la fila de `SAR-TFL-24` hasta que su transacción termina. El `UPDATE` de B sobre la misma fila **espera**. Es el mismo efecto que un `SELECT ... FOR UPDATE`, pero sin una consulta extra.
3. **Reevaluación en `READ COMMITTED`.** Cuando A confirma, PostgreSQL vuelve a leer la fila ya confirmada (existencias = 0) y reevalúa el `WHERE` de B. Como `0 >= 1` es falso, el `UPDATE` de B afecta 0 filas.
4. **Rechazo controlado y atómico.** Al no actualizar ninguna fila, la función lanza `SIN_EXISTENCIAS` (SQLSTATE `P0001`). Toda la transacción de B se deshace (su encabezado de orden incluido) y la API responde **409 Conflict**.
5. **Red de seguridad en el esquema.** `CHECK (existencias >= 0)` en la tabla `inventario` rechazaría cualquier valor negativo aunque la aplicación tuviera un error.
6. **Sin interbloqueos.** Cuando una compra tiene varios productos, los renglones se procesan en orden alfabético de SKU, así dos compras piden los candados en el mismo orden y no se bloquean mutuamente.

Nota: el identificador de la orden rechazada sí se consume (las secuencias de PostgreSQL no retroceden con un `ROLLBACK`), por eso pueden aparecer huecos en los números de orden. Es el comportamiento normal y no afecta la integridad.

Captura de CloudShell con ambas pruebas:

![CloudShell: pruebas de concurrencia en PostgreSQL y vía API](img/cloudshell_concurrencia_y_fallos.png)

## 5. Resumen de resultados

| Prueba | Compra confirmada | Compra rechazada | Existencias finales | Órdenes nuevas | Resultado |
| --- | --- | --- | --- | --- | --- |
| A · PostgreSQL (transacción abierta 3 s) | Cliente 1, orden 5 | Cliente 2, `SIN_EXISTENCIAS` tras esperar el candado | 0 | 1 | Correcto |
| B · API (envío simultáneo, 0.2 ms) | Cliente 1, orden 7 (HTTP 201) | Cliente 2, HTTP 409 `SIN_EXISTENCIAS` | 0 | 1 | Correcto |

## 6. Conclusión

Con dos compras simultáneas de la última pieza, PostgreSQL serializó el acceso a la fila del inventario: una compra se confirmó y la otra se rechazó con un error controlado (409), sin órdenes a medias y con el inventario en 0. La garantía no depende de la aplicación sino de la base de datos (candado de fila, transacción y restricción `CHECK`).
