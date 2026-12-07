"""Corre las pruebas del buscador de servicios (JavaScript) cuando hay Node disponible."""

import os
import shutil
import subprocess
import unittest

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


@unittest.skipUnless(shutil.which("node"), "Node no está instalado")
class PruebaBuscador(unittest.TestCase):
    def test_buscador(self):
        resultado = subprocess.run(
            ["node", os.path.join("tests", "busqueda.prueba.js")],
            cwd=RAIZ,
            capture_output=True,
            text=True,
            timeout=60,
        )
        self.assertEqual(resultado.returncode, 0, resultado.stdout + resultado.stderr)


if __name__ == "__main__":
    unittest.main()
