#!/usr/bin/env python3
"""
Prueba de concurrencia a través de la API pública (gateway -> servicio de órdenes -> PostgreSQL).

Dos clientes intentan comprar AL MISMO TIEMPO todas las piezas que quedan de un SKU
(por defecto SAR-TFL-24, que en los datos semilla tiene 1 pieza).
Resultado correcto: una compra 201 (CONFIRMADA), la otra 409 (SIN_EXISTENCIAS),
inventario final 0 y una sola orden nueva. Nunca existencias negativas.

Solo usa la biblioteca estándar. Uso (CloudShell o laptop):
    python3 prueba_concurrencia_api.py
    python3 prueba_concurrencia_api.py --sku SAR-TFL-24 --clientes 1 2 --base http://IP_GATEWAY

Si el SKU ya está en 0, agrega --reabastecer 1 para sumar una pieza antes de la prueba
(usa POST /inventario/{sku}/entradas, que deja registro en movimientos_inventario).
Para volver a los datos semilla: pruebas/reiniciar_datos.sh
"""
import argparse
import json
import os
import threading
import time
import urllib.error
import urllib.request

# Conexión directa, sin revisar la configuración de proxy de Windows: en Windows esa revisión
# hace una búsqueda DNS inversa de la IP en cada petición y puede agregar más de 1 s.
ABRIR = urllib.request.build_opener(urllib.request.ProxyHandler({})).open

BASE_DEFECTO = os.getenv("TIENDA_BASE_URL", "http://184.198.172.136")


def llamar(metodo, url, cuerpo=None, timeout=15):
    datos = json.dumps(cuerpo).encode() if cuerpo is not None else None
    req = urllib.request.Request(url, data=datos, method=metodo,
                                 headers={"Content-Type": "application/json", "Accept": "application/json"})
    t0 = time.perf_counter()
    try:
        with ABRIR(req, timeout=timeout) as r:
            codigo, texto = r.status, r.read().decode()
    except urllib.error.HTTPError as e:
        codigo, texto = e.code, e.read().decode()
    except Exception as e:                 # sin conexión o tiempo agotado
        codigo, texto = 0, json.dumps({"error": {"codigo": "SIN_CONEXION", "mensaje": str(e)}})
    ms = (time.perf_counter() - t0) * 1000
    try:
        return codigo, json.loads(texto), ms
    except ValueError:
        return codigo, {"texto": texto}, ms


def ejecutar(base, sku="SAR-TFL-24", clientes=(1, 2), reabastecer=0):
    """Corre la prueba y devuelve un diccionario con todo lo observado (lo usa también el panel)."""
    api = base.rstrip("/") + "/api/ordenes"
    if reabastecer:
        llamar("POST", f"{api}/inventario/{sku}/entradas", {"cantidad": reabastecer})

    c, inv, _ = llamar("GET", f"{api}/inventario/{sku}")
    if c != 200:
        return {"error": f"No se pudo leer el inventario de {sku} (HTTP {c})", "respuesta": inv}
    inicial = inv["existencias"]
    if inicial <= 0:
        return {"error": f"{sku} tiene 0 existencias. Ejecuta reiniciar_datos.sh o usa --reabastecer 1.",
                "existencias_iniciales": inicial}

    # Nombre y precio reales para el renglón (los mismos que mandaría el carrito)
    _, prod, _ = llamar("GET", f"{base.rstrip('/')}/api/catalogo/productos/{sku}")
    nombre = prod.get("nombre", sku)
    precio = str(prod.get("precio", "0"))

    historial_antes = {cid: llamar("GET", f"{api}/clientes/{cid}/ordenes")[1].get("total_ordenes") for cid in clientes}

    barrera = threading.Barrier(len(clientes))
    resultados = [None] * len(clientes)

    def comprar(i, cid):
        cuerpo = {"cliente_id": cid,
                  "renglones": [{"sku": sku, "nombre": nombre, "cantidad": inicial, "precio": precio}]}
        barrera.wait()                       # las dos compras salen en el mismo instante
        t_envio = time.time()
        codigo, resp, ms = llamar("POST", f"{api}/ordenes", cuerpo)
        resultados[i] = {"cliente_id": cid, "cantidad": inicial, "http": codigo, "ms": round(ms, 1),
                         "enviada_en": round(t_envio, 4), "respuesta": resp}

    hilos = [threading.Thread(target=comprar, args=(i, cid)) for i, cid in enumerate(clientes)]
    for h in hilos:
        h.start()
    for h in hilos:
        h.join()

    _, inv_fin, _ = llamar("GET", f"{api}/inventario/{sku}")
    final = inv_fin.get("existencias")
    historial_despues = {cid: llamar("GET", f"{api}/clientes/{cid}/ordenes")[1].get("total_ordenes") for cid in clientes}
    nuevas = sum((historial_despues[c] or 0) - (historial_antes[c] or 0) for c in clientes)
    exitosas = [r for r in resultados if r["http"] == 201]
    rechazadas = [r for r in resultados if r["http"] == 409]
    diferencia_envio_ms = abs(resultados[0]["enviada_en"] - resultados[-1]["enviada_en"]) * 1000

    correcto = (len(exitosas) == 1 and len(rechazadas) == len(clientes) - 1
                and final == 0 and nuevas == 1)
    return {"sku": sku, "existencias_iniciales": inicial, "existencias_finales": final,
            "ordenes_nuevas": nuevas, "diferencia_envio_ms": round(diferencia_envio_ms, 2),
            "compras": resultados, "correcto": correcto}


def main():
    ap = argparse.ArgumentParser(description="Dos compras simultáneas del último artículo, vía API")
    ap.add_argument("--base", default=BASE_DEFECTO)
    ap.add_argument("--sku", default="SAR-TFL-24")
    ap.add_argument("--clientes", type=int, nargs="+", default=[1, 2])
    ap.add_argument("--reabastecer", type=int, default=0)
    a = ap.parse_args()

    r = ejecutar(a.base, a.sku, tuple(a.clientes), a.reabastecer)
    if "error" in r:
        raise SystemExit(r["error"])
    print(f"SKU {r['sku']}: existencias iniciales = {r['existencias_iniciales']}")
    print(f"Las {len(r['compras'])} compras se enviaron con {r['diferencia_envio_ms']} ms de diferencia\n")
    for c in r["compras"]:
        resp = c["respuesta"]
        detalle = (f"orden {resp.get('orden_id')} {resp.get('estado')}" if c["http"] == 201
                   else resp.get("error", {}).get("codigo", resp))
        print(f"  Cliente {c['cliente_id']} pide {c['cantidad']} -> HTTP {c['http']}  {detalle}  [{c['ms']} ms]")
    print(f"\nExistencias finales: {r['existencias_finales']}")
    print(f"Órdenes nuevas registradas: {r['ordenes_nuevas']}")
    print("RESULTADO:", "CORRECTO — una compra confirmada, la otra rechazada, inventario en 0"
          if r["correcto"] else "REVISAR — el resultado no es el esperado")


if __name__ == "__main__":
    main()
