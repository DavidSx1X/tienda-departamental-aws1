#!/usr/bin/env python3
"""
Prueba de rendimiento del catálogo: tiempo de respuesta CON caché (Redis, X-Cache: HIT)
contra SIN caché (Redis apagado, X-Cache: BYPASS, la consulta va directo a MongoDB).

Solo usa la biblioteca estándar de Python 3, así que corre igual en CloudShell que en una laptop.

Uso recomendado (CloudShell, con los alias SSH gw/catalogo configurados):
    python3 ~/tienda-departamental/pruebas/rendimiento_cache.py --controlar-redis

    1. Verifica que el Redis de caché esté encendido y calienta la caché (1 petición).
    2. Mide N peticiones con caché            -> se esperan X-Cache: HIT
    3. Apaga el Redis de caché por SSH         (docker stop catalogo-redis-cache)
    4. Mide N peticiones sin caché             -> se esperan X-Cache: BYPASS
    5. Vuelve a encender Redis                 (docker start catalogo-redis-cache)
    6. Imprime la tabla y guarda JSON, CSV, Markdown y una gráfica SVG en pruebas/resultados/

Sin --controlar-redis mide solo el estado actual (útil desde la laptop o el panel):
    python3 rendimiento_cache.py --etiqueta "con cache"
    (apagar Redis en CloudShell)
    python3 rendimiento_cache.py --etiqueta "sin cache"

Opciones: --base http://IP_GATEWAY  --ruta /api/catalogo/productos?...  -n 100
La URL base también se puede dar con la variable de entorno TIENDA_BASE_URL.
"""
import argparse
import csv
import json
import math
import os
import statistics
import subprocess
import sys
import time
import urllib.error
import urllib.request
from datetime import datetime
from pathlib import Path

# Conexión directa, sin revisar la configuración de proxy de Windows: en Windows esa revisión
# hace una búsqueda DNS inversa de la IP en cada petición y puede agregar más de 1 s.
ABRIR = urllib.request.build_opener(urllib.request.ProxyHandler({})).open

BASE_DEFECTO = os.getenv("TIENDA_BASE_URL", "http://184.198.172.136")
RUTA_DEFECTO = "/api/catalogo/productos?categoria=linea-blanca&precio_max=16000"
CONTENEDOR_REDIS = "catalogo-redis-cache"


def peticion(url: str, timeout: float = 10.0):
    """Una petición GET. Devuelve (milisegundos, código HTTP, valor de X-Cache)."""
    req = urllib.request.Request(url, headers={"Accept": "application/json"})
    t0 = time.perf_counter()
    try:
        with ABRIR(req, timeout=timeout) as r:
            r.read()
            codigo, cache = r.status, r.headers.get("X-Cache", "-")
    except urllib.error.HTTPError as e:
        e.read()
        codigo, cache = e.code, e.headers.get("X-Cache", "-")
    except Exception:  # timeout o conexión rechazada
        codigo, cache = 0, "ERROR"
    return (time.perf_counter() - t0) * 1000.0, codigo, cache


def percentil(valores, p):
    """Percentil por el método del rango más cercano (p entre 0 y 100)."""
    orden = sorted(valores)
    k = max(0, min(len(orden) - 1, math.ceil(p / 100.0 * len(orden)) - 1))
    return orden[k]


def medir(base: str, ruta: str, n: int, etiqueta: str, pausa_ms: float = 0.0):
    """Hace n peticiones secuenciales y devuelve un diccionario con estadísticas."""
    url = base.rstrip("/") + ruta
    tiempos, codigos, caches = [], {}, {}
    for _ in range(n):
        ms, codigo, cache = peticion(url)
        tiempos.append(ms)
        codigos[str(codigo)] = codigos.get(str(codigo), 0) + 1
        caches[cache] = caches.get(cache, 0) + 1
        if pausa_ms:
            time.sleep(pausa_ms / 1000.0)
    return {
        "etiqueta": etiqueta,
        "url": url,
        "peticiones": n,
        "promedio_ms": round(statistics.mean(tiempos), 2),
        "mediana_ms": round(statistics.median(tiempos), 2),
        "min_ms": round(min(tiempos), 2),
        "max_ms": round(max(tiempos), 2),
        "p95_ms": round(percentil(tiempos, 95), 2),
        "desv_est_ms": round(statistics.pstdev(tiempos), 2),
        "codigos_http": codigos,
        "x_cache": caches,
        "tiempos_ms": [round(t, 2) for t in tiempos],
    }


