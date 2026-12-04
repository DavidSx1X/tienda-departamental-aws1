"""
Servicio de catálogo y reseñas — FastAPI + MongoDB + Redis (cache-aside)
Proyecto Final: Tienda Departamental · Bases de Datos en la Nube · UPV

Dueño de la base documental `catalogo` y de su Redis de caché.
Las existencias NO viven aquí: se piden al servicio de órdenes por su API.
"""
import hashlib
import json
import os
import time
from datetime import datetime, timezone
from decimal import Decimal
from typing import Any, Dict, List, Optional

import httpx
import redis
from bson.decimal128 import Decimal128
from fastapi import FastAPI, HTTPException, Query, Request, Response
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field
from pymongo import ASCENDING, DESCENDING, MongoClient, ReturnDocument
from pymongo.errors import DuplicateKeyError, PyMongoError, ServerSelectionTimeoutError, WriteError

MONGO_URL = os.getenv("MONGO_URL") or (
    f"mongodb://{os.getenv('MONGO_APP_USER', 'catalogo_app')}:{os.getenv('MONGO_APP_PASSWORD', '')}"
    f"@{os.getenv('MONGO_HOST', 'mongo')}:27017/catalogo?authSource=catalogo")
REDIS_HOST = os.getenv("REDIS_HOST", "redis-cache")
REDIS_PASSWORD = os.getenv("REDIS_CACHE_PASSWORD") or None
ORDENES_URL = os.getenv("ORDENES_URL", "http://10.0.2.30:3003")
TTL_PRODUCTO = int(os.getenv("CACHE_TTL_PRODUCTO", "600"))
TTL_LISTA = int(os.getenv("CACHE_TTL_LISTA", "120"))
TTL_RESENAS = int(os.getenv("CACHE_TTL_RESENAS", "300"))
INICIO = time.time()

mongo = MongoClient(MONGO_URL, serverSelectionTimeoutMS=2000, connectTimeoutMS=2000, socketTimeoutMS=5000)
db = mongo["catalogo"]
cache = redis.Redis(host=REDIS_HOST, port=6379, password=REDIS_PASSWORD,
                    socket_connect_timeout=0.3, socket_timeout=0.3, decode_responses=True)

app = FastAPI(
    title="Servicio de catálogo y reseñas",
    version="1.0.0",
    root_path=os.getenv("ROOT_PATH", ""),
    description="Productos con atributos variables (MongoDB) y caché cache-aside con TTL e invalidación (Redis).",
)


# ----------------------------------------------------------------------------- errores
def error(status: int, codigo: str, mensaje: str):
    raise HTTPException(status, detail={"codigo": codigo, "mensaje": mensaje})


@app.exception_handler(HTTPException)
async def http_error(_: Request, exc: HTTPException):
    det = exc.detail if isinstance(exc.detail, dict) else {"codigo": "ERROR", "mensaje": str(exc.detail)}
    return JSONResponse(status_code=exc.status_code, content={"error": det})


@app.exception_handler(PyMongoError)
async def mongo_caido(_: Request, exc: PyMongoError):
    return JSONResponse(status_code=503, content={"error": {
        "codigo": "BD_NO_DISPONIBLE", "mensaje": "La base de datos del catálogo no responde."}})


# ----------------------------------------------------------------------------- caché tolerante a fallos
def cache_get(clave: str) -> Optional[str]:
    try:
        return cache.get(clave)
    except redis.RedisError:
        return None


def cache_set(clave: str, valor: Any, ttl: int) -> bool:
    try:
        cache.set(clave, json.dumps(valor, default=str), ex=ttl)
        return True
    except redis.RedisError:
        return False


def cache_del(*claves: str):
    try:
        cache.delete(*claves)
    except redis.RedisError:
        pass


def version_listas() -> Optional[str]:
    try:
        return cache.get("cat:v1:listas:version") or "0"
    except redis.RedisError:
        return None


