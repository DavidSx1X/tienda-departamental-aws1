// Fotos reales de los productos. Cada SKU lista sus fotos en orden (frente, detalle, en uso); las
// imágenes están en tienda-web/fotos/. Si una foto no carga, se muestra la ilustración del producto.
// SOLO_CON_FOTO: la tienda lista solo los productos que aparecen aquí (los demás siguen en las bases
// de datos porque las pruebas y Postman los usan). CATEGORIAS_OCULTAS: subcategorías sin productos visibles.
window.SOLO_CON_FOTO = true;
window.CATEGORIAS_OCULTAS = [];
window.FOTOS = {
  "BLU-LIN-BCO": ["fotos/BLU-LIN-BCO-1.jpg"],
  "BOT-CAT-28": ["fotos/BOT-CAT-28-1.jpg"],
  "CAM-OXF-AZM": ["fotos/CAM-OXF-AZM-1.jpg"],
  "CAM-OXF-BLL": ["fotos/CAM-OXF-BLL-1.jpg"],
  "CAM-POL-ROJ": ["fotos/CAM-POL-ROJ-1.jpg", "fotos/CAM-POL-ROJ-2.jpg"],
  "LAP-ASU-VB14": ["fotos/LAP-ASU-VB14-1.jpg"],
  "LAP-HP-15FD": ["fotos/LAP-HP-15FD-1.jpg"],
  "LAP-LEN-IP3": ["fotos/LAP-LEN-IP3-1.jpg"],
  "LAV-MAB-LMA79": ["fotos/LAV-MAB-LMA79-1.jpg"],
  "LAV-WHR-8MWTW": ["fotos/LAV-WHR-8MWTW-1.jpg"],
  "LIC-OST-125": ["fotos/LIC-OST-125-1.jpg"],
  "OLL-TFL-6L": ["fotos/OLL-TFL-6L-1.jpg"],
  "PAN-CHI-34": ["fotos/PAN-CHI-34-1.jpg"],
  "PAN-MEZ-32": ["fotos/PAN-MEZ-32-1.jpg"],
  "PAN-MEZ-M28": ["fotos/PAN-MEZ-M28-1.jpg"],
  "REF-LG-GT32": ["fotos/REF-LG-GT32-1.jpg"],
  "REF-MAB-RMS400": ["fotos/REF-MAB-RMS400-1.jpg"],
  "REF-WHR-WT18": ["fotos/REF-WHR-WT18-1.jpg"],
  "SAR-TFL-24": ["fotos/SAR-TFL-24-1.jpg"],
  "TEN-ADI-RUN": ["fotos/TEN-ADI-RUN-1.jpg"],
  "TEN-NIK-REV7": ["fotos/TEN-NIK-REV7-1.jpg"],
  "TV-HIS-65A6": ["fotos/TV-HIS-65A6-1.jpg"],
  "TV-LG-43UR": ["fotos/TV-LG-43UR-1.jpg"],
  "TV-SAM-55CU": ["fotos/TV-SAM-55CU-1.jpg"]
};
