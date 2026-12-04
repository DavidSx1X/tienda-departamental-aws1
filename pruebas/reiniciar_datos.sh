#!/usr/bin/env bash
# Deja las tres bases de datos en su estado inicial (datos semilla) para que la
# demostracion del video muestre SIEMPRE los mismos valores. Borra lo creado en pruebas.
# Uso desde CloudShell:  ~/tienda-departamental/pruebas/reiniciar_datos.sh
set -u
for s in ordenes catalogo carrito; do
  echo "== $s: base de datos desde cero"
  ssh $s "cd ~/tienda-departamental/servicios/$s && docker compose down -v >/dev/null 2>&1 && docker compose up -d >/dev/null 2>&1 && echo ok"
done
echo 'Esperando a que las bases de datos terminen de cargar...'
for i in $(seq 1 30); do
  ok=0
  for s in catalogo carrito ordenes; do
    [ "$(curl -s -o /dev/null -w '%{http_code}' http://184.198.172.136/api/$s/health)" = "200" ] && ok=$((ok+1))
  done
  [ $ok -eq 3 ] && break
  sleep 5
done
for s in catalogo carrito ordenes; do echo "$s: $(curl -s http://184.198.172.136/api/$s/health)"; done
