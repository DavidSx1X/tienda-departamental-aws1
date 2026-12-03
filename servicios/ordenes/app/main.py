"""
Servicio de órdenes e inventario — FastAPI + PostgreSQL
Proyecto Final: Tienda Departamental · Bases de Datos en la Nube · UPV

Es el único dueño de la base relacional `ordenes`. Los demás servicios
no consultan PostgreSQL: llaman a esta API.
"""
import os
import time
from decimal import Decimal
from typing import List, Optional
from uuid import UUID, uuid4

import bcrypt
import psycopg
from psycopg.rows import dict_row
from fastapi import FastAPI, HTTPException, Request
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field
from psycopg.types.json import Jsonb

DSN = os.getenv("DATABASE_URL") or (
    f"host={os.getenv('DB_HOST', 'postgres')} port={os.getenv('DB_PORT', '5432')} "
    f"dbname={os.getenv('POSTGRES_DB', 'ordenes')} user={os.getenv('APP_DB_USER', 'ordenes_app')} "
    f"password={os.getenv('APP_DB_PASSWORD', '')}"
)
INICIO = time.time()

app = FastAPI(
    title="Servicio de órdenes e inventario",
    version="1.0.0",
    root_path=os.getenv("ROOT_PATH", ""),
    description="Registra compras de forma transaccional, descuenta inventario y expone el historial de cada cliente.",
)


# ----------------------------------------------------------------------------- utilidades
def conexion():
    """Conexión nueva con tiempo límite de 2 s: si PostgreSQL no responde, error controlado."""
    try:
        return psycopg.connect(DSN, connect_timeout=2, row_factory=dict_row,
                               options="-c statement_timeout=5000 -c search_path=tienda,public")
    except psycopg.OperationalError:
        raise HTTPException(503, detail={"codigo": "BD_NO_DISPONIBLE",
                                         "mensaje": "La base de datos de órdenes no responde."})


def error(status: int, codigo: str, mensaje: str):
    raise HTTPException(status, detail={"codigo": codigo, "mensaje": mensaje})


@app.exception_handler(HTTPException)
async def http_error(_: Request, exc: HTTPException):
    det = exc.detail if isinstance(exc.detail, dict) else {"codigo": "ERROR", "mensaje": str(exc.detail)}
    return JSONResponse(status_code=exc.status_code, content={"error": det})


@app.exception_handler(Exception)
async def error_inesperado(_: Request, exc: Exception):
    return JSONResponse(status_code=500, content={"error": {"codigo": "ERROR_INTERNO",
                                                            "mensaje": "Ocurrió un error inesperado en el servicio de órdenes."}})


def num(v):
    return float(v) if isinstance(v, Decimal) else v


# ----------------------------------------------------------------------------- modelos
class Renglon(BaseModel):
    sku: str = Field(..., examples=["REF-LG-GT32"])
    nombre: str = Field(..., examples=["Refrigerador LG 11 pies³ Inverter"])
    cantidad: int = Field(..., gt=0, examples=[1])
    precio: Decimal = Field(..., ge=0, examples=["15999.00"])


class NuevaOrden(BaseModel):
    cliente_id: int = Field(..., gt=0, examples=[1])
    renglones: List[Renglon] = Field(..., min_length=1)
    clave_idempotencia: Optional[UUID] = Field(None, description="Si se repite, se devuelve la misma orden en lugar de cobrar dos veces.")


class Credenciales(BaseModel):
    email: str = Field(..., examples=["mariana.lopez@correo.mx"])
    password: str = Field(..., examples=["Demo2026!"])


class AjusteInventario(BaseModel):
    cantidad: int = Field(..., gt=0, description="Piezas que entran al almacén (reabasto).", examples=[5])