def redis(accion: str):
    """Enciende o apaga el Redis de caché del catálogo por SSH (alias 'catalogo')."""
    r = subprocess.run(["ssh", "catalogo", f"docker {accion} {CONTENEDOR_REDIS}"],
                       capture_output=True, text=True, timeout=60)
    if r.returncode != 0:
        sys.exit(f"No se pudo hacer 'docker {accion}' en el EC2 de catálogo: {r.stderr.strip()}\n"
                 "Revisa que tu IP de CloudShell esté autorizada en el Security Group (puerto 22).")
    print(f"   docker {accion} {CONTENEDOR_REDIS} -> {r.stdout.strip()}")


def esperar_salud(base: str, esperado: str, limite_s: int = 40):
    """Espera a que /api/catalogo/health reporte redis_cache == 'ok' (esperado='ok') o distinto de ok."""
    fin = time.time() + limite_s
    while time.time() < fin:
        try:
            with ABRIR(base.rstrip("/") + "/api/catalogo/health", timeout=5) as r:
                estado = json.loads(r.read())["dependencias"]["redis_cache"]
        except urllib.error.HTTPError as e:
            estado = json.loads(e.read()).get("dependencias", {}).get("redis_cache", "?")
        except Exception:
            estado = "?"
        if (estado == "ok") == (esperado == "ok"):
            return estado
        time.sleep(1)
    return estado


def tabla(resultados):
    filas = ["| Escenario | Peticiones | Promedio (ms) | Mediana (ms) | Mín (ms) | Máx (ms) | p95 (ms) | X-Cache | HTTP |",
             "| --- | --- | --- | --- | --- | --- | --- | --- | --- |"]
    for r in resultados:
        xc = ", ".join(f"{k} {v}" for k, v in r["x_cache"].items())
        hc = ", ".join(f"{k} ×{v}" for k, v in r["codigos_http"].items())
        filas.append(f"| {r['etiqueta']} | {r['peticiones']} | {r['promedio_ms']} | {r['mediana_ms']} | "
                     f"{r['min_ms']} | {r['max_ms']} | {r['p95_ms']} | {xc} | {hc} |")
    if len(resultados) == 2:
        con, sin = resultados
        if con["promedio_ms"] > 0:
            filas.append("")
            factor = sin['promedio_ms'] / con['promedio_ms']
            filas.append(f"Relación de promedios (sin caché / con caché): {factor:.2f}×; "
                         f"la caché cambia el tiempo promedio en {(con['promedio_ms'] / sin['promedio_ms'] - 1) * 100:+.1f} %.")
    return "\n".join(filas)


def grafica_svg(resultados, ruta: Path):
    """Gráfica de barras (promedio y p95 por escenario) sin depender de matplotlib."""
    metricas = [("promedio_ms", "Promedio"), ("p95_ms", "p95")]
    maximo = max(r[m] for r in resultados for m, _ in metricas) or 1
    ancho, alto, izq, abajo = 640, 360, 70, 300
    colores = ["#2a6fdb", "#e07b39", "#3a9d5d", "#9b59b6"]
    partes = [f'<svg xmlns="http://www.w3.org/2000/svg" width="{ancho}" height="{alto}" font-family="Arial" font-size="13">',
              f'<text x="{ancho/2}" y="22" text-anchor="middle" font-size="15" font-weight="bold">'
              f'Tiempo de respuesta del catálogo ({resultados[0]["peticiones"]} peticiones por escenario)</text>',
              f'<line x1="{izq}" y1="{abajo}" x2="{ancho-20}" y2="{abajo}" stroke="#333"/>',
              f'<line x1="{izq}" y1="40" x2="{izq}" y2="{abajo}" stroke="#333"/>',
              f'<text x="18" y="{(abajo+40)/2}" transform="rotate(-90 18 {(abajo+40)/2})" text-anchor="middle">ms</text>']
    for i in range(5):
        v = maximo * i / 4
        y = abajo - (abajo - 50) * i / 4
        partes.append(f'<text x="{izq-6}" y="{y+4}" text-anchor="end" fill="#555">{v:.0f}</text>')
        partes.append(f'<line x1="{izq}" y1="{y}" x2="{ancho-20}" y2="{y}" stroke="#ddd"/>')
    grupo = (ancho - izq - 40) / len(metricas)
    barra = grupo / (len(resultados) + 1)
    for gi, (m, nombre) in enumerate(metricas):
        x0 = izq + 20 + gi * grupo
        partes.append(f'<text x="{x0 + barra*len(resultados)/2}" y="{abajo+20}" text-anchor="middle">{nombre}</text>')
        for ri, r in enumerate(resultados):
            h = (abajo - 50) * r[m] / maximo
            x = x0 + ri * barra
            partes.append(f'<rect x="{x}" y="{abajo-h}" width="{barra-6}" height="{h}" fill="{colores[ri % 4]}"/>')
            partes.append(f'<text x="{x + (barra-6)/2}" y="{abajo-h-5}" text-anchor="middle">{r[m]:.1f}</text>')
    for ri, r in enumerate(resultados):
        y = alto - 22 + 0 * ri
        x = izq + ri * 220
        partes.append(f'<rect x="{x}" y="{y-11}" width="12" height="12" fill="{colores[ri % 4]}"/>')
        partes.append(f'<text x="{x+18}" y="{y}">{r["etiqueta"]}</text>')
    partes.append("</svg>")
    ruta.write_text("\n".join(partes), encoding="utf-8")


