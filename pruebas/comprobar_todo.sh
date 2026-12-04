#!/usr/bin/env bash
# =============================================================================
#  Comprobación completa antes de presentar: instancias, contenedores, bases de
#  datos, puertos, conexiones entre servicios y flujo por el gateway.
#  Solo lee datos (el único cambio es una sesión de prueba que se cierra al final).
#  Uso en CloudShell:  bash ~/tienda-departamental/pruebas/comprobar_todo.sh
#  No imprime contraseñas: se leen dentro de cada contenedor.
# =============================================================================
set -u
OK=0; FALLA=0; AVISO=0
bien()  { echo "  [OK]    $*"; OK=$((OK+1)); }
mal()   { echo "  [FALLA] $*"; FALLA=$((FALLA+1)); }
aviso() { echo "  [AVISO] $*"; AVISO=$((AVISO+1)); }
titulo(){ echo; echo "== $*"; }
SSH="ssh -o ConnectTimeout=8 -o BatchMode=yes -o LogLevel=ERROR"

# ----------------------------------------------------------------------------- 0. AWS
titulo "0. Instancias EC2"
for n in tienda-gateway tienda-catalogo tienda-carrito tienda-ordenes; do
  est=$(aws ec2 describe-instances --filters "Name=tag:Name,Values=$n" "Name=instance-state-name,Values=pending,running,stopping,stopped" \
        --query 'Reservations[0].Instances[0].State.Name' --output text 2>/dev/null)
  [ "$est" = "running" ] && bien "$n: running" || mal "$n: ${est:-no encontrada}"
done
GW=${GW_IP:-$(aws ec2 describe-instances --filters "Name=tag:Name,Values=tienda-gateway" "Name=instance-state-name,Values=running" \
      --query 'Reservations[0].Instances[0].PublicIpAddress' --output text 2>/dev/null)}
[ -z "$GW" ] || [ "$GW" = "None" ] && GW=184.198.172.136
echo "  IP pública del gateway: $GW"

# ----------------------------------------------------------------------------- 1. SSH
titulo "1. Acceso SSH (CloudShell -> gateway -> privadas)"
for h in gw catalogo carrito ordenes; do
  if $SSH $h true 2>/dev/null; then bien "ssh $h"
  else mal "ssh $h (si cambió la IP de CloudShell, vuelve a autorizarla en el Security Group del gateway)"; fi
done

# ----------------------------------------------------------------------------- 2. Contenedores
titulo "2. Contenedores"
revisar() { # host contenedor...
  local h=$1; shift; local lista; lista=$($SSH $h "docker ps --format '{{.Names}} {{.Status}}'" 2>/dev/null)
  for c in "$@"; do
    linea=$(echo "$lista" | grep "^$c ")
    if [ -z "$linea" ]; then mal "$h: $c no está corriendo"
    elif echo "$linea" | grep -q unhealthy; then mal "$h: $linea"
    else bien "$h: $linea"; fi
  done
}
revisar catalogo catalogo-mongo catalogo-redis-cache catalogo-api
revisar carrito  carrito-redis carrito-api
revisar ordenes  ordenes-postgres ordenes-api
$SSH gw "systemctl is-active nginx" 2>/dev/null | grep -q '^active' && bien "gw: nginx activo" || mal "gw: nginx no está activo"

