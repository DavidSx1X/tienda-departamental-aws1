# Modelo relacional — Servicio de órdenes e inventario (PostgreSQL 16)

Responsable: Ulises Gael Zamarripa Villanueva (capa relacional)
Código fuente: `servicios/ordenes/db/init/01_esquema.sql`, `02_funcion_compra.sql`, `03_datos_semilla.sql`

## 1. Diagrama entidad-relación

```mermaid
erDiagram
    clientes ||--o{ ordenes : "realiza"
    ordenes ||--|{ orden_detalle : "contiene"
    inventario ||--o{ orden_detalle : "se vende en"
    inventario ||--o{ movimientos_inventario : "registra"
    ordenes ||--o{ movimientos_inventario : "origina (salidas)"

    clientes {
        bigint cliente_id PK
        varchar nombre
        varchar email UK
        varchar password_hash "bcrypt"
        varchar telefono
        timestamptz creado_en
    }
    ordenes {
        bigint orden_id PK
        bigint cliente_id FK
        timestamptz fecha
        varchar estado "CONFIRMADA | CANCELADA | ENTREGADA"
        numeric total "CHECK >= 0"
        uuid clave_idempotencia UK
    }
    orden_detalle {
        bigint orden_id PK,FK
        smallint renglon PK
        varchar sku FK
        varchar nombre_producto "copia al comprar"
        int cantidad "CHECK > 0"
        numeric precio_unitario "copia al comprar"
        numeric subtotal "GENERATED: cantidad * precio"
    }
    inventario {
        varchar sku PK
        int existencias "CHECK >= 0"
        int stock_minimo
        timestamptz actualizado_en
    }
    movimientos_inventario {
        bigint movimiento_id PK
        varchar sku FK
        varchar tipo "ENTRADA | SALIDA | AJUSTE"
        int cantidad "CHECK > 0"
        bigint orden_id FK "obligatorio si es SALIDA"
        timestamptz fecha
    }
```

Todas las tablas viven en el esquema `tienda`. El SKU coincide con el del catálogo (MongoDB), pero no existe llave foránea entre ambas bases: cada servicio es dueño de sus datos.

## 2. Tablas y restricciones

| Tabla | Llave primaria | Restricciones relevantes |
| --- | --- | --- |
| `clientes` | `cliente_id` (identity) | `UNIQUE (email)`, `CHECK` de formato de correo, contraseña con bcrypt (nunca texto plano) |
| `inventario` | `sku` | `CHECK (existencias >= 0)`, `CHECK (stock_minimo >= 0)`, `CHECK` de formato del SKU |
| `ordenes` | `orden_id` (identity) | FK a `clientes`, `CHECK (estado IN (...))`, `CHECK (total >= 0)`, `UNIQUE (clave_idempotencia)` |
| `orden_detalle` | `(orden_id, renglon)` | FK a `ordenes` (`ON DELETE CASCADE`) y a `inventario`, `UNIQUE (orden_id, sku)`, `CHECK (cantidad > 0)`, `subtotal` generado |
| `movimientos_inventario` | `movimiento_id` (identity) | FK a `inventario` y `ordenes`, `CHECK (tipo <> 'SALIDA' OR orden_id IS NOT NULL)` |

## 3. Índices

| Índice | Definición | Consulta que respalda |
| --- | --- | --- |
| `ix_ordenes_cliente_fecha` | `ordenes (cliente_id, fecha DESC)` | Historial de compras de un cliente (`GET /clientes/{id}/ordenes`) |
| `ix_detalle_sku` | `orden_detalle (sku)` | Recomendaciones "también compraron" |
| `ix_mov_sku_fecha` | `movimientos_inventario (sku, fecha DESC)` | Auditoría de movimientos por producto |
| `ix_inventario_bajo` | `inventario (sku) WHERE existencias <= stock_minimo` (parcial) | Productos por reabastecer |

Vista auxiliar: `v_historial_compras` (una fila por renglón de cada orden).

## 4. Transacción de compra: `confirmar_compra(cliente, renglones, clave)`

1. **Idempotencia:** si la `clave_idempotencia` ya existe, devuelve la orden ya creada.
2. Rechaza un carrito vacío (`P0003 CARRITO_VACIO` → HTTP 400).
3. Inserta el encabezado de la orden con el total.
4. Recorre los renglones **ordenados por SKU** (orden fijo de candados para evitar interbloqueos) y, por cada uno:
   ```sql
   UPDATE inventario
      SET existencias = existencias - :cantidad, actualizado_en = now()
    WHERE sku = :sku AND existencias >= :cantidad
   RETURNING existencias;
   ```
   Si no se actualizó ninguna fila, lanza `P0002 SKU_INEXISTENTE` (→ 404) o `P0001 SIN_EXISTENCIAS` (→ 409).
5. Inserta el renglón (con nombre y precio copiados) y el movimiento `SALIDA`.

Toda la función corre en una sola transacción. Si un solo renglón falla, PostgreSQL deshace la orden, los renglones y los descuentos anteriores: no quedan datos a medias.

Función extra: `recomendaciones(sku, limite)` cuenta en cuántas órdenes aparece cada producto junto con el SKU consultado.

## 5. Datos semilla

- 3 clientes de demostración (Mariana, Jorge y Fernanda).
- 10 SKU en inventario. `SAR-TFL-24` inicia con **1 pieza** para la prueba de concurrencia.
- 4 órdenes históricas creadas con la misma función `confirmar_compra`, para tener historial y recomendaciones.

## 6. Ejemplo de consulta de historial

```sql
SELECT o.orden_id, o.fecha, o.total, d.sku, d.cantidad, d.precio_unitario, d.subtotal
  FROM tienda.ordenes o
  JOIN tienda.orden_detalle d USING (orden_id)
 WHERE o.cliente_id = 1
 ORDER BY o.fecha DESC, d.renglon;
```
