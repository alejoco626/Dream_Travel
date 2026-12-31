"""Lo que la pantalla muestra se calcula en calculadora/api.py.

Los valores esperados (tests/datos/referencia_interfaz.json) se tomaron de la versión
1.0.3: el cambio de interfaz (Tkinter -> pywebview) no debe cambiarlos.
"""

import base64
import io
import json
import os
import sys
import unittest
from unittest import mock

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from calculadora import api  # noqa: E402

REFERENCIA = os.path.join(os.path.dirname(__file__), "datos", "referencia_interfaz.json")


def servicio(base, adultos, adultos_ninos, combinado, subtipo=None, incluye=None):
    return {
        "base": base,
        "subtipo": subtipo,
        "montos": {
            "adultos": f"$ {adultos}",
            "adultos_ninos": f"$ {adultos_ninos}",
            "adultos_ninos_infantes": f"$ {combinado}",
        },
        "incluye": incluye or {},
    }


def escenario(**cambios):
    """2 adultos, 1 niño y 1 infante con siete servicios (el caso de referencia)."""
    estado = {
        "personas": {"ADULTOS": "2", "NIÑOS": "1", "INFANTES": "1"},
        "servicios": [
            servicio("BOLETOS NETOS", 1000, 1600, 1700),
            servicio("DISEÑADOR", 100, 90, 80),
            servicio("CRUCEROS", 800, 1100, 1150),
            servicio("SEGURO DE VIAJE", 40, 60, 70),
            servicio("ENTRADAS EVENTOS", 5, 5, 4),  # por persona: 10, 15 y 16 en total
            servicio("MISCELANEOS", 80, 120, 130, "Asientos", {"NIÑOS": True, "INFANTES": True}),
            servicio("MISCELANEOS", 0, 0, 0, "Misceláneos"),
        ],
        "redondear": False,
        "no_reembolsable": False,
        "fecha_viaje": "",
        "fecha_cancelacion": "",
        "ajuste_nuevo": "",
    }
    estado.update(cambios)
    return estado


