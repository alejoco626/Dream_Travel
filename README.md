# Calculadora de viajes D&T

Aplicación de escritorio (Windows y Mac) para armar presupuestos de viaje para adultos,
niños e infantes. Calcula el PVP por persona, el precio con descuento por pago
único en efectivo, el total en dólares y quetzales, la fecha de pago y el monto para reservar.

## Uso

1. Escribe cuántos adultos, niños e infantes viajan.
2. En **Servicios**, escribe el monto total de cada grupo (Diseñador va por persona).
   Con **＋ Agregar servicio** se suman cruceros, seguros, misceláneos, etc.
3. En **Condiciones de pago**, marca *No reembolsable* o escribe la fecha de viaje y
   la de cancelación del hotel (dd/mm/aaaa, o con el calendario 📅) para ver la fecha de pago y el **Monto para reservar** (el precio de los boletos de todo el grupo, ya dividido entre 0.80).
4. El panel derecho se actualiza mientras escribes: **Por persona**, **Resumen** y el
   **Ajuste de precio adulto**. *Redondear* lleva los precios al entero más próximo.
5. **Ver desglose** muestra el detalle por servicio y el botón de la cámara copia una captura
   de toda la calculadora al portapapeles. *PVP con descuento* muestra también el precio
   con descuento por pago en efectivo.

6. **Guardar** (`Ctrl + G`) pide el enlace de la negociación de Bitrix24 y un nombre de
   referencia opcional, y guarda el Total PVP con toda la configuración. **Historial**
   (`Ctrl + H`) muestra las negociaciones del mes por día: el enlace se abre con un clic,
   los montos se copian con un clic y ↺ vuelve a cargar la cotización.
7. **Funciones** (`F1`) explica cada función y los atajos.

Atajos: `Enter` siguiente campo · `Ctrl + Enter` calcular · `Ctrl + G` guardar ·
`Ctrl + H` historial · `Ctrl + Shift + S` captura · `Ctrl + L` limpiar · `F1` funciones · `Esc` cerrar.

### Carpeta de la calculadora

Todo queda en `Documentos\Calculadora D&T`:

- `Historial\historial.json` — negociaciones del periodo (del día 2 al día 1 del mes siguiente),
  con `historial.respaldo.json` como copia de la versión anterior. Se escribe a un temporal y
  se reemplaza de golpe, así un corte de luz no deja el archivo a medias.
