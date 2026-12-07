import re
import sys

PATRON_VERSION = r"\d+(\.\d+){1,2}"
# Una etiqueta de prueba lleva un sufijo (v1.0.21-prueba): se publica como version previa.
PATRON_ETIQUETA = PATRON_VERSION + r"(-[A-Za-z0-9.]+)?"


def normalizar(texto):
    """'v1.0.21' -> '1.0.21' y 'v1.0.21-prueba' -> '1.0.21'. Lanza ValueError si no parece una versión."""
    version = str(texto).lstrip("vV")
    if not re.fullmatch(PATRON_ETIQUETA, version):
        raise ValueError(f"Version no valida: {texto} (usa algo como v1.0.1)")
    return version.split("-", 1)[0]


def texto_version_info(version, plantilla):
    """Rellena la plantilla de datos del .exe de Windows (version_info.template)."""
    partes = [int(p) for p in version.split(".")] + [0, 0]
    return (
        plantilla.replace("{VERSION}", version)
        .replace("{V1}", str(partes[0]))
        .replace("{V2}", str(partes[1]))
        .replace("{V3}", str(partes[2]))
    )


def main(argumentos):
    if len(argumentos) != 2:
        sys.exit("Uso: python poner_version.py v1.0.1")
    try:
        version = normalizar(argumentos[1])
    except ValueError as error:
        sys.exit(str(error))

    ruta = "calculadora/config.py"
    with open(ruta, encoding="utf-8") as archivo:
        texto = archivo.read()
    nuevo, cambios = re.subn(r'^VERSION_APP = ".*"$', f'VERSION_APP = "{version}"', texto, flags=re.MULTILINE)
    if cambios != 1:
        sys.exit("No se encontro la linea VERSION_APP en el programa.")
    with open(ruta, "w", encoding="utf-8") as archivo:
        archivo.write(nuevo)

    with open("version_info.template", encoding="utf-8") as archivo:
        plantilla = archivo.read()
    with open("version_info.txt", "w", encoding="utf-8") as archivo:
        archivo.write(texto_version_info(version, plantilla))

    print(f"Version del programa: {version}")


if __name__ == "__main__":
    main(sys.argv)