class PruebaCalculo(unittest.TestCase):
    def test_entradas_se_escriben_por_persona(self):
        for base in ("ENTRADAS EVENTOS", "SEGURO DE ENTRADAS"):
            resultado = api.calcular_estado(escenario(servicios=[servicio(base, 10, 10, 10)]))
            costos = [r["valores"][0] for r in resultado["desglose"]["grupos"][0]["renglones"]]
            self.assertEqual(costos, ["$ 20.00", "$ 10.00", "$ 10.00"], base)  # 10 por cada una de las 4 personas

    def test_seguro_de_entradas_no_agrega_porcentaje(self):
        resultado = api.calcular_estado(escenario(servicios=[servicio("SEGURO DE ENTRADAS", 50, 50, 40)]))
        grupo = resultado["desglose"]["grupos"][0]
        self.assertEqual(grupo["nombre"], "Seguro de entradas")
        for renglon in grupo["renglones"]:
            self.assertEqual(renglon["valores"][0], renglon["valores"][2])  # el PVP es igual al costo
        self.assertEqual(resultado["desglose"]["totales"][2], "$ 160.00")
        self.assertTrue(resultado["mensaje"].startswith("SEGURO DE ENTRADAS"))

    def test_resultados_iguales_a_la_version_anterior(self):
        with open(REFERENCIA, encoding="utf-8") as archivo:
            referencia = json.load(archivo)
        resultado = api.calcular_estado(escenario())
        self.assertTrue(resultado["ok"])
        for tipo, valores in referencia["resumen"].items():
            for clave, esperado in valores.items():
                self.assertEqual(resultado["por_persona"][tipo][clave], esperado, (tipo, clave))
        totales = resultado["totales"]
        self.assertEqual(
            [totales["pvp"], totales["pvp_q"], totales["descuento"], totales["descuento_q"]],
            referencia["totales"],
        )
        desglose = resultado["desglose"]
        plano = list(desglose["encabezados"])
        for grupo in desglose["grupos"]:
            plano.append(grupo["nombre"])
            for renglon in grupo["renglones"]:
                plano.append(renglon["concepto"])
                plano.extend(renglon["valores"])
        plano.append("TOTAL")
        plano.extend(desglose["totales"])
        self.assertEqual(plano, referencia["desglose"])

    def test_redondeo(self):
        adultos = api.calcular_estado(escenario(redondear=True))["por_persona"]["ADULTOS"]
        self.assertEqual(adultos["pvp"], "$ 1,307.00")  # real: $ 1,307.49
        self.assertEqual(adultos["pvp_total"], "Total $ 2,614.00")

    def test_ajuste_de_precio_adulto(self):
        resultado = api.calcular_estado(escenario(redondear=True, ajuste_nuevo="1,151.50"))
        # (1,307 - 1,151.50) x 4 personas (2 adultos, 1 niño, 1 infante) = 622.00
        self.assertEqual(resultado["ajuste"], {"actual": "$ 1,307.00", "diferencia": "$ 622.00"})
        resultado = api.calcular_estado(escenario(redondear=True, ajuste_nuevo="1151.76"))
        self.assertEqual(resultado["ajuste"]["diferencia"], "$ 621.00")  # 620.96 -> 621
        resultado = api.calcular_estado(escenario(ajuste_nuevo="1151.76"))
        self.assertEqual(resultado["ajuste"]["diferencia"], "$ 622.90")  # sin redondeo
        self.assertEqual(api.calcular_estado(escenario())["ajuste"]["diferencia"], "—")

    def test_reserva_suma_seguro_y_entradas(self):
        resultado = api.calcular_estado(escenario(personas={"ADULTOS": "2", "NIÑOS": "0", "INFANTES": "0"}))
        # 1000/0.80 + 40/0.90 + 10/1.0 + el 20 % del crucero (800/0.80), porque el escenario no tiene fecha de viaje
        self.assertEqual(resultado["monto_reserva"], "$ 1,504.44")
        self.assertEqual(resultado["monto_reserva_q"], "Q 11,855.02")  # el mismo monto por el tipo de cambio
        self.assertEqual(
            resultado["servicios_reserva"],
            [
                {"nombre": "Boletos", "monto": "$ 1,250.00"},
                {"nombre": "Seguro de viaje", "monto": "$ 44.44"},
                {"nombre": "Entradas eventos", "monto": "$ 10.00"},
                {"nombre": "Cruceros (20 %)", "monto": "$ 200.00"},
            ],
        )

    def test_reserva_incluye_el_seguro_de_entradas(self):
        estado = escenario(servicios=[servicio("SEGURO DE ENTRADAS", 10, 10, 10)])  # 10 por persona x 4 personas
        self.assertEqual(api.calcular_estado(estado)["servicios_reserva"], [{"nombre": "Seguro de entradas", "monto": "$ 40.00"}])

    @mock.patch.object(api, "hoy", lambda: __import__("datetime").date(2026, 12, 22))
    def test_reserva_del_crucero_segun_los_meses_que_faltan(self):
        def crucero(fecha_cancelacion):
            estado = escenario(servicios=[servicio("CRUCEROS", 0, 0, 800)], fecha_viaje="15/12/2027", fecha_cancelacion="")
            estado["no_reembolsable"] = True
            estado["fecha_cancelacion_crucero"] = fecha_cancelacion
            return api.calcular_estado(estado)["servicios_reserva"]

        total = {"nombre": "Cruceros (total)", "monto": "$ 1,000.00"}
        parcial = {"nombre": "Cruceros (20 %)", "monto": "$ 200.00"}
        self.assertEqual(crucero("22/04/2027"), [parcial])  # justo 4 meses: ya hay plan de pagos
        self.assertEqual(crucero("21/04/2027"), [total])  # un día menos: el crucero completo
        self.assertEqual(crucero("15/07/2027"), [parcial])
        self.assertEqual(crucero("10/02/2027"), [total])
        self.assertEqual(crucero(""), [parcial])  # sin fecha se asume que hay tiempo

    def test_reserva_multiplica_las_entradas_por_persona(self):
        # 10 por persona x 4 personas = 40 de entradas; el seguro de viaje sigue siendo total (36 / 0.90 = 40)
        estado = escenario(servicios=[servicio("ENTRADAS EVENTOS", 10, 10, 10), servicio("SEGURO DE VIAJE", 0, 0, 36)])
        resultado = api.calcular_estado(estado)
        self.assertEqual(resultado["servicios_reserva"], [
            {"nombre": "Seguro de viaje", "monto": "$ 40.00"},
            {"nombre": "Entradas eventos", "monto": "$ 40.00"},
        ])

    def test_reserva_omite_lo_que_no_tiene_monto(self):
        servicios = [servicio("BOLETOS NETOS", 800, 800, 800), servicio("SEGURO DE VIAJE", 0, 0, 0)]
        resultado = api.calcular_estado(escenario(servicios=servicios))
        self.assertEqual([s["nombre"] for s in resultado["servicios_reserva"]], ["Boletos"])

    def test_cruceros_usa_el_80_por_ciento(self):
        from calculadora.config import PROPORCION_COSTO
        self.assertEqual(PROPORCION_COSTO["CRUCEROS"], 0.80)
        resultado = api.calcular_estado(escenario(servicios=[servicio("CRUCEROS", 800, 1100, 1150)]))
        self.assertEqual(resultado["por_persona"]["ADULTOS"]["pvp"], "$ 500.00")  # 400 por adulto / 0.80

    def test_monto_para_reservar(self):
        def reserva(adultos, ninos, infantes):
            estado = escenario(
                personas={"ADULTOS": adultos, "NIÑOS": ninos, "INFANTES": infantes},
                servicios=[servicio("BOLETOS NETOS", 1000, 1600, 1700)],
            )
            return api.calcular_estado(estado)["monto_reserva"]

        # boletos 1000 / 1600 / 1700, divididos entre 0.80
        self.assertEqual(reserva("2", "0", "0"), "$ 1,250.00")
        self.assertEqual(reserva("2", "1", "0"), "$ 2,000.00")
        self.assertEqual(reserva("2", "1", "1"), "$ 2,125.00")
        self.assertEqual(reserva("2", "0", "1"), "$ 2,125.00")

    @mock.patch.object(api, "hoy", lambda: __import__("datetime").date(2026, 9, 1))
    def test_fecha_de_pago(self):
        pago = api.calcular_estado(escenario())["pago"]
        self.assertIn("escribe las dos fechas", pago["texto"])
        pago = api.calcular_estado(escenario(fecha_viaje="20/12/2026", fecha_cancelacion="01/10/2026"))["pago"]
        self.assertEqual((pago["texto"], pago["tono"]), ("Fecha límite de pago: 20/11/2026", "exito"))
        pago = api.calcular_estado(escenario(fecha_viaje="20/12/2026", fecha_cancelacion="01/12/2026"))["pago"]
        self.assertEqual((pago["texto"], pago["tono"]), ("Fecha límite de pago: 16/11/2026", "exito"))
        self.assertEqual(pago["plazo"], "Tienes 2 meses y 15 días para pagar")
        pago = api.calcular_estado(escenario(no_reembolsable=True, fecha_viaje="20/12/2026"))["pago"]
        self.assertFalse(pago["visible"])

    def test_miscelaneos_solo_cuenta_lo_marcado(self):
        estado = escenario(
            servicios=[servicio("MISCELANEOS", 50, 999, 70, "Equipaje", {"INFANTES": True})]
        )
        resultado = api.calcular_estado(estado)
        grupo = resultado["desglose"]["grupos"][0]
        self.assertEqual(grupo["nombre"], "Equipaje")
        self.assertEqual([r["concepto"] for r in grupo["renglones"]], ["Adultos (2)", "Infantes (1)"])
        self.assertEqual(grupo["renglones"][1]["valores"][0], "$ 20.00")

    def test_errores(self):
        estado = escenario()
        estado["servicios"][2]["montos"]["adultos"] = "abc"
        resultado = api.calcular_estado(estado)
        self.assertFalse(resultado["ok"])
        self.assertEqual(resultado["campo"], {"tipo": "monto", "fila": 2, "clave": "adultos"})
        self.assertIn("Cruceros", resultado["mensaje"])
        sin_personas = api.calcular_estado(escenario(personas={"ADULTOS": "0", "NIÑOS": "", "INFANTES": "x"}))
        self.assertFalse(sin_personas["ok"])
        self.assertEqual(sin_personas["campo"], {"tipo": "personas"})
        # un monto en una columna que no se usa no importa
        estado = escenario(personas={"ADULTOS": "2", "NIÑOS": "0", "INFANTES": "0"})
        estado["servicios"][0]["montos"]["adultos_ninos"] = "abc"
        self.assertTrue(api.calcular_estado(estado)["ok"])

    def test_datos_fuera_de_lo_normal(self):
        with self.assertRaises(ValueError):
            api.calcular_estado(escenario(servicios=[{"base": "OTRO"}]))
        resultado = api.calcular_estado(escenario(personas={"ADULTOS": "500"}))
        self.assertEqual(resultado["cantidades"]["ADULTOS"], 99)
        estado = escenario(servicios=[servicio("MISCELANEOS", 10, 0, 0, "<script>")])
        grupo = api.calcular_estado(estado)["desglose"]["grupos"][0]
        self.assertEqual(grupo["nombre"], "Misceláneos")  # solo se aceptan subtipos de la lista

    def test_cotizacion_que_baja_no_da_precios_negativos(self):
        # Diseñador: $491 por persona para 3 adultos y $250 para los 5 -> niños -$223
        estado = escenario(
            personas={"ADULTOS": "3", "NIÑOS": "2", "INFANTES": "0"},
            servicios=[servicio("DISEÑADOR", 491, 250, 0), servicio("BOLETOS NETOS", 1000, 900, 0)],
        )
        resultado = api.calcular_estado(estado)
        self.assertEqual(resultado["por_persona"]["NIÑOS"]["pvp"], "$ 0.00")
        self.assertEqual([a["fila"] for a in resultado["avisos"]], [0, 1])
        self.assertEqual(resultado["avisos"][0]["clave"], "adultos_ninos")
        self.assertIn("salió más baja", resultado["avisos"][0]["mensaje"])

    def test_aviso_si_un_menor_paga_mas(self):
        estado = escenario(
            personas={"ADULTOS": "3", "NIÑOS": "2", "INFANTES": "0"},
            servicios=[servicio("BOLETOS NETOS", 1547, 2522, 0), servicio("DISEÑADOR", 491, 819, 0)],
        )
        avisos = api.calcular_estado(estado)["avisos"]
        self.assertEqual(len(avisos), 1)
        self.assertIn("a cada niño le toca $ 1,311.00 y a cada adulto $ 491.00", avisos[0]["mensaje"])
        normal = escenario(servicios=[servicio("BOLETOS NETOS", 1000, 1400, 1450), servicio("DISEÑADOR", 300, 250, 210)])
        self.assertEqual(api.calcular_estado(normal)["avisos"], [])  # el caso normal no avisa

    def test_sin_aviso_mientras_faltan_cotizaciones(self):
        # Solo la cotización de adultos escrita: "Adultos + niños" vacío no es una baja
        estado = escenario(
            personas={"ADULTOS": "3", "NIÑOS": "2", "INFANTES": "0"},
            servicios=[servicio("BOLETOS NETOS", 1547, 0, 0), servicio("DISEÑADOR", 491, 0, 0)],
        )
        self.assertEqual(api.calcular_estado(estado)["avisos"], [])

    def test_descuento_sale_del_pvp_redondeado(self):
        for redondear in (True, False):
            resultado = api.calcular_estado(escenario(redondear=redondear))
            for valores in resultado["por_persona"].values():
                pvp = float(valores["pvp"][2:].replace(",", ""))
                descuento = float(valores["descuento"][2:].replace(",", ""))
                esperado = round(pvp / 1.05) if redondear else pvp / 1.05
                self.assertAlmostEqual(descuento, esperado, delta=0.01)

    def test_formatear_monto(self):
        self.assertEqual(api.formatear_monto("1000"), {"valido": True, "texto": "$ 1,000.00"})
        self.assertEqual(api.formatear_monto(""), {"valido": True, "texto": "$ 0.00"})
        self.assertFalse(api.formatear_monto("1e999")["valido"])


