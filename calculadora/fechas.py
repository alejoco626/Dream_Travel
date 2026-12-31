"""Fechas en formato dd/mm/aaaa y cálculo de la fecha de pago."""

import calendar
from datetime import date, timedelta

from .config import CRUCEROS_DIAS_PAGO_FINAL, CRUCEROS_MESES_PLAN

FORMATO = "%d/%m/%Y"
DIAS_ANTES_DE_CANCELACION = 15
ANIOS_MAXIMOS_A_FUTURO = 3  # una fecha más lejana casi seguro tiene el año mal escrito


def formato_fecha(fecha):
    return fecha.strftime(FORMATO)


def leer_fecha(texto):
    """'25/12/2026' -> date(2026, 12, 25). None si la fecha no está completa o no existe."""
    partes = texto.strip().split("/")
    if len(partes) != 3 or not all(p.isdigit() for p in partes) or len(partes[2]) != 4:
        return None
    dia, mes, anio = (int(p) for p in partes)
    try:
        return date(anio, mes, dia)
    except ValueError:
        return None


def revisar_fecha(texto, nombre, hoy):
    """Devuelve (fecha, error). Error None si la fecha está bien o vacía (fecha None)."""
    texto = texto.strip()
    if not texto:
        return None, None
    digitos = "".join(c for c in texto if c.isdigit())
    if len(digitos) < 8:
        return None, f"La {nombre} está incompleta: escríbela como dd/mm/aaaa."
    fecha = leer_fecha(texto)
    if fecha is None:
        return None, f"La {nombre} no existe: revisa el día y el mes."
    if fecha.year > hoy.year + ANIOS_MAXIMOS_A_FUTURO:
        return None, f"Revisa el año de la {nombre}."
    return fecha, None


def revisar_fechas(texto_viaje, texto_cancelacion, hoy):
    """Revisa las dos fechas y calcula la fecha de pago.

    Devuelve un dict con: texto, tono ("neutro", "exito", "alerta", "peligro" o "error"),
    campo (el campo con el error: "viaje" o "cancelacion") e incompleta (el error es
    solo que falta terminar de escribir).
    """
    viaje, error = revisar_fecha(texto_viaje, "fecha de inicio del viaje", hoy)
    if error:
        return {"texto": error, "tono": "error", "campo": "viaje", "incompleta": "incompleta" in error}
    cancelacion, error = revisar_fecha(texto_cancelacion, "fecha de cancelación del hotel", hoy)
    if error:
        return {"texto": error, "tono": "error", "campo": "cancelacion", "incompleta": "incompleta" in error}
    if viaje is not None and viaje < hoy:
        return {"texto": "La fecha de inicio del viaje ya pasó.", "tono": "error", "campo": "viaje"}
    if viaje is None or cancelacion is None:
        return {"texto": "Obligatorio: escribe las dos fechas o marca «No reembolsable».", "tono": "neutro", "campo": None}
    if cancelacion > viaje:
        return {
            "texto": "La cancelación del hotel no puede ser después del viaje.",
            "tono": "error",
            "campo": "cancelacion",
        }
    if cancelacion < hoy:
        return {
            "texto": "La fecha de cancelación del hotel ya pasó: la reserva ya no es reembolsable.",
            "tono": "error",
            "campo": "cancelacion",
        }
    pago, _ = fecha_de_pago(viaje, cancelacion)
    tono, plazo = plazo_de_pago(pago, hoy)
    return {"texto": f"Fecha límite de pago: {formato_fecha(pago)}", "tono": tono, "plazo": plazo, "campo": None}


def crucero_con_anticipo(fecha_cancelacion, hoy):
    """True si faltan CRUCEROS_MESES_PLAN meses o más para la cancelación del crucero (hay plan de pagos).
    Sin fecha de cancelación se asume que sí."""
    if fecha_cancelacion is None or hoy is None:
        return True
    return fecha_cancelacion >= sumar_meses(hoy, CRUCEROS_MESES_PLAN)


