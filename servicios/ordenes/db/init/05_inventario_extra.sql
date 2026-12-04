-- =============================================================================
--  Existencias iniciales de los productos adicionales del catálogo
--  (servicios/catalogo/db/mongo-init/02_productos_extra.js). Se ejecuta al crear
--  el contenedor, después de la semilla. ON CONFLICT: se puede volver a correr.
--  LAP-ASU-VB14 inicia en 0 para mostrar un producto agotado.
-- =============================================================================
SET search_path TO tienda, public;

INSERT INTO inventario (sku, existencias, stock_minimo) VALUES
 ('REF-WHR-WT18',   5, 2),
 ('LAV-MAB-LMA79',  3, 2),
 ('TV-LG-43UR',    12, 3),
 ('TV-HIS-65A6',    2, 2),
 ('LAP-HP-15FD',    6, 2),
 ('LAP-ASU-VB14',   0, 2),
 ('CAM-POL-ROJ',   25, 6),
 ('BLU-LIN-BCO',   18, 5),
 ('PAN-CHI-34',    22, 6),
 ('PAN-MEZ-M28',   15, 5),
 ('TEN-ADI-RUN',   14, 4),
 ('BOT-CAT-28',     6, 2),
 ('OLL-TFL-6L',     9, 3),
 ('LIC-OST-125',   11, 3)
ON CONFLICT (sku) DO NOTHING;

INSERT INTO movimientos_inventario (sku, tipo, cantidad)
SELECT sku, 'ENTRADA', existencias FROM inventario
 WHERE sku IN ('REF-WHR-WT18','LAV-MAB-LMA79','TV-LG-43UR','TV-HIS-65A6','LAP-HP-15FD',
               'CAM-POL-ROJ','BLU-LIN-BCO','PAN-CHI-34','PAN-MEZ-M28','TEN-ADI-RUN','BOT-CAT-28',
               'OLL-TFL-6L','LIC-OST-125','SAR-TFL-28')
   AND NOT EXISTS (SELECT 1 FROM movimientos_inventario m WHERE m.sku = inventario.sku);
