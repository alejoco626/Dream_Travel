# Cómo se numeran las versiones

Formato: `vMAYOR.MENOR.PARCHE` (por ejemplo `v1.0.25`). Cada número se compara como número entero,
así que `1.0.100` es más nueva que `1.0.99`; no hay tope.

| Número | Sube cuando… | Ejemplo |
| --- | --- | --- |
| **PARCHE** (tercero) | Se junta un lote normal de correcciones, cambios y novedades pequeñas. | 1.0.24 → 1.0.25 |
| **MENOR** (segundo) | Llega una función grande o un rediseño importante. El parche vuelve a 0. | 1.0.37 → 1.1.0 |
| **MAYOR** (primero) | Un cambio que obliga a reaprender la herramienta o rompe compatibilidad. Menor y parche vuelven a 0. | 1.4.2 → 2.0.0 |

## Reglas de publicación

- Se van juntando los cambios en `calculadora/novedades.py` bajo la versión siguiente, sin publicar.
- Máximo **7 líneas por área** (Nuevo, Cambios, Correcciones) en cada versión; una prueba lo comprueba.
  Al llegar al tope en alguna área se publica.
- Solo se publica cuando se pide. Antes se prueba con una etiqueta `vX.Y.Z-prueba` (prerelease), que el
  autoactualizador ignora, y se borra al terminar.
- La etiqueta del release, el número de las novedades y el de la app deben ser el mismo.
