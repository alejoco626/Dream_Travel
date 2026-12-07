"""Aspecto de la barra de título de Windows."""

import os
import sys
import unittest
from unittest import mock

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from calculadora import barra_windows  # noqa: E402


class PruebaBarraWindows(unittest.TestCase):
    def test_colorref_usa_el_orden_de_windows(self):
        self.assertEqual(barra_windows.colorref("#003D6B"), 0x6B3D00)
        self.assertEqual(barra_windows.colorref("#FFFFFF"), 0xFFFFFF)
        self.assertEqual(barra_windows.colorref("ff0000"), 0x0000FF)

    def test_color_no_valido(self):
        with self.assertRaises(ValueError):
            barra_windows.colorref("azul")

    def test_el_azul_es_el_de_la_franja(self):
        raiz = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
        with open(os.path.join(raiz, "calculadora", "web", "estilos.css"), encoding="utf-8") as archivo:
            css = archivo.read()
        self.assertIn(f"--marca: {barra_windows.COLOR_BARRA.lower()};", css)

    def test_no_hace_nada_fuera_de_windows(self):
        with mock.patch.object(barra_windows.plataforma, "ES_WINDOWS", False):
            self.assertFalse(barra_windows.aplicar(mock.Mock()))

    def test_sin_ventana_no_falla(self):
        with mock.patch.object(barra_windows.plataforma, "ES_WINDOWS", True), mock.patch.object(
            barra_windows, "_identificador", return_value=None
        ):
            self.assertFalse(barra_windows.aplicar(mock.Mock()))


if __name__ == "__main__":
    unittest.main()
