#!/usr/bin/env bash
# Muestra lo que el servicio de carrito guarda en Redis para un cliente:
# las llaves existentes, el contenido del carrito (HASH sku -> cantidad) y su TTL.
# La contraseña de Redis se lee dentro del contenedor; nunca se imprime.
# Uso desde CloudShell:  ~/tienda-departamental/pruebas/ver_redis_carrito.sh 2
set -u
CLIENTE="${1:-2}"
ssh carrito "docker exec carrito-redis sh -c '
  r() { redis-cli -a \"\$REDIS_PASSWORD\" --no-auth-warning \"\$@\"; }
  echo \"== Llaves en Redis (sesiones y carritos)\"; r --scan
  echo; echo \"== HGETALL carrito:$CLIENTE  (sku -> cantidad)\"; r HGETALL carrito:$CLIENTE
  echo; echo \"== TTL carrito:$CLIENTE (segundos que le quedan; 7 dias = 604800)\"; r TTL carrito:$CLIENTE
'"