- `Capturas\AAAA-MM Mes\` — capturas con fecha, referencia, personas y monto en el nombre.
- `Respaldos Excel\` — el día 2 se crea el Excel del mes anterior, se comprueba que esté
  completo y solo entonces se vacía el historial (también queda el JSON en
  `Historial\Meses anteriores`). Si el Excel falla, no se borra nada y se reintenta al abrir.

Si la calculadora no abre, el detalle del error queda en
`%LOCALAPPDATA%\DreamTravel\calculadora_error.log` (Windows) o en
`~/Library/Logs/DreamTravel/calculadora_error.log` (Mac).

## Instalar en Mac

Funciona en macOS 11 (Big Sur) o más nuevo, con procesador Apple (M1 en adelante) o Intel. En macOS 11 y 12 conviene instalar la última actualización de Safari (Actualización de software): la pantalla de la calculadora usa el motor de Safari y se ve mejor con el más reciente.
Abre la app **Terminal** (Launchpad › Otros › Terminal), pega esta línea y pulsa Enter:

```bash
curl -fsSL https://raw.githubusercontent.com/alejoco626/Dream_Travel/main/instalar_mac.sh | bash
```

Descarga la última versión, la instala en *Aplicaciones* y la abre. Con este comando macOS no
muestra avisos de seguridad. Para actualizar, la calculadora ofrece la actualización sola al
abrirla; el mismo comando también sirve para reinstalar.

Si prefieres descargar a mano `Calculadora_DT_Mac_AppleSilicon.zip` (o `_Intel.zip`) desde
*Releases*: descomprime, arrastra la app a *Aplicaciones* y ábrela. La primera vez macOS la
bloquea porque no está notarizada por Apple (eso requiere una cuenta de pago): ve a
*Ajustes del Sistema › Privacidad y seguridad*, baja hasta el aviso de la calculadora y pulsa
**Abrir de todos modos**. Solo se hace una vez.

Cada Mac usa el archivo de su procesador: en el menú  › *Acerca de este Mac* dice
"Chip Apple M…" (Apple Silicon) o "Procesador Intel".

En Mac los atajos usan ⌘ en lugar de Ctrl (el del historial es Ctrl+H, porque ⌘H lo usa macOS).

## Desarrollo

La ventana es una página web (HTML, CSS y JavaScript) que se muestra con
[pywebview](https://pywebview.flowrl.com/); todos los cálculos se hacen en Python.

```bash
pip install -r requirements.txt
python calculadora_dream_travel.py           # abrir la aplicación (Windows)
python herramientas/vista_previa.py          # ver la página en el navegador: http://127.0.0.1:8765
python -m unittest discover -s tests -t .    # pruebas (no requieren pantalla)
```

La vista previa sirve para cambiar el diseño sin compilar: edita los archivos de
`calculadora/web/` y recarga el navegador.

| Archivo | Contenido |
| --- | --- |
| `calculadora_dream_travel.py` | Punto de entrada |
| `calculadora/aplicacion.py` | Abre la ventana con pywebview |
| `calculadora/api.py` | Lo que la página le pide a Python: cálculos, formatos, captura, actualización |
| `calculadora/config.py` | Versión, porcentajes de costo, tipo de cambio, servicios y pesos de "Repartir monto" |
| `calculadora/calculo.py` | Fórmulas del presupuesto y redondeo |
| `calculadora/historial.py` | Historial de negociaciones, cambio de mes, Excel y carpeta en Documentos |
| `calculadora/fechas.py` | Fechas dd/mm/aaaa y cálculo de la fecha de pago |
| `calculadora/actualizador.py` | Actualización automática desde GitHub Releases |
| `calculadora/novedades.py` | Notas que se muestran después de cada actualización |
| `calculadora/web/index.html` | Estructura de la pantalla |
| `calculadora/web/estilos.css` | Colores, tipografía, espacios y animaciones |
| `calculadora/web/app.js` | Comportamiento de la pantalla (muestra lo que calcula Python) |
| `calculadora/web/vendor/` | html2canvas (captura) y la fuente Inter, con sus licencias |
| `herramientas/vista_previa.py` | Vista previa en el navegador, sin pywebview |
| `icono_calculadora.ico` | Ícono de la app (16 a 256 px) |
| `calculadora/plataforma.py` | Lo que cambia entre Windows y Mac: portapapeles, abrir carpetas y avisos |
| `instalador.iss` | Instalador de Inno Setup (Windows) |
| `instalar_mac.sh` | Instalador de un solo comando para Mac |
| `icono_calculadora.icns` | Ícono de la app de Mac |
| `version_info.template` | Datos del `.exe` (empresa, producto, versión) para Windows |
| `poner_version.py` | Escribe la versión del release en `config.py` y en los datos del `.exe` |
| `tests/` | Pruebas automáticas |

## Publicar una versión

Antes de publicar, agrega las notas de la versión en `calculadora/novedades.py`
(cambios y correcciones). Cada computadora las muestra una vez al terminar de actualizar.

Crea un release con una etiqueta nueva (por ejemplo `v1.0.9`). GitHub Actions
ejecuta las pruebas, compila el `.exe` con PyInstaller, comprueba que abre, arma el
instalador con Inno Setup y lo adjunta al release. En paralelo, dos trabajos de macOS
(Apple Silicon e Intel) compilan la app, la firman de forma local y adjuntan un `.zip`
cada uno. Los equipos con la calculadora instalada ofrecen la actualización al abrirla.

Si el trabajo de Mac falla, la versión de Windows se publica igual (son trabajos separados).

## Si Windows o el antivirus la marca como sospechosa

Los programas hechos con PyInstaller a veces son un falso positivo en Windows Defender y
SmartScreen, sobre todo cuando son nuevos y no tienen firma de pago. Lo que ya se hace para
reducirlo: carpeta en vez de un solo `.exe`, sin UPX, datos completos de empresa y versión en
el `.exe` y en el instalador. Si aun así aparece un aviso:

1. Entra a <https://www.microsoft.com/wdsi/filesubmission>, elige *Software developer*, sube el
   instalador (`Calculadora_Dream_Travel_Setup.exe`) e indica que es un falso positivo. Es gratis
   y Microsoft suele responder en pocos días.
2. En SmartScreen, *Más información › Ejecutar de todas formas*.
3. Firmar el instalador con un certificado quita el aviso de raíz. Gratis solo existe
   [SignPath Foundation](https://signpath.org/), que pide proyecto de código abierto con
   licencia aprobada por OSI; los demás certificados son de pago.
