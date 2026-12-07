"""Lo que cambia según el sistema: portapapeles, abrir carpetas y enlaces, avisos y carpeta de errores.

Windows usa pywin32 y el Explorador; macOS usa los comandos del sistema (pbcopy, pbpaste,
osascript y open), que vienen con todos los Mac y no necesitan instalar nada.
"""

import os
import subprocess
import sys
import tempfile

ES_MAC = sys.platform == "darwin"
ES_WINDOWS = os.name == "nt"
TIEMPO_COMANDO_S = 10


def _entorno_utf8():
    """pbcopy y pbpaste usan el idioma del sistema; sin esto, las tildes salen mal."""
    entorno = dict(os.environ)
    entorno["LC_ALL"] = "en_US.UTF-8"
    entorno["LANG"] = "en_US.UTF-8"
    return entorno


def copiar_texto_mac(texto):
    subprocess.run(  # noqa: S603
        ["/usr/bin/pbcopy"], input=texto.encode("utf-8"), env=_entorno_utf8(), check=True, timeout=TIEMPO_COMANDO_S
    )


def leer_texto_mac():
    resultado = subprocess.run(  # noqa: S603
        ["/usr/bin/pbpaste"], capture_output=True, env=_entorno_utf8(), check=True, timeout=TIEMPO_COMANDO_S
    )
    return resultado.stdout.decode("utf-8", "replace")


def copiar_imagen_mac(imagen):
    """Copia una imagen PIL al portapapeles como PNG (se pega en Mensajes, Correo, WhatsApp…)."""
    with tempfile.TemporaryDirectory() as carpeta:
        ruta = os.path.join(carpeta, "captura.png")
        imagen.convert("RGB").save(ruta, "PNG")
        guion = ["on run argv", "set the clipboard to (read (POSIX file (item 1 of argv)) as «class PNGf»)", "end run"]
        orden = ["/usr/bin/osascript"]
        for linea in guion:
            orden += ["-e", linea]
        subprocess.run(orden + [ruta], check=True, timeout=TIEMPO_COMANDO_S)  # noqa: S603


def abrir_mac(destino):
    """Abre una carpeta, un archivo o un enlace con la app predeterminada."""
    subprocess.Popen(["/usr/bin/open", destino])  # noqa: S603


def mostrar_en_carpeta_mac(ruta):
    subprocess.Popen(["/usr/bin/open", "-R", ruta])  # noqa: S603


def avisar_mac(mensaje, titulo):
    """Cuadro de aviso del sistema (el texto va como argumento: no hay que escapar nada)."""
    guion = [
        "on run argv",
        "display dialog (item 1 of argv) with title (item 2 of argv) buttons {\"Aceptar\"} default button 1 with icon stop",
        "end run",
    ]
    orden = ["/usr/bin/osascript"]
    for linea in guion:
        orden += ["-e", linea]
    subprocess.run(orden + [mensaje, titulo], check=False, timeout=60)  # noqa: S603


def carpeta_registro():
    """Dónde se guarda el archivo de errores."""
    if ES_MAC:
        return os.path.join(os.path.expanduser("~"), "Library", "Logs", "DreamTravel")
    return os.path.join(os.environ.get("LOCALAPPDATA") or os.path.expanduser("~"), "DreamTravel")
