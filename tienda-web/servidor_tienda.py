#!/usr/bin/env python3
"""
Tienda web (interfaz de cliente) — Tienda Departamental en AWS.

Servidor local ligero (solo biblioteca estándar de Python 3.8+) que:
  * sirve la aplicación web de tienda-web/ en http://127.0.0.1:8090
  * reenvía /api/... al gateway de AWS tal cual (método, cuerpo, token Bearer, código y X-Cache),
    para que el navegador no tenga problemas de CORS.

Uso (desde la raíz del repositorio):
    python tienda-web/servidor_tienda.py
    python tienda-web/servidor_tienda.py --base http://IP_GATEWAY --puerto 8090

La URL del gateway se toma de --base, de TIENDA_BASE_URL o del valor por defecto.
No guarda datos ni contraseñas. Los datos de tarjeta del pago simulado nunca llegan a este servidor.
"""
import argparse
import re
import os
import sys
import urllib.error
import urllib.parse
import urllib.request
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

# Conexión directa, sin revisar la configuración de proxy de Windows: en Windows esa revisión
# hace una búsqueda DNS inversa de la IP en cada petición y puede agregar más de 1 s.
VERBOSO = bool(os.getenv("VERBOSO"))
ABRIR = urllib.request.build_opener(urllib.request.ProxyHandler({})).open

CARPETA = Path(__file__).resolve().parent
ESTATICOS = {"/": "index.html", "/index.html": "index.html", "/estilos.css": "estilos.css",
             "/app.js": "app.js", "/ilustraciones.js": "ilustraciones.js", "/datos_demo.js": "datos_demo.js",
             "/fotos.js": "fotos.js"}
TIPOS = {".html": "text/html", ".css": "text/css", ".js": "application/javascript",
         ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png", ".webp": "image/webp"}
FOTO_VALIDA = re.compile(r"^/fotos/([A-Za-z0-9][A-Za-z0-9._-]{0,80}\.(?:jpg|jpeg|png|webp))$")


class Tienda(BaseHTTPRequestHandler):
    base_url = "http://184.198.172.136"
    server_version = "TiendaWeb/1.0"

    def log_message(self, fmt, *args):
        # Sin mensajes por petición: en Windows, si alguien da clic en la consola (modo "Seleccionar"),
        # escribir en ella congela el servidor hasta presionar una tecla.
        if VERBOSO:
            sys.stderr.write("  %s %s\n" % (self.command, self.path.split("?")[0]))

    def enviar(self, codigo, datos, tipo, extra=None):
        self.send_response(codigo)
        self.send_header("Content-Type", tipo)
        self.send_header("Content-Length", str(len(datos)))
        if not (extra and "Cache-Control" in extra):
            self.send_header("Cache-Control", "no-store")
        for k, v in (extra or {}).items():
            self.send_header(k, v)
        self.end_headers()
        self.wfile.write(datos)

    def do_GET(self):
        ruta = self.path.split("?")[0]
        if ruta.startswith("/api/"):
            return self.proxy()
        if ruta == "/config":
            return self.enviar(200, ('{"base_url": "%s"}' % self.base_url).encode(), "application/json")
        m = FOTO_VALIDA.match(urllib.parse.unquote(ruta))
        if m:   # solo archivos de imagen dentro de tienda-web/fotos/, sin subcarpetas ni "..".
            archivo = CARPETA / "fotos" / m.group(1)
            if archivo.is_file():
                return self.enviar(200, archivo.read_bytes(), TIPOS[archivo.suffix.lower()], {"Cache-Control": "max-age=3600"})
            return self.enviar(404, b"", "text/plain")
        if ruta in ESTATICOS:
            archivo = CARPETA / ESTATICOS[ruta]
            tipo = TIPOS.get(archivo.suffix, "text/plain")
            return self.enviar(200, archivo.read_bytes(), tipo + "; charset=utf-8")
        self.enviar(404, b'{"error":"no encontrado"}', "application/json")

    def do_POST(self):
        if self.path.startswith("/api/"):
            return self.proxy()
        self.enviar(404, b'{"error":"no encontrado"}', "application/json")

    do_PUT = do_PATCH = do_DELETE = do_POST

    def proxy(self):
        """Reenvío transparente al gateway: mismo método, cuerpo y token; mismo código de respuesta."""
        n = int(self.headers.get("Content-Length") or 0)
        cuerpo = self.rfile.read(n) if n else (b"{}" if self.command in ("POST", "PUT", "PATCH") else None)
        cab = {"Accept": "application/json", "Content-Type": "application/json"}
        if self.headers.get("Authorization"):
            cab["Authorization"] = self.headers["Authorization"]
        req = urllib.request.Request(self.base_url + self.path, data=cuerpo, method=self.command, headers=cab)
        try:
            with ABRIR(req, timeout=15) as r:
                codigo, hdr, datos = r.status, r.headers, r.read()
        except urllib.error.HTTPError as e:
            codigo, hdr, datos = e.code, e.headers, e.read()
        except Exception as e:  # gateway apagado o sin internet
            msg = ('{"error":{"codigo":"SIN_CONEXION","mensaje":"No se pudo contactar al gateway: %s"}}'
                   % str(e).replace('"', "'"))
            return self.enviar(502, msg.encode(), "application/json")
        extra = {"X-Cache": hdr["X-Cache"]} if hdr.get("X-Cache") else None
        self.enviar(codigo, datos, hdr.get("Content-Type", "application/json"), extra)


def main():
    ap = argparse.ArgumentParser(description="Tienda web local conectada al gateway de AWS")
    ap.add_argument("--base", default=os.getenv("TIENDA_BASE_URL", "http://184.198.172.136"))
    ap.add_argument("--puerto", type=int, default=int(os.getenv("TIENDA_PUERTO", "8090")))
    a = ap.parse_args()
    Tienda.base_url = a.base.rstrip("/")
    srv = ThreadingHTTPServer(("127.0.0.1", a.puerto), Tienda)
    print(f"Tienda lista en http://127.0.0.1:{a.puerto}  (gateway: {Tienda.base_url})  — Ctrl+C para salir")
    try:
        srv.serve_forever()
    except KeyboardInterrupt:
        print("\nTienda detenida.")


if __name__ == "__main__":
    main()
