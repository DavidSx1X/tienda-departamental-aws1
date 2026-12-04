// Datos de demostración: copia de los datos semilla de MongoDB y PostgreSQL del proyecto.
// Se usan solo en el modo demo (sin conexión a AWS). Generado a partir de 01_colecciones.js,
// 02_productos_extra.js, 03_datos_semilla.sql y 05_inventario_extra.sql.
window.DATOS_DEMO = {
 "categorias": [
  {
   "slug": "linea-blanca",
   "nombre": "Línea blanca",
   "padre": null,
   "ancestros": []
  },
  {
   "slug": "refrigeradores",
   "nombre": "Refrigeradores",
   "padre": "linea-blanca",
   "ancestros": [
    "linea-blanca"
   ]
  },
  {
   "slug": "lavadoras",
   "nombre": "Lavadoras",
   "padre": "linea-blanca",
   "ancestros": [
    "linea-blanca"
   ]
  },
  {
   "slug": "electronica",
   "nombre": "Electrónica",
   "padre": null,
   "ancestros": []
  },
  {
   "slug": "pantallas",
   "nombre": "Pantallas",
   "padre": "electronica",
   "ancestros": [
    "electronica"
   ]
  },
  {
   "slug": "computo",
   "nombre": "Cómputo",
   "padre": "electronica",
   "ancestros": [
    "electronica"
   ]
  },
  {
   "slug": "ropa",
   "nombre": "Ropa",
   "padre": null,
   "ancestros": []
  },
  {
   "slug": "camisas",
   "nombre": "Camisas",
   "padre": "ropa",
   "ancestros": [
    "ropa"
   ]
  },
  {
   "slug": "pantalones",
   "nombre": "Pantalones",
   "padre": "ropa",
   "ancestros": [
    "ropa"
   ]
  },
  {
   "slug": "calzado",
   "nombre": "Calzado",
   "padre": null,
   "ancestros": []
  },
  {
   "slug": "hogar",
   "nombre": "Hogar",
   "padre": null,
   "ancestros": []
  },
  {
   "slug": "cocina",
   "nombre": "Cocina",
   "padre": "hogar",
   "ancestros": [
    "hogar"
   ]
  }
 ],
 "productos": [
  {
   "sku": "REF-LG-GT32",
   "nombre": "Refrigerador LG 11 pies³ Inverter",
   "marca": "LG",
   "tipo": "linea_blanca",
   "descripcion": "Refrigerador top mount con compresor Smart Inverter y despachador de agua.",
   "categoria": {
    "slug": "refrigeradores",
    "nombre": "Refrigeradores",
    "ruta": [
     "linea-blanca",
     "refrigeradores"
    ]
   },
   "precio": "15999.00",
   "precio_anterior": "17499.00",
   "moneda": "MXN",
   "etiquetas": [
    "inverter",
    "ahorro-energia"
   ],
   "imagenes": [
    "https://cdn.tienda.mx/p/REF-LG-GT32/1.jpg"
   ],
   "atributos": {
    "capacidad": {
     "valor": 11,
     "unidad": "pies3"
    },
    "eficiencia_energetica": "A+",
    "voltaje": "127 V",
    "color": "Plata",
    "dimensiones_cm": {
     "alto": 172,
     "ancho": 60,
     "fondo": 68
    },
    "despachador_agua": true,
    "puertas": 2
   },
   "calificacion": {
    "promedio": 4.5,
    "total": 2
   },
   "resenas_recientes": [
    {
     "autor": "Mariana L.",
     "calificacion": 5,
     "titulo": "Muy silencioso",
     "fecha": "2026-11-10T18:00:00.000Z"
    },
    {
     "autor": "Jorge R.",
     "calificacion": 4,
     "titulo": "Buen espacio",
     "fecha": "2026-11-02T15:30:00.000Z"
    }
   ],
   "activo": true,
   "existencias": 8
  },
  {
   "sku": "REF-MAB-RMS400",
   "nombre": "Refrigerador Mabe 14 pies³",
   "marca": "Mabe",
   "tipo": "linea_blanca",
   "categoria": {
    "slug": "refrigeradores",
    "nombre": "Refrigeradores",
    "ruta": [
     "linea-blanca",
     "refrigeradores"
    ]
   },
   "precio": "12999.00",
   "moneda": "MXN",
   "etiquetas": [],
   "atributos": {
    "capacidad": {
     "valor": 14,
     "unidad": "pies3"
    },
    "eficiencia_energetica": "A",
    "voltaje": "127 V",
    "color": "Grafito",
    "puertas": 2
   },
   "calificacion": {
    "promedio": 0,
    "total": 0
   },
   "resenas_recientes": [],
   "activo": true,
   "existencias": 4
  },
  {
   "sku": "LAV-WHR-8MWTW",
   "nombre": "Lavadora Whirlpool 20 kg carga superior",
   "marca": "Whirlpool",
   "tipo": "linea_blanca",
   "categoria": {
    "slug": "lavadoras",
    "nombre": "Lavadoras",
    "ruta": [
     "linea-blanca",
     "lavadoras"
    ]
   },
   "precio": "10499.00",
   "moneda": "MXN",
   "etiquetas": [
    "xpert-system"
   ],
   "atributos": {
    "capacidad": {
     "valor": 20,
     "unidad": "kg"
    },
    "eficiencia_energetica": "A",
    "voltaje": "127 V",
    "ciclos": 12,
    "tipo_carga": "superior"
   },
   "calificacion": {
    "promedio": 0,
    "total": 0
   },
   "resenas_recientes": [],
   "activo": true,
   "existencias": 6
  },
  {
   "sku": "TV-SAM-55CU",
   "nombre": "Pantalla Samsung 55\" Crystal UHD 4K",
   "marca": "Samsung",
   "tipo": "electronica",
   "categoria": {
    "slug": "pantallas",
    "nombre": "Pantallas",
    "ruta": [
     "electronica",
     "pantallas"
    ]
   },
   "precio": "9499.00",
   "moneda": "MXN",
   "etiquetas": [
    "4k",
    "smart-tv"
   ],
   "atributos": {
    "garantia_meses": 12,
    "pulgadas": 55,
    "resolucion": "3840x2160",
    "sistema_operativo": "Tizen",
    "puertos_hdmi": 3
   },
   "calificacion": {
    "promedio": 5,
    "total": 1
   },
   "resenas_recientes": [],
   "activo": true,
   "existencias": 8
  },
  {
   "sku": "LAP-LEN-IP3",
   "nombre": "Laptop Lenovo IdeaPad 3 15\"",
   "marca": "Lenovo",
   "tipo": "electronica",
   "categoria": {
    "slug": "computo",
    "nombre": "Cómputo",
    "ruta": [
     "electronica",
     "computo"
    ]
   },
   "precio": "11999.00",
   "moneda": "MXN",
   "etiquetas": [
    "estudiantes"
   ],
   "atributos": {
    "garantia_meses": 12,
    "procesador": "Ryzen 5 7520U",
    "ram_gb": 8,
    "almacenamiento": {
     "tipo": "SSD",
     "gb": 512
    },
    "pantalla_pulgadas": 15.6
   },
   "calificacion": {
    "promedio": 0,
    "total": 0
   },
   "resenas_recientes": [],
   "activo": true,
   "existencias": 3
  },
  {
   "sku": "CAM-OXF-AZM",
   "nombre": "Camisa Oxford azul manga larga",
   "marca": "Dockers",
   "tipo": "ropa",
   "categoria": {
    "slug": "camisas",
    "nombre": "Camisas",
    "ruta": [
     "ropa",
     "camisas"
    ]
   },
   "precio": "549.00",
   "moneda": "MXN",
   "etiquetas": [
    "formal"
   ],
   "atributos": {
    "talla": "M",
    "color": "Azul cielo",
    "material": "100% algodón",
    "genero": "hombre",
    "corte": "regular",
    "manga": "larga"
   },
   "calificacion": {
    "promedio": 0,
    "total": 0
   },
   "resenas_recientes": [],
   "activo": true,
   "existencias": 38
  },
  {
   "sku": "CAM-OXF-BLL",
   "nombre": "Camisa Oxford blanca manga larga",
   "marca": "Dockers",
   "tipo": "ropa",
   "categoria": {
    "slug": "camisas",
    "nombre": "Camisas",
    "ruta": [
     "ropa",
     "camisas"
    ]
   },
   "precio": "549.00",
   "moneda": "MXN",
   "etiquetas": [
    "formal"
   ],
   "atributos": {
    "talla": "L",
    "color": "Blanco",
    "material": "100% algodón",
    "genero": "hombre",
    "corte": "regular",
    "manga": "larga"
   },
   "calificacion": {
    "promedio": 0,
    "total": 0
   },
   "resenas_recientes": [],
   "activo": true,
   "existencias": 34
  },
  {
   "sku": "PAN-MEZ-32",
   "nombre": "Pantalón de mezclilla corte recto",
   "marca": "Levi's",
   "tipo": "ropa",
   "categoria": {
    "slug": "pantalones",
    "nombre": "Pantalones",
    "ruta": [
     "ropa",
     "pantalones"
    ]
   },
   "precio": "799.00",
   "moneda": "MXN",
   "etiquetas": [],
   "atributos": {
    "talla": "32x32",
    "color": "Azul índigo",
    "material": "98% algodón, 2% elastano",
    "genero": "hombre",
    "corte": "recto"
   },
   "calificacion": {
    "promedio": 0,
    "total": 0
   },
   "resenas_recientes": [],
   "activo": true,
   "existencias": 29
  },
  {
   "sku": "TEN-NIK-REV7",
   "nombre": "Tenis Nike Revolution 7",
   "marca": "Nike",
   "tipo": "calzado",
   "categoria": {
    "slug": "calzado",
    "nombre": "Calzado",
    "ruta": [
     "calzado"
    ]
   },
   "precio": "1299.00",
   "moneda": "MXN",
   "etiquetas": [
    "running"
   ],
   "atributos": {
    "talla_mx": 27,
    "color": "Negro/Blanco",
    "genero": "hombre",
    "uso": "correr"
   },
   "calificacion": {
    "promedio": 0,
    "total": 0
   },
   "resenas_recientes": [],
   "activo": true,
   "existencias": 11
  },
  {
   "sku": "SAR-TFL-24",
   "nombre": "Sartén T-fal antiadherente 24 cm",
   "marca": "T-fal",
   "tipo": "cocina",
   "categoria": {
    "slug": "cocina",
    "nombre": "Cocina",
    "ruta": [
     "hogar",
     "cocina"
    ]
   },
   "precio": "459.00",
   "moneda": "MXN",
   "etiquetas": [
    "antiadherente"
   ],
   "atributos": {
    "diametro_cm": 24,
    "material": "Aluminio",
    "apto_induccion": false
   },
   "calificacion": {
    "promedio": 0,
    "total": 0
   },
   "resenas_recientes": [],
   "activo": true,
   "existencias": 1
  },
  {
   "moneda": "MXN",
   "etiquetas": [
    "puertas-francesas"
   ],
   "imagenes": [],
   "calificacion": {
    "promedio": 0,
    "total": 0
   },
   "resenas_recientes": [],
   "activo": true,
   "sku": "REF-WHR-WT18",
   "nombre": "Refrigerador Whirlpool 18 pies³ French Door",
   "marca": "Whirlpool",
   "tipo": "linea_blanca",
   "descripcion": "Refrigerador de puertas francesas con congelador inferior y luz LED.",
   "categoria": {
    "slug": "refrigeradores",
    "nombre": "Refrigeradores",
    "ruta": [
     "linea-blanca",
     "refrigeradores"
    ]
   },
   "precio": "18999.00",
   "precio_anterior": "20999.00",
   "atributos": {
    "capacidad": {
     "valor": 18,
     "unidad": "pies3"
    },
    "eficiencia_energetica": "A",
    "voltaje": "127 V",
    "color": "Acero",
    "puertas": 3
   },
   "existencias": 5
  },
  {
   "moneda": "MXN",
   "etiquetas": [],
   "imagenes": [],
   "calificacion": {
    "promedio": 0,
    "total": 0
   },
   "resenas_recientes": [],
   "activo": true,
   "sku": "LAV-MAB-LMA79",
   "nombre": "Lavadora Mabe 19 kg carga superior",
   "marca": "Mabe",
   "tipo": "linea_blanca",
   "descripcion": "Lavadora automática con 10 ciclos y tina de acero inoxidable.",
   "categoria": {
    "slug": "lavadoras",
    "nombre": "Lavadoras",
    "ruta": [
     "linea-blanca",
     "lavadoras"
    ]
   },
   "precio": "8999.00",
   "atributos": {
    "capacidad": {
     "valor": 19,
     "unidad": "kg"
    },
    "eficiencia_energetica": "A",
    "voltaje": "127 V",
    "ciclos": 10,
    "tipo_carga": "superior",
    "color": "Blanco"
   },
   "existencias": 3
  },
  {
   "moneda": "MXN",
   "etiquetas": [],
   "imagenes": [],
   "calificacion": {
    "promedio": 0,
    "total": 0
   },
   "resenas_recientes": [],
   "activo": true,
   "sku": "TV-LG-43UR",
   "nombre": "Pantalla LG 43\" 4K UHD Smart TV",
   "marca": "LG",
   "tipo": "electronica",
   "descripcion": "Pantalla 4K con webOS, control por voz y modo juego.",
   "categoria": {
    "slug": "pantallas",
    "nombre": "Pantallas",
    "ruta": [
     "electronica",
     "pantallas"
    ]
   },
   "precio": "6999.00",
   "atributos": {
    "garantia_meses": 12,
    "pulgadas": 43,
    "resolucion": "3840x2160",
    "sistema_operativo": "webOS",
    "puertos_hdmi": 3
   },
   "existencias": 12
  },
  {
   "moneda": "MXN",
   "etiquetas": [
    "oferta"
   ],
   "imagenes": [],
   "calificacion": {
    "promedio": 0,
    "total": 0
   },
   "resenas_recientes": [],
   "activo": true,
   "sku": "TV-HIS-65A6",
   "nombre": "Pantalla Hisense 65\" 4K Google TV",
   "marca": "Hisense",
   "tipo": "electronica",
   "descripcion": "Pantalla grande con Dolby Vision y Google TV integrado.",
   "categoria": {
    "slug": "pantallas",
    "nombre": "Pantallas",
    "ruta": [
     "electronica",
     "pantallas"
    ]
   },
   "precio": "12499.00",
   "precio_anterior": "14999.00",
   "atributos": {
    "garantia_meses": 12,
    "pulgadas": 65,
    "resolucion": "3840x2160",
    "sistema_operativo": "Google TV",
    "puertos_hdmi": 4
   },
   "existencias": 2
  },
  {
   "moneda": "MXN",
   "etiquetas": [],
   "imagenes": [],
   "calificacion": {
    "promedio": 0,
    "total": 0
   },
   "resenas_recientes": [],
   "activo": true,
   "sku": "LAP-HP-15FD",
   "nombre": "Laptop HP 15\" Core i5 16 GB",
   "marca": "HP",
   "tipo": "electronica",
   "descripcion": "Laptop para trabajo y escuela con 16 GB de RAM y SSD de 512 GB.",
   "categoria": {
    "slug": "computo",
    "nombre": "Cómputo",
    "ruta": [
     "electronica",
     "computo"
    ]
   },
   "precio": "14999.00",
   "atributos": {
    "garantia_meses": 12,
    "procesador": "Core i5-1335U",
    "ram_gb": 16,
    "almacenamiento": {
     "tipo": "SSD",
     "gb": 512
    },
    "pantalla_pulgadas": 15.6,
    "color": "Plata"
   },
   "existencias": 6
  },
  {
   "moneda": "MXN",
   "etiquetas": [],
   "imagenes": [],
   "calificacion": {
    "promedio": 0,
    "total": 0
   },
   "resenas_recientes": [],
   "activo": true,
   "sku": "LAP-ASU-VB14",
   "nombre": "Laptop ASUS Vivobook 14\" Ryzen 7",
   "marca": "ASUS",
   "tipo": "electronica",
   "descripcion": "Laptop ligera de 1.4 kg con pantalla Full HD.",
   "categoria": {
    "slug": "computo",
    "nombre": "Cómputo",
    "ruta": [
     "electronica",
     "computo"
    ]
   },
   "precio": "13499.00",
   "atributos": {
    "garantia_meses": 12,
    "procesador": "Ryzen 7 7730U",
    "ram_gb": 16,
    "almacenamiento": {
     "tipo": "SSD",
     "gb": 1024
    },
    "pantalla_pulgadas": 14,
    "color": "Grafito"
   },
   "existencias": 0
  },
  {
   "moneda": "MXN",
   "etiquetas": [],
   "imagenes": [],
   "calificacion": {
    "promedio": 0,
    "total": 0
   },
   "resenas_recientes": [],
   "activo": true,
   "sku": "CAM-POL-ROJ",
   "nombre": "Playera polo roja",
   "marca": "Lacoste",
   "tipo": "ropa",
   "descripcion": "Playera tipo polo de piqué con cuello y botones.",
   "categoria": {
    "slug": "camisas",
    "nombre": "Camisas",
    "ruta": [
     "ropa",
     "camisas"
    ]
   },
   "precio": "1299.00",
   "atributos": {
    "talla": "M",
    "color": "Rojo",
    "material": "100% algodón piqué",
    "genero": "hombre",
    "manga": "corta"
   },
   "existencias": 25
  },
  {
   "moneda": "MXN",
   "etiquetas": [],
   "imagenes": [],
   "calificacion": {
    "promedio": 0,
    "total": 0
   },
   "resenas_recientes": [],
   "activo": true,
   "sku": "BLU-LIN-BCO",
   "nombre": "Blusa de lino blanca",
   "marca": "Zara",
   "tipo": "ropa",
   "descripcion": "Blusa fresca de lino con cuello camisero.",
   "categoria": {
    "slug": "camisas",
    "nombre": "Camisas",
    "ruta": [
     "ropa",
     "camisas"
    ]
   },
   "precio": "699.00",
   "precio_anterior": "899.00",
   "atributos": {
    "talla": "CH",
    "color": "Blanco",
    "material": "100% lino",
    "genero": "mujer",
    "manga": "larga"
   },
   "existencias": 18
  },
  {
   "moneda": "MXN",
   "etiquetas": [],
   "imagenes": [],
   "calificacion": {
    "promedio": 0,
    "total": 0
   },
   "resenas_recientes": [],
   "activo": true,
   "sku": "PAN-CHI-34",
   "nombre": "Pantalón chino caqui 34",
   "marca": "Dockers",
   "tipo": "ropa",
   "descripcion": "Pantalón de gabardina con corte slim.",
   "categoria": {
    "slug": "pantalones",
    "nombre": "Pantalones",
    "ruta": [
     "ropa",
     "pantalones"
    ]
   },
   "precio": "899.00",
   "atributos": {
    "talla": "34x32",
    "color": "Caqui",
    "material": "97% algodón, 3% elastano",
    "genero": "hombre",
    "corte": "slim"
   },
   "existencias": 22
  },
  {
   "moneda": "MXN",
   "etiquetas": [],
   "imagenes": [],
   "calificacion": {
    "promedio": 0,
    "total": 0
   },
   "resenas_recientes": [],
   "activo": true,
   "sku": "PAN-MEZ-M28",
   "nombre": "Jeans skinny para dama 28",
   "marca": "Levi's",
   "tipo": "ropa",
   "descripcion": "Mezclilla elástica de tiro alto.",
   "categoria": {
    "slug": "pantalones",
    "nombre": "Pantalones",
    "ruta": [
     "ropa",
     "pantalones"
    ]
   },
   "precio": "1099.00",
   "atributos": {
    "talla": "28",
    "color": "Azul claro",
    "material": "92% algodón, 8% elastano",
    "genero": "mujer",
    "corte": "skinny"
   },
   "existencias": 15
  },
  {
   "moneda": "MXN",
   "etiquetas": [],
   "imagenes": [],
   "calificacion": {
    "promedio": 0,
    "total": 0
   },
   "resenas_recientes": [],
   "activo": true,
   "sku": "TEN-ADI-RUN",
   "nombre": "Tenis Adidas Runfalcon 3 para dama",
   "marca": "Adidas",
   "tipo": "calzado",
   "descripcion": "Tenis para correr con suela de goma y entresuela acolchada.",
   "categoria": {
    "slug": "calzado",
    "nombre": "Calzado",
    "ruta": [
     "calzado"
    ]
   },
   "precio": "1199.00",
   "atributos": {
    "talla_mx": 24,
    "color": "Rosa",
    "genero": "mujer",
    "uso": "correr"
   },
   "existencias": 14
  },
  {
   "moneda": "MXN",
   "etiquetas": [],
   "imagenes": [],
   "calificacion": {
    "promedio": 0,
    "total": 0
   },
   "resenas_recientes": [],
   "activo": true,
   "sku": "BOT-CAT-28",
   "nombre": "Botas de trabajo de piel 28",
   "marca": "Caterpillar",
   "tipo": "calzado",
   "descripcion": "Botas con casquillo y suela antiderrapante.",
   "categoria": {
    "slug": "calzado",
    "nombre": "Calzado",
    "ruta": [
     "calzado"
    ]
   },
   "precio": "2499.00",
   "atributos": {
    "talla_mx": 28,
    "color": "Café",
    "genero": "hombre",
    "uso": "trabajo"
   },
   "existencias": 6
  },
  {
   "moneda": "MXN",
   "etiquetas": [],
   "imagenes": [],
   "calificacion": {
    "promedio": 0,
    "total": 0
   },
   "resenas_recientes": [],
   "activo": true,
   "sku": "OLL-TFL-6L",
   "nombre": "Olla de presión T-fal 6 L",
   "marca": "T-fal",
   "tipo": "cocina",
   "descripcion": "Olla de presión de aluminio con válvula de seguridad.",
   "categoria": {
    "slug": "cocina",
    "nombre": "Cocina",
    "ruta": [
     "hogar",
     "cocina"
    ]
   },
   "precio": "1299.00",
   "atributos": {
    "capacidad_l": 6,
    "material": "Aluminio",
    "apto_induccion": false,
    "color": "Gris"
   },
   "existencias": 9
  },
  {
   "moneda": "MXN",
   "etiquetas": [],
   "imagenes": [],
   "calificacion": {
    "promedio": 0,
    "total": 0
   },
   "resenas_recientes": [],
   "activo": true,
   "sku": "LIC-OST-125",
   "nombre": "Licuadora Oster 1.25 L",
   "marca": "Oster",
   "tipo": "cocina",
   "descripcion": "Licuadora de 10 velocidades con vaso de vidrio.",
   "categoria": {
    "slug": "cocina",
    "nombre": "Cocina",
    "ruta": [
     "hogar",
     "cocina"
    ]
   },
   "precio": "999.00",
   "precio_anterior": "1199.00",
   "atributos": {
    "capacidad_l": 1.25,
    "potencia_w": 600,
    "velocidades": 10,
    "material": "Vidrio",
    "color": "Negro"
   },
   "existencias": 11
  }
 ],
 "resenas": [
  {
   "producto_sku": "REF-LG-GT32",
   "cliente_id": 1,
   "autor": "Mariana L.",
   "calificacion": 5,
   "titulo": "Muy silencioso",
   "comentario": "Casi no se escucha el compresor y enfría rápido.",
   "compra_verificada": true,
   "util": 3,
   "fecha": "2026-11-10T18:00:00.000Z"
  },
  {
   "producto_sku": "REF-LG-GT32",
   "cliente_id": 2,
   "autor": "Jorge R.",
   "calificacion": 4,
   "titulo": "Buen espacio",
   "comentario": "Cabe bien en cocina chica; el despachador es práctico.",
   "compra_verificada": false,
   "util": 0,
   "fecha": "2026-11-02T15:30:00.000Z"
  },
  {
   "producto_sku": "TV-SAM-55CU",
   "cliente_id": 1,
   "autor": "Mariana L.",
   "calificacion": 5,
   "titulo": "Excelente imagen",
   "comentario": "La imagen 4K se ve muy bien y las apps funcionan rápido.",
   "compra_verificada": true,
   "util": 1,
   "fecha": "2026-11-13T02:15:00.000Z"
  }
 ],
 "ordenes": [
  {
   "orden_id": 1,
   "cliente_id": 1,
   "fecha": "2026-11-18T10:00:00-06:00",
   "renglones": [
    [
     "TV-SAM-55CU",
     1,
     9499
    ],
    [
     "LAP-LEN-IP3",
     1,
     11999
    ]
   ]
  },
  {
   "orden_id": 2,
   "cliente_id": 2,
   "fecha": "2026-11-18T10:00:00-06:00",
   "renglones": [
    [
     "CAM-OXF-AZM",
     2,
     549
    ],
    [
     "PAN-MEZ-32",
     1,
     799
    ]
   ]
  },
  {
   "orden_id": 3,
   "cliente_id": 3,
   "fecha": "2026-11-18T10:00:00-06:00",
   "renglones": [
    [
     "TV-SAM-55CU",
     1,
     9499
    ],
    [
     "LAP-LEN-IP3",
     1,
     11999
    ],
    [
     "TEN-NIK-REV7",
     1,
     1299
    ]
   ]
  },
  {
   "orden_id": 4,
   "cliente_id": 1,
   "fecha": "2026-11-18T10:00:00-06:00",
   "renglones": [
    [
     "CAM-OXF-BLL",
     1,
     549
    ]
   ]
  }
 ],
 "clientes": [
  {
   "cliente_id": 1,
   "nombre": "Mariana López Treviño",
   "email": "mariana.lopez@correo.mx"
  },
  {
   "cliente_id": 2,
   "nombre": "Jorge Ramírez Castillo",
   "email": "jorge.ramirez@correo.mx"
  },
  {
   "cliente_id": 3,
   "nombre": "Fernanda Garza Salinas",
   "email": "fernanda.garza@correo.mx"
  }
 ]
};