class PruebaCatalogo(unittest.TestCase):
    def test_listas_ordenadas_de_la_a_a_la_z(self):
        config = api.Api().inicio()
        nombres = [config["servicios"][base]["nombre"] for base in config["opcionales"]]
        self.assertEqual(nombres, sorted(nombres, key=api.clave_alfabetica))
        etiquetas = [opcion["etiqueta"] for opcion in config["opciones_miscelaneos"]]
        self.assertEqual(etiquetas, sorted(etiquetas, key=api.clave_alfabetica))
        self.assertEqual(set(config["subtipos_miscelaneos"]), {o["valor"] for o in config["opciones_miscelaneos"]})

    def test_tildes_y_mayusculas_no_cambian_el_orden(self):
        self.assertEqual(sorted(["Éxito", "Zeta", "avión", "Beta"], key=api.clave_alfabetica), ["avión", "Beta", "Éxito", "Zeta"])

    def test_cada_servicio_tiene_descripcion_y_sin_porcentajes(self):
        config = api.Api().inicio()
        for base, datos in config["servicios"].items():
            self.assertTrue(datos["descripcion"], base)
            self.assertTrue(datos["referencias"], base)
            self.assertNotIn("porcentaje", datos)  # los porcentajes no se muestran en las especificaciones
            self.assertNotIn("%", datos["descripcion"], base)

    def test_el_valor_antiguo_sigue_siendo_valido(self):
        # Las negociaciones guardadas usan "Misceláneos" como valor; en pantalla se ve "Otro misceláneo".
        opciones = {o["valor"]: o["etiqueta"] for o in api.Api().inicio()["opciones_miscelaneos"]}
        self.assertEqual(opciones["Misceláneos"], "Otro misceláneo")


class PruebaMiscelaneoSinElegir(unittest.TestCase):
    def avisos(self, subtipo, monto="100", **cambios):
        estado = escenario(
            servicios=[servicio("MISCELANEOS", monto, monto, monto, subtipo, {"NIÑOS": True, "INFANTES": True})],
            **cambios,
        )
        return api.calcular_estado(estado)["avisos"]

    def test_avisa_si_hay_monto_y_no_se_eligio(self):
        for subtipo in (None, "", "   ", "Cualquier cosa"):
            avisos = self.avisos(subtipo)
            self.assertEqual(len(avisos), 1, subtipo)
            self.assertEqual((avisos[0]["fila"], avisos[0]["campo"]), (0, "subtipo"))
            self.assertIn("aún no ha sido escogido", avisos[0]["mensaje"])

    def test_no_avisa_si_se_eligio_o_no_hay_monto(self):
        self.assertEqual(self.avisos("Equipaje"), [])
        self.assertEqual(self.avisos("Misceláneos"), [])
        self.assertEqual(self.avisos(None, monto="0"), [])

    def test_avisa_tambien_al_repartir(self):
        estado = escenario(
            servicios=[{"base": "MISCELANEOS", "subtipo": None, "montos": {"total": "$ 150"}, "incluye": {}}],
            repartir=True,
        )
        avisos = api.calcular_estado(estado)["avisos"]
        self.assertEqual([(a["fila"], a["campo"]) for a in avisos], [(0, "subtipo")])

    def test_otros_servicios_no_se_ven_afectados(self):
        mensajes = [a["mensaje"] for a in api.calcular_estado(escenario())["avisos"]]
        self.assertFalse(any("misceláneo" in mensaje for mensaje in mensajes))


