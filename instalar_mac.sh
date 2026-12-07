#!/bin/bash
# Instala o actualiza la Calculadora de viajes D&T en un Mac.
# Se usa pegando UNA linea en la app Terminal:
#   curl -fsSL https://raw.githubusercontent.com/alejoco626/Dream_Travel/main/instalar_mac.sh | bash
# Para probar una version concreta (por ejemplo una de prueba), se le pasa la etiqueta:
#   curl -fsSL https://raw.githubusercontent.com/alejoco626/Dream_Travel/main/instalar_mac.sh | bash -s -- v1.0.21-prueba
# Al descargar con este comando, macOS no marca la app como "descargada de internet", asi que abre
# sin avisos de seguridad. No hace falta cuenta de administrador: si /Applications no deja escribir,
# la instala en la carpeta Aplicaciones de tu usuario.
set -euo pipefail

REPO="alejoco626/Dream_Travel"
NOMBRE_APP="Calculadora DT.app"
ETIQUETA="${1:-}"

if [ "$(uname -s)" != "Darwin" ]; then
  echo "Este instalador es solo para Mac." >&2
  exit 1
fi

case "$(uname -m)" in
  arm64)  ARCHIVO="Calculadora_DT_Mac_AppleSilicon.zip" ;;
  x86_64) ARCHIVO="Calculadora_DT_Mac_Intel.zip" ;;
  *) echo "Procesador no compatible: $(uname -m)" >&2; exit 1 ;;
esac

TEMPORAL="$(mktemp -d)"
trap 'rm -rf "$TEMPORAL"' EXIT

echo "Descargando la calculadora..."
if [ -n "$ETIQUETA" ]; then
  URL="https://github.com/$REPO/releases/download/$ETIQUETA/$ARCHIVO"
else
  URL="https://github.com/$REPO/releases/latest/download/$ARCHIVO"
fi
curl -fL --progress-bar "$URL" -o "$TEMPORAL/calculadora.zip"

echo "Instalando..."
ditto -x -k "$TEMPORAL/calculadora.zip" "$TEMPORAL/app"
if [ ! -d "$TEMPORAL/app/$NOMBRE_APP" ]; then
  echo "El archivo descargado no trae la aplicacion." >&2
  exit 1
fi

if [ -w /Applications ]; then
  DESTINO="/Applications"
else
  DESTINO="$HOME/Applications"
  mkdir -p "$DESTINO"
fi

# Si la calculadora esta abierta, se cierra para poder reemplazarla.
pkill -f "$NOMBRE_APP/Contents/MacOS" 2>/dev/null || true
sleep 1

rm -rf "$DESTINO/$NOMBRE_APP"
ditto "$TEMPORAL/app/$NOMBRE_APP" "$DESTINO/$NOMBRE_APP"
xattr -dr com.apple.quarantine "$DESTINO/$NOMBRE_APP" 2>/dev/null || true

echo "Listo: la calculadora quedo en $DESTINO"
open "$DESTINO/$NOMBRE_APP"
