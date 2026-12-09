import os
import sys
import tempfile
import unittest
from unittest import mock

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from calculadora import preferencias  # noqa: E402


class PruebaTema(unittest.TestCase):
    def setUp(self):
        carpeta = tempfile.TemporaryDirectory()
        self.addCleanup(carpeta.cleanup)
        parche = mock.patch.object(preferencias, "ARCHIVO_TEMA", os.path.join(carpeta.name, "DreamTravel", "tema.txt"))
        parche.start()
        self.addCleanup(parche.stop)

    def test_sin_eleccion(self):
        self.assertIsNone(preferencias.leer_tema())

    def test_guardar_y_leer(self):
        self.assertTrue(preferencias.guardar_tema("oscuro"))
        self.assertEqual(preferencias.leer_tema(), "oscuro")
        preferencias.guardar_tema("claro")
        self.assertEqual(preferencias.leer_tema(), "claro")

    def test_rechaza_valores_raros(self):
        self.assertFalse(preferencias.guardar_tema("rojo"))
        self.assertIsNone(preferencias.leer_tema())


if __name__ == "__main__":
    unittest.main()
