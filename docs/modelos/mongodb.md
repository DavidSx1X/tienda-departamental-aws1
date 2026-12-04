# Modelo de documentos — Servicio de catálogo (MongoDB 7)

Responsable: Angel Thomas Nuñez Hernandez (capa de documentos)
Código fuente: `servicios/catalogo/db/mongo-init/01_colecciones.js` (colecciones, `$jsonSchema`, índices y datos)

Base de datos: `catalogo`. Las tres colecciones usan `validationLevel: "strict"` y `validationAction: "error"`: MongoDB rechaza cualquier documento inválido, y la API lo traduce a `422 VALIDACION_ESQUEMA`.

## 1. Colección `categorias` (patrón de ancestros)

```json
{ "_id": "refrigeradores", "nombre": "Refrigeradores", "padre": "linea-blanca", "ancestros": ["linea-blanca"] }
```

| Regla `$jsonSchema` | Valor |
| --- | --- |
| Obligatorios | `_id` (slug `^[a-z0-9-]+$`), `nombre` (2–60 caracteres), `ancestros` (arreglo de cadenas) |
| Campos extra | No permitidos (`additionalProperties: false`) |

## 2. Colección `productos` (atributos variables por tipo y patrón subset)

Ejemplo real (datos semilla):

```json
{
  "sku": "REF-LG-GT32",
  "nombre": "Refrigerador LG 11 pies³ Inverter",
  "marca": "LG",
  "tipo": "linea_blanca",
  "descripcion": "Refrigerador top mount con compresor Smart Inverter y despachador de agua.",
  "categoria": { "slug": "refrigeradores", "nombre": "Refrigeradores", "ruta": ["linea-blanca", "refrigeradores"] },
  "precio": { "$numberDecimal": "15999.00" },
  "precio_anterior": { "$numberDecimal": "17499.00" },
  "moneda": "MXN",
  "etiquetas": ["inverter", "ahorro-energia"],
  "imagenes": ["https://cdn.tienda.mx/p/REF-LG-GT32/1.jpg"],
  "atributos": {
    "capacidad": { "valor": 11, "unidad": "pies3" },
    "eficiencia_energetica": "A+",
    "voltaje": "127 V",
    "color": "Plata",
    "dimensiones_cm": { "alto": 172, "ancho": 60, "fondo": 68 },
    "despachador_agua": true,
    "puertas": 2
  },
  "calificacion": { "promedio": 4.5, "total": 2 },
  "resenas_recientes": [
    { "autor": "Mariana L.", "calificacion": 5, "titulo": "Muy silencioso", "fecha": { "$date": "2026-11-10T18:00:00Z" } },
    { "autor": "Jorge R.", "calificacion": 4, "titulo": "Buen espacio", "fecha": { "$date": "2026-11-02T15:30:00Z" } }
  ],
  "activo": true,
  "creado_en": { "$date": "2026-11-18T16:00:00Z" },
  "actualizado_en": { "$date": "2026-11-18T16:00:00Z" }
}
```

El mismo esquema acepta una camisa con atributos completamente distintos:

```json
{
  "sku": "CAM-OXF-AZM", "nombre": "Camisa Oxford azul manga larga", "marca": "Dockers", "tipo": "ropa",
  "categoria": { "slug": "camisas", "nombre": "Camisas", "ruta": ["ropa", "camisas"] },
  "precio": { "$numberDecimal": "549.00" }, "moneda": "MXN",
  "atributos": { "talla": "M", "color": "Azul cielo", "material": "100% algodón", "genero": "hombre", "corte": "regular", "manga": "larga" },
  "calificacion": { "promedio": 0, "total": 0 }, "resenas_recientes": [], "activo": true
}
```

### Reglas `$jsonSchema`

| Campo | Regla |
| --- | --- |
| Obligatorios | `sku, nombre, tipo, categoria, precio, atributos, activo, creado_en, actualizado_en` |
| `sku` | cadena con patrón `^[A-Z0-9-]{3,30}$` |
| `precio` | `decimal` (Decimal128, sin errores de redondeo) y mínimo 0 |
| `categoria` | objeto con `slug`, `nombre` y `ruta` (arreglo) |
| `moneda` | solo `"MXN"` |
| `etiquetas` | arreglo de cadenas sin repetidos |
| `imagenes` | máximo 10 |
| `calificacion` | `promedio` entre 0 y 5, `total` entero ≥ 0 |
| `resenas_recientes` | máximo 3 (patrón subset) |

Regla `anyOf` sobre los atributos según el tipo:

| `tipo` | Atributos obligatorios |
| --- | --- |
| `linea_blanca` | `capacidad`, `eficiencia_energetica`, `voltaje` |
| `ropa` | `talla`, `color`, `material`, `genero` |
| `calzado` | `talla_mx`, `color`, `genero` |
| `electronica` | `garantia_meses` |
| cualquier otro | solo que `atributos` sea objeto |

Ejemplo de rechazo: un `linea_blanca` sin `capacidad` produce `Document failed validation` y la API responde `422 VALIDACION_ESQUEMA`.

## 3. Colección `resenas` (referenciada por `producto_sku`)

```json
{
  "producto_sku": "TV-SAM-55CU",
  "cliente_id": 1,
  "autor": "Mariana L.",
  "calificacion": 5,
  "titulo": "Excelente imagen",
  "comentario": "La imagen 4K se ve muy bien y las apps funcionan rápido.",
  "compra_verificada": true,
  "util": 1,
  "fecha": { "$date": "2026-11-13T02:15:00Z" }
}
```

| Regla `$jsonSchema` | Valor |
| --- | --- |
| Obligatorios | `producto_sku, cliente_id, autor, calificacion, comentario, fecha` |
| `calificacion` | entero de 1 a 5 |
| `comentario` | 5 a 1500 caracteres |
| Campos extra | No permitidos (`additionalProperties: false`) |

Al registrar una reseña, el servicio recalcula `calificacion` del producto, actualiza `resenas_recientes` (máximo 3) e invalida la caché del producto y de sus reseñas.

## 4. Índices

| Índice | Definición | Consulta que respalda |
| --- | --- | --- |
| `ux_sku` | `productos {sku: 1}` único | Detalle `GET /productos/{sku}` |
| `ix_categoria_precio` | `productos {"categoria.ruta": 1, precio: 1}`, parcial `activo: true` | Filtro por categoría (incluye categoría padre) y rango de precio |
| `ix_precio` | `productos {precio: 1}`, parcial `activo: true` | Filtro solo por precio |
| `tx_busqueda` | texto en `nombre` (peso 10), `marca` (5), `descripcion` (1), idioma español | Búsqueda `q` |
| `ix_producto_fecha` | `resenas {producto_sku: 1, fecha: -1}` | Reseñas de un producto, de la más reciente a la más antigua |
| `ux_una_resena_por_cliente` | `resenas {producto_sku: 1, cliente_id: 1}` único | Un cliente solo reseña una vez cada producto |
| `ix_ancestros` | `categorias {ancestros: 1}` | Subcategorías de una categoría |

Verificación con `explain`:

```javascript
db.productos.find({ "categoria.ruta": "linea-blanca", activo: true, precio: { $lte: NumberDecimal("16000") } })
            .sort({ precio: 1 }).explain("executionStats").queryPlanner.winningPlan
// esperado: IXSCAN sobre ix_categoria_precio
```
