#!/usr/bin/env bash
# Copia los productos adicionales (catálogo + inventario) a las instancias y reinicia los datos.
# Ejecutar en CloudShell desde ~/tienda-departamental (con los alias ssh catalogo/ordenes configurados).
# Ojo: reiniciar_datos.sh borra los volúmenes; las órdenes de prueba se pierden y se recargan las semillas.
set -euo pipefail
cd "$(dirname "$0")/.."
scp -q servicios/catalogo/db/mongo-init/02_productos_extra.js catalogo:~/tienda-departamental/servicios/catalogo/db/mongo-init/
scp -q servicios/ordenes/db/init/05_inventario_extra.sql   ordenes:~/tienda-departamental/servicios/ordenes/db/init/
echo "Archivos copiados. Reiniciando datos (tarda unos 3-4 minutos)..."
bash pruebas/reiniciar_datos.sh
echo "Productos en catálogo:"
curl -s "http://${GATEWAY_IP:-184.198.172.136}/api/catalogo/productos?por_pagina=1" | grep -o '"total":[0-9]*' || true