class PruebaRepartir(unittest.TestCase):
    """Interruptor "Repartir monto": un total por servicio repartido por pesos."""

    @staticmethod
    def total(base, monto, **extra):
        return {"base": base, "montos": {"total": str(monto)}, **extra}

    def estado(self, servicios, personas=("2", "2", "1")):
        return {
            "personas": dict(zip(("ADULTOS", "NIÑOS", "INFANTES"), personas)),
            "servicios": servicios,
            "repartir": True,
            "redondear": True,
        }

    def test_ejemplo_de_la_familia(self):
        # Boletos $2,449 en total y Diseñador $220 por persona (x 5 = $1,100)
        resultado = api.calcular_estado(
            self.estado([self.total("BOLETOS NETOS", 2449), self.total("DISEÑADOR", 220)])
        )
        precios = [resultado["por_persona"][t]["pvp"] for t in ("ADULTOS", "NIÑOS", "INFANTES")]
        self.assertEqual(precios, ["$ 1,223.00", "$ 795.00", "$ 183.00"])
        self.assertEqual(resultado["totales"]["pvp"], "$ 4,219.00")
        self.assertEqual(
            resultado["reparto"][0], {"ADULTOS": "$ 709.86", "NIÑOS": "$ 461.41", "INFANTES": "$ 106.48"}
        )
        self.assertEqual(resultado["monto_reserva"], "$ 3,061.25")  # 2,449 / 0.80

    def test_el_total_redondeado_queda_cerca_del_exacto(self):
        # Antes, cada tipo se redondeaba por separado y el total podía subir 1 a 3 dólares.
        for monto in range(1500, 4000, 37):
            for personas in (("4", "1", "0"), ("3", "2", "1"), ("2", "2", "1"), ("5", "0", "2")):
                resultado = api.calcular_estado(self.estado([self.total("BOLETOS NETOS", monto)], personas))
                pvp = float(resultado["totales"]["pvp"][2:].replace(",", ""))
                exacto = monto / 0.80  # proporción de costo de Boletos
                # El precio del adulto mueve el total de a "adultos" dólares: el mejor error posible es adultos / 2.
                tope = max(2.0, int(personas[0]) / 2)
                self.assertLessEqual(abs(pvp - exacto), tope + 1e-6, (monto, personas, pvp, exacto))

    def test_el_infante_nunca_paga_mas_que_el_nino(self):
        for personas in (("1", "3", "1"), ("4", "1", "2"), ("2", "0", "1"), ("1", "1", "0")):
            resultado = api.calcular_estado(self.estado([self.total("BOLETOS NETOS", 1000)], personas))
            neto = resultado["reparto"][0]
            valores = [float(neto[t][2:].replace(",", "")) for t in ("ADULTOS", "NIÑOS", "INFANTES") if t in neto]
            self.assertEqual(valores, sorted(valores, reverse=True), personas)

    def test_miscelaneos_solo_entre_los_marcados(self):
        resultado = api.calcular_estado(
            self.estado([self.total("MISCELANEOS", 150, subtipo="Asientos", incluye={"INFANTES": True})])
        )
        self.assertEqual(resultado["reparto"][0], {"ADULTOS": "$ 69.77", "INFANTES": "$ 10.47"})

    def test_total_invalido(self):
        resultado = api.calcular_estado(self.estado([self.total("CRUCEROS", "abc")]))
        self.assertEqual(resultado["campo"], {"tipo": "monto", "fila": 0, "clave": "total"})


class PruebaApi(unittest.TestCase):
    def test_metodos_publicos(self):
        publicos = sorted(n for n in dir(api.Api) if not n.startswith("_"))
        self.assertEqual(
            publicos,
            [
                "abrir_carpeta", "abrir_enlace", "abrir_negociacion", "buscar_actualizacion", "calcular",
                "convertir_moneda", "copiar_captura", "copiar_datos", "copiar_mensaje", "copiar_texto", "descargar_actualizacion", "estado_descarga",
                "exportar_historial", "formatear_monto", "generar_mensaje", "guardar_negociacion", "guardar_tema", "historial_resumen", "inicio",
                "instalar_actualizacion", "listo", "pegar_datos", "preparar_guardado", "quitar_negociacion",
                "registrar_error_pagina", "revisar_enlace", "revisar_pago",
            ],
        )

    def test_inicio_en_desarrollo(self):
        datos = api.Api().inicio()
        self.assertEqual(datos["fijos"], ["BOLETOS NETOS", "DISEÑADOR"])
        self.assertIsNone(datos["novedades"])  # solo el programa instalado muestra novedades
        self.assertEqual([t["edad"] for t in datos["tipos"]][1:], ["de 2 a 9 años", "de 0 a 23 meses"])

    def test_novedades_tras_actualizar(self):
        import tempfile

        ruta = os.path.join(tempfile.mkdtemp(), "ultima_version.txt")
        with mock.patch.object(sys, "frozen", True, create=True), \
                mock.patch.object(sys, "argv", ["calculadora", "--actualizado"]), \
                mock.patch.object(api, "VERSION_APP", "1.0.12"), \
                mock.patch.object(api.novedades, "ARCHIVO_VERSION_VISTA", ruta):
            notas = api.notas_de_novedades()
            self.assertEqual(notas["version"], "1.0.12")
            self.assertEqual(
                notas["secciones"],
                [{"titulo": "Correcciones", "vineta": "•",
                  "elementos": ["Se cambiaron los parámetros de edad de niños e infantes"]}],
            )
            sys.argv = ["calculadora"]
            self.assertIsNone(api.notas_de_novedades())  # la segunda vez ya no aparece

    def test_errores_quedan_registrados(self):
        with mock.patch.object(api, "registrar_error") as registrar:
            respuesta = api.Api().calcular({"personas": {"ADULTOS": 1}, "servicios": [{"base": "NO EXISTE"}]})
        self.assertFalse(respuesta["ok"])
        registrar.assert_called_once()

    def test_convertir_moneda(self):
        convertir = api.Api().convertir_moneda
        self.assertEqual(convertir("7880", "GTQ"), {"valido": True, "resultado": "$ 1,000.00"})
        self.assertEqual(convertir("Q 1,000"), {"valido": True, "resultado": "$ 126.90"})
        self.assertEqual(convertir("100", "USD"), {"valido": True, "resultado": "Q 788.00"})
        self.assertEqual(convertir("$ 1,250.50", "USD"), {"valido": True, "resultado": "Q 9,853.94"})
        self.assertEqual(convertir("", "USD"), {"valido": True, "resultado": "Q 0.00"})
        self.assertEqual(convertir("", "GTQ"), {"valido": True, "resultado": "$ 0.00"})
        self.assertFalse(convertir("abc", "USD")["valido"])
        self.assertEqual(convertir("abc", "USD")["resultado"], "—")

    def test_convertir_quetzales(self):
        convertir = api.convertir_quetzales
        self.assertEqual(convertir("1000"), {"valido": True, "dolares": "$ 126.90"})
        self.assertEqual(convertir("Q 7,880"), {"valido": True, "dolares": "$ 1,000.00"})
        self.assertEqual(convertir(""), {"valido": True, "dolares": "$ 0.00"})
        self.assertFalse(convertir("abc")["valido"])

    def test_copiar_texto(self):
        copiados = []
        with mock.patch.object(api, "copiar_texto_portapapeles", copiados.append):
            self.assertEqual(api.Api().copiar_texto(" $ 1,161.00 "), {"ok": True})
            self.assertFalse(api.Api().copiar_texto("")["ok"])
            self.assertFalse(api.Api().copiar_texto("x" * 500)["ok"])
        self.assertEqual(copiados, ["$ 1,161.00"])

    def test_captura(self):
        from PIL import Image

        salida = io.BytesIO()
        Image.new("RGB", (4, 3), "red").save(salida, "PNG")
        datos = "data:image/png;base64," + base64.b64encode(salida.getvalue()).decode()
        copiadas = []
        with mock.patch.object(api, "copiar_imagen_portapapeles", copiadas.append):
            programa = api.Api()
            respuesta = programa.copiar_captura(datos)
            programa._hilo_captura.join()
            self.assertTrue(respuesta["ok"] and respuesta["copiada"])
            self.assertTrue(respuesta["archivo"].endswith(".png"))
            self.assertGreater(os.path.getsize(programa._ultima_captura), 0)
        self.assertEqual(copiadas[0].size, (4, 3))
        with mock.patch.object(api, "registrar_error"):
            self.assertFalse(api.Api().copiar_captura("no es una imagen")["ok"])

    def test_png_ligero_pesa_menos_y_conserva_el_tamano(self):
        import tempfile
        from PIL import Image, ImageDraw

        imagen = Image.new("RGB", (600, 400), "#eef2f6")
        ImageDraw.Draw(imagen).rectangle((40, 40, 300, 200), fill="#003d6b")
        with tempfile.TemporaryDirectory() as carpeta:
            completo, ligero = os.path.join(carpeta, "a.png"), os.path.join(carpeta, "b.png")
            imagen.save(completo, "PNG")
            api.guardar_png_ligero(imagen, ligero)
            self.assertLessEqual(os.path.getsize(ligero), os.path.getsize(completo))
            with Image.open(ligero) as abierta:
                self.assertEqual(abierta.size, (600, 400))
                self.assertEqual(abierta.convert("RGB").getpixel((100, 100)), (0, 61, 107))

    def test_descarga_que_falla_con_error_raro_no_se_queda_quieta(self):
        import http.client
        import time

        def falla(info, cola):
            raise http.client.IncompleteRead(b"")

        with mock.patch.object(api.actualizador, "hilo_descargar", falla), mock.patch.object(api, "registrar_error"):
            descarga = api.DescargaEnCurso({"version": "9.9.9"})
            for _ in range(50):
                estado = descarga.estado()
                if estado["estado"] != "descargando":
                    break
                time.sleep(0.02)
        self.assertEqual(estado["estado"], "error")

    def test_actualizacion_solo_en_el_programa_instalado(self):
        self.assertIsNone(api.Api().buscar_actualizacion())
        self.assertEqual(api.Api().estado_descarga()["estado"], "error")
        self.assertFalse(api.Api().instalar_actualizacion()["ok"])


