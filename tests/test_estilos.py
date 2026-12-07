"""La captura de pantalla (html2canvas) no entiende los colores modernos de CSS."""

import os
import re
import unittest

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


class PruebaEstilosParaCaptura(unittest.TestCase):
    def test_sin_funciones_de_color_que_rompen_la_captura(self):
        with open(os.path.join(RAIZ, "calculadora", "web", "estilos.css"), encoding="utf-8") as archivo:
            css = re.sub(r"/\*.*?\*/", "", archivo.read(), flags=re.DOTALL)  # sin comentarios
        prohibidas = re.findall(r"\b(color-mix|oklch|oklab|lab|lch|color)\(", css)
        self.assertEqual(prohibidas, [], "Usa colores fijos (#hex o rgba): la captura falla con estas funciones")


if __name__ == "__main__":
    unittest.main()
