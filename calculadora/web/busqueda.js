/* Búsqueda de servicios: por nombre, por palabras de referencia y por parecido
   (tolera errores de escritura: "crusero" encuentra "Cruceros").

   buscar(consulta, elementos) recibe [{ id, nombre, referencias: [..] }] y devuelve
   { vacia, coincidencias, relacionados, similares } con los mismos elementos:
     - coincidencias: la consulta aparece en el nombre ("operador" -> Operador directo)
     - relacionados:  aparece en una palabra de referencia ("barco" -> Cruceros)
     - similares:     se parece pero no es igual (errores de escritura) */
(function (raiz, fabrica) {
  const modulo = fabrica();
  if (typeof module === "object" && module.exports) module.exports = modulo;
  else raiz.Busqueda = modulo;
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  const NOMBRE = 0;
  const REFERENCIA = 1;
  const PARECIDO = 2;
  const NINGUNO = 3;

  /** Minúsculas y sin tildes, con el mismo largo que el original (ñ -> n). */
  function plano(texto) {
    let salida = "";
    for (const letra of String(texto)) {
      const base = letra.normalize("NFD")[0] || letra;
      salida += base.toLowerCase();
    }
    return salida;
  }

  function palabras(texto) {
    return plano(texto)
      .split(/[^a-z0-9]+/)
      .filter(Boolean);
  }

  /** Distancia de edición (insertar, borrar, cambiar o intercambiar dos letras). Corta al pasar el límite. */
  function distancia(a, b, limite) {
    if (Math.abs(a.length - b.length) > limite) return limite + 1;
    let antes = null;
    let previa = Array.from({ length: b.length + 1 }, (_, j) => j);
    for (let i = 1; i <= a.length; i++) {
      const actual = [i];
      let minimo = i;
      for (let j = 1; j <= b.length; j++) {
        const costo = a[i - 1] === b[j - 1] ? 0 : 1;
        let valor = Math.min(previa[j] + 1, actual[j - 1] + 1, previa[j - 1] + costo);
        if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
          valor = Math.min(valor, antes[j - 2] + 1);
        }
        actual[j] = valor;
        if (valor < minimo) minimo = valor;
      }
      if (minimo > limite) return limite + 1;
      antes = previa;
      previa = actual;
    }
    return previa[b.length];
  }

  /** Cuántos errores se perdonan según el largo de lo escrito. */
  function tolerancia(largo) {
    return largo <= 3 ? 0 : largo <= 6 ? 1 : 2;
  }

  function parecido(token, palabra, maximo) {
    if (distancia(token, palabra, maximo) <= maximo) return true;
    // Mientras se escribe todavía falta el final de la palabra: se compara con su inicio.
    return palabra.length > token.length && distancia(token, palabra.slice(0, token.length), maximo) <= maximo;
  }

  function preparar(elemento, posicion) {
    const nombre = plano(elemento.nombre);
    return {
      elemento,
      posicion,
      nombre,
      palabrasNombre: palabras(elemento.nombre),
      referencias: (elemento.referencias || []).flatMap(palabras),
    };
  }

  function nivelDeToken(token, item) {
    if (item.nombre.includes(token)) return NOMBRE;
    // "cruceros" también encuentra "Crucero": la palabra del nombre está dentro de lo escrito.
    if (item.palabrasNombre.some((palabra) => palabra.length >= 4 && token.startsWith(palabra))) return NOMBRE;
    if (item.referencias.some((ref) => ref.includes(token) || (ref.length >= 4 && token.startsWith(ref)))) {
      return REFERENCIA;
    }
    const maximo = tolerancia(token.length);
    if (maximo > 0) {
      const candidatas = item.palabrasNombre.concat(item.referencias);
      if (candidatas.some((palabra) => parecido(token, palabra, maximo))) return PARECIDO;
    }
    return NINGUNO;
  }

  function buscar(consulta, elementos) {
    const tokens = palabras(consulta);
    if (!tokens.length) {
      return { vacia: true, coincidencias: elementos.slice(), relacionados: [], similares: [] };
    }
    const grupos = [[], [], []];
    elementos.forEach((elemento, posicion) => {
      const item = preparar(elemento, posicion);
      const peor = Math.max(...tokens.map((token) => nivelDeToken(token, item)));
      if (peor === NINGUNO) return;
      const donde = item.nombre.indexOf(tokens[0]);
      grupos[peor].push({ elemento, orden: [donde === -1 ? 999 : donde, posicion] });
    });
    const ordenar = (lista) =>
      lista
        .sort((a, b) => a.orden[0] - b.orden[0] || a.orden[1] - b.orden[1])
        .map((par) => par.elemento);
    return {
      vacia: false,
      coincidencias: ordenar(grupos[NOMBRE]),
      relacionados: ordenar(grupos[REFERENCIA]),
      similares: ordenar(grupos[PARECIDO]),
    };
  }

  /** Parte el nombre en trozos [texto, resaltado] para marcar lo que se escribió. */
  function marcar(nombre, consulta) {
    const letras = Array.from(String(nombre));
    const claro = Array.from(plano(nombre));
    const tokens = palabras(consulta);
    if (!tokens.length || claro.length !== letras.length) return [[String(nombre), false]];
    const texto = claro.join("");
    const resaltado = new Array(letras.length).fill(false);
    tokens.forEach((token) => {
      let desde = 0;
      let indice;
      while ((indice = texto.indexOf(token, desde)) !== -1) {
        for (let i = indice; i < indice + token.length; i++) resaltado[i] = true;
        desde = indice + token.length;
      }
    });
    const trozos = [];
    letras.forEach((letra, i) => {
      const ultimo = trozos[trozos.length - 1];
      if (ultimo && ultimo[1] === resaltado[i]) ultimo[0] += letra;
      else trozos.push([letra, resaltado[i]]);
    });
    return trozos;
  }

  return { buscar, marcar, plano, palabras, distancia };
});