class PruebaPaginaWeb(unittest.TestCase):
    """La página y sus recursos están completos (se empaquetan dentro del .exe)."""

    CARPETA = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "calculadora", "web")

    def test_archivos(self):
        for nombre in (
            "index.html", "estilos.css", "app.js", "img/logo.png",
            "vendor/html2canvas.min.js", "vendor/inter-latin.woff2", "vendor/inter-latin-ext.woff2",
        ):
            self.assertTrue(os.path.exists(os.path.join(self.CARPETA, nombre)), nombre)

    def test_sin_recursos_externos(self):
        for nombre in ("index.html", "estilos.css", "app.js"):
            with open(os.path.join(self.CARPETA, nombre), encoding="utf-8") as archivo:
                contenido = archivo.read()
            self.assertNotIn("http://", contenido.replace("http://www.w3.org/2000/svg", ""), nombre)
            self.assertNotIn("https://", contenido, nombre)

    def test_la_pagina_llama_solo_metodos_que_existen(self):
        import re

        with open(os.path.join(self.CARPETA, "app.js"), encoding="utf-8") as archivo:
            llamados = set(re.findall(r"api\.([a-z_]+)\(", archivo.read()))
        self.assertTrue(llamados)
        self.assertLessEqual(llamados, {n for n in dir(api.Api) if not n.startswith("_")})


class PruebaVisacuotas(unittest.TestCase):
    def cuotas(self, banco, cuotas, activo=True):
        estado = escenario(
            personas={"ADULTOS": "1", "NIÑOS": "0", "INFANTES": "0"},
            servicios=[servicio("BOLETOS NETOS", 800, 800, 800)],
            visacuotas={"activo": activo, "banco": banco, "cuotas": cuotas},
        )
        return api.calcular_estado(estado)["visacuotas"]

    def test_inactivo(self):
        self.assertEqual(self.cuotas("BI", "6", activo=False), {"activo": False})

    def test_otros_bancos_hasta_12_sin_recargo(self):
        r = self.cuotas("OTROS", "12")
        self.assertEqual((r["maximo"], r["con_recargo"], r["total"], r["cuota"]), (12, False, "$ 1,000.00", "$ 83.33"))

    def test_otros_bancos_mas_de_12_con_recargo(self):
        r = self.cuotas("OTROS", "13")
        self.assertEqual((r["con_recargo"], r["recargo"], r["total"]), (True, "$ 50.00", "$ 1,050.00"))

    def test_bi_hasta_18_sin_recargo(self):
        r = self.cuotas("BI", "18")
        self.assertEqual((r["maximo"], r["con_recargo"], r["cuota"]), (18, False, "$ 55.56"))

    def test_bi_mas_de_18_con_recargo(self):
        r = self.cuotas("BI", "24")
        self.assertEqual((r["con_recargo"], r["total"], r["cuota"]), (True, "$ 1,050.00", "$ 43.75"))

    def test_cuotas_invalidas(self):
        for texto in ("", "0", "abc", "100"):
            self.assertIsNone(self.cuotas("BI", texto)["cuotas"], texto)

    def test_se_guarda_con_la_cotizacion(self):
        limpio = api.limpiar_estado({"visacuotas": {"activo": True, "banco": "BI", "cuotas": "6"}})
        self.assertEqual(limpio["visacuotas"]["banco"], "BI")


