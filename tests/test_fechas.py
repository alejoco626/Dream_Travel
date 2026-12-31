import os
import sys
import unittest
from datetime import date

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from calculadora.fechas import (  # noqa: E402
    con_diagonales,
    fecha_de_pago,
    formato_fecha,
    leer_fecha,
    plazo_de_pago,
    restar_meses,
    revisar_crucero,
)


class PruebaFechas(unittest.TestCase):
    def test_diagonales_automaticas(self):
        self.assertEqual(con_diagonales("2"), "2")
        self.assertEqual(con_diagonales("251"), "25/1")
        self.assertEqual(con_diagonales("2512"), "25/12")
        self.assertEqual(con_diagonales("25122"), "25/12/2")
        self.assertEqual(con_diagonales("25122026"), "25/12/2026")
        self.assertEqual(con_diagonales("25/12/20269"), "25/12/2026")

    def test_leer_y_formatear(self):
        self.assertEqual(leer_fecha("25/12/2026"), date(2026, 12, 25))
        self.assertIsNone(leer_fecha("31/02/2026"))
        self.assertIsNone(leer_fecha("25/12/26"))
        self.assertIsNone(leer_fecha("25/12"))
        self.assertEqual(formato_fecha(date(2026, 3, 5)), "05/03/2026")

    def test_restar_meses(self):
        self.assertEqual(restar_meses(date(2026, 3, 31), 1), date(2026, 2, 28))
        self.assertEqual(restar_meses(date(2026, 1, 15), 1), date(2025, 12, 15))

    def test_viaje_mas_de_un_mes_despues(self):
        pago, holgada = fecha_de_pago(date(2026, 12, 20), date(2026, 10, 1))
        self.assertEqual((pago, holgada), (date(2026, 11, 20), True))

    def test_viaje_cercano_a_la_cancelacion(self):
        pago, holgada = fecha_de_pago(date(2026, 12, 20), date(2026, 12, 1))
        self.assertEqual((pago, holgada), (date(2026, 11, 16), False))

    def test_exactamente_un_mes_no_es_mayor(self):
        pago, holgada = fecha_de_pago(date(2026, 12, 20), date(2026, 11, 20))
        self.assertEqual((pago, holgada), (date(2026, 11, 5), False))



class PruebaRevisarFechas(unittest.TestCase):
    HOY = date(2026, 11, 23)

    def revisar(self, viaje, cancelacion):
        from calculadora.fechas import revisar_fechas
        return revisar_fechas(viaje, cancelacion, self.HOY)

    def test_errores(self):
        casos = {
            ("20/12", ""): ("viaje", "incompleta"),
            ("31/02/2027", ""): ("viaje", "no existe"),
            ("20/12/2035", ""): ("viaje", "año"),
            ("01/11/2026", ""): ("viaje", "ya pasó"),
            ("20/12/2026", "30/13/2026"): ("cancelacion", "no existe"),
            ("20/12/2026", "25/12/2026"): ("cancelacion", "después del viaje"),
            ("20/12/2026", "01/11/2026"): ("cancelacion", "ya no es reembolsable"),
        }
        for (viaje, cancelacion), (campo, texto) in casos.items():
            resultado = self.revisar(viaje, cancelacion)
            self.assertEqual((resultado["tono"], resultado["campo"]), ("error", campo), (viaje, cancelacion))
            self.assertIn(texto, resultado["texto"], (viaje, cancelacion))
        self.assertTrue(self.revisar("20/1", "")["incompleta"])

    def test_sin_errores(self):
        self.assertEqual(self.revisar("", "")["tono"], "neutro")
        self.assertEqual(self.revisar("20/12/2026", "")["tono"], "neutro")
        bien = self.revisar("20/03/2027", "10/01/2027")
        self.assertEqual((bien["texto"], bien["tono"]), ("Fecha límite de pago: 20/02/2027", "exito"))
        # el pago (15 días antes de la cancelación) ya pasó: se avisa que hay que pagar hoy
        tarde = self.revisar("10/12/2026", "30/11/2026")
        self.assertEqual(tarde["tono"], "peligro")
        self.assertIn("hay que pagar hoy", tarde["plazo"])


