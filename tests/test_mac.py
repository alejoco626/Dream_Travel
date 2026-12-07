"""Pruebas de la parte de Mac: portapapeles, actualización, instalador y datos del .exe de Windows."""

import os
import shutil
import stat
import subprocess
import sys
import tempfile
import unittest
from unittest import mock

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, RAIZ)

import poner_version  # noqa: E402
from calculadora import actualizador, plataforma  # noqa: E402
from calculadora.config import NOMBRE_INSTALADOR, NOMBRE_PAQUETE_MAC, PREFIJO_DESCARGA  # noqa: E402


class PruebaPortapapelesMac(unittest.TestCase):
    def test_copiar_texto_usa_pbcopy_en_utf8(self):
        with mock.patch.object(subprocess, "run") as correr:
            plataforma.copiar_texto_mac("Niños con tilde ñ")
        orden = correr.call_args.args[0]
        self.assertEqual(orden, ["/usr/bin/pbcopy"])
        self.assertEqual(correr.call_args.kwargs["input"], "Niños con tilde ñ".encode("utf-8"))
        self.assertEqual(correr.call_args.kwargs["env"]["LC_ALL"], "en_US.UTF-8")

    def test_leer_texto_decodifica_utf8(self):
        resultado = subprocess.CompletedProcess([], 0, stdout="Cotización ñ".encode("utf-8"))
        with mock.patch.object(subprocess, "run", return_value=resultado):
            self.assertEqual(plataforma.leer_texto_mac(), "Cotización ñ")

    def test_abrir_y_mostrar_en_carpeta(self):
        with mock.patch.object(subprocess, "Popen") as abrir:
            plataforma.abrir_mac("/tmp/carpeta")
            plataforma.mostrar_en_carpeta_mac("/tmp/carpeta/captura.png")
        self.assertEqual(abrir.call_args_list[0].args[0], ["/usr/bin/open", "/tmp/carpeta"])
        self.assertEqual(abrir.call_args_list[1].args[0], ["/usr/bin/open", "-R", "/tmp/carpeta/captura.png"])

    def test_copiar_imagen_manda_la_ruta_como_argumento(self):
        from PIL import Image

        with mock.patch.object(subprocess, "run") as correr:
            plataforma.copiar_imagen_mac(Image.new("RGB", (4, 4)))
        orden = correr.call_args.args[0]
        self.assertEqual(orden[0], "/usr/bin/osascript")
        self.assertTrue(orden[-1].endswith("captura.png"))  # la ruta va aparte, no dentro del guion

    def test_carpeta_de_errores_en_mac(self):
        with mock.patch.object(plataforma, "ES_MAC", True):
            self.assertTrue(plataforma.carpeta_registro().endswith(os.path.join("Library", "Logs", "DreamTravel")))