class PruebaPresupuestoDetallado(unittest.TestCase):
    """Presupuesto con lo que se cotizó, cruceros numerados, columna con descuento y mensaje para Reservas."""

    def calcular(self, servicios, personas=None, **cambios):
        estado = {"personas": personas or {"ADULTOS": "1", "NIÑOS": "0", "INFANTES": "0"}, "servicios": servicios, "redondear": False}
        estado.update(cambios)
        return api.calcular_estado(estado)

    @staticmethod
    def disenador(**secciones):
        """Diseñador con desglose: cada sección es el monto por adulto."""
        return {
            "base": "DISEÑADOR",
            "montos": {"adultos": "0", "adultos_ninos": "0", "adultos_ninos_infantes": "0"},
            "desglose": {
                "abierto": True,
                "secciones": {
                    id_: {"activa": True, "montos": {"adultos": monto, "adultos_ninos": "0", "adultos_ninos_infantes": "0", "total": "0"}}
                    for id_, monto in secciones.items()
                },
            },
        }

    @staticmethod
    def grupos(resultado):
        return [grupo["nombre"] for grupo in resultado["desglose"]["grupos"]]

    def test_disenador_muestra_solo_lo_que_se_cotizo(self):
        self.assertEqual(self.grupos(self.calcular([self.disenador(hotel="500")])), ["Hotel"])
        self.assertEqual(
            self.grupos(self.calcular([self.disenador(hotel="500", tours="120")])), ["Hotel", "Tours"]
        )

    def test_alquiler_de_vehiculos_es_una_seccion_del_disenador(self):
        resultado = self.calcular([self.disenador(vehiculos="90")])
        self.assertEqual(self.grupos(resultado), ["Alquiler de vehículos"])
        self.assertIn("ALQUILER DE VEHÍCULOS", resultado["mensaje"])

    def test_partir_el_disenador_no_cambia_el_total(self):
        partido = self.calcular([self.disenador(hotel="500", tours="120", traslados="30")])
        junto = self.calcular([{"base": "DISEÑADOR", "montos": {"adultos": "650", "adultos_ninos": "0", "adultos_ninos_infantes": "0"}}])
        self.assertEqual(partido["totales"]["pvp"], junto["totales"]["pvp"])
        self.assertEqual(partido["desglose"]["totales"], junto["desglose"]["totales"])

    def test_extra_de_disenador_se_identifica_con_su_nombre(self):
        extra = {**self.disenador(hotel="200"), "extra": True, "descripcion": "Boda"}
        grupos = self.grupos(self.calcular([self.disenador(hotel="500"), extra]))
        self.assertEqual(grupos, ["Hotel", "Hotel · Diseñador extra 1 · Boda"])

    def test_etiquetas_de_reparto_siguen_a_las_filas_de_la_pantalla(self):
        resultado = self.calcular([{"base": "BOLETOS NETOS", "montos": {"adultos": "100"}}, self.disenador(hotel="500", tours="120")])
        self.assertEqual(len(resultado["reparto"]), 2)
        self.assertEqual(resultado["reparto"][1], {"ADULTOS": "$ 620.00"})

    def test_cruceros_numerados_con_su_nombre(self):
        solo = self.calcular([{"base": "CRUCEROS", "montos": {"adultos": "100"}}])
        self.assertEqual(self.grupos(solo), ["Cruceros"])
        varios = self.calcular(
            [
                {"base": "CRUCEROS", "descripcion": "MSC", "montos": {"adultos": "100"}},
                {"base": "CRUCEROS", "extra": True, "descripcion": "Costa", "montos": {"adultos": "200"}},
                {"base": "CRUCEROS", "extra": True, "montos": {"adultos": "50"}},
            ]
        )
        self.assertEqual(self.grupos(varios), ["Crucero 1 · MSC", "Crucero 2 · Costa", "Crucero 3"])
        self.assertIn("CRUCERO 2 · COSTA", varios["mensaje"])

    def test_los_cruceros_admiten_extras_pero_el_seguro_no(self):
        self.assertTrue(api.es_extra({"base": "CRUCEROS", "extra": True}))
        self.assertFalse(api.es_extra({"base": "SEGURO DE VIAJE", "extra": True}))

    def test_mensaje_para_reservas(self):
        resultado = self.calcular(
            [
                {"base": "BOLETOS NETOS", "montos": {"adultos": "735"}},
                self.disenador(hotel="1121.19", traslados="40"),
                {"base": "EXTRA IMP", "montos": {"adultos": "132.57"}},
            ]
        )
        self.assertEqual(
            resultado["mensaje"].split("\n"),
            [
                "BOLETOS      $ 735.00",
                "HOSPEDAJE  $ 1,121.19",
                "TRASLADOS     $ 40.00",
                "IMP          $ 132.57",
                "TOTAL      $ 2,028.76",
            ],
        )

    def test_el_imp_siempre_va_al_final_y_el_mensaje_sin_montos_queda_vacio(self):
        resultado = self.calcular(
            [{"base": "EXTRA IMP", "montos": {"adultos": "10"}}, {"base": "SEGURO DE VIAJE", "montos": {"adultos": "20"}}]
        )
        self.assertEqual([renglon.split()[0] for renglon in resultado["mensaje"].split("\n")], ["SEGURO", "IMP", "TOTAL"])
        self.assertEqual(self.calcular([{"base": "BOLETOS NETOS", "montos": {"adultos": "0"}}])["mensaje"], "")

    def test_generar_y_copiar_mensaje(self):
        estado = {"personas": {"ADULTOS": "1", "NIÑOS": "0", "INFANTES": "0"}, "servicios": [{"base": "BOLETOS NETOS", "montos": {"adultos": "100"}}]}
        respuesta = api.Api().generar_mensaje(estado)
        self.assertTrue(respuesta["ok"] and respuesta["mensaje"].startswith("BOLETOS"))
        vacio = api.Api().generar_mensaje({"personas": {"ADULTOS": "1"}, "servicios": []})
        self.assertFalse(vacio["ok"])
        copiados = []
        with mock.patch.object(api, "copiar_texto_portapapeles", copiados.append):
            self.assertTrue(api.Api().copiar_mensaje(respuesta["mensaje"])["ok"])
            self.assertFalse(api.Api().copiar_mensaje("x" * (api.MAXIMO_MENSAJE + 1))["ok"])
        self.assertEqual(copiados, [respuesta["mensaje"]])

    def test_un_monto_malo_dentro_del_desglose_marca_la_fila_del_disenador(self):
        resultado = self.calcular([{"base": "BOLETOS NETOS"}, self.disenador(hotel="abc")])
        self.assertFalse(resultado["ok"])
        self.assertEqual(resultado["campo"]["fila"], 1)