class PruebaPlazoDePago(unittest.TestCase):
    hoy = date(2026, 9, 1)

    def plazo(self, pago):
        return plazo_de_pago(pago, self.hoy)

    def test_un_mes_o_mas_es_verde(self):
        self.assertEqual(self.plazo(date(2026, 10, 1)), ("exito", "Tienes 1 mes para pagar"))
        self.assertEqual(self.plazo(date(2026, 11, 1)), ("exito", "Tienes 2 meses para pagar"))
        self.assertEqual(self.plazo(date(2026, 10, 13)), ("exito", "Tienes 1 mes y 12 días para pagar"))

    def test_de_15_dias_a_menos_de_un_mes_es_amarillo(self):
        self.assertEqual(self.plazo(date(2026, 9, 16)), ("alerta", "Tienes 15 días para pagar"))
        self.assertEqual(self.plazo(date(2026, 9, 30)), ("alerta", "Tienes 29 días para pagar"))

    def test_menos_de_15_dias_o_vencido_es_rojo(self):
        self.assertEqual(self.plazo(date(2026, 9, 15)), ("peligro", "Tienes 14 días para pagar"))
        self.assertEqual(self.plazo(date(2026, 9, 2)), ("peligro", "Tienes 1 día para pagar"))
        self.assertEqual(self.plazo(date(2026, 9, 1))[0], "peligro")
        self.assertEqual(self.plazo(date(2026, 8, 20))[0], "peligro")



class PruebaCrucero(unittest.TestCase):
    hoy = date(2026, 12, 22)

    def test_con_plan_el_resto_se_paga_sesenta_dias_antes_de_la_cancelacion(self):
        r = revisar_crucero("01/06/2027", "15/07/2027", self.hoy)
        self.assertEqual(r["texto"], "Fecha límite de pago del crucero: 02/04/2027")
        self.assertEqual(r["tono"], "exito")

    def test_con_menos_de_cuatro_meses_para_la_cancelacion_se_paga_completo(self):
        r = revisar_crucero("05/01/2027", "10/07/2027", self.hoy)
        self.assertEqual(r["texto"], "Crucero: se paga completo al reservar")
        self.assertEqual(r["plazo"], "Faltan 14 días para la cancelación (menos de 4 meses)")
        r = revisar_crucero("01/03/2027", "10/07/2027", self.hoy)
        self.assertEqual(r["plazo"], "Faltan 2 meses y 7 días para la cancelación (menos de 4 meses)")
        self.assertEqual(revisar_crucero("22/12/2026", "22/12/2026", self.hoy)["plazo"], "La cancelación del crucero es hoy")

    def test_justo_cuatro_meses_cuenta_como_plan(self):
        self.assertIn("Fecha límite", revisar_crucero("22/04/2027", "22/07/2027", self.hoy)["texto"])
        self.assertIn("completo", revisar_crucero("21/04/2027", "22/07/2027", self.hoy)["texto"])

    def test_el_viaje_ya_no_decide_el_plan(self):
        self.assertIn("Fecha límite", revisar_crucero("01/06/2027", "02/06/2027", self.hoy)["texto"])
        self.assertIn("Fecha límite", revisar_crucero("01/06/2027", "", self.hoy)["texto"])

    def test_errores_de_la_fecha_del_crucero(self):
        self.assertTrue(revisar_crucero("20/12/2026", "15/07/2027", self.hoy)["texto"].endswith("ya no es reembolsable."))
        self.assertIn("después del viaje", revisar_crucero("01/08/2027", "15/07/2027", self.hoy)["texto"])
        r = revisar_crucero("01/06", "15/07/2027", self.hoy)
        self.assertEqual((r["tono"], r["campo"], r["incompleta"]), ("error", "cancelacion_crucero", True))
        self.assertEqual(revisar_crucero("", "15/07/2027", self.hoy)["tono"], "neutro")

    def test_si_faltan_menos_de_sesenta_dias_la_fecha_limite_ya_paso_pero_hay_plan_solo_con_cuatro_meses(self):
        # con plan siempre faltan 4 meses o más, así que el límite (60 días antes) queda al menos 2 meses adelante
        r = revisar_crucero("22/04/2027", "15/07/2027", self.hoy)
        self.assertEqual(r["texto"], "Fecha límite de pago del crucero: 21/02/2027")
        self.assertEqual(r["tono"], "exito")


if __name__ == "__main__":
    unittest.main()
