"""Constantes de la aplicación y reglas del negocio."""

import os
import tempfile

# --- Versión y actualizaciones -------------------------------------------
# El workflow de GitHub reescribe esta línea con la etiqueta de la versión.
VERSION_APP = "1.0.0"
NOMBRE_APP = "Calculadora de viajes D&T"

REPO_GITHUB = "alejoco626/Dream_Travel"
NOMBRE_INSTALADOR = "Calculadora_Dream_Travel_Setup.exe"
# En Mac la actualización es un .zip con la app; hay uno para cada tipo de procesador.
NOMBRE_PAQUETE_MAC = {"arm64": "Calculadora_DT_Mac_AppleSilicon.zip", "x86_64": "Calculadora_DT_Mac_Intel.zip"}
URL_ULTIMA_VERSION = f"https://api.github.com/repos/{REPO_GITHUB}/releases/latest"
PREFIJO_DESCARGA = f"https://github.com/{REPO_GITHUB}/releases/download/"
CARPETA_ACTUALIZACION = os.path.join(tempfile.gettempdir(), "DreamTravel_Calculadora_Update")
AGENTE_HTTP = "DreamTravel-Calculadora"
# Identidad de la app en la barra de tareas; debe coincidir con AppUserModelID de instalador.iss.
ID_APP_WINDOWS = "DreamTravel.Calculadora"

# --- Moneda ----------------------------------------------------------------
TIPO_CAMBIO_GTQ = 7.88
# El precio con descuento por pago único en efectivo es PVP / 1.05.
DIVISOR_DESCUENTO_EFECTIVO = 1.05

# --- Servicios ---------------------------------------------------------------
# PVP = costo / proporción. Ej.: con 0.80 el costo representa el 80 % del PVP.
PROPORCION_COSTO = {
    "BOLETOS NETOS": 0.80,
    "DISEÑADOR": 0.95,
    "CIRCUITOS": 0.90,
    "CRUCEROS": 0.80,
    "OPERADOR DIRECTO / JACKELINE": 0.90,
    "ENTRADAS EVENTOS": 1.0,
    "SEGURO DE ENTRADAS": 1.0,  # sin porcentaje agregado: el precio es igual al costo
    "SEGURO DE VIAJE": 0.90,
    "TRASLADOS / SUPERVISOR": 0.90,
    "VISADOS O PERMISOS": 0.80,
    "MISCELANEOS": 0.80,
    "GIFT": 0.80,  # regalo para el cliente
    "EXTRA IMP": 1.0,  # impuestos extra: sin porcentaje agregado, el precio es igual al costo
}

# "total": el monto escrito es el total del grupo (la resta da niños e infantes).
# "persona": el monto escrito es el precio por persona y se multiplica por el grupo.
MODO_TOTAL = "total"
MODO_PERSONA = "persona"
MODO_CAPTURA = {
    "DISEÑADOR": MODO_PERSONA,
    "ENTRADAS EVENTOS": MODO_PERSONA,
    "SEGURO DE ENTRADAS": MODO_PERSONA,
}
# "reparto": con el interruptor "Repartir monto" se escribe un solo total por servicio
# y se reparte según el peso de cada persona (ver PESOS_REPARTO).
MODO_REPARTO = "reparto"

SERVICIOS_FIJOS = ("BOLETOS NETOS", "DISEÑADOR")
SERVICIO_CRUCEROS = "CRUCEROS"
# Servicios a los que se les pueden agregar más filas (Crucero 1, 2, 3…).
SERVICIOS_CON_EXTRAS = SERVICIOS_FIJOS + (SERVICIO_CRUCEROS,)
SERVICIOS_OPCIONALES = (
    "CIRCUITOS",
    "CRUCEROS",
    "OPERADOR DIRECTO / JACKELINE",
    "ENTRADAS EVENTOS",
    "SEGURO DE ENTRADAS",
    "SEGURO DE VIAJE",
    "TRASLADOS / SUPERVISOR",
    "VISADOS O PERMISOS",
    "MISCELANEOS",
    "GIFT",
    "EXTRA IMP",
)
# Único servicio que se puede agregar varias veces y en el que niños e
# infantes son opcionales.
SERVICIO_MISCELANEOS = "MISCELANEOS"