def invalidar_producto(sku: str):
    """Se llama DESPUÉS de escribir en MongoDB: la siguiente lectura trae el dato nuevo."""
    cache_del(f"cat:v1:producto:{sku}", f"cat:v1:resenas:{sku}:p1")
    try:
        cache.incr("cat:v1:listas:version")
    except redis.RedisError:
        pass


# ----------------------------------------------------------------------------- serialización
def limpiar(doc: Dict) -> Dict:
    def conv(v):
        if isinstance(v, Decimal128):
            return str(v.to_decimal())
        if isinstance(v, datetime):
            return v.isoformat()
        if isinstance(v, dict):
            return {k: conv(x) for k, x in v.items() if k != "_id"}
        if isinstance(v, list):
            return [conv(x) for x in v]
        return v
    d = conv(doc)
    if "_id" in doc and "producto_sku" in doc:
        d["id"] = str(doc["_id"])
    return d


def dec(x) -> Decimal128:
    return Decimal128(Decimal(str(x)))


# ----------------------------------------------------------------------------- modelos
class Categoria(BaseModel):
    slug: str
    nombre: str
    ruta: List[str]


class ProductoNuevo(BaseModel):
    sku: str = Field(..., examples=["LAV-LG-WT19"])
    nombre: str = Field(..., examples=["Lavadora LG 19 kg"])
    tipo: str = Field(..., examples=["linea_blanca"])
    categoria: Categoria
    precio: Decimal = Field(..., ge=0, examples=["9999.00"])
    marca: Optional[str] = None
    descripcion: Optional[str] = None
    etiquetas: List[str] = []
    atributos: Dict[str, Any] = Field(..., examples=[{"capacidad": {"valor": 19, "unidad": "kg"},
                                                      "eficiencia_energetica": "A", "voltaje": "127 V"}])


class ProductoCambio(BaseModel):
    nombre: Optional[str] = None
    precio: Optional[Decimal] = Field(None, ge=0)
    descripcion: Optional[str] = None
    etiquetas: Optional[List[str]] = None
    atributos: Optional[Dict[str, Any]] = None
    activo: Optional[bool] = None


class ResenaNueva(BaseModel):
    cliente_id: int = Field(..., gt=0, examples=[3])
    autor: str = Field(..., examples=["Fernanda G."])
    calificacion: int = Field(..., ge=1, le=5, examples=[5])
    titulo: Optional[str] = Field(None, examples=["Excelente"])
    comentario: str = Field(..., min_length=5, examples=["Llegó rápido y funciona muy bien."])


# ----------------------------------------------------------------------------- health
@app.get("/health", tags=["Estado"])
def health():
    dep = {}
    try:
        mongo.admin.command("ping"); dep["mongodb"] = "ok"
    except PyMongoError:
        dep["mongodb"] = "no disponible"
    try:
        cache.ping(); dep["redis_cache"] = "ok"
    except redis.RedisError:
        dep["redis_cache"] = "no disponible (se atiende sin caché)"
    ok = dep["mongodb"] == "ok"
    return JSONResponse(status_code=200 if ok else 503, content={
        "status": "ok" if ok and dep["redis_cache"] == "ok" else ("degradado" if ok else "caido"),
        "servicio": "catalogo", "dependencias": dep, "uptime_s": int(time.time() - INICIO)})


# ----------------------------------------------------------------------------- productos
@app.get("/categorias", tags=["Catálogo"])
def categorias():
    return [limpiar({**c, "slug": c["_id"]}) for c in db.categorias.find().sort("_id", ASCENDING)]


