"""Genera preview/gympro-preview.html: el frontend en UN solo archivo, con API simulada.

Uso (desde la raíz del proyecto):  python tools/build_preview.py
El archivo resultante se abre con doble clic en el navegador, sin backend.
Cada vez que edites frontend/*, vuelve a ejecutar este script.
"""
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
FRONT = ROOT / "frontend"
OUT = ROOT / "preview" / "gympro-preview.html"


def read(path: Path) -> str:
    return path.read_text(encoding="utf-8")


def replace_once(text: str, old: str, new: str) -> str:
    if old not in text:
        raise SystemExit(f"No se encontró en index.html: {old!r}")
    return text.replace(old, new, 1)


def inline_js(code: str) -> str:
    # Evita que un "</script>" dentro del JS cierre la etiqueta antes de tiempo.
    return code.replace("</script", "<\\/script")


EXTRA_CSS = """
/* ── Solo vista previa ── */
:root{color-scheme:light;box-sizing:border-box;padding-top:env(safe-area-inset-top,0px);padding-bottom:env(safe-area-inset-bottom,0px);}
html{scroll-padding-top:env(safe-area-inset-top,0px);}
.sidebar{padding-top:env(safe-area-inset-top,0px);}
.preview-badge{position:fixed;left:50%;bottom:calc(10px + env(safe-area-inset-bottom,0px));transform:translateX(-50%);z-index:50;cursor:pointer;
  background:rgba(26,26,46,.88);color:#fff;font:600 11px/1 var(--font);letter-spacing:.3px;padding:7px 12px;border-radius:99px;white-space:nowrap;border:1px solid rgba(255,255,255,.18);}
.preview-badge b{margin-left:8px;opacity:.7;font-weight:700;}
@media (max-width:768px){.preview-badge{left:auto;right:10px;transform:none;font-size:10px;padding:6px 10px;opacity:.9;}.preview-badge .pb-long{display:none;}}
"""

html = read(FRONT / "index.html")
css = read(FRONT / "styles.css") + EXTRA_CSS
app_js = read(FRONT / "app.js")
mock_js = read(ROOT / "preview" / "mock-api.js")

html = replace_once(
    html,
    '<meta name="viewport" content="width=device-width, initial-scale=1.0"/>',
    '<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover"/>\n<meta name="color-scheme" content="light"/>',
)
html = replace_once(html, '<link rel="stylesheet" href="styles.css"/>', f"<style>\n{css}\n</style>")
html = replace_once(html, '<script src="api.js"></script>', f"<script>\n{inline_js(mock_js)}\n</script>")
html = replace_once(html, '<script src="app.js"></script>', f"<script>\n{inline_js(app_js)}\n</script>")
html = replace_once(
    html,
    "</body>",
    '<div class="preview-badge" role="button" tabindex="0" title="Toca para ocultar" onclick="this.remove()" onkeydown="if(event.key===\'Enter\')this.remove()">Vista previa<span class="pb-long"> · datos simulados en tu navegador</span><b aria-hidden="true">×</b></div>\n</body>',
)

OUT.write_text(html, encoding="utf-8")
print(f"OK → {OUT.relative_to(ROOT)}  ({OUT.stat().st_size/1024:.0f} KB)")