NOMBRES_SERVICIO = {
    "BOLETOS NETOS": "Boletos",
    "DISEÑADOR": "Diseñador",
    "CIRCUITOS": "Circuitos",
    "CRUCEROS": "Cruceros",
    "OPERADOR DIRECTO / JACKELINE": "Operador directo / Jackeline",
    "ENTRADAS EVENTOS": "Entradas eventos",
    "SEGURO DE ENTRADAS": "Seguro de entradas",
    "SEGURO DE VIAJE": "Seguro de viaje",
    "TRASLADOS / SUPERVISOR": "Traslados / Supervisor",
    "VISADOS O PERMISOS": "Visados o permisos",
    "MISCELANEOS": "Misceláneos",
    "GIFT": "Gift",
    "EXTRA IMP": "Extra IMP",
}

# Lo que puede incluir el Diseñador: id, texto en la pantalla, texto corto, nombre en la tabla del
# presupuesto y nombre en el mensaje para Reservas.
SECCIONES_DISENADOR = (
    ("hotel", "Hotel", "Hotel", "Hotel", "HOSPEDAJE"),
    ("tours", "Tours (actividades)", "Tours", "Tours", "TOURS"),
    ("traslados", "Traslados", "Traslados", "Traslados", "TRASLADOS"),
    ("vehiculos", "Alquiler de vehículos", "Alquiler", "Alquiler de vehículos", "ALQUILER DE VEHÍCULOS"),
)

# Nombre de cada servicio en el mensaje para Reservas (el resto va en mayúsculas tal cual).
ETIQUETAS_MENSAJE = {
    "BOLETOS NETOS": "BOLETOS",
    "CRUCEROS": "CRUCERO",
    "SEGURO DE VIAJE": "SEGURO",
    "EXTRA IMP": "IMP",
    "ENTRADAS EVENTOS": "ENTRADAS",
    "OPERADOR DIRECTO / JACKELINE": "OPERADOR",
    "TRASLADOS / SUPERVISOR": "TRASLADOS",
    "VISADOS O PERMISOS": "VISADOS",
}

SUBTIPOS_MISCELANEOS = (
    "Misceláneos",
    "Asientos",
    "Equipaje",
    "Decoración luna de miel",
    "Decoración pedida de mano",
    "Decoración cumpleaños",
    "Decoración aniversario",
    "Entradas a tours",
)
# "Misceláneos" (sin más) se conserva como valor para no romper las cotizaciones ya guardadas;
# en la lista de la pantalla se ve como "Otro misceláneo".
ETIQUETA_MISCELANEO_GENERAL = "Otro misceláneo"