@app.get("/productos", tags=["Catálogo"], summary="Listar y filtrar por categoría y rango de precio (caché 2 min)")
def listar(response: Response,
           categoria: Optional[str] = Query(None, examples=["linea-blanca"]),
           precio_min: Optional[Decimal] = Query(None, ge=0),
           precio_max: Optional[Decimal] = Query(None, ge=0),
           q: Optional[str] = Query(None, description="Búsqueda por texto en nombre, marca y descripción"),
           pagina: int = Query(1, ge=1), por_pagina: int = Query(20, ge=1, le=100)):
    filtros = {"categoria": categoria, "precio_min": str(precio_min) if precio_min is not None else None,
               "precio_max": str(precio_max) if precio_max is not None else None, "q": q,
               "pagina": pagina, "por_pagina": por_pagina}
    ver = version_listas()
    clave = None
    if ver is not None:
        h = hashlib.sha1(json.dumps(filtros, sort_keys=True).encode()).hexdigest()[:12]
        clave = f"cat:v1:lista:{ver}:{h}"
        hit = cache_get(clave)
        if hit:
            response.headers["X-Cache"] = "HIT"
            return json.loads(hit)

    f: Dict[str, Any] = {"activo": True}
    if categoria:
        f["categoria.ruta"] = categoria
    if precio_min is not None or precio_max is not None:
        f["precio"] = {}
        if precio_min is not None: f["precio"]["$gte"] = dec(precio_min)
        if precio_max is not None: f["precio"]["$lte"] = dec(precio_max)
    if q:
        f["$text"] = {"$search": q}
    proy = {"_id": 0, "sku": 1, "nombre": 1, "marca": 1, "tipo": 1, "categoria": 1, "precio": 1,
            "precio_anterior": 1, "calificacion": 1, "imagenes": 1}
    total = db.productos.count_documents(f)
    docs = db.productos.find(f, proy).sort("precio", ASCENDING).skip((pagina - 1) * por_pagina).limit(por_pagina)
    res = {"total": total, "pagina": pagina, "por_pagina": por_pagina, "filtros": filtros,
           "productos": [limpiar(d) for d in docs]}
    guardado = clave and cache_set(clave, res, TTL_LISTA)
    response.headers["X-Cache"] = "MISS" if guardado else "BYPASS"
    return res


def existencias(sku: str):
    """Pregunta al servicio de órdenes; si no responde en 1 s, el detalle sale con existencias null."""
    try:
        r = httpx.get(f"{ORDENES_URL}/inventario/{sku}", timeout=1.0)
        if r.status_code == 200:
            return r.json()["existencias"]
    except httpx.HTTPError:
        pass
    return None


@app.get("/productos/{sku}", tags=["Catálogo"], summary="Detalle de producto (cache-aside, TTL 10 min)")
def detalle(sku: str, response: Response):
    clave = f"cat:v1:producto:{sku}"
    hit = cache_get(clave)
    if hit:
        prod, estado = json.loads(hit), "HIT"
    else:
        doc = db.productos.find_one({"sku": sku, "activo": True})
        if not doc:
            error(404, "PRODUCTO_INEXISTENTE", f"El producto {sku} no existe.")
        prod = limpiar(doc)
        estado = "MISS" if cache_set(clave, prod, TTL_PRODUCTO) else "BYPASS"
    response.headers["X-Cache"] = estado
    prod["existencias"] = existencias(sku)      # dato vivo: no se cachea
    return prod


@app.post("/productos", status_code=201, tags=["Catálogo"])
def crear(p: ProductoNuevo):
    ahora = datetime.now(timezone.utc)
    doc = p.model_dump(exclude_none=True)
    doc.update({"precio": dec(p.precio), "moneda": "MXN", "activo": True, "imagenes": [],
                "calificacion": {"promedio": 0.0, "total": 0}, "resenas_recientes": [],
                "creado_en": ahora, "actualizado_en": ahora})
    try:
        db.productos.insert_one(doc)
    except DuplicateKeyError:
        error(409, "SKU_DUPLICADO", f"Ya existe un producto con SKU {p.sku}.")
    except WriteError as e:
        error(422, "VALIDACION_ESQUEMA", f"MongoDB rechazó el documento ($jsonSchema): {e.details.get('errmsg', e)}")
    invalidar_producto(p.sku)
    return limpiar(doc)


