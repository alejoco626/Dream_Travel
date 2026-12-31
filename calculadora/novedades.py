"""Notas que se muestran una sola vez, al abrir la calculadora recién actualizada.

Antes de publicar una versión, agrega aquí su entrada con el mismo número del release.
Lo "nuevo" se muestra con punto negro (●), los "cambios" con guion y las
"correcciones" con punto (•); una sección vacía no aparece. Máximo 7 líneas por sección (ver VERSIONES.md). Si la versión no tiene entrada, no se muestra ninguna ventana.
"""

import os

from .actualizador import es_mas_nueva

# (clave, título, viñeta) en el orden en que aparecen en la ventana.
SECCIONES = (
    ("nuevo", "Nuevo", "●"),
    ("cambios", "Cambios", "-"),
    ("correcciones", "Correcciones", "•"),
)

NOVEDADES = {
    "1.0.26": {
        "nuevo": [
            "Servicio nuevo: Seguro de entradas, sin porcentaje agregado",
            "El monto para reservar también se ve en quetzales",
            "El monto para reservar suma el seguro de entradas y los cruceros: el 20 % si faltan 4 meses o más para la cancelación del crucero, completo si falta menos",
            "Casilla para la fecha de cancelación del crucero, con su fecha límite de pago (60 días antes de la cancelación)",
            "Capturas casi cuadradas: completa, solo del cálculo o solo del presupuesto (flecha junto a la cámara), para que Bitrix24 las muestre como imagen",
            "La calidad de la captura se ajusta sola: las pequeñas salen con más píxeles y las muy grandes con menos",
        ],
        "cambios": [
            "Entradas eventos y Seguro de entradas se escriben por persona",
            "«Fecha de viaje» ahora es «Fecha de inicio del viaje» y «Fecha de pago» es «Fecha límite de pago»",
            "El cambio entre modo claro y oscuro es más rápido y fluido",
        ],
    },
    "1.0.25": {
        "nuevo": [
            "Visacuotas: elige el banco y las cuotas; pasado el máximo se agrega el 5 % de recargo",
            "Modo claro y modo oscuro",
            "El monto para reservar suma boletos, seguro y entradas a eventos, y muestra qué incluye",
            "La fecha límite de pago indica el tiempo que queda: verde, amarillo o rojo",
            "La ventana de Funciones trae capturas de cada apartado",
            "Cruceros extra: Crucero 1, 2, 3… cada uno con su nombre",
            "Botón «Generar mensaje» en el Presupuesto: los costos listos para mandar a Reservas",
        ],
        "cambios": [
            "Rediseño con secciones más claras; la barra azul dice «Presupuesto general» y el panel «Detalles de pago»",
            "Conversión y ajuste de diseñador van en «Otras herramientas», una caja desplegable",
            "Las capturas de pantalla salen con mucha más resolución y el archivo pesa menos",
            "«Nombre de referencia» ahora es «Nombre de la negociación»",
            "Más palabras para encontrar cada servicio en el buscador",
            "El Desglose ahora es «Presupuesto», con aviso de no enviar al cliente",
            "El Diseñador muestra en el Presupuesto lo que se cotizó (Hotel, Tours…) y suma Alquiler de vehículos",
        ],
    },
    "1.0.24": {
        "nuevo": [
            "Nuevo servicio Extra IMP (impuestos extra), sin porcentaje agregado",
            "Con varios Boletos o Diseñadores se forma un bloque con encabezado, conteo y franja azul continua",
            "La versión de Mac ahora funciona desde macOS 11 (Big Sur)",
        ],
        "cambios": [
            "El total del Diseñador queda alineado con su nombre",
            "Gift ahora lleva el porcentaje de 0.80",
            "Los centavos se redondean como en Excel (1,689.625 se muestra como 1,689.63)",
        ],
    },
    "1.0.23": {
        "correcciones": [
            "La captura de pantalla fallaba con el desglose del Diseñador abierto: ya funciona",
        ],
    },
    "1.0.22": {
        "nuevo": [
            "Boletos y Diseñador extra: botón «+ Boleto extra» y «+ Diseñador extra» para agregar los que necesites, sin límite",
            "Los extras llevan el mismo porcentaje, se marcan como «Extra 1, 2…» y el botón muestra cuántos llevas",
            "Agregar descripción en cada extra (por ejemplo «Vuelo interno»): sale en el desglose de la cotización",
        ],
        "cambios": [
            "Se quitó «Compra fuera del diseñador» de Tours: ahora esas compras se agregan como Diseñador extra o Boleto extra",
            "El monto para reservar suma también los boletos extra",
        ],
    },
    "1.0.21": {
        "nuevo": [
            "Buscador al agregar servicios: encuentra por nombre, por referencia (barco, directo…) y por parecido",
            "Misceláneos: lista con buscador y el aviso \"Elige un misceláneo\"",
            "Funciones y especificaciones: nueva pestaña Servicios, un diccionario de la A a la Z",
            "Diseñador con desglose: Hotel, Tours (actividades) y Traslados",
            "Versión para Mac (Apple Silicon e Intel), con atajos ⌘ y actualización automática",
            "Nuevo servicio Gift (regalo), sin porcentaje agregado",
            "Copiar y pegar datos junto a la cámara: pasa una cotización a otra calculadora para hacer una parecida",
        ],
        "cambios": [
            "Las listas de servicios y misceláneos van de la A a la Z y se resaltan en celeste",
            "Aviso amarillo si escribes un monto sin elegir el misceláneo",
            "Las condiciones de pago (fechas o No reembolsable) son obligatorias para guardar y tomar capturas",
            "Repartir monto: el niño pesa 0.65 (antes 0.75)",
        ],
    },
    "1.0.20": {
        "correcciones": [
            "El porcentaje de Cruceros pasa de 90 % a 80 %",
        ],
    },
    "1.0.19": {
        "nuevo": [
            "Historial de negociaciones: guarda el enlace de Bitrix24, una referencia y el monto (Ctrl + G)",
            "Reabre cualquier cotización guardada desde el Historial (Ctrl + H)",
            "El día 2 de cada mes se guarda un Excel del mes y el historial empieza de nuevo",
            "Carpeta propia en Documentos › Calculadora D&T con historial, capturas y respaldos",
            "Ventana de Funciones con la explicación de todo y los atajos de teclado (F1)",
            "La conversión funciona en los dos sentidos: Q → $ y $ → Q",
        ],
        "cambios": [
            "Las capturas se guardan con fecha, referencia, personas y monto (Ctrl + Shift + S)",
            "Atajo Ctrl + L para limpiar",
            "Ajuste de diseñador: ahora multiplica los dos precios por todas las personas y muestra la resta",
            "Repartir monto con Redondear: el total ya no se desvía más de 2 dólares del monto exacto",
        ],
    },
    "1.0.18": {
        "nuevo": [
            "Interruptor Repartir monto para cotizaciones atípicas",
            "Las cifras se copian con un clic",
            "Conversión de quetzales a dólares",
            "Aviso cuando una cotización da precios ilógicos",
        ],
        "cambios": [
            "Panel de resultados más ordenado",
            "La captura incluye el desglose",
        ],
        "correcciones": [
            "Ningún costo puede salir negativo",
            "El descuento cuadra con el PVP redondeado",
            "Se revisan las fechas que no existen",
            "La actualización ya no se queda congelada",
            "Al cerrar la calculadora no queda nada abierto en segundo plano",
        ],
    },
    "1.0.17": {
        "nuevo": [
            "Nuevo diseño de la calculadora, más claro y con animaciones",
            "Se agregó la opción PVP con descuento",
        ],
    },
    "1.0.16": {
        "nuevo": ["Se agregó monto para reservar"],
        "cambios": ["La calculadora abre en pantalla completa"],
    },
    "1.0.15": {
        "nuevo": ["Se agregó monto para reservar"],
    },
    "1.0.14": {
        "nuevo": ["Se agregó monto para reservar"],
    },
    "1.0.13": {
        "cambios": ["La app ahora se llama Calculadora de viajes D&T"],
        "correcciones": ["El ícono de la ventana y el logo del encabezado se ven completos"],
    },
    "1.0.12": {
        "cambios": [],
        "correcciones": ["Se cambiaron los parámetros de edad de niños e infantes"],
    },
}