def revisar_crucero(texto_cancelacion, texto_viaje, hoy):
    """Fecha límite de pago del crucero.

    Con 4 meses o más hasta la cancelación del crucero hay plan de pagos: el resto se paga 60 días antes
    de esa cancelación. Con menos tiempo se paga completo al reservar. Mismo formato de respuesta que
    revisar_fechas; el campo de un error es "cancelacion_crucero".
    """
    cancelacion, error = revisar_fecha(texto_cancelacion, "fecha de cancelación del crucero", hoy)
    if error:
        return {"texto": error, "tono": "error", "campo": "cancelacion_crucero", "incompleta": "incompleta" in error}
    if cancelacion is None:
        return {"texto": "Obligatorio: escribe la fecha de cancelación del crucero.", "tono": "neutro", "campo": None}
    if cancelacion < hoy:
        return {
            "texto": "La fecha de cancelación del crucero ya pasó: ya no es reembolsable.",
            "tono": "error",
            "campo": "cancelacion_crucero",
        }
    viaje, _ = revisar_fecha(texto_viaje, "fecha de inicio del viaje", hoy)
    if viaje is not None and cancelacion > viaje:
        return {
            "texto": "La cancelación del crucero no puede ser después del viaje.",
            "tono": "error",
            "campo": "cancelacion_crucero",
        }
    if not crucero_con_anticipo(cancelacion, hoy):
        if cancelacion == hoy:
            plazo = "La cancelación del crucero es hoy"
        else:
            plazo = f"Faltan {tiempo_hasta(hoy, cancelacion)[2]} para la cancelación (menos de {CRUCEROS_MESES_PLAN} meses)"
        return {"texto": "Crucero: se paga completo al reservar", "tono": "alerta", "plazo": plazo, "campo": None}
    pago = cancelacion - timedelta(days=CRUCEROS_DIAS_PAGO_FINAL)
    tono, plazo = plazo_de_pago(pago, hoy)
    return {
        "texto": f"Fecha límite de pago del crucero: {formato_fecha(pago)}",
        "tono": tono,
        "plazo": plazo,
        "campo": None,
    }


def plazo_de_pago(pago, hoy):
    """(tono, texto) según el tiempo que queda: verde con un mes o más, amarillo desde 15 días, rojo con menos."""
    if pago <= hoy:
        return "peligro", "Hay que pagar hoy" if pago == hoy else "La fecha límite de pago ya pasó: hay que pagar hoy"
    meses, dias, tiempo = tiempo_hasta(hoy, pago)
    if meses:
        tono = "exito"
    else:
        tono = "alerta" if dias >= DIAS_ANTES_DE_CANCELACION else "peligro"
    return tono, f"Tienes {tiempo} para pagar"


def tiempo_hasta(hoy, fecha):
    """(meses, días, texto) de hoy a una fecha futura, por ejemplo (2, 5, '2 meses y 5 días')."""
    meses = 0
    while sumar_meses(hoy, meses + 1) <= fecha:
        meses += 1
    dias = (fecha - sumar_meses(hoy, meses)).days
    partes = []
    if meses:
        partes.append(f"{meses} {'mes' if meses == 1 else 'meses'}")
    if dias:
        partes.append(f"{dias} {'día' if dias == 1 else 'días'}")
    return meses, dias, " y ".join(partes)


def con_diagonales(texto):
    """Toma los dígitos escritos y los acomoda como dd/mm/aaaa: '25122026' -> '25/12/2026'."""
    digitos = "".join(c for c in texto if c.isdigit())[:8]
    partes = [digitos[:2], digitos[2:4], digitos[4:]]
    return "/".join(parte for parte in partes if parte)


def restar_meses(fecha, meses):
    """Mismo día N meses antes; si ese mes es más corto, el último día del mes (31/03 -> 28/02)."""
    total = fecha.year * 12 + (fecha.month - 1) - meses
    anio, mes = divmod(total, 12)
    mes += 1
    return date(anio, mes, min(fecha.day, calendar.monthrange(anio, mes)[1]))


def sumar_meses(fecha, meses):
    return restar_meses(fecha, -meses)


def fecha_de_pago(fecha_viaje, fecha_cancelacion):
    """Devuelve (fecha de pago, holgada).

    Si el viaje es más de un mes después de la cancelación del hotel, se paga un mes
    antes del viaje (holgada=True). Si no, 15 días antes de la cancelación del hotel.
    """
    un_mes_antes_del_viaje = restar_meses(fecha_viaje, 1)
    if un_mes_antes_del_viaje > fecha_cancelacion:
        return un_mes_antes_del_viaje, True
    return fecha_cancelacion - timedelta(days=DIAS_ANTES_DE_CANCELACION), False