# ----------------------------------------------------------------------------- health
@app.get("/health", tags=["Estado"])
def health():
    try:
        with psycopg.connect(DSN, connect_timeout=2) as c:
            c.execute("SELECT 1")
        return {"status": "ok", "servicio": "ordenes", "dependencias": {"postgresql": "ok"},
                "uptime_s": int(time.time() - INICIO)}
    except Exception:
        return JSONResponse(status_code=503, content={"status": "degradado", "servicio": "ordenes",
                                                      "dependencias": {"postgresql": "no disponible"}})


# ----------------------------------------------------------------------------- órdenes
def leer_orden(cur, orden_id: int):
    cur.execute("SELECT orden_id, cliente_id, fecha, estado, total FROM ordenes WHERE orden_id = %s", (orden_id,))
    o = cur.fetchone()
    if not o:
        return None
    cur.execute("""SELECT renglon, sku, nombre_producto, cantidad, precio_unitario, subtotal
                     FROM orden_detalle WHERE orden_id = %s ORDER BY renglon""", (orden_id,))
    o["renglones"] = [{k: num(v) for k, v in r.items()} for r in cur.fetchall()]
    o["total"] = num(o["total"])
    return o


@app.post("/ordenes", status_code=201, tags=["Órdenes"],
          summary="Confirmar compra (orden + descuento de inventario en una transacción)")
def crear_orden(datos: NuevaOrden):
    clave = datos.clave_idempotencia or uuid4()
    renglones = [r.model_dump(mode="json") for r in datos.renglones]
    skus = [r["sku"] for r in renglones]
    if len(skus) != len(set(skus)):
        error(400, "SKU_REPETIDO", "Cada SKU debe aparecer una sola vez en la orden.")
    with conexion() as c, c.cursor() as cur:
        try:
            cur.execute("SELECT confirmar_compra(%s, %s::jsonb, %s) AS orden_id",
                        (datos.cliente_id, Jsonb(renglones), clave))
            orden_id = cur.fetchone()["orden_id"]
            c.commit()
        except psycopg.errors.ForeignKeyViolation:
            c.rollback()
            error(404, "CLIENTE_INEXISTENTE", f"El cliente {datos.cliente_id} no existe.")
        except psycopg.Error as e:
            c.rollback()
            if e.sqlstate not in ("P0001", "P0002", "P0003"):
                raise
            msg = str(e.diag.message_primary or e)
            if e.sqlstate == "P0001":
                error(409, "SIN_EXISTENCIAS", f"No hay existencias suficientes de {msg.split(': ')[-1]}. La compra no se registró.")
            if e.sqlstate == "P0002":
                error(404, "SKU_INEXISTENTE", f"El producto {msg.split(': ')[-1]} no existe en inventario.")
            error(400, "CARRITO_VACIO", "La orden no tiene renglones.")
        return leer_orden(cur, orden_id)


@app.get("/ordenes/{orden_id}", tags=["Órdenes"])
def obtener_orden(orden_id: int):
    with conexion() as c, c.cursor() as cur:
        o = leer_orden(cur, orden_id)
    if not o:
        error(404, "ORDEN_INEXISTENTE", f"La orden {orden_id} no existe.")
    return o


@app.get("/clientes/{cliente_id}/ordenes", tags=["Órdenes"], summary="Historial de compras del cliente")
def historial(cliente_id: int):
    with conexion() as c, c.cursor() as cur:
        cur.execute("SELECT cliente_id, nombre, email FROM clientes WHERE cliente_id = %s", (cliente_id,))
        cli = cur.fetchone()
        if not cli:
            error(404, "CLIENTE_INEXISTENTE", f"El cliente {cliente_id} no existe.")
        cur.execute("""SELECT orden_id, fecha, estado, total, renglon, sku, nombre_producto, cantidad,
                              precio_unitario, subtotal
                         FROM v_historial_compras WHERE cliente_id = %s
                        ORDER BY fecha DESC, orden_id DESC, renglon""", (cliente_id,))
        ordenes = {}
        for r in cur.fetchall():
            o = ordenes.setdefault(r["orden_id"], {"orden_id": r["orden_id"], "fecha": r["fecha"],
                                                   "estado": r["estado"], "total": num(r["total"]), "renglones": []})
            o["renglones"].append({"sku": r["sku"], "nombre": r["nombre_producto"], "cantidad": r["cantidad"],
                                   "precio_unitario": num(r["precio_unitario"]), "subtotal": num(r["subtotal"])})
    return {"cliente": cli, "total_ordenes": len(ordenes), "ordenes": list(ordenes.values())}