def guardar(resultados, carpeta: Path):
    carpeta.mkdir(parents=True, exist_ok=True)
    sello = datetime.now().strftime("%Y%m%d_%H%M%S")
    base = carpeta / f"rendimiento_{sello}"
    Path(f"{base}.json").write_text(json.dumps(resultados, indent=2, ensure_ascii=False), encoding="utf-8")
    with open(f"{base}.csv", "w", newline="", encoding="utf-8") as f:
        w = csv.writer(f)
        w.writerow(["escenario", "n", "ms"])
        for r in resultados:
            for i, t in enumerate(r["tiempos_ms"], 1):
                w.writerow([r["etiqueta"], i, t])
    Path(f"{base}.md").write_text(tabla(resultados) + "\n", encoding="utf-8")
    grafica_svg(resultados, Path(f"{base}.svg"))
    return base


def main():
    ap = argparse.ArgumentParser(description="Prueba de rendimiento del catálogo con y sin caché")
    ap.add_argument("--base", default=BASE_DEFECTO, help="URL del gateway (sin / final)")
    ap.add_argument("--ruta", default=RUTA_DEFECTO, help="Ruta del catálogo a medir")
    ap.add_argument("-n", type=int, default=100, help="Peticiones por escenario (100 por defecto)")
    ap.add_argument("--controlar-redis", action="store_true",
                    help="Apaga y enciende el Redis de caché por SSH para medir ambos escenarios")
    ap.add_argument("--etiqueta", default=None, help="Nombre del escenario cuando no se controla Redis")
    ap.add_argument("--salida", default=str(Path(__file__).resolve().parent / "resultados"))
    a = ap.parse_args()

    print(f"Gateway: {a.base}\nRuta:    {a.ruta}\nPeticiones por escenario: {a.n}\n")
    resultados = []
    if a.controlar_redis:
        print("1) Redis de caché encendido y caché caliente")
        redis("start")
        esperar_salud(a.base, "ok")
        peticion(a.base.rstrip("/") + a.ruta)            # primera petición = MISS, llena la caché
        print("2) Midiendo CON caché ...")
        resultados.append(medir(a.base, a.ruta, a.n, "Con caché (Redis)"))
        print("3) Apagando el Redis de caché")
        redis("stop")
        esperar_salud(a.base, "caido")
        print("4) Midiendo SIN caché (MongoDB directo) ...")
        resultados.append(medir(a.base, a.ruta, a.n, "Sin caché (MongoDB)"))
        print("5) Encendiendo de nuevo el Redis de caché")
        redis("start")
        print(f"   catálogo: redis_cache = {esperar_salud(a.base, 'ok')}")
    else:
        resultados.append(medir(a.base, a.ruta, a.n, a.etiqueta or "Estado actual"))

    print("\n" + tabla(resultados) + "\n")
    base = guardar(resultados, Path(a.salida))
    print(f"Resultados guardados en {base}.json / .csv / .md / .svg")


if __name__ == "__main__":
    main()