# ----------------------------------------------------------------------------- 3. Bases de datos
titulo "3. MongoDB (catálogo)"
m=$($SSH catalogo "docker exec catalogo-mongo sh -c 'mongosh --quiet -u \"\$MONGO_INITDB_ROOT_USERNAME\" -p \"\$MONGO_INITDB_ROOT_PASSWORD\" --authenticationDatabase admin catalogo --eval \"
  const v=db.getCollectionInfos({name:\\\"productos\\\"})[0];
  print([db.runCommand({ping:1}).ok, db.productos.countDocuments(), db.categorias.countDocuments(),
         (v&&v.options.validator)?1:0, db.productos.getIndexes().length].join(\\\" \\\"))\"'" 2>/dev/null | tail -1)
read -r ping prods cats valid idx <<<"$m"
[ "$ping" = "1" ] && bien "ping" || mal "MongoDB no responde ($m)"
[ "${prods:-0}" -ge 10 ] 2>/dev/null && bien "productos: $prods" || mal "productos: ${prods:-?}"
[ "${cats:-0}" -ge 1 ] 2>/dev/null && bien "categorías: $cats" || mal "categorías: ${cats:-?}"
[ "$valid" = "1" ] && bien "validador \$jsonSchema activo" || mal "sin validador \$jsonSchema"
[ "${idx:-0}" -ge 2 ] 2>/dev/null && bien "índices en productos: $idx" || aviso "índices en productos: ${idx:-?}"

titulo "4. Redis caché (catálogo) y Redis carrito"
c=$($SSH catalogo "docker exec catalogo-redis-cache sh -c 'redis-cli -a \"\$REDIS_CACHE_PASSWORD\" --no-auth-warning PING'" 2>/dev/null)
[ "$c" = "PONG" ] && bien "redis caché: PONG" || mal "redis caché: ${c:-sin respuesta}"
c=$($SSH carrito "docker exec carrito-redis sh -c 'redis-cli -a \"\$REDIS_PASSWORD\" --no-auth-warning PING; redis-cli -a \"\$REDIS_PASSWORD\" --no-auth-warning DBSIZE'" 2>/dev/null | tr '\n' ' ')
set -- $c
[ "${1:-}" = "PONG" ] && bien "redis carrito: PONG (llaves: ${2:-?})" || mal "redis carrito: ${c:-sin respuesta}"

titulo "5. PostgreSQL (órdenes)"
q=$($SSH ordenes "docker exec -i ordenes-postgres sh -c 'psql -X -q -tA -F\" \" -U \"\$POSTGRES_USER\" -d \"\$POSTGRES_DB\"'" 2>/dev/null <<'SQL' | tail -1
SET search_path TO tienda, public;
SELECT (SELECT count(*) FROM clientes), (SELECT count(*) FROM inventario), (SELECT count(*) FROM ordenes),
       (SELECT count(*) FROM pg_proc WHERE proname = 'confirmar_compra'),
       (SELECT existencias FROM inventario WHERE sku = 'SAR-TFL-24'),
       (SELECT count(*) FROM inventario WHERE existencias < 0);
SQL
)
read -r cli inv ords fn sar neg <<<"$q"
[ -n "${cli:-}" ] && bien "conexión y consulta" || mal "PostgreSQL no responde"
[ "${cli:-0}" -ge 3 ] 2>/dev/null && bien "clientes: $cli" || mal "clientes: ${cli:-?}"
[ "${inv:-0}" -ge 10 ] 2>/dev/null && bien "SKUs en inventario: $inv" || mal "inventario: ${inv:-?}"
bien "órdenes registradas: ${ords:-?}"
[ "${fn:-0}" -ge 1 ] 2>/dev/null && bien "función confirmar_compra existe" || mal "falta la función confirmar_compra"
[ "${neg:-1}" = "0" ] && bien "ningún SKU con existencias negativas" || mal "hay existencias negativas: $neg"
if [ "${sar:-0}" -ge 1 ] 2>/dev/null; then bien "SAR-TFL-24 con $sar pieza(s) (listo para la demo de concurrencia)"
else aviso "SAR-TFL-24 está en ${sar:-?}: corre pruebas/reiniciar_datos.sh antes de presentar"; fi

# ----------------------------------------------------------------------------- 6. Puertos
titulo "6. Bases de datos solo en localhost (no expuestas a la red)"
for par in "catalogo 27017" "catalogo 6379" "carrito 6379" "ordenes 5432"; do
  set -- $par
  l=$($SSH $1 "ss -ltnH 'sport = :$2'" 2>/dev/null | awk '{print $4}' | sort -u | tr '\n' ' ')
  if [ -z "$l" ]; then mal "$1:$2 no está escuchando"
  elif echo "$l" | grep -qv '127.0.0.1'; then mal "$1:$2 escucha en: $l (debería ser solo 127.0.0.1)"
  else bien "$1:$2 -> $l"; fi
done
for par in "10.0.2.10 27017" "10.0.2.20 6379" "10.0.2.30 5432"; do
  set -- $par
  $SSH gw "timeout 3 bash -c '</dev/tcp/$1/$2'" 2>/dev/null && mal "desde el gateway SÍ se alcanza $1:$2" || bien "desde el gateway NO se alcanza $1:$2 (correcto)"
done

# ----------------------------------------------------------------------------- 7. Red interna
titulo "7. Conexiones entre servicios (red privada)"
prueba() { # origen url descripcion
  c=$($SSH $1 "curl -s -o /dev/null -m 5 -w '%{http_code}' $2" 2>/dev/null)
  [ "$c" = "200" ] && bien "$3 ($c)" || mal "$3 (${c:-sin respuesta})"
}
prueba gw       http://10.0.2.10:3001/health "gateway  -> catálogo"
prueba gw       http://10.0.2.20:3002/health "gateway  -> carrito"
prueba gw       http://10.0.2.30:3003/health "gateway  -> órdenes"
prueba carrito  http://10.0.2.10:3001/health "carrito  -> catálogo"
prueba carrito  http://10.0.2.30:3003/health "carrito  -> órdenes"
prueba catalogo http://10.0.2.30:3003/health "catálogo -> órdenes"
c=$($SSH ordenes "curl -s -o /dev/null -m 4 -w '%{http_code}' http://10.0.2.20:3002/health" 2>/dev/null)
[ "$c" = "200" ] && aviso "órdenes -> carrito responde (el SG no lo necesita)" || bien "órdenes -> carrito bloqueado (correcto)"
c=$($SSH ordenes "curl -s -o /dev/null -m 6 -w '%{http_code}' https://checkip.amazonaws.com" 2>/dev/null)
[ "$c" = "200" ] && bien "salida a internet por NAT del gateway" || aviso "las privadas no salen a internet (solo afecta actualizaciones)"

# ----------------------------------------------------------------------------- 8. Gateway público
titulo "8. API pública por el gateway ($GW)"
for s in catalogo carrito ordenes; do
  r=$(curl -s -m 8 http://$GW/api/$s/health)
  echo "$r" | grep -q '"status":"ok"' && bien "/api/$s/health: ok" || mal "/api/$s/health: ${r:-sin respuesta}"
done
U="http://$GW/api/catalogo/productos?categoria=linea-blanca&precio_max=16000"
x1=$(curl -s -m 8 -D - -o /dev/null "$U" | tr -d '\r' | awk -F': ' 'tolower($1)=="x-cache"{print $2}')
x2=$(curl -s -m 8 -D - -o /dev/null "$U" | tr -d '\r' | awk -F': ' 'tolower($1)=="x-cache"{print $2}')
[ "$x2" = "HIT" ] && bien "cache-aside: 1a=$x1, 2a=$x2" || mal "cache-aside: 1a=${x1:-?}, 2a=${x2:-?} (se esperaba HIT)"
inv=$(curl -s -m 8 -o /dev/null -w '%{http_code}' http://$GW/api/ordenes/inventario)
[ "$inv" = "200" ] && bien "inventario por el gateway (200)" || mal "inventario por el gateway ($inv)"

titulo "9. Flujo de sesión (carrito -> órdenes -> Redis)"
tok=$(curl -s -m 8 -X POST http://$GW/api/carrito/sesiones -H 'Content-Type: application/json' \
      -d '{"email":"mariana.lopez@correo.mx","password":"Demo2026!"}' | grep -o '"token":"[^"]*"' | cut -d'"' -f4)
if [ -n "$tok" ]; then
  bien "inicio de sesión de prueba (token creado en Redis)"
  c=$(curl -s -m 8 -o /dev/null -w '%{http_code}' -H "Authorization: Bearer $tok" http://$GW/api/carrito/carrito)
  [ "$c" = "200" ] && bien "consulta del carrito con la sesión (200)" || aviso "consulta del carrito devolvió $c"
  curl -s -m 8 -o /dev/null -X DELETE -H "Authorization: Bearer $tok" http://$GW/api/carrito/sesiones
  bien "sesión de prueba cerrada"
else mal "no se pudo iniciar sesión con el usuario de prueba"; fi

echo; echo "======================================================="
echo " Resultado: $OK correctas, $AVISO avisos, $FALLA fallas"
echo "======================================================="
[ $FALLA -eq 0 ]
