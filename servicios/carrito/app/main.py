"""
Servicio de carrito y sesiones — FastAPI + Redis
Proyecto Final: Tienda Departamental · Bases de Datos en la Nube · UPV

Dueño del Redis de carrito y sesiones. No toca MongoDB ni PostgreSQL:
pide precios al catálogo y confirma la compra con el servicio de órdenes.
"""
import os
import time
import uuid
from decimal import Decimal
from typing import Optional

import httpx
import redis
from fastapi import Depends, FastAPI, HTTPException, Request
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field

r = redis.Redis(host=os.getenv("REDIS_HOST", "redis"), port=6379, password=os.getenv("REDIS_PASSWORD") or None,
                socket_connect_timeout=0.5, socket_timeout=0.5, decode_responses=True)
CATALOGO_URL = os.getenv("CATALOGO_URL", "http://10.0.2.10:3001")
ORDENES_URL = os.getenv("ORDENES_URL", "http://10.0.2.30:3003")
TIMEOUT = float(os.getenv("TIMEOUT_MS", "2000")) / 1000
SESION_TTL = int(os.getenv("SESION_TTL", "1800"))
CARRITO_TTL = int(os.getenv("CARRITO_TTL", "604800"))
INICIO = time.time()

app = FastAPI(
    title="Servicio de carrito y sesiones",
    version="1.0.0",
    root_path=os.getenv("ROOT_PATH", ""),
    description="Sesiones y carrito en Redis con expiración; confirma la compra llamando al servicio de órdenes.",
)


# ----------------------------------------------------------------------------- errores
def error(status: int, codigo: str, mensaje: str, **extra):
    raise HTTPException(status, detail={"codigo": codigo, "mensaje": mensaje, **extra})


@app.exception_handler(HTTPException)
async def http_error(_: Request, exc: HTTPException):
    det = exc.detail if isinstance(exc.detail, dict) else {"codigo": "ERROR", "mensaje": str(exc.detail)}
    return JSONResponse(status_code=exc.status_code, content={"error": det})


@app.exception_handler(redis.RedisError)
async def redis_caido(_: Request, exc: redis.RedisError):
    return JSONResponse(status_code=503, content={"error": {
        "codigo": "CARRITO_NO_DISPONIBLE",
        "mensaje": "El almacén de carritos y sesiones no responde. Intente en unos momentos."}})


def llamar(metodo: str, url: str, servicio: str, **kw) -> httpx.Response:
    """Llamada a otro servicio con tiempo límite: nunca se queda colgada."""
    try:
        return httpx.request(metodo, url, timeout=TIMEOUT, **kw)
    except httpx.HTTPError:
        error(503, "SERVICIO_NO_DISPONIBLE", f"El servicio de {servicio} no respondió (tiempo límite {TIMEOUT:.0f} s).",
              servicio=servicio)


# ----------------------------------------------------------------------------- sesión
bearer = HTTPBearer(auto_error=False, description="Token que devuelve POST /sesiones")


def sesion_actual(cred: Optional[HTTPAuthorizationCredentials] = Depends(bearer)):
    if not cred or cred.scheme.lower() != "bearer":
        error(401, "SIN_SESION", "Falta el encabezado Authorization: Bearer <token>.")
    token = cred.credentials.strip()
    clave = f"sesion:{token}"
    datos = r.hgetall(clave)
    if not datos:
        error(401, "SESION_EXPIRADA", "La sesión no existe o ya expiró. Inicie sesión de nuevo.")
    r.expire(clave, SESION_TTL)            # TTL deslizante: cada petición renueva 30 min
    datos["token"] = token
    return datos


class Login(BaseModel):
    email: str = Field(..., examples=["mariana.lopez@correo.mx"])
    password: str = Field(..., examples=["Demo2026!"])


class Item(BaseModel):
    sku: str = Field(..., examples=["REF-LG-GT32"])
    cantidad: int = Field(1, gt=0, le=20, examples=[1])


class Cantidad(BaseModel):
    cantidad: int = Field(..., ge=0, le=20, description="0 elimina el producto del carrito", examples=[2])


# ----------------------------------------------------------------------------- health
@app.get("/health", tags=["Estado"])
def health():
    try:
        r.ping()
        return {"status": "ok", "servicio": "carrito", "dependencias": {"redis": "ok"},
                "uptime_s": int(time.time() - INICIO)}
    except redis.RedisError:
        return JSONResponse(status_code=503, content={"status": "caido", "servicio": "carrito",
                                                      "dependencias": {"redis": "no disponible"}})


# ----------------------------------------------------------------------------- sesiones
@app.post("/sesiones", status_code=201, tags=["Sesiones"], summary="Iniciar sesión (valida con el servicio de órdenes)")
def iniciar_sesion(cred: Login):
    resp = llamar("POST", f"{ORDENES_URL}/clientes/autenticar", "órdenes", json=cred.model_dump())
    if resp.status_code == 401:
        error(401, "CREDENCIALES_INVALIDAS", "Correo o contraseña incorrectos.")
    if resp.status_code != 200:
        error(502, "ERROR_ORDENES", "El servicio de órdenes respondió con error.")
    cli = resp.json()
    token = str(uuid.uuid4())
    clave = f"sesion:{token}"
    r.hset(clave, mapping={"cliente_id": cli["cliente_id"], "nombre": cli["nombre"], "email": cli["email"],
                           "creada_en": time.strftime("%Y-%m-%dT%H:%M:%S%z")})
    r.expire(clave, SESION_TTL)
    return {"token": token, "expira_en_s": SESION_TTL, "cliente": cli}


