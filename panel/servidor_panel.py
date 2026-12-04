#!/usr/bin/env python3
"""
Panel local de pruebas y modelado — Tienda Departamental en AWS.

Servidor ligero (solo biblioteca estándar de Python 3.8+) que:
  * sirve la página panel/index.html en http://127.0.0.1:8080
  * reenvía las peticiones de la página al gateway de AWS (evita problemas de CORS)
  * ejecuta desde la laptop la prueba de rendimiento y la de concurrencia vía API
  * muestra los archivos reales del modelado (SQL, $jsonSchema, llaves de Redis)

Uso:
    python panel/servidor_panel.py
    python panel/servidor_panel.py --base http://IP_GATEWAY --puerto 8080

La URL del gateway se toma, en este orden, de: --base, la variable TIENDA_BASE_URL,
panel/config.json (copiar de config.example.json) o el valor por defecto. También se
puede cambiar desde la barra superior de la página. El panel no guarda ni pide
contraseñas: solo usa los endpoints públicos de la API.
"""
import argparse
import json
import os
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

PANEL = Path(__file__).resolve().parent
RAIZ = PANEL.parent
sys.path.insert(0, str(RAIZ / "pruebas"))
import rendimiento_cache          # noqa: E402  (pruebas/rendimiento_cache.py)
import prueba_concurrencia_api    # noqa: E402  (pruebas/prueba_concurrencia_api.py)

# Conexión directa, sin revisar la configuración de proxy de Windows: en Windows esa revisión
# hace una búsqueda DNS inversa de la IP en cada petición y puede agregar más de 1 s.
VERBOSO = bool(os.getenv("VERBOSO"))
ABRIR = urllib.request.build_opener(urllib.request.ProxyHandler({})).open

# Archivos del modelado que la página puede mostrar (lista cerrada: nada más del disco)
ARCHIVOS_MODELO = {
    "pg_esquema": "servicios/ordenes/db/init/01_esquema.sql",
    "pg_funcion": "servicios/ordenes/db/init/02_funcion_compra.sql",
    "pg_semilla": "servicios/ordenes/db/init/03_datos_semilla.sql",
    "mongo_colecciones": "servicios/catalogo/db/mongo-init/01_colecciones.js",
    "redis_claves": "servicios/carrito/redis/estructura_claves.redis",
    "redis_cache_conf": "servicios/catalogo/redis/redis-cache.conf",
    "redis_carrito_conf": "servicios/carrito/redis/redis-carrito.conf",
    "prueba_concurrencia_bd": "pruebas/prueba_concurrencia_bd.sh",
}


def base_inicial(arg):
    if arg:
        return arg
    if os.getenv("TIENDA_BASE_URL"):
        return os.environ["TIENDA_BASE_URL"]
    cfg = PANEL / "config.json"
    if cfg.exists():
        try:
            return json.loads(cfg.read_text(encoding="utf-8"))["base_url"]
        except (ValueError, KeyError):
            pass
    return "http://184.198.172.136"


