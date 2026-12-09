"""Preferencias del usuario en esta computadora (por ahora, solo el tema)."""

import os

TEMAS = ("claro", "oscuro")
ARCHIVO_TEMA = os.path.join(
    os.environ.get("LOCALAPPDATA") or os.path.expanduser("~"),
    "DreamTravel",
    "tema.txt",
)


def leer_tema():
    """'claro', 'oscuro' o None si nunca se eligió (se sigue el tema del sistema)."""
    try:
        with open(ARCHIVO_TEMA, encoding="utf-8") as archivo:
            tema = archivo.read().strip()
    except OSError:
        return None
    return tema if tema in TEMAS else None


def guardar_tema(tema):
    if tema not in TEMAS:
        return False
    try:
        os.makedirs(os.path.dirname(ARCHIVO_TEMA), exist_ok=True)
        with open(ARCHIVO_TEMA, "w", encoding="utf-8") as archivo:
            archivo.write(tema)
    except OSError:
        return False
    return True