# ----------------------------------------------------------------------------- clientes
@app.post("/clientes/autenticar", tags=["Clientes"],
          summary="Verifica correo y contraseña (lo usa el servicio de carrito para crear la sesión)")
def autenticar(cred: Credenciales):
    with conexion() as c, c.cursor() as cur:
        cur.execute("SELECT cliente_id, nombre, email, password_hash FROM clientes WHERE email = %s",
                    (cred.email.lower(),))
        cli = cur.fetchone()
    if not cli or not bcrypt.checkpw(cred.password.encode(), cli["password_hash"].encode()):
        error(401, "CREDENCIALES_INVALIDAS", "Correo o contraseña incorrectos.")
    return {"cliente_id": cli["cliente_id"], "nombre": cli["nombre"], "email": cli["email"]}


@app.get("/clientes/{cliente_id}", tags=["Clientes"])
def obtener_cliente(cliente_id: int):
    with conexion() as c, c.cursor() as cur:
        cur.execute("SELECT cliente_id, nombre, email, creado_en FROM clientes WHERE cliente_id = %s", (cliente_id,))
        cli = cur.fetchone()
    if not cli:
        error(404, "CLIENTE_INEXISTENTE", f"El cliente {cliente_id} no existe.")
    return cli


# ----------------------------------------------------------------------------- inventario
@app.get("/inventario", tags=["Inventario"])
def listar_inventario(solo_bajo: bool = False):
    q = "SELECT sku, existencias, stock_minimo, actualizado_en FROM inventario"
    if solo_bajo:
        q += " WHERE existencias <= stock_minimo"
    with conexion() as c, c.cursor() as cur:
        cur.execute(q + " ORDER BY sku")
        return cur.fetchall()


@app.get("/inventario/{sku}", tags=["Inventario"], summary="Existencias de un SKU (lo consulta el catálogo)")
def existencias(sku: str):
    with conexion() as c, c.cursor() as cur:
        cur.execute("SELECT sku, existencias, stock_minimo, actualizado_en FROM inventario WHERE sku = %s", (sku,))
        r = cur.fetchone()
    if not r:
        error(404, "SKU_INEXISTENTE", f"El producto {sku} no existe en inventario.")
    return r


@app.post("/inventario/{sku}/entradas", tags=["Inventario"], summary="Reabasto: suma piezas y registra el movimiento")
def reabastecer(sku: str, datos: AjusteInventario):
    with conexion() as c, c.cursor() as cur:
        cur.execute("""UPDATE inventario SET existencias = existencias + %s, actualizado_en = now()
                        WHERE sku = %s RETURNING sku, existencias""", (datos.cantidad, sku))
        r = cur.fetchone()
        if not r:
            error(404, "SKU_INEXISTENTE", f"El producto {sku} no existe en inventario.")
        cur.execute("INSERT INTO movimientos_inventario (sku, tipo, cantidad) VALUES (%s, 'ENTRADA', %s)",
                    (sku, datos.cantidad))
        c.commit()
    return r


# ----------------------------------------------------------------------------- extra
@app.get("/productos/{sku}/recomendaciones", tags=["Extra"],
         summary="Quienes compraron este producto también compraron…")
def recomendaciones(sku: str, limite: int = 5):
    with conexion() as c, c.cursor() as cur:
        cur.execute("SELECT sku, veces FROM recomendaciones(%s, %s)", (sku, limite))
        return {"sku": sku, "tambien_compraron": cur.fetchall()}