# --- Catálogo: descripción y palabras de referencia ---------------------------
# Para agregar un servicio nuevo: súmalo a PROPORCION_COSTO, NOMBRES_SERVICIO y
# SERVICIOS_OPCIONALES (arriba) y descríbelo aquí. La lista se ordena sola de la A a la Z.
# "referencias" son las palabras con las que también se puede encontrar en el buscador
# (sinónimos, nombres internos, cómo lo llama el equipo). Se escriben sin importar tildes.
DESCRIPCION_SERVICIO = {
    "BOLETOS NETOS": "Boletos de viaje al costo neto. Escribes el total de cada grupo y la calculadora "
    "resta para sacar lo que paga cada niño e infante. Los boletos son la base del monto para reservar. "
    "Con el botón «Boleto extra» se agregan más, con el mismo porcentaje.",
    "DISEÑADOR": "Costo del diseñador del viaje, por persona. Se puede escribir directo o abrir el desglose "
    "(Hotel, Tours, Traslados y Alquiler de vehículos): el Diseñador suma lo que elijas. En Tours se agregan también las compras "
    "que no salen en el diseñador, como las entradas. También es la base del Ajuste de diseñador.",
    "CIRCUITOS": "Circuitos y recorridos organizados. Se captura como los demás servicios: el total de cada grupo.",
    "CRUCEROS": "Cruceros. Se captura como los demás servicios: el total de cada grupo. "
    "Con «Crucero extra» se agregan más (Crucero 1, 2, 3…) y a cada uno se le escribe su nombre.",
    "OPERADOR DIRECTO / JACKELINE": "Servicios que se contratan directamente con el operador. "
    "Se captura como los demás servicios: el total de cada grupo.",
    "ENTRADAS EVENTOS": "Entradas a eventos y espectáculos. Se escribe el precio por persona y se multiplica por las personas de cada grupo. "
    "Se pagan al reservar: su valor se suma al monto para reservar.",
    "SEGURO DE ENTRADAS": "Seguro que cubre las entradas a eventos (cancelación o reembolso). Se escribe el precio por persona "
    "y se multiplica por las personas de cada grupo. No lleva porcentaje agregado: el precio es igual al costo.",
    "SEGURO DE VIAJE": "Seguro de viaje o asistencia al viajero. Se captura como los demás servicios: el total de cada grupo. "
    "Se paga al reservar: su valor se suma al monto para reservar.",
    "TRASLADOS / SUPERVISOR": "Traslados (aeropuerto, hotel, ciudad) y servicio de supervisor. "
    "Se captura como los demás servicios: el total de cada grupo.",
    "VISADOS O PERMISOS": "Visas, permisos y trámites de viaje. Se captura como los demás servicios: el total de cada grupo.",
    "MISCELANEOS": "Extras que no entran en otro servicio. Eliges cuál es (asientos, equipaje, decoraciones…) "
    "y marcas si incluye niños e infantes.",
    "GIFT": "Regalo o detalle para el cliente. Se captura como los demás servicios: el total de cada grupo.",
    "EXTRA IMP": "Impuestos o tasas extra que se cobran aparte. Se captura como los demás servicios: el total de cada grupo. "
    "No lleva porcentaje agregado: el precio es igual al costo.",
}
REFERENCIAS_SERVICIO = {
    "BOLETOS NETOS": (
        "boleto", "boletos", "vuelo", "aereo", "avion", "pasaje", "tiquete", "ticket", "aerolinea",
        "tarifa", "ida y vuelta", "ruta", "aeropuerto", "neto", "extra",
    ),
    "DISEÑADOR": (
        "diseno", "disenador", "itinerario", "armado", "hotel", "alojamiento", "hospedaje", "tours",
        "actividades", "traslados", "extra",
    ),
    "CIRCUITOS": (
        "circuito", "tour", "recorrido", "paquete", "excursion", "gira", "ruta", "europa", "asia", "grupal",
    ),
    "CRUCEROS": (
        "crucero", "barco", "naviera", "cruise", "navegacion", "caribe", "cabina", "royal", "msc", "carnival",
    ),
    "OPERADOR DIRECTO / JACKELINE": (
        "operador", "directo", "jackeline", "mayorista", "proveedor", "agencia", "tour operador",
    ),
    "ENTRADAS EVENTOS": (
        "entrada", "entradas", "evento", "concierto", "show", "espectaculo", "ticket", "boleto evento",
        "teatro", "parque", "partido", "festival", "pago inmediato",
    ),
    "SEGURO DE ENTRADAS": (
        "seguro", "entradas", "evento", "concierto", "cancelacion", "reembolso", "cobertura", "poliza", "show",
    ),
    "SEGURO DE VIAJE": (
        "seguro", "asistencia", "poliza", "cobertura", "medico", "salud", "emergencia", "assist card",
        "pago inmediato",
    ),
    "TRASLADOS / SUPERVISOR": (
        "traslado", "transfer", "transporte", "aeropuerto", "supervisor", "bus", "taxi", "shuttle", "recogida",
    ),
    "VISADOS O PERMISOS": (
        "visa", "visado", "permiso", "tramite", "pasaporte", "consulado", "embajada", "esta", "documentos",
    ),
    "MISCELANEOS": ("miscelaneo", "extra", "adicional", "otros", "varios", "asiento", "equipaje", "decoracion"),
    "GIFT": ("regalo", "gift", "obsequio", "detalle", "cortesia", "presente", "souvenir", "sorpresa", "amenidad"),
    "EXTRA IMP": (
        "impuesto", "impuestos", "imp", "tasa", "tasas", "cargo", "cargos", "extra", "adicional", "iva",
        "salida", "ambiental",
    ),
}
REFERENCIAS_MISCELANEO = {
    "Misceláneos": ("general", "otro", "varios", "extra"),
    "Asientos": ("asiento", "butaca", "seleccion", "ventana", "pasillo"),
    "Equipaje": ("maleta", "bolso", "bulto", "peso", "extra"),
    "Decoración luna de miel": ("decoracion", "honeymoon", "romantica", "pareja", "novios"),
    "Decoración pedida de mano": ("decoracion", "propuesta", "compromiso", "anillo", "romantica"),
    "Decoración cumpleaños": ("decoracion", "fiesta", "celebracion", "globos"),
    "Decoración aniversario": ("decoracion", "celebracion", "pareja", "romantica"),
    "Entradas a tours": ("entrada", "tour", "excursion", "actividad", "ticket"),
}