class PruebaPagoObligatorio(unittest.TestCase):
    """Las condiciones de pago son obligatorias para guardar y tomar capturas."""

    def estado(self, **extra):
        base = {
            "personas": {"ADULTOS": "2"},
            "servicios": [{"base": "BOLETOS NETOS", "montos": {"adultos": "1000"}}],
        }
        return {**base, **extra}

    def test_sin_nada_pide_primero_la_fecha_de_viaje(self):
        pendiente = api.pago_pendiente(self.estado())
        self.assertEqual(pendiente["campo"], "viaje")
        self.assertIn("obligatorias", pendiente["mensaje"])

    def test_con_viaje_pide_la_cancelacion(self):
        anio = api.hoy().year + 1
        pendiente = api.pago_pendiente(self.estado(fecha_viaje=f"10/10/{anio}"))
        self.assertEqual(pendiente["campo"], "cancelacion")

    def test_no_reembolsable_no_pide_fechas(self):
        self.assertIsNone(api.pago_pendiente(self.estado(no_reembolsable=True)))

    def test_con_las_dos_fechas_buenas_esta_listo(self):
        anio = api.hoy().year + 1
        estado = self.estado(fecha_viaje=f"10/10/{anio}", fecha_cancelacion=f"01/09/{anio}")
        self.assertIsNone(api.pago_pendiente(estado))
        self.assertEqual(api.Api().revisar_pago(estado), {"ok": True})

    def test_una_fecha_con_error_tambien_bloquea(self):
        anio = api.hoy().year + 1
        estado = self.estado(fecha_viaje=f"31/02/{anio}", fecha_cancelacion=f"01/09/{anio}")
        self.assertEqual(api.pago_pendiente(estado)["campo"], "viaje")

    def test_con_un_crucero_pide_su_fecha_de_cancelacion(self):
        anio = api.hoy().year + 1
        servicios = [{"base": "BOLETOS NETOS", "montos": {}}, {"base": "CRUCEROS", "montos": {"adultos": "900"}}]
        estado = self.estado(servicios=servicios, fecha_viaje=f"10/10/{anio}", fecha_cancelacion=f"01/09/{anio}")
        pendiente = api.pago_pendiente(estado)
        self.assertEqual(pendiente["campo"], "cancelacion_crucero")
        self.assertIn("crucero", pendiente["mensaje"])
        estado["fecha_cancelacion_crucero"] = f"01/08/{anio}"
        self.assertIsNone(api.pago_pendiente(estado))
        self.assertIsNone(api.pago_pendiente({**estado, "fecha_cancelacion_crucero": "", "no_reembolsable": True}))
        self.assertEqual(api.pago_pendiente({**estado, "fecha_cancelacion_crucero": f"11/10/{anio}"})["campo"], "cancelacion_crucero")

    def test_la_casilla_del_crucero_solo_se_ve_con_un_crucero(self):
        self.assertFalse(api.resultado_pago(self.estado())["crucero"]["visible"])
        estado = self.estado(servicios=[{"base": "CRUCEROS", "montos": {}}])
        self.assertTrue(api.resultado_pago(estado)["crucero"]["visible"])

    def test_guardar_exige_las_condiciones(self):
        respuesta = api.Api().preparar_guardado(self.estado())
        self.assertFalse(respuesta["ok"])
        self.assertTrue(respuesta["pago"])
        self.assertEqual(respuesta["campo"], "viaje")
        guardado = api.Api().guardar_negociacion({"enlace": "https://x.com/1", "estado": self.estado()})
        self.assertFalse(guardado["ok"])
        self.assertTrue(guardado["pago"])


class PruebaGift(unittest.TestCase):
    def test_gift_lleva_80_por_ciento(self):
        from calculadora.config import PROPORCION_COSTO, SERVICIOS_OPCIONALES

        self.assertEqual(PROPORCION_COSTO["GIFT"], 0.80)
        self.assertIn("GIFT", SERVICIOS_OPCIONALES)
        resultado = api.calcular_estado(
            {"personas": {"ADULTOS": "1"}, "servicios": [{"base": "GIFT", "montos": {"adultos": "40"}}], "redondear": False}
        )
        self.assertEqual(resultado["por_persona"]["ADULTOS"]["pvp"], "$ 50.00")  # 40 / 0.80


class PruebaExtraImp(unittest.TestCase):
    def test_extra_imp_no_lleva_porcentaje_agregado(self):
        from calculadora.config import NOMBRES_SERVICIO, PROPORCION_COSTO, SERVICIOS_OPCIONALES

        self.assertEqual(PROPORCION_COSTO["EXTRA IMP"], 1.0)
        self.assertIn("EXTRA IMP", SERVICIOS_OPCIONALES)
        self.assertEqual(NOMBRES_SERVICIO["EXTRA IMP"], "Extra IMP")
        resultado = api.calcular_estado(
            {"personas": {"ADULTOS": "2"}, "servicios": [{"base": "EXTRA IMP", "montos": {"adultos": "91"}}], "redondear": False}
        )
        self.assertEqual(resultado["totales"]["pvp"], "$ 91.00")
        self.assertEqual(resultado["por_persona"]["ADULTOS"]["pvp"], "$ 45.50")

    def test_se_encuentra_en_el_buscador_por_impuesto(self):
        from calculadora.config import REFERENCIAS_SERVICIO

        self.assertIn("impuesto", REFERENCIAS_SERVICIO["EXTRA IMP"])


class PruebaExtras(unittest.TestCase):
    """Boletos y Diseñador extra: otra fila con el mismo porcentaje, sin límite."""

    personas = {"ADULTOS": "2", "NIÑOS": "0", "INFANTES": "0"}

    def calcular(self, servicios):
        return api.calcular_estado({"personas": self.personas, "servicios": servicios, "redondear": False})

    def test_un_boleto_extra_cuesta_igual_que_uno_principal(self):
        principal = self.calcular([{"base": "BOLETOS NETOS", "montos": {"adultos": "800"}}])
        extra = self.calcular([{"base": "BOLETOS NETOS", "extra": True, "montos": {"adultos": "800"}}])
        self.assertEqual(principal["totales"], extra["totales"])
        self.assertEqual(principal["por_persona"]["ADULTOS"]["pvp"], "$ 500.00")  # 800 / 0.80 / 2

    def test_principal_mas_extras_suman_con_su_porcentaje(self):
        resultado = self.calcular(
            [
                {"base": "BOLETOS NETOS", "montos": {"adultos": "800"}},
                {"base": "BOLETOS NETOS", "extra": True, "montos": {"adultos": "400"}},
                {"base": "DISEÑADOR", "montos": {"adultos": "95"}},
                {"base": "DISEÑADOR", "extra": True, "montos": {"adultos": "190"}},
            ]
        )
        # boletos: (800 + 400) / 0.80 = 1500 · diseñador: (95 + 190) * 2 personas / 0.95 = 600
        self.assertEqual(resultado["totales"]["pvp"], "$ 2,100.00")

    def test_extras_ilimitados(self):
        servicios = [{"base": "BOLETOS NETOS", "montos": {"adultos": "80"}}] + [
            {"base": "BOLETOS NETOS", "extra": True, "montos": {"adultos": "80"}} for _ in range(30)
        ]
        resultado = self.calcular(servicios)
        self.assertTrue(resultado["ok"])
        self.assertEqual(resultado["totales"]["pvp"], "$ 3,100.00")  # 31 * 80 / 0.80

    def test_nombres_numerados_y_con_descripcion(self):
        servicios = [
            {"base": "BOLETOS NETOS"},
            {"base": "BOLETOS NETOS", "extra": True, "descripcion": "  Vuelo   interno "},
            {"base": "DISEÑADOR"},
            {"base": "BOLETOS NETOS", "extra": True},
            {"base": "DISEÑADOR", "extra": True},
        ]
        numeros = api.numerar_extras(servicios)
        self.assertEqual(numeros, [None, 1, None, 2, 1])
        self.assertEqual(api.nombre_servicio(servicios[0], numeros[0]), "Boletos")
        self.assertEqual(api.nombre_servicio(servicios[1], numeros[1]), "Boletos extra 1 · Vuelo interno")
        self.assertEqual(api.nombre_servicio(servicios[3], numeros[3]), "Boletos extra 2")
        self.assertEqual(api.nombre_servicio(servicios[4], numeros[4]), "Diseñador extra 1")

    def test_la_descripcion_se_recorta(self):
        servicio = {"base": "DISEÑADOR", "extra": True, "descripcion": "x" * 200}
        self.assertEqual(len(api.descripcion_extra(servicio)), api.MAXIMO_DESCRIPCION)

    def test_solo_boletos_y_disenador_admiten_extras(self):
        self.assertFalse(api.es_extra({"base": "SEGURO DE VIAJE", "extra": True}))
        self.assertTrue(api.es_extra({"base": "DISEÑADOR", "extra": True}))
        self.assertFalse(api.es_extra({"base": "DISEÑADOR"}))

    def test_el_monto_para_reservar_incluye_los_boletos_extra(self):
        servicios = [
            {"base": "BOLETOS NETOS", "montos": {"adultos": "800"}},
            {"base": "BOLETOS NETOS", "extra": True, "montos": {"adultos": "400"}},
        ]
        self.assertAlmostEqual(api.monto_para_reservar(servicios, ["ADULTOS"]), 1500.0)

    def test_monto_invalido_en_un_extra_dice_cual_es(self):
        resultado = self.calcular(
            [{"base": "BOLETOS NETOS"}, {"base": "BOLETOS NETOS", "extra": True, "montos": {"adultos": "abc"}}]
        )
        self.assertFalse(resultado["ok"])
        self.assertEqual(resultado["campo"]["fila"], 1)
        self.assertIn("Boletos", resultado["mensaje"])

    def test_el_resumen_de_la_cotizacion_lista_los_extras(self):
        estado = {
            "servicios": [
                {"base": "BOLETOS NETOS", "montos": {"adultos": "800"}},
                {"base": "BOLETOS NETOS", "extra": True, "montos": {"adultos": "400"}},
            ]
        }
        self.assertEqual(api.servicios_con_monto(estado), ["Boletos", "Boletos extra"])

    def test_los_extras_sobreviven_a_copiar_y_pegar(self):
        estado = {
            "personas": self.personas,
            "servicios": [{"base": "DISEÑADOR", "extra": True, "descripcion": "Hotel boda", "montos": {"adultos": "10"}}],
        }
        recuperado = api.texto_a_datos(api.datos_a_texto(estado))
        self.assertEqual(recuperado["servicios"], estado["servicios"])


