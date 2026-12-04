#!/usr/bin/env bash
# =============================================================================
#  Prueba de concurrencia a nivel base de datos (PostgreSQL, sin pasar por la API).
#  Dos compras simultáneas de la ÚLTIMA pieza de SAR-TFL-24 con la función
#  tienda.confirmar_compra(). La compra A descuenta el inventario y mantiene su
#  transacción abierta 3 s; la compra B arranca 0.5 s después, mientras A sigue
#  abierta, y tiene que esperar el candado de la fila.
#  Resultado esperado: A confirma, B es rechazada con SIN_EXISTENCIAS,
#  el inventario queda en 0 (nunca en -1) y solo se registra una orden.
#
#  Uso desde CloudShell (alias SSH "ordenes" configurado; no hace falta psql local):
#     ~/tienda-departamental/pruebas/prueba_concurrencia_bd.sh
#  Uso con psql local y túnel SSH al puerto 5432 del EC2 de órdenes:
#     MODO=local PGHOST=localhost PGPORT=5432 PGUSER=tienda_admin PGDATABASE=ordenes ./prueba_concurrencia_bd.sh
#
#  Nota: deja SAR-TFL-24 en 0 piezas y agrega una orden. Para volver a los
#  datos semilla: ~/tienda-departamental/pruebas/reiniciar_datos.sh
# =============================================================================
set -u
SKU=${SKU:-SAR-TFL-24}
ESPERA_A=${ESPERA_A:-3}
MODO=${MODO:-remoto}
CONTENEDOR=${CONTENEDOR:-ordenes-postgres}

# sql: lee SQL de la entrada estándar y lo ejecuta en la base de órdenes
if [ "$MODO" = "local" ]; then
  sql () { psql -X -q -tA -v ON_ERROR_STOP=1; }
else
  # Las variables POSTGRES_USER y POSTGRES_DB se expanden DENTRO del contenedor:
  # la contraseña nunca pasa por la línea de comandos ni por la pantalla.
  sql () { ssh -o LogLevel=ERROR ordenes "docker exec -i $CONTENEDOR sh -c 'psql -X -q -tA -v ON_ERROR_STOP=1 -U \"\$POSTGRES_USER\" -d \"\$POSTGRES_DB\"'"; }
fi
ms_ahora () { date +%s%3N; }

echo "== Prueba de concurrencia en PostgreSQL ($MODO) · SKU $SKU"
echo "UPDATE tienda.inventario SET existencias = 1, actualizado_en = now() WHERE sku = '$SKU';" | sql >/dev/null || {
  echo "No se pudo conectar a PostgreSQL. Revisa la regla SSH de tu IP o el modo (MODO=local)."; exit 1; }
ANTES=$(echo "SELECT count(*) FROM tienda.orden_detalle WHERE sku='$SKU';" | sql)
echo "Existencias iniciales: $(echo "SELECT existencias FROM tienda.inventario WHERE sku='$SKU';" | sql)"
echo "Órdenes previas con $SKU: $ANTES"
echo

RENGLON="[{\"sku\":\"$SKU\",\"nombre\":\"Sartén T-fal antiadherente 24 cm\",\"cantidad\":1,\"precio\":459.00}]"

compra () {   # $1 = etiqueta, $2 = segundos que la transacción sigue abierta, $3 = cliente
  local inicio fin salida
  inicio=$(ms_ahora)
  salida=$(sql 2>&1 <<SQL
BEGIN;
SELECT 'orden ' || tienda.confirmar_compra($3, '$RENGLON', gen_random_uuid());
SELECT pg_sleep($2);
COMMIT;
SQL
)
  fin=$(ms_ahora)
  local resumen
  resumen=$(echo "$salida" | grep -E 'orden|ERROR' | head -1 | sed 's/^psql:<stdin>:[0-9]*: //')
  printf "Compra %s (cliente %s): %-60s [%d ms]\n" "$1" "$3" "$resumen" "$((fin - inicio))"
}

compra A "$ESPERA_A" 1 &
sleep 0.5
compra B 0 2 &
wait

echo
DESPUES=$(echo "SELECT count(*) FROM tienda.orden_detalle WHERE sku='$SKU';" | sql)
FINAL=$(echo "SELECT existencias FROM tienda.inventario WHERE sku='$SKU';" | sql)
echo "Existencias finales:   $FINAL"
echo "Órdenes nuevas con $SKU: $((DESPUES - ANTES))"
if [ "$FINAL" = "0" ] && [ $((DESPUES - ANTES)) -eq 1 ]; then
  echo "RESULTADO: CORRECTO — B esperó el candado de la fila y fue rechazada; el inventario no quedó negativo."
else
  echo "RESULTADO: REVISAR — el resultado no coincide con lo esperado."
fi