# --- Tipos de persona -----------------------------------------------------
ADULTOS = "ADULTOS"
NINOS = "NIÑOS"
INFANTES = "INFANTES"
TIPOS_PERSONA = (ADULTOS, NINOS, INFANTES)
NOMBRES_TIPO = {ADULTOS: "Adultos", NINOS: "Niños", INFANTES: "Infantes"}
EDADES_TIPO = {
    ADULTOS: "de 10 años en adelante",
    NINOS: "de 2 a 9 años",
    INFANTES: "de 0 a 23 meses",
}

# Repartir monto: cuánto "pesa" cada persona al dividir el total de un servicio.
# Ej.: con 2 adultos, 2 niños y 1 infante hay 2 + 1.3 + 0.15 = 3.45 partes.
PESOS_REPARTO = {ADULTOS: 1.0, NINOS: 0.65, INFANTES: 0.15}
REPARTIR_POR_DEFECTO = False  # True: la calculadora abre con el interruptor encendido

# Cada servicio se captura en tres montos acumulados:
# adultos, adultos + niños y adultos + niños + infantes.
CLAVE_ADULTOS = "adultos"
CLAVE_ADULTOS_NINOS = "adultos_ninos"
CLAVE_ADULTOS_NINOS_INFANTES = "adultos_ninos_infantes"
CLAVES_MONTO = (CLAVE_ADULTOS, CLAVE_ADULTOS_NINOS, CLAVE_ADULTOS_NINOS_INFANTES)
TIPO_DE_CLAVE = {CLAVE_ADULTOS_NINOS: NINOS, CLAVE_ADULTOS_NINOS_INFANTES: INFANTES}


# Visacuotas: máximo de cuotas sin recargo según el banco; pasado ese máximo se suma el recargo.
BANCO_INDUSTRIAL = "BI"
OTROS_BANCOS = "OTROS"
VISACUOTAS_MAXIMO = {BANCO_INDUSTRIAL: 18, OTROS_BANCOS: 12}
VISACUOTAS_TOPE = 99
RECARGO_VISACUOTAS = 0.05

# Servicios que se pagan al reservar (además de los boletos): su PVP se suma al monto para reservar.
SERVICIOS_PAGO_INMEDIATO = ("SEGURO DE VIAJE", "ENTRADAS EVENTOS", "SEGURO DE ENTRADAS")
# Cruceros: si faltan CRUCEROS_MESES_PLAN meses o más para la cancelación del crucero hay plan de pagos:
# se reserva con este porcentaje de su precio y el resto se paga CRUCEROS_DIAS_PAGO_FINAL días antes de
# la cancelación. Con menos tiempo se paga el crucero completo al reservar.
CRUCEROS_MESES_PLAN = 4
CRUCEROS_DIAS_PAGO_FINAL = 60
CRUCEROS_PORCENTAJE_RESERVA = 0.20
