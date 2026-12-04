#!/usr/bin/env python3
"""
Genera docs/Informe_Estado_Proyecto.pdf (informe de estado con diseño institucional)
a partir de informe_estado.html, usando Chromium (Playwright) para imprimir a PDF.

Uso:  python docs/informe/generar_informe.py
Requiere: pip install playwright && python -m playwright install chromium
"""
from pathlib import Path

AQUI = Path(__file__).resolve().parent
from playwright.sync_api import sync_playwright  # noqa: E402

with sync_playwright() as p:
    nav = p.chromium.launch()
    pag = nav.new_page()
    pag.goto((AQUI / "informe_estado.html").as_uri())
    pag.wait_for_timeout(800)
    pag.pdf(path=str(AQUI.parent / "Informe_Estado_Proyecto.pdf"), format="A4", print_background=True,
            margin={"top": "0", "bottom": "0", "left": "0", "right": "0"})
    nav.close()
print("Generado: docs/Informe_Estado_Proyecto.pdf")