class PruebaCopiarDatos(unittest.TestCase):
    estado = {
        "personas": {"ADULTOS": "2", "NIÑOS": "0", "INFANTES": "0"},
        "servicios": [{"base": "BOLETOS NETOS", "montos": {"adultos": "$ 1,575.20"}}],
        "redondear": True,
        "no_reembolsable": True,
        "intruso": "no debe pasar",
    }

    def test_ida_y_vuelta(self):
        texto = api.datos_a_texto(self.estado)
        self.assertTrue(texto.startswith(api.MARCA_DATOS))
        recuperado = api.texto_a_datos(texto)
        self.assertEqual(recuperado["servicios"], self.estado["servicios"])
        self.assertEqual(recuperado["personas"]["ADULTOS"], "2")
        self.assertNotIn("intruso", recuperado)

    def test_texto_que_no_es_de_la_calculadora(self):
        for texto in ("", "hola", '{"personas": {}}', api.MARCA_DATOS + "\n{roto"):
            with self.assertRaises(ValueError):
                api.texto_a_datos(texto)

    def test_copiar_y_pegar_con_el_portapapeles(self):
        guardado = {}
        with mock.patch.object(api, "copiar_texto_portapapeles", lambda t: guardado.update(texto=t)), mock.patch.object(
            api, "leer_texto_portapapeles", lambda: guardado.get("texto", "")
        ):
            self.assertEqual(api.Api().copiar_datos(self.estado), {"ok": True})
            pegado = api.Api().pegar_datos()
        self.assertTrue(pegado["ok"])
        self.assertEqual(pegado["estado"]["servicios"], self.estado["servicios"])

    def test_pegar_sin_datos_explica_que_hacer(self):
        with mock.patch.object(api, "leer_texto_portapapeles", lambda: "una receta"):
            respuesta = api.Api().pegar_datos()
        self.assertFalse(respuesta["ok"])
        self.assertIn("Copiar datos", respuesta["mensaje"])


class PruebaPortapapelesDeImagen(unittest.TestCase):
    """La captura queda en el portapapeles como imagen (mapa de bits), no como archivo."""

    def _portapapeles_falso(self):
        formatos = {}
        falso = mock.MagicMock()
        falso.CF_DIB = 8
        falso.CF_HDROP = 15
        falso.SetClipboardData.side_effect = lambda formato, datos: formatos.__setitem__(formato, datos)
        return falso, formatos

    def test_copia_un_mapa_de_bits_valido_y_nada_mas(self):
        from PIL import Image

        imagen = Image.new("RGB", (301, 199), (10, 90, 160))
        imagen.putpixel((0, 0), (255, 0, 0))
        imagen.putpixel((300, 198), (0, 255, 0))
        falso, formatos = self._portapapeles_falso()
        with mock.patch.dict(sys.modules, {"win32clipboard": falso}), mock.patch.object(api.plataforma, "ES_MAC", False):
            api.copiar_imagen_portapapeles(imagen)
        self.assertEqual(list(formatos), [falso.CF_DIB])
        self.assertNotIn(falso.CF_HDROP, formatos)
        falso.EmptyClipboard.assert_called_once()
        falso.CloseClipboard.assert_called_once()
        cabecera = b"BM" + (14 + len(formatos[falso.CF_DIB])).to_bytes(4, "little") + bytes(4) + (14 + 40).to_bytes(4, "little")
        copia = Image.open(io.BytesIO(cabecera + formatos[falso.CF_DIB])).convert("RGB")
        self.assertEqual(copia.size, (301, 199))
        self.assertEqual(copia.getpixel((0, 0)), (255, 0, 0))
        self.assertEqual(copia.getpixel((300, 198)), (0, 255, 0))
        self.assertEqual(copia.getpixel((150, 100)), (10, 90, 160))

    def test_cierra_el_portapapeles_aunque_falle(self):
        from PIL import Image

        falso, _ = self._portapapeles_falso()
        falso.SetClipboardData.side_effect = OSError("ocupado")
        with mock.patch.dict(sys.modules, {"win32clipboard": falso}), mock.patch.object(api.plataforma, "ES_MAC", False):
            with self.assertRaises(OSError):
                api.copiar_imagen_portapapeles(Image.new("RGB", (4, 4)))
        falso.CloseClipboard.assert_called_once()


if __name__ == "__main__":
    unittest.main()