class PruebaActualizacionMac(unittest.TestCase):
    def release(self, nombre):
        return {
            "tag_name": "v1.0.30",
            "assets": [
                {
                    "name": nombre,
                    "browser_download_url": f"{PREFIJO_DESCARGA}v1.0.30/{nombre}",
                    "digest": "sha256:" + "a" * 64,
                }
            ],
        }

    def test_cada_equipo_busca_su_archivo(self):
        for arquitectura, nombre in NOMBRE_PAQUETE_MAC.items():
            with mock.patch.object(sys, "platform", "darwin"), mock.patch("platform.machine", return_value=arquitectura):
                self.assertEqual(actualizador.nombre_del_paquete(), nombre)
        with mock.patch.object(sys, "platform", "win32"):
            self.assertEqual(actualizador.nombre_del_paquete(), NOMBRE_INSTALADOR)

    def test_interpreta_el_paquete_de_mac_y_rechaza_el_ajeno(self):
        nombre = NOMBRE_PAQUETE_MAC["arm64"]
        info = actualizador.interpretar_release(self.release(nombre), nombre)
        self.assertEqual((info["version"], info["nombre"]), ("1.0.30", nombre))
        self.assertIsNone(actualizador.interpretar_release(self.release(NOMBRE_PAQUETE_MAC["x86_64"]), nombre))
        self.assertIsNone(actualizador.interpretar_release(self.release(nombre)))  # sin nombre: busca el de Windows

    @unittest.skipIf(sys.platform == "win32", "usa bash y rutas de Mac: se prueba en Mac y Linux")
    def test_encuentra_la_app_en_la_ruta_del_ejecutable(self):
        ruta = "/Applications/Calculadora DT.app/Contents/MacOS/Calculadora DT"
        with mock.patch.object(sys, "executable", ruta):
            self.assertEqual(actualizador.ruta_app_actual(), "/Applications/Calculadora DT.app")
        with mock.patch.object(sys, "executable", "/usr/bin/python3"):
            self.assertIsNone(actualizador.ruta_app_actual())

    def test_un_zip_modificado_no_se_instala(self):
        with tempfile.TemporaryDirectory() as carpeta:
            ruta = os.path.join(carpeta, "app.zip")
            with open(ruta, "wb") as archivo:
                archivo.write(b"otra cosa")
            with mock.patch.object(actualizador, "limpiar_descargas"):
                with self.assertRaises(ValueError):
                    actualizador.lanzar_actualizacion_mac(ruta, "0" * 64)

    @unittest.skipUnless(shutil.which("bash"), "necesita bash")
    @unittest.skipIf(sys.platform == "win32", "usa bash y rutas de Mac: se prueba en Mac y Linux")
    def test_el_script_cambia_la_app_y_la_vuelve_a_abrir(self):
        with tempfile.TemporaryDirectory() as raiz:
            vieja = os.path.join(raiz, "Aplicaciones", "Calculadora DT.app")
            nueva = os.path.join(raiz, "descarga", "Calculadora DT.app")
            for carpeta, contenido in ((vieja, "v1"), (nueva, "v2")):
                os.makedirs(carpeta)
                with open(os.path.join(carpeta, "version.txt"), "w") as archivo:
                    archivo.write(contenido)
            # Comandos falsos de macOS: "open" anota lo que se le pidio y "xattr" no hace nada.
            falsos = os.path.join(raiz, "bin")
            os.makedirs(falsos)
            registro = os.path.join(raiz, "open.txt")
            for nombre, cuerpo in (("open", f'echo "$@" > "{registro}"'), ("xattr", "true")):
                ruta = os.path.join(falsos, nombre)
                with open(ruta, "w") as archivo:
                    archivo.write("#!/bin/bash\n" + cuerpo + "\n")
                os.chmod(ruta, os.stat(ruta).st_mode | stat.S_IEXEC)
            guion = os.path.join(raiz, "actualizar.sh")
            with open(guion, "w") as archivo:
                archivo.write(actualizador.SCRIPT_ACTUALIZAR_MAC)
            terminado = subprocess.Popen(["true"])
            terminado.wait()  # un PID que ya no existe: el script no tiene que esperar
            entorno = dict(os.environ, PATH=falsos + os.pathsep + os.environ["PATH"])
            subprocess.run(["bash", guion, str(terminado.pid), nueva, vieja], check=True, env=entorno, timeout=30)
            with open(os.path.join(vieja, "version.txt")) as archivo:
                self.assertEqual(archivo.read(), "v2")
            self.assertFalse(os.path.exists(vieja + ".anterior"))
            with open(registro) as archivo:
                self.assertEqual(archivo.read().strip(), f"{vieja} --args --actualizado")


class PruebaInstaladorMac(unittest.TestCase):
    @unittest.skipUnless(shutil.which("bash"), "necesita bash")
    @unittest.skipIf(sys.platform == "win32", "usa bash y rutas de Mac: se prueba en Mac y Linux")
    def test_el_script_de_instalacion_tiene_sintaxis_valida(self):
        subprocess.run(["bash", "-n", os.path.join(RAIZ, "instalar_mac.sh")], check=True)

    def test_los_nombres_de_archivo_coinciden_con_el_flujo_de_github(self):
        with open(os.path.join(RAIZ, "instalar_mac.sh"), encoding="utf-8") as archivo:
            guion = archivo.read()
        with open(os.path.join(RAIZ, ".github", "workflows", "publicar.yml"), encoding="utf-8") as archivo:
            flujo = archivo.read()
        for nombre in NOMBRE_PAQUETE_MAC.values():
            self.assertIn(nombre, guion)
            sufijo = nombre.split("Mac_")[1].replace(".zip", "")
            self.assertIn(f"sufijo: {sufijo}", flujo)
        self.assertIn("Calculadora_DT_Mac_${{ matrix.sufijo }}.zip", flujo)
        self.assertIn('NOMBRE_APP="Calculadora DT.app"', guion)
        self.assertIn('--name "Calculadora DT"', flujo)

    def test_el_icono_de_mac_existe(self):
        self.assertTrue(os.path.getsize(os.path.join(RAIZ, "icono_calculadora.icns")) > 10_000)


class PruebaDatosDelExe(unittest.TestCase):
    def test_version_info_se_rellena(self):
        with open(os.path.join(RAIZ, "version_info.template"), encoding="utf-8") as archivo:
            plantilla = archivo.read()
        texto = poner_version.texto_version_info("1.0.21", plantilla)
        self.assertIn("filevers=(1, 0, 21, 0)", texto)
        self.assertIn("StringStruct('ProductVersion', '1.0.21')", texto)
        self.assertNotIn("{V", texto)
        self.assertIn("Calculadora_Dream_Travel.exe", texto)

    def test_normalizar_version(self):
        self.assertEqual(poner_version.normalizar("v1.0.21"), "1.0.21")
        self.assertEqual(poner_version.normalizar("v1.0.21-prueba"), "1.0.21")
        with self.assertRaises(ValueError):
            poner_version.normalizar("beta")


if __name__ == "__main__":
    unittest.main()
