// =============================================================================
//  Servicio de catálogo — Productos adicionales (amplía el catálogo semilla)
//  Proyecto Final: Tienda Departamental · Bases de Datos en la Nube · UPV
//
//  Se ejecuta después de 01_colecciones.js al crear el contenedor. Cada producto
//  se inserta con upsert + $setOnInsert: se puede volver a ejecutar sin duplicar
//  y sin modificar productos que ya existan. Todos cumplen el $jsonSchema de
//  "productos" (atributos obligatorios según el tipo).
//  Las existencias viven en PostgreSQL: servicios/ordenes/db/init/05_inventario_extra.sql
// =============================================================================
db = db.getSiblingDB("catalogo");

const alta = new Date("2026-12-03T09:00:00-06:00");
const Dx = (x) => NumberDecimal(String(x));
const catx = (slug, nombre, ruta) => ({ slug, nombre, ruta });
const base = (p) => Object.assign({ moneda: "MXN", etiquetas: [], imagenes: [], calificacion: { promedio: 0, total: NumberInt(0) },
                                    resenas_recientes: [], activo: true, creado_en: alta, actualizado_en: alta }, p);

const extra = [
  // ---------------- Línea blanca: refrigeradores y lavadoras
  base({ sku: "REF-WHR-WT18", nombre: "Refrigerador Whirlpool 18 pies³ French Door", marca: "Whirlpool", tipo: "linea_blanca",
    descripcion: "Refrigerador de puertas francesas con congelador inferior y luz LED.",
    categoria: catx("refrigeradores", "Refrigeradores", ["linea-blanca", "refrigeradores"]),
    precio: Dx("18999.00"), precio_anterior: Dx("20999.00"), etiquetas: ["puertas-francesas"],
    atributos: { capacidad: { valor: 18, unidad: "pies3" }, eficiencia_energetica: "A", voltaje: "127 V", color: "Acero", puertas: 3 } }),
  base({ sku: "LAV-MAB-LMA79", nombre: "Lavadora Mabe 19 kg carga superior", marca: "Mabe", tipo: "linea_blanca",
    descripcion: "Lavadora automática con 10 ciclos y tina de acero inoxidable.",
    categoria: catx("lavadoras", "Lavadoras", ["linea-blanca", "lavadoras"]),
    precio: Dx("8999.00"),
    atributos: { capacidad: { valor: 19, unidad: "kg" }, eficiencia_energetica: "A", voltaje: "127 V", ciclos: 10, tipo_carga: "superior", color: "Blanco" } }),

  // ---------------- Electrónica: pantallas y cómputo
  base({ sku: "TV-LG-43UR", nombre: "Pantalla LG 43\" 4K UHD Smart TV", marca: "LG", tipo: "electronica",
    descripcion: "Pantalla 4K con webOS, control por voz y modo juego.",
    categoria: catx("pantallas", "Pantallas", ["electronica", "pantallas"]),
    precio: Dx("6999.00"),
    atributos: { garantia_meses: 12, pulgadas: 43, resolucion: "3840x2160", sistema_operativo: "webOS", puertos_hdmi: 3 } }),
  base({ sku: "TV-HIS-65A6", nombre: "Pantalla Hisense 65\" 4K Google TV", marca: "Hisense", tipo: "electronica",
    descripcion: "Pantalla grande con Dolby Vision y Google TV integrado.",
    categoria: catx("pantallas", "Pantallas", ["electronica", "pantallas"]),
    precio: Dx("12499.00"), precio_anterior: Dx("14999.00"), etiquetas: ["oferta"],
    atributos: { garantia_meses: 12, pulgadas: 65, resolucion: "3840x2160", sistema_operativo: "Google TV", puertos_hdmi: 4 } }),
  base({ sku: "LAP-HP-15FD", nombre: "Laptop HP 15\" Core i5 16 GB", marca: "HP", tipo: "electronica",
    descripcion: "Laptop para trabajo y escuela con 16 GB de RAM y SSD de 512 GB.",
    categoria: catx("computo", "Cómputo", ["electronica", "computo"]),
    precio: Dx("14999.00"),
    atributos: { garantia_meses: 12, procesador: "Core i5-1335U", ram_gb: 16, almacenamiento: { tipo: "SSD", gb: 512 }, pantalla_pulgadas: 15.6, color: "Plata" } }),
  base({ sku: "LAP-ASU-VB14", nombre: "Laptop ASUS Vivobook 14\" Ryzen 7", marca: "ASUS", tipo: "electronica",
    descripcion: "Laptop ligera de 1.4 kg con pantalla Full HD.",
    categoria: catx("computo", "Cómputo", ["electronica", "computo"]),
    precio: Dx("13499.00"),
    atributos: { garantia_meses: 12, procesador: "Ryzen 7 7730U", ram_gb: 16, almacenamiento: { tipo: "SSD", gb: 1024 }, pantalla_pulgadas: 14, color: "Grafito" } }),

  // ---------------- Ropa: camisas y pantalones
  base({ sku: "CAM-POL-ROJ", nombre: "Playera polo roja", marca: "Lacoste", tipo: "ropa",
    descripcion: "Playera tipo polo de piqué con cuello y botones.",
    categoria: catx("camisas", "Camisas", ["ropa", "camisas"]),
    precio: Dx("1299.00"),
    atributos: { talla: "M", color: "Rojo", material: "100% algodón piqué", genero: "hombre", manga: "corta" } }),
  base({ sku: "BLU-LIN-BCO", nombre: "Blusa de lino blanca", marca: "Zara", tipo: "ropa",
    descripcion: "Blusa fresca de lino con cuello camisero.",
    categoria: catx("camisas", "Camisas", ["ropa", "camisas"]),
    precio: Dx("699.00"), precio_anterior: Dx("899.00"),
    atributos: { talla: "CH", color: "Blanco", material: "100% lino", genero: "mujer", manga: "larga" } }),
  base({ sku: "PAN-CHI-34", nombre: "Pantalón chino caqui 34", marca: "Dockers", tipo: "ropa",
    descripcion: "Pantalón de gabardina con corte slim.",
    categoria: catx("pantalones", "Pantalones", ["ropa", "pantalones"]),
    precio: Dx("899.00"),
    atributos: { talla: "34x32", color: "Caqui", material: "97% algodón, 3% elastano", genero: "hombre", corte: "slim" } }),
  base({ sku: "PAN-MEZ-M28", nombre: "Jeans skinny para dama 28", marca: "Levi's", tipo: "ropa",
    descripcion: "Mezclilla elástica de tiro alto.",
    categoria: catx("pantalones", "Pantalones", ["ropa", "pantalones"]),
    precio: Dx("1099.00"),
    atributos: { talla: "28", color: "Azul claro", material: "92% algodón, 8% elastano", genero: "mujer", corte: "skinny" } }),

  // ---------------- Calzado
  base({ sku: "TEN-ADI-RUN", nombre: "Tenis Adidas Runfalcon 3 para dama", marca: "Adidas", tipo: "calzado",
    descripcion: "Tenis para correr con suela de goma y entresuela acolchada.",
    categoria: catx("calzado", "Calzado", ["calzado"]),
    precio: Dx("1199.00"),
    atributos: { talla_mx: 24, color: "Rosa", genero: "mujer", uso: "correr" } }),
  base({ sku: "BOT-CAT-28", nombre: "Botas de trabajo de piel 28", marca: "Caterpillar", tipo: "calzado",
    descripcion: "Botas con casquillo y suela antiderrapante.",
    categoria: catx("calzado", "Calzado", ["calzado"]),
    precio: Dx("2499.00"),
    atributos: { talla_mx: 28, color: "Café", genero: "hombre", uso: "trabajo" } }),

  // ---------------- Hogar: cocina (tipo sin regla de atributos)
  base({ sku: "OLL-TFL-6L", nombre: "Olla de presión T-fal 6 L", marca: "T-fal", tipo: "cocina",
    descripcion: "Olla de presión de aluminio con válvula de seguridad.",
    categoria: catx("cocina", "Cocina", ["hogar", "cocina"]),
    precio: Dx("1299.00"),
    atributos: { capacidad_l: 6, material: "Aluminio", apto_induccion: false, color: "Gris" } }),
  base({ sku: "LIC-OST-125", nombre: "Licuadora Oster 1.25 L", marca: "Oster", tipo: "cocina",
    descripcion: "Licuadora de 10 velocidades con vaso de vidrio.",
    categoria: catx("cocina", "Cocina", ["hogar", "cocina"]),
    precio: Dx("999.00"), precio_anterior: Dx("1199.00"),
    atributos: { capacidad_l: 1.25, potencia_w: 600, velocidades: 10, material: "Vidrio", color: "Negro" } }),
];

let nuevos = 0;
extra.forEach((p) => {
  const r = db.productos.updateOne({ sku: p.sku }, { $setOnInsert: p }, { upsert: true });
  if (r.upsertedCount) nuevos++;
});
print(`Productos adicionales insertados: ${nuevos} de ${extra.length} (total en catálogo: ${db.productos.countDocuments({})})`);