class Panel(BaseHTTPRequestHandler):
    base_url = "http://184.198.172.136"
    server_version = "PanelTienda/1.0"

    # ---------- utilidades ----------
    def log_message(self, fmt, *args):
        # Sin mensajes por petición: en Windows, si alguien da clic en la consola (modo "Seleccionar"),
        # escribir en ella congela el servidor hasta presionar una tecla.
        if VERBOSO:
            sys.stderr.write("  %s %s\n" % (self.command, self.path.split("?")[0]))

    def responder(self, codigo, cuerpo, tipo="application/json; charset=utf-8"):
        datos = cuerpo if isinstance(cuerpo, bytes) else json.dumps(cuerpo, ensure_ascii=False).encode()
        self.send_response(codigo)
        self.send_header("Content-Type", tipo)
        self.send_header("Content-Length", str(len(datos)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(datos)

    def leer_json(self):
        n = int(self.headers.get("Content-Length") or 0)
        if not n:
            return {}
        try:
            return json.loads(self.rfile.read(n))
        except ValueError:
            return {}

    def base(self):
        """La página puede mandar otra URL del gateway en X-Base-Url (solo http/https)."""
        b = (self.headers.get("X-Base-Url") or self.base_url).strip().rstrip("/")
        if urllib.parse.urlparse(b).scheme not in ("http", "https"):
            b = self.base_url
        return b

    # ---------- rutas ----------
    def do_GET(self):
        u = urllib.parse.urlparse(self.path)
        if u.path in ("/", "/index.html"):
            return self.responder(200, (PANEL / "index.html").read_bytes(), "text/html; charset=utf-8")
        if u.path == "/config":
            return self.responder(200, {"base_url": self.base_url, "archivos": list(ARCHIVOS_MODELO)})
        if u.path == "/archivo":
            clave = urllib.parse.parse_qs(u.query).get("id", [""])[0]
            if clave not in ARCHIVOS_MODELO:
                return self.responder(404, {"error": "archivo no permitido"})
            ruta = RAIZ / ARCHIVOS_MODELO[clave]
            texto = ruta.read_text(encoding="utf-8") if ruta.exists() else f"(No se encontró {ARCHIVOS_MODELO[clave]})"
            return self.responder(200, {"ruta": ARCHIVOS_MODELO[clave], "contenido": texto})
        if u.path.startswith("/proxy/"):
            return self.proxy()
        self.responder(404, {"error": "ruta no encontrada"})

    def do_POST(self):
        u = urllib.parse.urlparse(self.path)
        if u.path.startswith("/proxy/"):
            return self.proxy()
        datos = self.leer_json()
        if u.path == "/prueba/rendimiento":
            n = max(1, min(int(datos.get("n", 100)), 1000))
            ruta = datos.get("ruta") or rendimiento_cache.RUTA_DEFECTO
            if not ruta.startswith("/api/"):
                return self.responder(400, {"error": "La ruta debe empezar con /api/"})
            r = rendimiento_cache.medir(self.base(), ruta, n, datos.get("etiqueta") or "Medición")
            return self.responder(200, r)
        if u.path == "/prueba/concurrencia":
            r = prueba_concurrencia_api.ejecutar(
                self.base(), datos.get("sku") or "SAR-TFL-24",
                tuple(int(c) for c in (datos.get("clientes") or [1, 2])),
                int(datos.get("reabastecer") or 0))
            return self.responder(200, r)
        self.responder(404, {"error": "ruta no encontrada"})

    do_PUT = do_POST
    do_PATCH = do_POST
    do_DELETE = do_POST

    def proxy(self):
        """Reenvía /proxy/api/... al gateway y devuelve código, tiempo, X-Cache y cuerpo."""
        destino = self.base() + self.path[len("/proxy"):]
        cuerpo = None
        if self.command in ("POST", "PUT", "PATCH"):
            n = int(self.headers.get("Content-Length") or 0)
            cuerpo = self.rfile.read(n) if n else b"{}"
        cab = {"Accept": "application/json", "Content-Type": "application/json"}
        if self.headers.get("Authorization"):
            cab["Authorization"] = self.headers["Authorization"]
        req = urllib.request.Request(destino, data=cuerpo, method=self.command, headers=cab)
        t0 = time.perf_counter()
        try:
            with ABRIR(req, timeout=15) as r:
                codigo, hdr, texto = r.status, r.headers, r.read().decode("utf-8", "replace")
        except urllib.error.HTTPError as e:
            codigo, hdr, texto = e.code, e.headers, e.read().decode("utf-8", "replace")
        except Exception as e:  # sin conexión, DNS, tiempo agotado
            return self.responder(200, {"status": 0, "ms": round((time.perf_counter() - t0) * 1000, 1),
                                        "x_cache": None, "url": destino,
                                        "body": {"error": {"codigo": "SIN_CONEXION", "mensaje": str(e)}}})
        try:
            body = json.loads(texto)
        except ValueError:
            body = texto
        self.responder(200, {"status": codigo, "ms": round((time.perf_counter() - t0) * 1000, 1),
                             "x_cache": hdr.get("X-Cache"), "url": destino, "body": body})


def main():
    ap = argparse.ArgumentParser(description="Panel local de pruebas y modelado")
    ap.add_argument("--base", help="URL del gateway, por ejemplo http://184.198.172.136")
    ap.add_argument("--puerto", type=int, default=int(os.getenv("PANEL_PUERTO", "8080")))
    a = ap.parse_args()
    Panel.base_url = base_inicial(a.base).rstrip("/")
    srv = ThreadingHTTPServer(("127.0.0.1", a.puerto), Panel)   # solo accesible desde esta computadora
    print(f"Panel listo en http://127.0.0.1:{a.puerto}  (gateway: {Panel.base_url})  — Ctrl+C para salir")
    try:
        srv.serve_forever()
    except KeyboardInterrupt:
        print("\nPanel detenido.")


if __name__ == "__main__":
    main()