@app.delete("/sesiones", tags=["Sesiones"], summary="Cerrar sesión")
def cerrar_sesion(s=Depends(sesion_actual)):
    r.delete(f"sesion:{s['token']}")
    return {"mensaje": "Sesión cerrada."}


# ----------------------------------------------------------------------------- carrito
def producto(sku: str):
    resp = llamar("GET", f"{CATALOGO_URL}/productos/{sku}", "catálogo")
    if resp.status_code == 404:
        error(404, "PRODUCTO_INEXISTENTE", f"El producto {sku} no existe en el catálogo.")
    if resp.status_code != 200:
        error(503, "SERVICIO_NO_DISPONIBLE", "El catálogo no pudo responder.", servicio="catálogo")
    return resp.json()


def armar_carrito(cliente_id: str, con_precios: bool = True):
    items = r.hgetall(f"carrito:{cliente_id}")
    ttl = r.ttl(f"carrito:{cliente_id}")
    renglones, total, aviso = [], Decimal("0"), None
    for sku, cant in sorted(items.items()):
        ren = {"sku": sku, "cantidad": int(cant)}
        if con_precios:
            try:
                p = producto(sku)
                precio = Decimal(str(p["precio"]))
                ren.update(nombre=p["nombre"], precio=float(precio), subtotal=float(precio * int(cant)),
                           existencias=p.get("existencias"))
                total += precio * int(cant)
            except HTTPException as e:
                if e.status_code != 503:
                    raise
                aviso = "El catálogo no respondió: se muestran los productos sin precio."
                ren.update(nombre=None, precio=None, subtotal=None)
        renglones.append(ren)
    res = {"cliente_id": int(cliente_id), "renglones": renglones, "articulos": sum(x["cantidad"] for x in renglones),
           "total": float(total) if con_precios and not aviso else None, "expira_en_s": ttl if ttl > 0 else None}
    if aviso:
        res["aviso"] = aviso
    return res


@app.get("/carrito", tags=["Carrito"], summary="Ver el carrito con precios vigentes del catálogo")
def ver_carrito(s=Depends(sesion_actual)):
    return armar_carrito(s["cliente_id"])


@app.post("/carrito/items", status_code=201, tags=["Carrito"], summary="Agregar producto (suma si ya estaba)")
def agregar(item: Item, s=Depends(sesion_actual)):
    producto(item.sku)                          # valida que exista en el catálogo
    clave = f"carrito:{s['cliente_id']}"
    nueva = r.hincrby(clave, item.sku, item.cantidad)
    r.expire(clave, CARRITO_TTL)
    return {"sku": item.sku, "cantidad": nueva, "carrito": armar_carrito(s["cliente_id"], con_precios=False)}


@app.patch("/carrito/items/{sku}", tags=["Carrito"], summary="Cambiar la cantidad (0 elimina)")
def modificar(sku: str, c: Cantidad, s=Depends(sesion_actual)):
    clave = f"carrito:{s['cliente_id']}"
    if not r.hexists(clave, sku):
        error(404, "NO_ESTA_EN_CARRITO", f"El producto {sku} no está en el carrito.")
    if c.cantidad == 0:
        r.hdel(clave, sku)
    else:
        r.hset(clave, sku, c.cantidad)
        r.expire(clave, CARRITO_TTL)
    return armar_carrito(s["cliente_id"], con_precios=False)


@app.delete("/carrito/items/{sku}", tags=["Carrito"], summary="Eliminar producto del carrito")
def eliminar(sku: str, s=Depends(sesion_actual)):
    if not r.hdel(f"carrito:{s['cliente_id']}", sku):
        error(404, "NO_ESTA_EN_CARRITO", f"El producto {sku} no está en el carrito.")
    return armar_carrito(s["cliente_id"], con_precios=False)


@app.post("/carrito/checkout", status_code=201, tags=["Carrito"],
          summary="Confirmar compra: crea la orden, descuenta inventario y vacía el carrito")
def checkout(s=Depends(sesion_actual)):
    cid = s["cliente_id"]
    candado = f"checkout:lock:{cid}"
    if not r.set(candado, s["token"], nx=True, ex=30):
        error(409, "CHECKOUT_EN_CURSO", "Ya hay una confirmación en curso para este cliente.")
    try:
        carrito = armar_carrito(cid)
        if not carrito["renglones"]:
            error(400, "CARRITO_VACIO", "El carrito está vacío.")
        if carrito.get("aviso"):
            error(503, "SERVICIO_NO_DISPONIBLE", "No se pueden confirmar precios: el catálogo no responde.",
                  servicio="catálogo")
        cuerpo = {"cliente_id": int(cid), "clave_idempotencia": str(uuid.uuid4()),
                  "renglones": [{"sku": x["sku"], "nombre": x["nombre"], "cantidad": x["cantidad"],
                                 "precio": str(x["precio"])} for x in carrito["renglones"]]}
        resp = llamar("POST", f"{ORDENES_URL}/ordenes", "órdenes", json=cuerpo)
        if resp.status_code == 201:
            r.delete(f"carrito:{cid}")          # sólo se vacía si la orden quedó registrada
            return {"mensaje": "Compra confirmada.", "orden": resp.json()}
        det = resp.json().get("error", {}) if resp.headers.get("content-type", "").startswith("application/json") else {}
        error(resp.status_code if resp.status_code in (400, 404, 409) else 502,
              det.get("codigo", "ERROR_ORDENES"),
              (det.get("mensaje", "El servicio de órdenes rechazó la compra.") + " El carrito se conservó."))
    finally:
        r.delete(candado)
