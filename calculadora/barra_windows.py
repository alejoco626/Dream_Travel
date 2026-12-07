"""Barra de título de Windows: del mismo azul que la franja de la calculadora, sin nombre ni ícono.

Se conserva la ventana normal de Windows (se puede cambiar de tamaño, acomodar a un borde y
maximizar sin tapar la barra de tareas) y solo se cambia su aspecto. Los botones de minimizar,
maximizar y cerrar siguen siendo los de Windows. En Windows 11 la barra toma el color; en
Windows 10 se oculta el nombre y el ícono, pero la barra queda blanca.
Todo es opcional: si algo no está disponible, la ventana queda como siempre.
"""

import ctypes
from ctypes import wintypes

from . import plataforma
from .config import NOMBRE_APP

COLOR_BARRA = "#003D6B"  # el azul de la franja de la calculadora (--marca)
COLOR_TEXTO = "#FFFFFF"

DWMWA_USE_IMMERSIVE_DARK_MODE = 20  # botones claros sobre fondo oscuro
DWMWA_BORDER_COLOR = 34
DWMWA_CAPTION_COLOR = 35
DWMWA_TEXT_COLOR = 36
WTA_NONCLIENT = 1
WTNCA_NODRAWCAPTION = 0x1
WTNCA_NODRAWICON = 0x2


def colorref(color):
    """'#003D6B' -> entero 0x00BBGGRR, el formato de color de Windows."""
    texto = str(color).lstrip("#")
    if len(texto) != 6:
        raise ValueError(f"color no válido: {color!r}")
    rojo, verde, azul = (int(texto[i : i + 2], 16) for i in (0, 2, 4))
    return (azul << 16) | (verde << 8) | rojo


class _OpcionesTema(ctypes.Structure):
    _fields_ = [("dwFlags", wintypes.DWORD), ("dwMask", wintypes.DWORD)]


def _identificador(ventana):
    """Número de la ventana de Windows (HWND), o None si no se encuentra."""
    try:
        return int(ventana.native.Handle.ToInt64())
    except Exception:  # pywebview sin .native todavía
        pass
    try:
        return ctypes.windll.user32.FindWindowW(None, NOMBRE_APP) or None
    except (AttributeError, OSError):
        return None


def _poner_atributo(hwnd, atributo, valor):
    dato = ctypes.c_int(valor)
    ctypes.windll.dwmapi.DwmSetWindowAttribute(wintypes.HWND(hwnd), atributo, ctypes.byref(dato), ctypes.sizeof(dato))


def aplicar(ventana):
    """Pinta la barra de título del azul de la calculadora y le quita el nombre y el ícono."""
    if not plataforma.ES_WINDOWS:
        return False
    hwnd = _identificador(ventana)
    if not hwnd:
        return False
    azul = colorref(COLOR_BARRA)
    for atributo, valor in (
        (DWMWA_USE_IMMERSIVE_DARK_MODE, 1),
        (DWMWA_CAPTION_COLOR, azul),
        (DWMWA_BORDER_COLOR, azul),
        (DWMWA_TEXT_COLOR, azul),  # el nombre queda del mismo color que la barra
    ):
        try:
            _poner_atributo(hwnd, atributo, valor)
        except (AttributeError, OSError):
            pass
    try:  # oculta nombre e ícono (también en Windows 10)
        opciones = _OpcionesTema(WTNCA_NODRAWCAPTION | WTNCA_NODRAWICON, WTNCA_NODRAWCAPTION | WTNCA_NODRAWICON)
        ctypes.windll.uxtheme.SetWindowThemeAttribute(wintypes.HWND(hwnd), WTA_NONCLIENT, ctypes.byref(opciones), ctypes.sizeof(opciones))
    except (AttributeError, OSError):
        pass
    return True