@app.put("/productos/{sku}", tags=["Catálogo"], summary="Actualizar producto e invalidar su caché")
def actualizar(sku: str, cambios: ProductoCambio):
    datos = cambios.model_dump(exclude_none=True)
    if not datos:
        error(400, "SIN_CAMBIOS", "No se envió ningún campo para actualizar.")
    if "precio" in datos:
        datos["precio"] = dec(datos["precio"])
    datos["actualizado_en"] = datetime.now(timezone.utc)
    try:
        doc = db.productos.find_one_and_update({"sku": sku}, {"$set": datos}, return_document=ReturnDocument.AFTER)
    except WriteError as e:
        error(422, "VALIDACION_ESQUEMA", f"MongoDB rechazó el cambio ($jsonSchema): {e.details.get('errmsg', e)}")
    if not doc:
        error(404, "PRODUCTO_INEXISTENTE", f"El producto {sku} no existe.")
    invalidar_producto(sku)
    return limpiar(doc)


@app.delete("/productos/{sku}", tags=["Catálogo"], summary="Baja lógica (activo = false)")
def baja(sku: str):
    r = db.productos.update_one({"sku": sku}, {"$set": {"activo": False, "actualizado_en": datetime.now(timezone.utc)}})
    if not r.matched_count:
        error(404, "PRODUCTO_INEXISTENTE", f"El producto {sku} no existe.")
    invalidar_producto(sku)
    return {"sku": sku, "activo": False}


# ----------------------------------------------------------------------------- reseñas
@app.get("/productos/{sku}/resenas", tags=["Reseñas"])
def resenas(sku: str, response: Response, pagina: int = Query(1, ge=1), por_pagina: int = Query(10, ge=1, le=50)):
    clave = f"cat:v1:resenas:{sku}:p1" if pagina == 1 and por_pagina == 10 else None
    if clave and (hit := cache_get(clave)):
        response.headers["X-Cache"] = "HIT"
        return json.loads(hit)
    if not db.productos.count_documents({"sku": sku}, limit=1):
        error(404, "PRODUCTO_INEXISTENTE", f"El producto {sku} no existe.")
    total = db.resenas.count_documents({"producto_sku": sku})
    docs = db.resenas.find({"producto_sku": sku}).sort("fecha", DESCENDING).skip((pagina - 1) * por_pagina).limit(por_pagina)
    res = {"sku": sku, "total": total, "pagina": pagina, "resenas": [limpiar(d) for d in docs]}
    if clave:
        response.headers["X-Cache"] = "MISS" if cache_set(clave, res, TTL_RESENAS) else "BYPASS"
    return res


@app.post("/productos/{sku}/resenas", status_code=201, tags=["Reseñas"])
def nueva_resena(sku: str, r: ResenaNueva):
    if not db.productos.count_documents({"sku": sku, "activo": True}, limit=1):
        error(404, "PRODUCTO_INEXISTENTE", f"El producto {sku} no existe.")
    doc = {"producto_sku": sku, **r.model_dump(exclude_none=True), "compra_verificada": False,
           "util": 0, "fecha": datetime.now(timezone.utc)}
    try:
        db.resenas.insert_one(doc)
    except DuplicateKeyError:
        error(409, "RESENA_DUPLICADA", "Este cliente ya registró una reseña para el producto.")
    except WriteError as e:
        error(422, "VALIDACION_ESQUEMA", f"MongoDB rechazó la reseña ($jsonSchema): {e.details.get('errmsg', e)}")
    # Resumen embebido en el producto: promedio, total y las 3 más recientes (patrón subset)
    agg = list(db.resenas.aggregate([{"$match": {"producto_sku": sku}},
                                     {"$group": {"_id": None, "prom": {"$avg": "$calificacion"}, "n": {"$sum": 1}}}]))
    resumen = {"autor": r.autor, "calificacion": r.calificacion, "titulo": r.titulo or "", "fecha": doc["fecha"]}
    db.productos.update_one({"sku": sku}, {
        "$set": {"calificacion": {"promedio": round(float(agg[0]["prom"]), 2), "total": int(agg[0]["n"])},
                 "actualizado_en": datetime.now(timezone.utc)},
        "$push": {"resenas_recientes": {"$each": [resumen], "$position": 0, "$slice": 3}}})
    invalidar_producto(sku)
    return limpiar(doc)