ARGUMENTO_ACTUALIZADO = "--actualizado"  # lo pasa el instalador al reabrir el programa
ARCHIVO_VERSION_VISTA = os.path.join(
    os.environ.get("LOCALAPPDATA") or os.path.expanduser("~"),
    "DreamTravel",
    "ultima_version.txt",
)


def leer_version_vista():
    try:
        with open(ARCHIVO_VERSION_VISTA, encoding="utf-8") as archivo:
            return archivo.read().strip() or None
    except OSError:
        return None


def guardar_version_vista(version):
    try:
        os.makedirs(os.path.dirname(ARCHIVO_VERSION_VISTA), exist_ok=True)
        with open(ARCHIVO_VERSION_VISTA, "w", encoding="utf-8") as archivo:
            archivo.write(version)
    except OSError:
        pass


def notas_a_mostrar(version_actual, recien_actualizado, version_vista):
    """Las notas de esta versión si hay que mostrarlas ahora; si no, None.

    Se muestran cuando el instalador avisa que acaba de actualizar o cuando la última
    versión abierta en esta computadora es anterior a la actual.
    """
    notas = NOVEDADES.get(version_actual)
    if not notas or not any(notas.get(clave) for clave, _titulo, _vineta in SECCIONES):
        return None
    if recien_actualizado:
        return notas
    if version_vista is not None and es_mas_nueva(version_actual, version_vista):
        return notas
    return None
