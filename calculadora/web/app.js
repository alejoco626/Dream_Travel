/* Calculadora de viajes D&T — comportamiento de la pantalla.
   Los cálculos y formatos vienen de Python (window.pywebview.api); aquí solo se
   arma la interfaz, se leen los campos y se muestran los resultados. */
"use strict";

(() => {
  // En Mac el atajo principal es ⌘ (Comando) y no Ctrl; los textos de ayuda se adaptan solos.
  // Sirven ⌘ y también Ctrl (⌘H lo usa el sistema para ocultar la app: ahí el historial es Ctrl+H).
  const ES_MAC = /Mac|iPhone|iPad/i.test(navigator.platform || navigator.userAgent || "");
  const teclaCtrl = (evento) => (ES_MAC ? evento.metaKey || evento.ctrlKey : evento.ctrlKey);
  const aPlataforma = (texto) =>
    ES_MAC
      ? texto.replace(/Ctrl(\s*\+\s*)H\b/g, "⌃$1H").replace(/Ctrl/g, "⌘").replace(/Shift/g, "⇧")
      : texto;

  const CLAVES = ["adultos", "adultos_ninos", "adultos_ninos_infantes"];
  const CLAVES_TODAS = CLAVES.concat("total");
  const DISENADOR = "DISEÑADOR";
  const CRUCEROS = "CRUCEROS";
  const NOMBRE_EXTRA = { "BOLETOS NETOS": "Boleto extra", [DISENADOR]: "Diseñador extra", [CRUCEROS]: "Crucero extra" };
  const TIPO_DE_CLAVE = { adultos_ninos: "NIÑOS", adultos_ninos_infantes: "INFANTES" };
  const CLASE_COLUMNA = { adultos: "col-adultos", adultos_ninos: "col-ninos", adultos_ninos_infantes: "col-infantes" };
  const NOMBRE_SINGULAR = { ADULTOS: "Adulto", "NIÑOS": "Niño", INFANTES: "Infante" };
  const NOTA_NORMAL = "Monto total de cada grupo · Por persona: Diseñador, entradas y seguro de entradas";
  const RETARDO_CALCULO_MS = 120;
  const RETARDO_BUSQUEDA_MS = 220; // espera a que termines de escribir antes de buscar
  const RETARDO_HUNDIR_MS = 230; // lo que dura la animación al elegir una opción
  const TEXTO_ELEGIR_MISCELANEO = "Elige un misceláneo";
  const RETARDO_AYUDA_MS = 450;
  const RETARDO_NOVEDADES_MS = 500;
  const RETARDO_ACTUALIZACION_MS = 2500;
  const SONDEO_DESCARGA_MS = 150;
  const MESES = [
    "enero", "febrero", "marzo", "abril", "mayo", "junio",
    "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre",
  ];
  const DIAS = ["lu", "ma", "mi", "ju", "vi", "sá", "do"];

  const $ = (selector, raiz = document) => raiz.querySelector(selector);
  const $$ = (selector, raiz = document) => Array.from(raiz.querySelectorAll(selector));

  let api = null;
  let config = null;
  let iniciado = false;
  let filas = [];
  let siguienteId = 1;
  let secuencia = 0;
  let temporizador = null;
  let primeraVez = true;
  let flotante = null;
  let historialTitulo = "";
  let negociacionActual = null; // la cotización guardada o reabierta: {id, enlace, negociacion, referencia}

  // ------------------------------------------------------------ utilidades
  function icono(id, clase = "icono") {
    return `<svg class="${clase}"><use href="#${id}"/></svg>`;
  }

  function crear(html) {
    const plantilla = document.createElement("template");
    plantilla.innerHTML = html.trim();
    return plantilla.content.firstElementChild;
  }

  function texto(elemento, valor) {
    elemento.textContent = valor;
    return elemento;
  }

  /** Cambia el texto y, si cambió, da un destello corto para notar la actualización. */
  function poner(elemento, valor) {
    if (!elemento || elemento.textContent === valor) return;
    elemento.textContent = valor;
    if (primeraVez) return;
    elemento.classList.remove("cambio");
    void elemento.offsetWidth;
    elemento.classList.add("cambio");
  }

  const RETARDO_INDICADOR_MS = 150; // un trabajo más corto no muestra el indicador, para que no parpadee

  /** Bloquea el botón mientras dura la tarea y, si tarda, le pone un indicador de carga. */
  async function conCarga(boton, tarea) {
    if (!boton || boton.dataset.ocupado) return undefined;
    boton.dataset.ocupado = "1";
    boton.setAttribute("aria-busy", "true");
    const espera = setTimeout(() => boton.classList.add("cargando-boton"), RETARDO_INDICADOR_MS);
    try {
      return await tarea();
    } finally {
      clearTimeout(espera);
      delete boton.dataset.ocupado;
      boton.removeAttribute("aria-busy");
      boton.classList.remove("cargando-boton");
    }
  }

  function reportar(detalle) {
    try {
      if (api) api.registrar_error_pagina(String(detalle));
    } catch (_) {
      /* sin conexión con Python: no hay dónde registrarlo */
    }
  }

  window.addEventListener("error", (evento) => {
    reportar(evento.error && evento.error.stack ? evento.error.stack : evento.message);
  });
  window.addEventListener("unhandledrejection", (evento) => {
    const razon = evento.reason;
    reportar(razon && razon.stack ? razon.stack : razon);
  });

  // ---------------------------------------------------------------- inicio
  async function iniciar() {
    if (iniciado || !(window.pywebview && window.pywebview.api && window.pywebview.api.inicio)) return;
    iniciado = true;
    api = window.pywebview.api;
    config = await api.inicio();

    if (ES_MAC) {
      $$("[data-ayuda]").forEach((elemento) => (elemento.dataset.ayuda = aPlataforma(elemento.dataset.ayuda)));
    }
    texto($("#titulo"), config.titulo);
    if (config.tema) aplicarTema(config.tema, false);
    texto($("#version"), config.version);
    construirPersonas();
    construirPorPersona();
    config.fijos.forEach((base) => agregarFila(base, { enfocar: false, animar: false, calcular: false }));
    conectarEventos();
    $("#repartir").checked = Boolean(config.repartir_por_defecto);
    aplicarReparto(false);
    actualizarColumnas();
    actualizarReloj();
    if (config.historial) {
      historialTitulo = config.historial.titulo;
      ponerInsignia(config.historial.cantidad);
    }

    await calcular(false);
    try {
      await document.fonts.ready;
    } catch (_) {
      /* si la fuente no carga se usa la del sistema */
    }
    $("#app").classList.remove("cargando");
    primeraVez = false;
    const adultos = $('#personas input[data-tipo="ADULTOS"]');
    adultos.focus();
    adultos.select();
    api.listo();

    if (config.novedades) setTimeout(() => mostrarNovedades(config.novedades), RETARDO_NOVEDADES_MS);
    if (config.historial && config.historial.aviso) setTimeout(() => avisar(config.historial.aviso, "error", 6000), 900);
    setTimeout(revisarActualizacion, RETARDO_ACTUALIZACION_MS);
  }

  window.addEventListener("pywebviewready", iniciar);
  if (document.readyState !== "loading") setTimeout(iniciar, 0);
  else document.addEventListener("DOMContentLoaded", iniciar);

  // ----------------------------------------------------------------- reloj
  function actualizarReloj() {
    const ahora = new Date();
    const dos = (n) => String(n).padStart(2, "0");
    const horas12 = ahora.getHours() % 12 || 12;
    const sufijo = ahora.getHours() < 12 ? "AM" : "PM";
    texto($("#fecha"), `Fecha: ${dos(ahora.getDate())}/${dos(ahora.getMonth() + 1)}/${ahora.getFullYear()}`);
    texto($("#hora"), `Hora: ${dos(horas12)}:${dos(ahora.getMinutes())} ${sufijo}`);
    const hastaElMinuto = 60000 - (ahora.getSeconds() * 1000 + ahora.getMilliseconds());
    setTimeout(actualizarReloj, hastaElMinuto + 50);
  }

  // -------------------------------------------------------------- personas
  function construirPersonas() {
    const contenedor = $("#personas");
    config.tipos.forEach((tipo) => {
      const inicial = tipo.clave === "ADULTOS" ? "1" : "0";
      const bloque = crear(`
        <div class="persona">
          <div><div class="nombre"></div><div class="edad"></div></div>
          <div class="contador">
            <button type="button" tabindex="-1" data-paso="-1" aria-label="Quitar uno">${icono("i-menos")}</button>
            <input class="cantidad-persona" inputmode="numeric" maxlength="2" autocomplete="off" value="${inicial}" data-tipo="${tipo.clave}" />
            <button type="button" tabindex="-1" data-paso="1" aria-label="Agregar uno">${icono("i-mas")}</button>
          </div>
        </div>`);
      texto($(".nombre", bloque), tipo.nombre);
      texto($(".edad", bloque), tipo.edad);
      const entrada = $("input", bloque);
      entrada.setAttribute("aria-label", `${tipo.nombre}, ${tipo.edad}`);
      entrada.addEventListener("input", () => {
        const limpio = entrada.value.replace(/\D/g, "").slice(0, 2);
        if (limpio !== entrada.value) entrada.value = limpio;
        alCambiarPersonas();
      });
      entrada.addEventListener("focus", () => entrada.select());
      entrada.addEventListener("blur", () => {
        if (entrada.value === "") {
          entrada.value = "0";
          alCambiarPersonas();
        }
      });
      entrada.addEventListener("keydown", (evento) => {
        if (evento.key === "ArrowUp" || evento.key === "ArrowDown") {
          evento.preventDefault();
          cambiarCantidad(entrada, evento.key === "ArrowUp" ? 1 : -1);
        } else if (evento.key === "Enter" && !teclaCtrl(evento)) {
          evento.preventDefault();
          siguienteCampo(entrada);
        }
      });
      $$("button", bloque).forEach((boton) =>
        boton.addEventListener("click", () => {
          cambiarCantidad(entrada, Number(boton.dataset.paso));
          entrada.focus();
        })
      );
      contenedor.append(bloque);
    });
  }

  function cambiarCantidad(entrada, paso) {
    const valor = Math.min(99, Math.max(0, (parseInt(entrada.value, 10) || 0) + paso));
    entrada.value = String(valor);
    entrada.select();
    alCambiarPersonas();
  }

  function cantidad(tipo) {
    const entrada = $(`#personas input[data-tipo="${tipo}"]`);
    return entrada ? parseInt(entrada.value, 10) || 0 : 0;
  }

  function activo(tipo) {
    return tipo === "ADULTOS" || cantidad(tipo) > 0;
  }

  function alCambiarPersonas() {
    actualizarColumnas();
    programarCalculo();
  }

  // ------------------------------------------------------------- servicios
  function esMiscelaneos(fila) {
    return fila.base === config.miscelaneos;
  }

  function nombreTipo(tipo) {
    const encontrado = config.tipos.find((t) => t.clave === tipo);
    return encontrado ? encontrado.nombre : tipo;
  }

  function descripcionGrupo(clave) {
    if (clave === "adultos") return "Monto de los adultos";
    if (clave === "adultos_ninos") return "Monto de adultos + niños";
    return activo("NIÑOS") ? "Monto de adultos + niños + infantes" : "Monto de adultos + infantes";
  }

  // ------------------------------------------------- desglose del diseñador
  function leerNumero(valor) {
    const limpio = String(valor).replace(/[$,\s]/g, "");
    if (limpio === "") return 0;
    return /^-?(\d+\.?\d*|\.\d+)$/.test(limpio) ? Number(limpio) : NaN;
  }

  function formatoDinero(numero) {
    return `$ ${numero.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  }

  /** Fila de montos del desglose: usa las mismas columnas que la fila del servicio. */
  function crearSubFila({ nombre, quitar = null, clase = "" }, alCambiar) {
    const elemento = crear(`<div class="sub-fila ${clase}"></div>`);
    const celdaNombre = document.createElement("div");
    celdaNombre.className = "sub-nombre";
    celdaNombre.append(nombre);
    elemento.append(celdaNombre);
    const entradas = {};
    const nueva = (clave) => {
      const entrada = crear('<input class="campo monto" value="$ 0.00" autocomplete="off" />');
      entrada.dataset.clave = clave;
      conectarMonto(entrada);
      entrada.addEventListener("input", alCambiar);
      entrada.addEventListener("formateado", alCambiar);
      entradas[clave] = entrada;
      return entrada;
    };
    CLAVES.forEach((clave) => {
      const celda = crear(`<div class="celda-monto ${CLASE_COLUMNA[clave]}"></div>`);
      celda.append(nueva(clave));
      elemento.append(celda);
    });
    const celdaTotal = crear('<div class="celda-monto col-total"></div>');
    celdaTotal.append(nueva("total"));
    elemento.append(celdaTotal, crear('<div class="col-reparto"></div>'));
    const celdaQuitar = crear('<div class="celda-quitar"></div>');
    if (quitar) celdaQuitar.append(quitar);
    elemento.append(celdaQuitar);
    return { elemento, entradas };
  }

  function montosDe(entradas) {
    const montos = {};
    CLAVES_TODAS.forEach((clave) => (montos[clave] = entradas[clave].value));
    return montos;
  }

  function ponerMontos(entradas, montos) {
    CLAVES_TODAS.forEach((clave) => {
      entradas[clave].value = String((montos && montos[clave]) || "$ 0.00");
      entradas[clave].classList.remove("invalido");
    });
  }

  function construirDesglose(fila, elemento, boton, detalle) {
    const SECCIONES_DISENADOR = config.secciones_disenador;
    const secciones = {};
    let abierto = false;

    const panel = crear('<div class="desglose"><div class="desglose-interior"></div></div>');
    const interior = $(".desglose-interior", panel);
    const alCambiar = () => {
      actualizarTotales(fila);
      programarCalculo();
    };

    const chips = crear('<div class="desglose-chips"><span class="desglose-titulo">El diseñador incluye</span></div>');
    interior.append(chips);

    SECCIONES_DISENADOR.forEach((definicion) => {
      const marca = crear(`
        <label class="casilla pequena">
          <input type="checkbox" class="oculto-accesible" />
          <span class="caja"><svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg></span>
          ${definicion.nombre}
        </label>`);
      marca.dataset.ayuda = `Incluir ${definicion.nombre.toLowerCase()} en el diseñador`;
      const casilla = $("input", marca);
      chips.append(marca);
      const sub = crearSubFila({ nombre: texto(crear('<span class="sub-etiqueta"></span>'), definicion.nombre) }, alCambiar);
      sub.elemento.hidden = true;
      const seccion = { ...definicion, casilla, sub, activa: false };
      secciones[definicion.id] = seccion;
      interior.append(sub.elemento);
      casilla.addEventListener("change", () => {
        activarSeccion(seccion, casilla.checked);
        alCambiar();
        if (casilla.checked) sub.entradas[repartiendo() ? "total" : "adultos"].focus();
      });
    });

    function activarSeccion(seccion, activa) {
      seccion.activa = activa;
      seccion.casilla.checked = activa;
      seccion.sub.elemento.hidden = !activa;
    }

    function filasActivas() {
      const lista = [];
      SECCIONES_DISENADOR.forEach(({ id }) => {
        if (!secciones[id].activa) return;
        lista.push(secciones[id].sub);
      });
      return lista;
    }

    function resumen() {
      const nombres = SECCIONES_DISENADOR.filter(({ id }) => secciones[id].activa).map(({ corto }) => corto);
      texto(detalle, nombres.length ? nombres.join(" · ") : "precio por persona");
    }

    function alternar(valor = !abierto) {
      abierto = valor;
      panel.classList.toggle("abierto", abierto);
      boton.setAttribute("aria-expanded", String(abierto));
      boton.classList.toggle("abierto", abierto);
      ocultarAyuda();
    }
    boton.addEventListener("click", () => alternar());

    fila.desglose = {
      panel,
      hay: () => SECCIONES_DISENADOR.some(({ id }) => secciones[id].activa),
      filasActivas,
      resumen,
      /** Campos que se llenan con Enter: los del desglose mientras haya secciones. */
      campos() {
        const claves = repartiendo() ? ["total"] : CLAVES.filter((clave) => !TIPO_DE_CLAVE[clave] || activo(TIPO_DE_CLAVE[clave]));
        return filasActivas().flatMap((sub) => claves.map((clave) => sub.entradas[clave]));
      },
      /** Al cambiar de modo "Repartir monto", cada fila del desglose pasa su monto de una columna a la otra. */
      cambiarModo(encendido, clave) {
        SECCIONES_DISENADOR.map(({ id }) => secciones[id].sub).forEach((sub) => {
          const [origen, destino] = encendido ? [sub.entradas[clave], sub.entradas.total] : [sub.entradas.total, sub.entradas[clave]];
          if (!encendido && textoEditable(sub.entradas[clave].value) === "") return;
          if (textoEditable(origen.value) !== "") destino.value = origen.value;
        });
        actualizarTotales(fila);
      },
      leer() {
        return {
          abierto,
          secciones: Object.fromEntries(
            SECCIONES_DISENADOR.map(({ id }) => [id, { activa: secciones[id].activa, montos: montosDe(secciones[id].sub.entradas) }])
          ),
        };
      },
      limpiar() {
        SECCIONES_DISENADOR.forEach(({ id }) => {
          activarSeccion(secciones[id], false);
          ponerMontos(secciones[id].sub.entradas, null);
        });
        alternar(false);
        resumen();
        actualizarTotales(fila);
      },
      cargar(datos) {
        this.limpiar();
        if (!datos || typeof datos !== "object") return;
        SECCIONES_DISENADOR.forEach(({ id }) => {
          const guardada = (datos.secciones || {})[id];
          if (!guardada) return;
          activarSeccion(secciones[id], Boolean(guardada.activa));
          ponerMontos(secciones[id].sub.entradas, guardada.montos);
        });
        alternar(Boolean(datos.abierto));
        actualizarTotales(fila);
      },
    };
    elemento.append(panel);
  }

  /** El monto del Diseñador es la suma de lo que se captura en el desglose. */
  function actualizarTotales(fila) {
    const desglose = fila.desglose;
    if (!desglose) return;
    const hay = desglose.hay();
    const activas = hay ? desglose.filasActivas() : [];
    CLAVES_TODAS.forEach((clave) => {
      const principal = fila.entradas[clave];
      principal.readOnly = hay;
      principal.tabIndex = hay ? -1 : 0;
      principal.classList.toggle("calculado", hay);
      principal.parentElement.dataset.ayuda = hay ? "Total del desglose: se calcula solo con lo que elijas (Hotel, Tours, Traslados, Alquiler de vehículos)" : "";
      if (!hay) return;
      let suma = 0;
      let invalido = null;
      activas.forEach((sub) => {
        const valor = leerNumero(sub.entradas[clave].value);
        if (Number.isNaN(valor)) invalido = invalido ?? sub.entradas[clave].value;
        else suma += valor;
      });
      principal.value = invalido !== null ? invalido : formatoDinero(Math.round(suma * 100) / 100);
    });
    desglose.resumen();
  }

  function agregarFila(base, { enfocar = true, animar = true, calcular: recalcular = true, extra = false } = {}) {
    const info = config.servicios[base];
    const fila = { id: siguienteId++, base, extra, fijo: info.fijo && !extra, entradas: {}, marcas: {}, subtipo: null, descripcion: null };
    const elemento = crear('<div class="fila-servicio"></div>');
    if (!animar) elemento.style.animation = "none";

    const celdaNombre = document.createElement("div");
    let botonDiseno = null;
    let detalleDiseno = null;
    if (base === DISENADOR) {
      botonDiseno = crear(
        `<button type="button" class="selector-boton" aria-haspopup="true" aria-expanded="false"
           data-ayuda="Abre el desglose: Hotel, Tours, Traslados y Alquiler de vehículos. El Diseñador suma lo que elijas."><span class="etiqueta"></span>${icono("i-chevron")}</button>`
      );
      texto($(".etiqueta", botonDiseno), info.nombre);
      detalleDiseno = texto(crear('<div class="detalle"></div>'), "precio por persona");
      celdaNombre.append(botonDiseno, detalleDiseno);
    } else if (esMiscelaneos(fila)) {
      const boton = crear(
        `<button type="button" class="selector-boton sin-elegir" aria-haspopup="listbox" aria-expanded="false" aria-label="Tipo de misceláneo"
           data-ayuda="Elige qué misceláneo es: asientos, equipaje, decoraciones…"><span class="etiqueta"></span>${icono("i-chevron")}</button>`
      );
      const etiqueta = $(".etiqueta", boton);
      let valor = "";
      // fila.subtipo.value funciona como el valor de un campo: se lee al calcular y se escribe al reabrir una cotización.
      fila.subtipo = {
        get value() {
          return valor;
        },
        set value(nuevo) {
          const opcion = config.opciones_miscelaneos.find((o) => o.valor === nuevo);
          valor = opcion ? opcion.valor : "";
          texto(etiqueta, opcion ? opcion.etiqueta : TEXTO_ELEGIR_MISCELANEO);
          boton.classList.toggle("sin-elegir", !opcion);
          if (opcion) boton.classList.remove("alerta");
        },
      };
      fila.subtipo.value = "";
      fila.selector = boton;
      boton.addEventListener("click", () => abrirSelectorMiscelaneo(fila));
      boton.addEventListener("keydown", (evento) => {
        if (evento.key === "ArrowDown" && !(flotante && flotante.ancla === boton)) {
          evento.preventDefault();
          abrirSelectorMiscelaneo(fila);
        }
      });
      celdaNombre.append(boton);
    } else {
      celdaNombre.append(texto(crear('<div class="nombre-servicio"></div>'), info.nombre));
      if (info.por_persona) celdaNombre.append(texto(crear('<div class="detalle"></div>'), "precio por persona"));
    }
    if (extra) {
      elemento.classList.add("extra", "con-extras");
      celdaNombre.append(crearLineaExtra(fila));
    } else if ((config.extras || []).includes(base)) {
      elemento.classList.add("con-extras");
      celdaNombre.append(crearBotonExtra(fila));
    }
    elemento.append(celdaNombre);

    CLAVES.forEach((clave) => {
      const celda = crear(`<div class="celda-monto ${CLASE_COLUMNA[clave]}"></div>`);
      const tipo = TIPO_DE_CLAVE[clave];
      if (esMiscelaneos(fila) && tipo) {
        const marca = crear(`
          <label class="casilla pequena">
            <input type="checkbox" class="oculto-accesible" />
            <span class="caja"><svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg></span>
          </label>`);
        marca.dataset.ayuda = `Incluir ${nombreTipo(tipo).toLowerCase()} en este servicio`;
        const casilla = $("input", marca);
        casilla.setAttribute("aria-label", marca.dataset.ayuda);
        casilla.addEventListener("change", () => {
          actualizarFila(fila);
          programarCalculo();
          if (casilla.checked) fila.entradas[clave].focus();
        });
        fila.marcas[tipo] = casilla;
        celda.append(marca);
      }
      const entrada = crear('<input class="campo monto" value="$ 0.00" autocomplete="off" />');
      entrada.dataset.clave = clave;
      conectarMonto(entrada, () => resaltar(fila, clave), () => quitarResalte(fila));
      fila.entradas[clave] = entrada;
      celda.append(entrada);
      elemento.append(celda);
    });

    // Repartir monto: un solo total y las etiquetas con lo que le toca a cada tipo
    const celdaTotal = crear('<div class="celda-monto col-total"></div>');
    const total = crear('<input class="campo monto" value="$ 0.00" autocomplete="off" />');
    total.dataset.clave = "total";
    total.dataset.ayuda = info.por_persona
      ? "Precio por persona: se multiplica por todas las personas (niños e infantes también)"
      : "Total del grupo completo";
    conectarMonto(total, () => resaltar(fila, "total"), () => quitarResalte(fila));
    fila.entradas.total = total;
    celdaTotal.append(total);
    elemento.append(celdaTotal);
    const celdaReparto = crear('<div class="col-reparto"><div class="reparto"></div></div>');
    fila.reparto = $(".reparto", celdaReparto);
    fila.marcasReparto = {};
    if (esMiscelaneos(fila)) {
      const marcas = crear('<div class="marcas-reparto"></div>');
      celdaReparto.insertBefore(marcas, fila.reparto);
      ["NIÑOS", "INFANTES"].forEach((tipo) => {
        const marca = crear(`
          <label class="casilla pequena">
            <input type="checkbox" class="oculto-accesible" />
            <span class="caja"><svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg></span>
            ${nombreTipo(tipo)}
          </label>`);
        marca.dataset.ayuda = `Incluir ${nombreTipo(tipo).toLowerCase()} en este servicio`;
        const casilla = $("input", marca);
        casilla.addEventListener("change", () => {
          fila.marcas[tipo].checked = casilla.checked;
          actualizarFila(fila);
          programarCalculo();
        });
        fila.marcasReparto[tipo] = casilla;
        marcas.append(marca);
      });
    }
    elemento.append(celdaReparto);

    const celdaQuitar = crear('<div class="celda-quitar"></div>');
    if (!fila.fijo) {
      const quitar = crear(`<button type="button" class="boton-icono quitar" data-ayuda="Quitar servicio" aria-label="Quitar servicio">${icono("i-cerrar")}</button>`);
      quitar.addEventListener("click", () => quitarFila(fila));
      celdaQuitar.append(quitar);
    }
    elemento.append(celdaQuitar);
    if (base === DISENADOR) construirDesglose(fila, elemento, botonDiseno, detalleDiseno);
    // Al salir de la fila se muestran los avisos que se habían guardado mientras se escribía.
    elemento.addEventListener("focusout", () =>
      setTimeout(() => {
        if (!elemento.contains(document.activeElement)) dibujarAvisos(ultimosAvisos);
      }, 0)
    );

    fila.elemento = elemento;
    // Un extra se coloca debajo de la última fila de su mismo servicio, para que queden juntos.
    const hermanas = extra ? filas.filter((otra) => otra.base === base) : [];
    if (hermanas.length) {
      const ultima = hermanas[hermanas.length - 1];
      filas.splice(filas.indexOf(ultima) + 1, 0, fila);
      ultima.elemento.after(elemento);
    } else {
      filas.push(fila);
      $("#cuerpo-servicios").append(elemento);
    }
    actualizarExtras(fila.base, extra);
    actualizarFila(fila);
    if (enfocar && esMiscelaneos(fila)) {
      // La fila entra con una animación corta: la lista se abre cuando ya está en su lugar.
      fila.selector.focus();
      setTimeout(() => filas.includes(fila) && abrirSelectorMiscelaneo(fila), 180);
    } else if (enfocar) {
      camposEditables(fila)[0].focus();
    }
    if (recalcular) programarCalculo();
    return fila;
  }

  function quitarFila(fila) {
    if (fila.fijo || !filas.includes(fila)) return;
    if (!fila.extra) filas.filter((otra) => otra.extra && otra.base === fila.base).forEach(quitarFila);
    const teniaFoco = fila.elemento.contains(document.activeElement);
    filas = filas.filter((otra) => otra !== fila);
    ocultarAyuda();
    fila.elemento.classList.add("saliendo");
    const retirar = () => fila.elemento.remove();
    fila.elemento.addEventListener("animationend", retirar, { once: true });
    setTimeout(retirar, 400);
    actualizarExtras(fila.base, fila.extra);
    if (teniaFoco) {
      const principal = fila.extra && filas.find((otra) => otra.base === fila.base && !otra.extra);
      (principal && principal.botonExtra ? principal.botonExtra : $("#agregar-servicio")).focus();
    }
    programarCalculo();
  }

  // ----------------------------------------------- boletos y diseñadores extra
  /** Botón del servicio principal: agrega otra fila igual (mismo porcentaje) y muestra cuántas lleva. */
  function crearBotonExtra(fila) {
    const boton = crear(
      `<button type="button" class="agregar-extra">${icono("i-mas")}<span></span><span class="contador-extra" hidden>0</span></button>`
    );
    texto($("span", boton), NOMBRE_EXTRA[fila.base]);
    fila.botonExtra = boton;
    fila.contador = $(".contador-extra", boton);
    boton.addEventListener("click", () => {
      ocultarAyuda();
      agregarFila(fila.base, { extra: true });
    });
    fila.marcaExtra = crear(`<span class="marca-extra es-principal" hidden>${fila.base === CRUCEROS ? "Crucero 1" : "Principal"}</span>`);
    const linea = crear('<div class="linea-extra"></div>');
    // Los cruceros se distinguen por el nombre que se les escribe, también el primero.
    linea.append(fila.marcaExtra, ...(fila.base === CRUCEROS ? [crearCajaDescripcion(fila)] : []), boton);
    return linea;
  }

  /** Línea de un extra: etiqueta «Extra 1, 2…» y la descripción opcional (por ejemplo «Vuelo interno»). */
  function crearLineaExtra(fila) {
    const linea = crear('<div class="linea-extra"></div>');
    fila.marcaExtra = crear('<span class="marca-extra"></span>');
    linea.append(fila.marcaExtra, crearCajaDescripcion(fila));
    return linea;
  }

  /** Cuadro de texto con el que se nombra un extra (o un crucero); en los cruceros siempre se ve. */
  function crearCajaDescripcion(fila) {
    const esCrucero = fila.base === CRUCEROS;
    const caja = crear('<div class="descripcion-extra"></div>');
    const enlace = crear(
      `<button type="button" class="enlace-descripcion" data-ayuda="Escribe una nota para recordar qué es (por ejemplo: vuelo interno, hotel de la boda)">${icono("i-mas")}<span>Agregar descripción</span></button>`
    );
    const campo = crear(
      `<input class="campo descripcion" maxlength="${config.maximo_descripcion || 60}" placeholder="${esCrucero ? "Nombre del crucero (ej. MSC Seaside)" : "Ej. Vuelo interno"}" autocomplete="off" aria-label="${esCrucero ? "Nombre del crucero" : `Descripción del ${NOMBRE_EXTRA[fila.base].toLowerCase()}`}" />`
    );
    const mostrar = () => {
      const conTexto = campo.value.trim() !== "";
      campo.hidden = !esCrucero && !conTexto && document.activeElement !== campo;
      enlace.hidden = !campo.hidden;
    };
    // fila.descripcion.value funciona como el valor de un campo: se lee al calcular y se escribe al reabrir una cotización.
    fila.descripcion = {
      get value() {
        return campo.value;
      },
      set value(nuevo) {
        campo.value = String(nuevo || "").slice(0, config.maximo_descripcion || 60);
        mostrar();
      },
    };
    enlace.addEventListener("click", () => {
      ocultarAyuda();
      campo.hidden = false;
      enlace.hidden = true;
      campo.focus();
    });
    campo.addEventListener("input", programarCalculo);
    campo.addEventListener("blur", mostrar);
    campo.addEventListener("keydown", (evento) => {
      if (evento.key === "Enter" || evento.key === "Escape") {
        evento.preventDefault();
        const siguiente = camposEditables(fila)[0];
        if (siguiente) siguiente.focus();
        else campo.blur();
      }
    });
    caja.append(enlace, campo);
    mostrar();
    return caja;
  }

  /** Vuelve a numerar los extras de un servicio y actualiza el contador del principal. */
  function actualizarExtras(base, conAnimacion = false) {
    const extras = filas.filter((fila) => fila.base === base && fila.extra);
    extras.forEach((fila, indice) => texto(fila.marcaExtra, base === CRUCEROS ? `Crucero ${indice + 2}` : `Extra ${indice + 1}`));
    const principal = filas.find((fila) => fila.base === base && !fila.extra);
    actualizarGrupo(base, conAnimacion);
    if (!principal || !principal.contador) return;
    principal.marcaExtra.hidden = extras.length === 0;
    const contador = principal.contador;
    contador.hidden = extras.length === 0;
    texto(contador, String(extras.length));
    principal.botonExtra.dataset.ayuda = extras.length
      ? `Agrega otro ${NOMBRE_EXTRA[base].toLowerCase().replace(" extra", "")} extra · llevas ${extras.length}`
      : `Agrega otro ${NOMBRE_EXTRA[base].toLowerCase().replace(" extra", "")} con el mismo porcentaje`;
    if (conAnimacion && !primeraVez) {
      contador.classList.remove("salto");
      void contador.offsetWidth;
      contador.classList.add("salto");
    }
  }

  const NOMBRE_GRUPO = { "BOLETOS NETOS": "Boletos", [DISENADOR]: "Diseñadores", [CRUCEROS]: "Cruceros" };
  const NOTA_GRUPO = { "BOLETOS NETOS": "cada uno suma con su porcentaje", [DISENADOR]: "cada uno con su propio desglose", [CRUCEROS]: "cada uno con su propio monto" };
  const cabecerasGrupo = {};

  /** Con más de un Boletos o Diseñador, las filas forman un bloque: franja azul continua y un encabezado con el conteo. */
  function actualizarGrupo(base, conAnimacion = false) {
    const grupo = filas.filter((fila) => fila.base === base);
    const hay = grupo.length > 1;
    grupo.forEach((fila, indice) => {
      fila.elemento.classList.toggle("en-grupo", hay);
      fila.elemento.classList.toggle("grupo-fin", hay && indice === grupo.length - 1);
    });
    let cabecera = cabecerasGrupo[base];
    if (!hay) {
      if (cabecera) cabecera.elemento.remove();
      delete cabecerasGrupo[base];
      return;
    }
    if (!cabecera) {
      const elemento = crear(
        '<div class="cabecera-grupo"><span class="titulo-grupo"></span><span class="contador-extra"></span><span class="nota-grupo"></span></div>'
      );
      cabecera = cabecerasGrupo[base] = { elemento, contador: $(".contador-extra", elemento) };
      texto($(".titulo-grupo", elemento), NOMBRE_GRUPO[base]);
      texto($(".nota-grupo", elemento), NOTA_GRUPO[base]);
    }
    const primera = grupo[0].elemento;
    if (cabecera.elemento.nextElementSibling !== primera) primera.before(cabecera.elemento);
    texto(cabecera.contador, String(grupo.length));
    if (conAnimacion && !primeraVez) {
      cabecera.contador.classList.remove("salto");
      void cabecera.contador.offsetWidth;
      cabecera.contador.classList.add("salto");
    }
  }

  function actualizarFila(fila) {
    CLAVES.forEach((clave) => {
      const tipo = TIPO_DE_CLAVE[clave];
      const entrada = fila.entradas[clave];
      entrada.dataset.ayuda = descripcionGrupo(clave);
      if (tipo && esMiscelaneos(fila)) entrada.disabled = !(activo(tipo) && fila.marcas[tipo].checked);
    });
    Object.entries(fila.marcasReparto || {}).forEach(([tipo, casilla]) => {
      casilla.checked = fila.marcas[tipo].checked;
      casilla.closest("label").style.display = activo(tipo) ? "" : "none";
    });
  }

  function repartiendo() {
    return $("#repartir").checked;
  }

  /** Enciende o apaga "Repartir monto". El total y la columna del grupo completo
      (la última columna activa) son el mismo dato: al cambiar de modo se copia de uno
      al otro, para que nunca quede un monto viejo. */
  function pintarModoReparto() {
    const encendido = repartiendo();
    $("#tabla-servicios").classList.toggle("repartir", encendido);
    const pesos = config.pesos_reparto || {};
    texto(
      $("#nota-servicios"),
      encendido
        ? `Total del grupo (por persona en Diseñador, entradas y seguro de entradas) · Se reparte: adulto ${pesos.ADULTOS} · niño ${pesos["NIÑOS"]} · infante ${pesos.INFANTES}`
        : NOTA_NORMAL
    );
  }

  function aplicarReparto(recalcular = true) {
    const encendido = repartiendo();
    pintarModoReparto();
    const clave = activo("INFANTES") ? "adultos_ninos_infantes" : activo("NIÑOS") ? "adultos_ninos" : "adultos";
    filas.forEach((fila) => {
      const total = fila.entradas.total;
      const grupo = fila.entradas[clave];
      if (grupo.disabled) return; // Misceláneos sin ese tipo marcado
      const [origen, destino] = encendido ? [grupo, total] : [total, grupo];
      // Al apagar solo se actualiza una columna que ya se usaba: un servicio agregado con el
      // interruptor encendido no tiene las otras columnas y quedaría a medias.
      if (!encendido && textoEditable(grupo.value) === "") return;
      if (textoEditable(origen.value) !== "") {
        destino.value = origen.value;
        destino.classList.remove("invalido");
      }
    });
    filas.forEach((fila) => fila.desglose && fila.desglose.cambiarModo(encendido, clave));
    ocultarAyuda();
    if (recalcular) calcular(false);
  }

  function actualizarColumnas() {
    const tabla = $("#tabla-servicios");
    const hayNinos = activo("NIÑOS");
    const hayInfantes = activo("INFANTES");
    tabla.classList.toggle("sin-ninos", !hayNinos);
    tabla.classList.toggle("sin-infantes", !hayInfantes);
    texto($("#enc-combinado"), hayNinos ? "Adultos + niños + infantes" : "Adultos + infantes");
    filas.forEach(actualizarFila);
    $$("#por-persona .bloque-tipo").forEach((bloque) => {
      const visible = activo(bloque.dataset.tipo);
      const yaVisible = !bloque.classList.contains("oculto") && !bloque.classList.contains("saliendo");
      if (visible === yaVisible) return;
      clearTimeout(bloque._temporizador);
      if (visible) {
        bloque.classList.remove("oculto", "saliendo");
        void bloque.offsetWidth; // reinicia la animación si venía saliendo
        bloque.classList.add("entrando");
        bloque._temporizador = setTimeout(() => bloque.classList.remove("entrando"), 320);
      } else if (primeraVez) {
        bloque.classList.add("oculto"); // al abrir el programa no hay nada que animar
      } else {
        bloque.classList.remove("entrando");
        bloque.classList.add("saliendo");
        bloque._temporizador = setTimeout(() => {
          bloque.classList.remove("saliendo");
          bloque.classList.add("oculto");
        }, 240);
      }
    });
  }

  function resaltar(fila, clave) {
    filas.forEach((otra) => otra.elemento.classList.toggle("enfocada", otra === fila));
    $$("#encabezado-servicios [data-clave]").forEach((celda) =>
      celda.classList.toggle("activa", celda.dataset.clave === clave)
    );
  }

  function quitarResalte(fila) {
    fila.elemento.classList.remove("enfocada");
    $$("#encabezado-servicios [data-clave]").forEach((celda) => celda.classList.remove("activa"));
  }

  // ----------------------------------------------------------- campos de monto
  /** Al entrar al campo se quita el formato ("$ 1,000.00" -> "1000") para escribir cómodo. */
  function textoEditable(valor) {
    const limpio = valor.replace(/[$,\s]/g, "");
    if (limpio === "" || Number(limpio) === 0) return "";
    return limpio.endsWith(".00") ? limpio.slice(0, -3) : limpio;
  }

  async function formatear(entrada, permitirVacio = false) {
    const valor = entrada.value;
    if (permitirVacio && !valor.trim()) return;
    const respuesta = await api.formatear_monto(valor);
    if (document.activeElement === entrada || entrada.value !== valor) return; // ya lo volvió a editar
    if (respuesta && respuesta.valido) {
      entrada.value = respuesta.texto;
      entrada.classList.remove("invalido");
    } else {
      entrada.classList.add("invalido");
    }
    entrada.dispatchEvent(new Event("formateado"));
  }

  function conectarMonto(entrada, alEnfocar, alSalir, permitirVacio = false) {
    entrada.addEventListener("focus", () => {
      entrada.value = textoEditable(entrada.value);
      entrada.select();
      if (alEnfocar) alEnfocar();
    });
    entrada.addEventListener("blur", () => {
      formatear(entrada, permitirVacio);
      if (alSalir) alSalir();
    });
    entrada.addEventListener("input", () => {
      entrada.classList.remove("invalido");
      programarCalculo();
    });
    entrada.addEventListener("keydown", (evento) => {
      if (evento.key === "Enter" && !teclaCtrl(evento)) {
        evento.preventDefault();
        siguienteCampo(entrada);
      }
    });
  }

  function camposEditables(fila) {
    if (fila.desglose && fila.desglose.hay()) {
      const campos = fila.desglose.campos();
      if (campos.length) return campos;
    }
    if (repartiendo()) return [fila.entradas.total];
    return CLAVES.filter((clave) => {
      const tipo = TIPO_DE_CLAVE[clave];
      if (!tipo) return true;
      return activo(tipo) && (!esMiscelaneos(fila) || fila.marcas[tipo].checked);
    }).map((clave) => fila.entradas[clave]);
  }

  function ordenCampos() {
    const campos = $$("#personas input");
    filas.forEach((fila) => campos.push(...camposEditables(fila)));
    return campos;
  }

  /** Enter pasa al siguiente campo; en el último, calcula. */
  function siguienteCampo(actual) {
    if (actual.id === "ajuste-nuevo") {
      formatear(actual, true).then(() => programarCalculo());
      actual.blur();
      return;
    }
    const campos = ordenCampos();
    const indice = campos.indexOf(actual);
    if (indice === -1) return;
    if (indice === campos.length - 1) {
      actual.blur();
      calcular(true);
      return;
    }
    campos[indice + 1].focus();
  }

  // ------------------------------------------------------- menú y calendario
  function abrirFlotante(elemento, ancla) {
    cerrarFlotante(true);
    ocultarAyuda();
    document.body.append(elemento);
    const caja = ancla.getBoundingClientRect();
    const alto = elemento.offsetHeight;
    const ancho = elemento.offsetWidth;
    const izquierda = Math.min(caja.left, window.innerWidth - ancho - 8);
    elemento.style.left = `${Math.max(8, izquierda)}px`;
    if (caja.bottom + 6 + alto > window.innerHeight - 8 && caja.top - alto - 6 >= 8) {
      // Se abre hacia arriba y se ancla por abajo: si la lista se encoge al buscar, no se despega del botón.
      elemento.style.bottom = `${window.innerHeight - caja.top + 6}px`;
      elemento.style.transformOrigin = "bottom left";
    } else {
      elemento.style.top = `${Math.max(8, Math.min(caja.bottom + 6, window.innerHeight - alto - 8))}px`;
    }
    flotante = { elemento, ancla };
  }

  function cerrarFlotante(inmediato = false) {
    if (!flotante) return;
    const { elemento, ancla } = flotante;
    flotante = null;
    if (ancla.hasAttribute("aria-expanded")) ancla.setAttribute("aria-expanded", "false");
    if (inmediato) {
      elemento.remove();
      return;
    }
    elemento.classList.add("cerrando");
    elemento.addEventListener("animationend", () => elemento.remove(), { once: true });
    setTimeout(() => elemento.remove(), 300);
  }

  /** Lista flotante con buscador. Espera a que dejes de escribir, encuentra por nombre, por palabras de
      referencia y por parecido (errores de escritura), y la opción elegida se hunde y regresa antes de cerrar.
      elementos: [{ id, nombre, referencias }] · actual: id de la opción ya elegida · pie: botón opcional al final. */
  function abrirSelector({ ancla, titulo, marcador, elementos, actual = "", alElegir, pie = null }) {
    if (flotante && flotante.ancla === ancla) {
      cerrarFlotante();
      return;
    }
    const panel = crear(`
      <div class="flotante selector-busqueda" role="dialog">
        <label class="buscador">${icono("i-buscar")}<input type="text" autocomplete="off" spellcheck="false" /></label>
        <div class="progreso-busqueda"></div>
        <div class="lista-opciones" role="listbox"></div>
      </div>`);
    panel.setAttribute("aria-label", titulo);
    const entrada = $("input", panel);
    entrada.placeholder = marcador;
    entrada.setAttribute("aria-label", marcador);
    const lista = $(".lista-opciones", panel);
    lista.id = "lista-opciones-abierta";
    entrada.setAttribute("role", "combobox");
    entrada.setAttribute("aria-controls", lista.id);
    entrada.setAttribute("aria-expanded", "true");
    entrada.setAttribute("aria-autocomplete", "list");
    let opciones = [];
    let activa = null;
    let espera = null;
    let elegida = false;

    function activar(opcion, desplazar = true) {
      if (activa) activa.classList.remove("activa");
      activa = opcion;
      if (!opcion) return;
      opcion.classList.add("activa");
      entrada.setAttribute("aria-activedescendant", opcion.id);
      if (desplazar) opcion.scrollIntoView({ block: "nearest" });
    }

    function crearOpcion(elemento, consulta, numero) {
      const opcion = crear('<button type="button" class="opcion-lista" role="option" tabindex="-1"></button>');
      opcion.id = `opcion-lista-${numero}`;
      opcion._elemento = elemento;
      const nombre = crear('<span class="nombre-opcion"></span>');
      Busqueda.marcar(elemento.nombre, consulta).forEach(([trozo, resaltado]) => {
        if (resaltado) nombre.append(texto(document.createElement("mark"), trozo));
        else nombre.append(document.createTextNode(trozo));
      });
      opcion.append(nombre);
      const esActual = elemento.id === actual;
      opcion.setAttribute("aria-selected", String(esActual));
      if (esActual) {
        opcion.classList.add("actual");
        opcion.append(crear(icono("i-check", "icono marca-actual")));
      }
      opcion.addEventListener("mouseenter", () => activar(opcion, false));
      opcion.addEventListener("click", () => elegir(opcion));
      return opcion;
    }

    function pintar(consulta) {
      const resultado = Busqueda.buscar(consulta, elementos);
      lista.replaceChildren();
      opciones = [];
      const grupo = (items, rotulo) => {
        if (!items.length) return;
        if (rotulo) lista.append(texto(crear('<div class="rotulo-lista" role="presentation"></div>'), rotulo));
        items.forEach((elemento) => {
          const opcion = crearOpcion(elemento, consulta, opciones.length);
          opciones.push(opcion);
          lista.append(opcion);
        });
      };
      grupo(resultado.coincidencias, null);
      grupo(resultado.relacionados, "Relacionados");
      grupo(resultado.similares, "Similares");
      if (!opciones.length) {
        const vacio = crear('<div class="sin-resultados"><b></b><span>Prueba con otra palabra o con menos letras.</span></div>');
        texto($("b", vacio), `No encontré «${consulta.trim()}»`);
        lista.append(vacio);
      }
      activa = null;
      if (consulta.trim()) activar(opciones[0] || null, false);
      else activar(opciones.find((o) => o.classList.contains("actual")) || null, false);
      lista.classList.remove("nueva");
      void lista.offsetWidth;
      lista.classList.add("nueva");
    }

    /** Si ya se pulsó Enter o una flecha, la búsqueda pendiente se hace al instante. */
    function terminarBusqueda() {
      if (espera === null) return;
      clearTimeout(espera);
      espera = null;
      panel.classList.remove("buscando");
      pintar(entrada.value);
    }

    function elegir(opcion) {
      if (!opcion || elegida) return;
      elegida = true;
      opcion.classList.add("hundiendose");
      setTimeout(() => {
        if (flotante && flotante.elemento === panel) cerrarFlotante();
        alElegir(opcion._elemento);
      }, RETARDO_HUNDIR_MS);
    }

    entrada.addEventListener("input", () => {
      clearTimeout(espera);
      espera = null;
      if (!entrada.value.trim()) {
        panel.classList.remove("buscando");
        pintar("");
        return;
      }
      panel.classList.add("buscando");
      espera = setTimeout(() => {
        espera = null;
        panel.classList.remove("buscando");
        pintar(entrada.value);
      }, RETARDO_BUSQUEDA_MS);
    });
    entrada.addEventListener("keydown", (evento) => {
      if (evento.key === "ArrowDown" || evento.key === "ArrowUp") {
        evento.preventDefault();
        terminarBusqueda();
        if (!opciones.length) return;
        const paso = evento.key === "ArrowDown" ? 1 : -1;
        const indice = activa ? opciones.indexOf(activa) : paso === 1 ? -1 : 0;
        activar(opciones[(indice + paso + opciones.length) % opciones.length]);
      } else if (evento.key === "Enter") {
        evento.preventDefault();
        terminarBusqueda();
        elegir(activa || opciones[0]);
      } else if (evento.key === "Tab") {
        cerrarFlotante();
      }
    });
    if (pie) panel.append(pie);

    pintar("");
    abrirFlotante(panel, ancla);
    ancla.setAttribute("aria-expanded", "true");
    entrada.focus();
    if (activa) activa.scrollIntoView({ block: "nearest" });
  }

  function referenciasDe(base) {
    const referencias = config.servicios[base].referencias || [];
    // Misceláneos también se encuentra por lo que contiene: "equipaje", "asientos"…
    return base === config.miscelaneos
      ? referencias.concat(config.opciones_miscelaneos.map((opcion) => opcion.etiqueta))
      : referencias;
  }

  function abrirMenuServicios() {
    const boton = $("#agregar-servicio");
    const usados = new Set(filas.map((fila) => fila.base));
    const disponibles = config.opcionales.filter((base) => base === config.miscelaneos || !usados.has(base));
    const pie = crear(`<button type="button" class="pie-selector">${icono("i-lista")}<span>¿Qué es cada servicio? Ver el diccionario</span></button>`);
    pie.addEventListener("click", () => {
      cerrarFlotante(true);
      abrirFunciones("servicios");
    });
    abrirSelector({
      ancla: boton,
      titulo: "Agregar servicio",
      marcador: "Buscar servicio…",
      elementos: disponibles.map((base) => ({
        id: base,
        nombre: config.servicios[base].nombre,
        referencias: referenciasDe(base),
      })),
      pie,
      alElegir: (elemento) => agregarFila(elemento.id),
    });
  }

  function abrirSelectorMiscelaneo(fila) {
    abrirSelector({
      ancla: fila.selector,
      titulo: TEXTO_ELEGIR_MISCELANEO,
      marcador: "Buscar misceláneo…",
      elementos: config.opciones_miscelaneos.map((opcion) => ({
        id: opcion.valor,
        nombre: opcion.etiqueta,
        referencias: opcion.referencias,
      })),
      actual: fila.subtipo.value,
      alElegir: (elemento) => {
        const eraNuevo = !fila.subtipo.value;
        fila.subtipo.value = elemento.id;
        programarCalculo();
        // Elegir por primera vez lleva al primer monto; cambiar la elección no mueve el cursor.
        if (eraNuevo) camposEditables(fila)[0].focus();
        else fila.selector.focus();
      },
    });
  }

  function leerFecha(valor) {
    const partes = valor.split("/");
    if (partes.length !== 3 || partes[2].length !== 4) return null;
    const [dia, mes, anio] = partes.map((p) => parseInt(p, 10));
    const fecha = new Date(anio, mes - 1, dia);
    if (fecha.getFullYear() !== anio || fecha.getMonth() !== mes - 1 || fecha.getDate() !== dia) return null;
    return fecha;
  }

  function formatoFecha(fecha) {
    const dos = (n) => String(n).padStart(2, "0");
    return `${dos(fecha.getDate())}/${dos(fecha.getMonth() + 1)}/${fecha.getFullYear()}`;
  }

  /** Mismo criterio que fechas.con_diagonales en Python: '25122026' -> '25/12/2026'. */
  function conDiagonales(valor) {
    const digitos = valor.replace(/\D/g, "").slice(0, 8);
    return [digitos.slice(0, 2), digitos.slice(2, 4), digitos.slice(4)].filter(Boolean).join("/");
  }

  function abrirCalendario(entrada, boton) {
    if (flotante && flotante.ancla === boton) {
      cerrarFlotante();
      return;
    }
    const elegida = leerFecha(entrada.value);
    const hoy = new Date();
    let vista = new Date((elegida || hoy).getFullYear(), (elegida || hoy).getMonth(), 1);
    const calendario = crear('<div class="flotante calendario" role="dialog" aria-label="Calendario"></div>');

    function mismoDia(a, b) {
      return a && b && a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
    }

    function dibujar() {
      calendario.innerHTML = `
        <div class="cabeza">
          <button type="button" class="boton-icono" data-mover="-1" aria-label="Mes anterior">${icono("i-flecha-izq")}</button>
          <span class="mes">${MESES[vista.getMonth()]} ${vista.getFullYear()}</span>
          <button type="button" class="boton-icono" data-mover="1" aria-label="Mes siguiente">${icono("i-flecha")}</button>
        </div>
        <div class="dias"></div>`;
      const dias = $(".dias", calendario);
      DIAS.forEach((dia) => dias.append(texto(crear('<span class="dia-semana"></span>'), dia)));
      const desplazamiento = (vista.getDay() + 6) % 7; // la semana empieza el lunes
      for (let i = 0; i < desplazamiento; i += 1) dias.append(crear('<span class="dia fuera"></span>'));
      const ultimo = new Date(vista.getFullYear(), vista.getMonth() + 1, 0).getDate();
      for (let numero = 1; numero <= ultimo; numero += 1) {
        const fecha = new Date(vista.getFullYear(), vista.getMonth(), numero);
        const dia = texto(crear('<button type="button" class="dia"></button>'), String(numero));
        if (mismoDia(fecha, hoy)) dia.classList.add("hoy");
        if (mismoDia(fecha, elegida)) dia.classList.add("elegido");
        dia.addEventListener("click", () => {
          entrada.value = formatoFecha(fecha);
          cerrarFlotante();
          entrada.focus();
          programarCalculo();
        });
        dias.append(dia);
      }
      $$("[data-mover]", calendario).forEach((mover) =>
        mover.addEventListener("click", () => {
          vista = new Date(vista.getFullYear(), vista.getMonth() + Number(mover.dataset.mover), 1);
          dibujar();
        })
      );
    }

    dibujar();
    abrirFlotante(calendario, boton);
    const enfoque = $(".dia.elegido", calendario) || $(".dia.hoy", calendario) || $(".dia:not(.fuera)", calendario);
    if (enfoque) enfoque.focus();
  }

  // ----------------------------------------------------------------- panel
  function construirPorPersona() {
    const tabla = $("#por-persona");
    tabla.append(
      crear('<div class="enc"></div>'),
      crear('<div class="enc col-pvp">PVP</div>'),
      crear('<div class="enc col-desc"><span>Con descuento</span></div>')
    );
    config.tipos.forEach((tipo) => {
      const bloque = crear(`
        <div class="bloque-tipo" data-tipo="${tipo.clave}">
          <div class="nombre-tipo"></div>
          <div class="valor precio col-pvp"><span class="copiable" data-campo="pvp">$ 0.00</span></div>
          <div class="valor precio col-desc"><span class="copiable" data-campo="descuento">$ 0.00</span></div>
          <div class="cantidad" data-campo="cantidad">× 0</div>
          <div class="valor secundario col-pvp"><span class="copiable" data-campo="pvp_q">Q 0.00</span></div>
          <div class="valor secundario col-desc"><span class="copiable" data-campo="descuento_q">Q 0.00</span></div>
          <div></div>
          <div class="valor secundario col-pvp"><span class="copiable" data-campo="pvp_total">Total $ 0.00</span></div>
          <div class="valor secundario col-desc"><span class="copiable" data-campo="descuento_total">Total $ 0.00</span></div>
        </div>`);
      texto($(".nombre-tipo", bloque), tipo.nombre);
      tabla.append(bloque);
    });
  }

  function aplicarDescuento() {
    medirDescuento();
    $("#panel").classList.toggle("con-descuento", $("#con-descuento").checked);
  }

  /** Ancho que necesita la columna "Con descuento" para mostrar las cifras completas. */
  function medirDescuento() {
    const panel = $("#panel");
    const ancho = (selector) =>
      Math.ceil(Math.max(0, ...$$(selector, panel).map((elemento) => elemento.offsetWidth))) + 2;
    panel.style.setProperty("--ancho-descuento-abierto", `${ancho(".por-persona .col-desc > *")}px`);
    panel.style.setProperty("--ancho-descuento-total-abierto", `${ancho(".resumen-totales .col-desc > *")}px`);
  }

  // --------------------------------------------------------------- cálculo
  function leerEstado() {
    const personas = {};
    $$("#personas input").forEach((entrada) => {
      personas[entrada.dataset.tipo] = entrada.value;
    });
    return {
      personas,
      servicios: filas.map((fila) => {
        actualizarTotales(fila);
        const montos = {};
        CLAVES.concat("total").forEach((clave) => {
          montos[clave] = fila.entradas[clave].value;
        });
        const incluye = {};
        Object.entries(fila.marcas).forEach(([tipo, casilla]) => {
          incluye[tipo] = casilla.checked;
        });
        const servicio = { base: fila.base, subtipo: fila.subtipo ? fila.subtipo.value : null, montos, incluye };
        if (fila.extra) servicio.extra = true;
        if (fila.descripcion) servicio.descripcion = fila.descripcion.value.trim();
        if (fila.desglose) servicio.desglose = fila.desglose.leer();
        return servicio;
      }),
      redondear: $("#redondear").checked,
      repartir: repartiendo(),
      no_reembolsable: $("#no-reembolsable").checked,
      fecha_viaje: $("#fecha-viaje").value,
      fecha_cancelacion: $("#fecha-cancelacion").value,
      fecha_cancelacion_crucero: $("#fecha-cancelacion-crucero").value,
      ajuste_nuevo: $("#ajuste-nuevo").value,
      visacuotas: leerVisacuotas(),
    };
  }

  function programarCalculo() {
    clearTimeout(temporizador);
    temporizador = setTimeout(() => calcular(false), RETARDO_CALCULO_MS);
  }

  async function calcular(explicito) {
    clearTimeout(temporizador);
    temporizador = null;
    const mia = ++secuencia;
    const resultado = await api.calcular(leerEstado());
    if (mia !== secuencia || !resultado) return; // llegó otra respuesta más nueva

    if (resultado.monto_reserva !== undefined) poner($("#monto-reserva"), resultado.monto_reserva);
    if (resultado.monto_reserva_q !== undefined) poner($("#monto-reserva-q"), resultado.monto_reserva_q);
    if (resultado.servicios_reserva) mostrarServiciosReserva(resultado.servicios_reserva);
    if (resultado.pago) {
      mostrarPago(resultado.pago);
      mostrarPagoCrucero(resultado.pago);
    }
    $$(".fila-servicio .campo.invalido").forEach((campo) => campo.classList.remove("invalido"));

    if (!resultado.ok) {
      const campo = resultado.campo || {};
      if (campo.tipo === "monto" && filas[campo.fila]) {
        const entrada = filas[campo.fila].entradas[campo.clave];
        entrada.classList.add("invalido");
        if (explicito) entrada.focus();
      } else if (campo.tipo === "personas" && explicito) {
        $('#personas input[data-tipo="ADULTOS"]').focus();
      }
      if (explicito && resultado.mensaje) avisar(resultado.mensaje, "error");
      return;
    }
    mostrarResultados(resultado);
    if (explicito) await exigirPago();
  }

  /** Condiciones de pago obligatorias: devuelve false (y señala qué falta) si no están completas. */
  async function exigirPago() {
    const respuesta = await api.revisar_pago(leerEstado());
    if (!respuesta || respuesta.ok) return true;
    señalarPago(respuesta);
    return false;
  }

  function señalarPago(pendiente) {
    const campo = {
      cancelacion: $("#fecha-cancelacion"),
      cancelacion_crucero: $("#fecha-cancelacion-crucero"),
    }[pendiente.campo] || $("#fecha-viaje");
    campo.classList.remove("falta");
    void campo.offsetWidth; // reinicia la animación
    campo.classList.add("falta");
    $("#t-pago").scrollIntoView({ behavior: "smooth", block: "center" });
    const aviso = $(pendiente.campo === "cancelacion_crucero" ? "#aviso-crucero" : "#aviso-pago");
    aviso.className = "aviso-pago error";
    ponerAvisoPago(aviso, pendiente.mensaje);
    avisar(pendiente.mensaje, "error", 4200);
    campo.focus();
  }

  function mostrarPago(pago) {
    $("#bloque-fechas").classList.toggle("cerrado", !pago.visible);
    const campos = { viaje: $("#fecha-viaje"), cancelacion: $("#fecha-cancelacion") };
    // Una fecha a medio escribir no es un error todavía: se marca al salir del campo.
    const escribiendo = Boolean(pago.incompleta) && document.activeElement === campos[pago.campo];
    Object.entries(campos).forEach(([clave, campo]) =>
      campo.classList.toggle("invalido", pago.visible && !escribiendo && pago.campo === clave)
    );
    const aviso = $("#aviso-pago");
    if (!pago.visible) return;
    if (escribiendo) {
      aviso.className = "aviso-pago neutro";
      ponerAvisoPago(aviso, "Escribe la fecha completa: dd/mm/aaaa.");
      return;
    }
    aviso.className = `aviso-pago ${pago.tono}`;
    ponerAvisoPago(aviso, pago.texto, pago.plazo);
  }

  /** La casilla del crucero solo aparece si hay un servicio Cruceros y no es «No reembolsable». */
  function mostrarPagoCrucero(pago) {
    const crucero = pago.crucero || { visible: false };
    const visible = Boolean(pago.visible && crucero.visible);
    const bloque = $("#bloque-crucero");
    bloque.classList.toggle("cerrado", !visible);
    bloque.inert = !visible; // cerrado, su campo no recibe el foco con Tab
    const campo = $("#fecha-cancelacion-crucero");
    const escribiendo = Boolean(crucero.incompleta) && document.activeElement === campo;
    campo.classList.toggle("invalido", visible && !escribiendo && crucero.campo === "cancelacion_crucero");
    if (!visible) return;
    const aviso = $("#aviso-crucero");
    if (escribiendo) {
      aviso.className = "aviso-pago neutro";
      ponerAvisoPago(aviso, "Escribe la fecha completa: dd/mm/aaaa.");
      return;
    }
    aviso.className = `aviso-pago ${crucero.tono}`;
    ponerAvisoPago(aviso, crucero.texto, crucero.plazo);
  }

  /** Fecha límite de pago arriba y, en letra pequeña, el tiempo que queda para pagar. */
  function ponerAvisoPago(aviso, principal, secundario = "") {
    const clave = `${principal}|${secundario}`;
    if (aviso.dataset.contenido === clave) return;
    aviso.dataset.contenido = clave;
    aviso.replaceChildren(texto(crear("<strong></strong>"), principal));
    if (secundario) aviso.append(texto(crear("<small></small>"), secundario));
    if (primeraVez) return;
    aviso.classList.remove("cambio");
    void aviso.offsetWidth;
    aviso.classList.add("cambio");
  }

  /** Servicios que se pagan al reservar, cada uno con su monto. */
  function mostrarServiciosReserva(servicios) {
    const lista = $("#reserva-incluye");
    const clave = JSON.stringify(servicios);
    if (lista.dataset.contenido === clave) return;
    lista.dataset.contenido = clave;
    lista.replaceChildren(
      ...servicios.map((servicio) => {
        const item = crear('<li><span class="nombre"></span><span class="monto"></span></li>');
        texto($(".nombre", item), servicio.nombre);
        texto($(".monto", item), servicio.monto);
        return item;
      })
    );
    lista.hidden = servicios.length === 0;
  }

  /** Clic en una cifra: se copia tal como se ve ("$ 1,161.00" o "Q 9,149.00"). */
  async function copiarCifra(elemento) {
    const cifra = elemento.textContent.replace(/^Total\s+/, "").trim();
    if (!cifra || cifra === "—") return;
    const respuesta = await api.copiar_texto(cifra);
    if (!respuesta || !respuesta.ok) {
      avisar((respuesta && respuesta.mensaje) || "No se pudo copiar.", "error", 2500);
      return;
    }
    elemento.classList.remove("copiado");
    void elemento.offsetWidth;
    elemento.classList.add("copiado");
    avisar(`Copiado: ${cifra}`, "exito", 1300);
  }

  // ---------------------------------------------------------------- tema
  function aplicarTema(tema, animar = true) {
    const raiz = document.documentElement;
    const poner = () => {
      raiz.dataset.tema = tema;
    };
    if (animar) raiz.classList.add("tema-animado");
    if (animar && document.startViewTransition && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
      // Una sola foto del tema anterior que se funde con el nuevo: no recalcula cada elemento
      document.startViewTransition(poner);
    } else if (animar) {
      raiz.classList.add("cambiando-tema");
      poner();
      setTimeout(() => raiz.classList.remove("cambiando-tema"), 200);
    } else {
      poner();
    }
    try {
      localStorage.setItem("tema", tema);
    } catch (_) {
      /* sin almacenamiento en la ventana: queda solo la preferencia de Python */
    }
  }

  function alternarTema() {
    const nuevo = document.documentElement.dataset.tema === "oscuro" ? "claro" : "oscuro";
    aplicarTema(nuevo);
    api.guardar_tema(nuevo);
  }

  // ---------------------------------------------------------------- visacuotas
  const MAXIMO_CUOTAS = { BI: 18, OTROS: 12 };
  const RECARGO_CUOTAS = "5%";
  let bancoVisa = "BI";

  function leerVisacuotas() {
    return { activo: $("#visa-activo").checked, banco: bancoVisa, cuotas: $("#visa-cuotas").value };
  }

  function elegirBanco(banco, recalcular = true) {
    bancoVisa = banco;
    $$("#bloque-visacuotas .segmento").forEach((boton) => {
      const activo = boton.dataset.banco === banco;
      boton.classList.toggle("activo", activo);
      boton.setAttribute("aria-checked", String(activo));
    });
    dibujarEscala();
    if (recalcular) calcular(false);
  }

  /** Botones del 1 al máximo del banco; el elegido queda marcado. */
  function dibujarEscala() {
    const escala = $("#escala-cuotas");
    const actual = Number($("#visa-cuotas").value);
    escala.replaceChildren();
    for (let n = 1; n <= MAXIMO_CUOTAS[bancoVisa]; n++) {
      const boton = crear(`<button class="cuota" type="button" role="option">${n}</button>`);
      boton.setAttribute("aria-selected", String(n === actual));
      boton.classList.toggle("elegida", n === actual);
      escala.append(boton);
    }
  }

  function alternarEscala(abrir) {
    const abierta = abrir ?? $("#bloque-escala").classList.contains("cerrado");
    $("#bloque-escala").classList.toggle("cerrado", !abierta);
    $("#visa-escala").setAttribute("aria-expanded", String(abierta));
    $("#visa-escala").classList.toggle("abierto", abierta);
  }

  function cargarVisacuotas(datos) {
    const visa = datos || {};
    $("#visa-activo").checked = Boolean(visa.activo);
    $("#visa-cuotas").value = visa.cuotas || "";
    $("#bloque-visacuotas").classList.toggle("cerrado", !visa.activo);
    alternarEscala(false);
    elegirBanco(visa.banco === "OTROS" ? "OTROS" : "BI", false);
    mostrarVisacuotas({ activo: Boolean(visa.activo) });
  }

  function mostrarVisacuotas(visa) {
    const resultado = $("#resultado-visacuotas");
    const aviso = $("#aviso-cuotas");
    $("#bloque-visacuotas").classList.toggle("cerrado", !(visa && visa.activo));
    const cuotas = $("#visa-cuotas");
    $("#visa-cuotas").classList.toggle("invalido", Boolean(visa && visa.activo && cuotas.value && visa.cuotas === null));
    if (!visa || !visa.activo || !visa.cuotas) {
      resultado.hidden = true;
      aviso.hidden = !(visa && visa.activo && cuotas.value);
      if (!aviso.hidden) {
        aviso.className = "aviso-cuotas peligro";
        texto(aviso, "Escribe un número de cuotas entre 1 y 99.");
      }
      return;
    }
    resultado.hidden = false;
    $("#visa-fila-recargo").hidden = !visa.con_recargo;
    poner($("#visa-cuota"), visa.cuota);
    poner($("#visa-recargo"), visa.recargo);
    poner($("#visa-total"), visa.total);
    aviso.hidden = false;
    if (visa.con_recargo) {
      aviso.className = "aviso-cuotas alerta";
      texto(aviso, `Pasa de ${visa.maximo} cuotas: se agrega ${RECARGO_CUOTAS} de recargo.`);
    } else {
      aviso.className = "aviso-cuotas exito";
      texto(aviso, `Hasta ${visa.maximo} cuotas sin recargo.`);
    }
  }

  function conectarVisacuotas() {
    $("#visa-activo").addEventListener("change", () => {
      $("#bloque-visacuotas").classList.toggle("cerrado", !$("#visa-activo").checked);
      calcular(false);
    });
    $$("#bloque-visacuotas .segmento").forEach((boton) =>
      boton.addEventListener("click", () => elegirBanco(boton.dataset.banco))
    );
    const cuotas = $("#visa-cuotas");
    cuotas.addEventListener("input", () => {
      cuotas.value = cuotas.value.replace(/\D/g, "").slice(0, 2);
      dibujarEscala();
      programarCalculo();
    });
    $("#visa-escala").addEventListener("click", () => alternarEscala());
    $("#escala-cuotas").addEventListener("click", (evento) => {
      const boton = evento.target.closest(".cuota");
      if (!boton) return;
      cuotas.value = boton.textContent;
      dibujarEscala();
      alternarEscala(false);
      calcular(false);
    });
    dibujarEscala();
  }

  function mostrarResultados(resultado) {
    Object.entries(resultado.por_persona).forEach(([tipo, valores]) => {
      const bloque = $(`#por-persona .bloque-tipo[data-tipo="${tipo}"]`);
      if (!bloque) return;
      Object.entries(valores).forEach(([campo, valor]) => poner($(`[data-campo="${campo}"]`, bloque), valor));
    });
    poner($("#total-pvp"), resultado.totales.pvp);
    poner($("#total-pvp-q"), resultado.totales.pvp_q);
    poner($("#total-descuento"), resultado.totales.descuento);
    poner($("#total-descuento-q"), resultado.totales.descuento_q);
    mostrarVisacuotas(resultado.visacuotas);
    poner($("#ajuste-actual"), resultado.ajuste.actual);
    poner($("#ajuste-diferencia"), resultado.ajuste.diferencia);
    (resultado.reparto || []).forEach((valores, indice) => dibujarReparto(filas[indice], valores));
    dibujarAvisos(resultado.avisos || []);
    medirDescuento();
    dibujarDesglose(resultado.desglose);
  }

  /** Franja amarilla debajo del servicio con una cotización atípica. */
  let ultimosAvisos = [];

  function dibujarAvisos(avisos) {
    ultimosAvisos = avisos;
    // Mientras se escribe en un servicio no se le avisa nada: se espera a salir de la fila.
    const enEdicion = filas.find((fila) => fila.elemento.contains(document.activeElement));
    const nuevos = new Map(
      avisos.filter((aviso) => filas[aviso.fila] !== enEdicion).map((aviso) => [filas[aviso.fila], aviso])
    );
    filas.forEach((fila) => {
      const aviso = nuevos.get(fila);
      const actual = fila.elemento.nextElementSibling;
      const tiene = actual && actual.classList.contains("aviso-fila") ? actual : null;
      Object.values(fila.entradas).forEach((entrada) =>
        entrada.classList.toggle("alerta", Boolean(aviso) && entrada.dataset.clave === aviso.clave)
      );
      if (fila.selector) fila.selector.classList.toggle("alerta", Boolean(aviso) && aviso.campo === "subtipo");
      if (!aviso) {
        if (tiene) tiene.remove();
        return;
      }
      const franja = tiene || crear(`<div class="aviso-fila" role="status">${icono("i-alerta")}<span></span></div>`);
      texto($("span", franja), aviso.mensaje);
      if (!tiene) fila.elemento.after(franja);
    });
    $$("#cuerpo-servicios .aviso-fila").forEach((franja) => {
      const anterior = franja.previousElementSibling;
      if (!anterior || !filas.some((fila) => fila.elemento === anterior) || !nuevos.has(filas.find((f) => f.elemento === anterior))) {
        franja.remove();
      }
    });
  }

  function dibujarReparto(fila, valores) {
    if (!fila) return;
    const etiquetas = Object.entries(valores).map(([tipo, valor]) => `${NOMBRE_SINGULAR[tipo]}|${valor}`);
    if (fila.reparto.dataset.valores === etiquetas.join(";")) return;
    fila.reparto.dataset.valores = etiquetas.join(";");
    fila.reparto.innerHTML = "";
    etiquetas.forEach((etiqueta) => {
      const [nombre, valor] = etiqueta.split("|");
      const chip = crear('<span class="chip"><span></span> <b></b></span>');
      texto(chip.firstElementChild, nombre);
      texto(chip.lastElementChild, valor);
      fila.reparto.append(chip);
    });
  }

  function dibujarDesglose(desglose) {
    const contenedor = $("#contenido-desglose");
    contenedor.innerHTML = "";
    if (!desglose.grupos.length) {
      contenedor.append(texto(crear('<div class="desglose-vacio"></div>'), "Todavía no hay montos para mostrar."));
      return;
    }
    const tabla = crear("<table class=\"tabla-desglose\"><thead><tr></tr></thead><tbody></tbody></table>");
    const COLUMNAS = desglose.encabezados.length;
    desglose.encabezados.forEach((titulo) => $("thead tr", tabla).append(texto(document.createElement("th"), titulo)));
    const cuerpo = $("tbody", tabla);
    const separador = () => crear(`<tr class="separador"><td colspan="${COLUMNAS}"></td></tr>`);
    desglose.grupos.forEach((grupo, indice) => {
      if (indice) cuerpo.append(separador());
      const encabezado = crear(`<tr class="grupo"><td colspan="${COLUMNAS}"></td></tr>`);
      texto($("td", encabezado), grupo.nombre);
      cuerpo.append(encabezado);
      grupo.renglones.forEach((renglon) => {
        const fila = document.createElement("tr");
        fila.append(texto(document.createElement("td"), renglon.concepto));
        renglon.valores.forEach((valor, columna) => {
          const celda = texto(document.createElement("td"), valor);
          celda.className = columna >= 2 ? "pvp" : "";
          fila.append(celda);
        });
        cuerpo.append(fila);
      });
    });
    cuerpo.append(separador());
    const total = crear('<tr class="total"><td>TOTAL</td></tr>');
    desglose.totales.forEach((valor) => total.append(texto(document.createElement("td"), valor)));
    cuerpo.append(total);
    contenedor.append(tabla);
  }

  /** Mensaje con los costos para Reservas: se puede editar antes de copiarlo. */
  async function generarMensaje() {
    const boton = $("#boton-mensaje");
    await conCarga(boton, async () => {
      if (temporizador) await calcular(false);
      const estado = estadoCompleto();
      const respuesta = await api.generar_mensaje(estado);
      if (!respuesta || !respuesta.ok) {
        avisar((respuesta && respuesta.mensaje) || "No se pudo generar el mensaje.", "error", 3200);
        return;
      }
      mostrarMensaje(respuesta.mensaje);
    });
  }

  function mostrarMensaje(mensaje) {
    const contenido = crear(`
      <div class="mensaje-reservas">
        <textarea class="campo texto-mensaje" id="texto-mensaje" spellcheck="false" aria-label="Mensaje para Reservas"></textarea>
        <p class="nota">Son costos netos: sirve para el equipo, no para el cliente. Puedes editarlo antes de copiarlo.</p>
      </div>`);
    const area = $("textarea", contenido);
    area.value = mensaje;
    area.rows = Math.min(14, mensaje.split("\n").length + 1);
    abrirDialogo({
      titulo: "Mensaje de presupuesto",
      icono: "i-mensaje",
      clase: "dialogo-mensaje",
      contenido,
      enfocar: area,
      botones: [
        { texto: "Cerrar" },
        {
          texto: "Copiar mensaje",
          clase: "primario",
          accion: async (cerrar) => {
            const respuesta = await api.copiar_mensaje(area.value);
            if (!respuesta || !respuesta.ok) {
              avisar((respuesta && respuesta.mensaje) || "No se pudo copiar.", "error", 3200);
              return;
            }
            avisar("Mensaje copiado", "exito", 1500);
            cerrar();
          },
        },
      ],
    });
  }

  function alternarDesglose() {
    const boton = $("#boton-desglose");
    const abrir = boton.getAttribute("aria-expanded") !== "true";
    boton.setAttribute("aria-expanded", String(abrir));
    texto($("span", boton), abrir ? "Ocultar presupuesto" : "Ver presupuesto");
    $("#bloque-desglose").classList.toggle("cerrado", !abrir);
  }

  function alternarHerramientas() {
    const boton = $("#boton-herramientas");
    const abrir = boton.getAttribute("aria-expanded") !== "true";
    boton.setAttribute("aria-expanded", String(abrir));
    const bloque = $("#bloque-herramientas");
    bloque.classList.toggle("cerrado", !abrir);
    bloque.inert = !abrir; // cerradas, sus campos no reciben el foco con Tab
  }

  function limpiar() {
    cerrarFlotante(true);
    negociacionActual = null;
    $$("#personas input").forEach((entrada) => {
      entrada.value = entrada.dataset.tipo === "ADULTOS" ? "1" : "0";
    });
    filas.filter((fila) => !fila.fijo).forEach(quitarFila);
    filas.forEach((fila) => {
      Object.values(fila.entradas).forEach((entrada) => {
        entrada.value = "$ 0.00";
        entrada.classList.remove("invalido");
      });
      if (fila.desglose) fila.desglose.limpiar();
    });
    $("#redondear").checked = true;
    $("#repartir").checked = Boolean(config.repartir_por_defecto);
    aplicarReparto(false);
    $("#con-descuento").checked = false;
    aplicarDescuento();
    $("#no-reembolsable").checked = false;
    $("#fecha-viaje").value = "";
    $("#fecha-cancelacion").value = "";
    $("#fecha-cancelacion-crucero").value = "";
    $("#ajuste-nuevo").value = "";
    cargarVisacuotas(null);
    $("#convertir-q").value = "";
    $("#convertir-q").classList.remove("invalido");
    window.__ponerOrigenConversion?.("GTQ");
    texto($("#convertir-usd"), "$ 0.00");
    actualizarColumnas();
    calcular(false);
    const adultos = $('#personas input[data-tipo="ADULTOS"]');
    adultos.focus();
    adultos.select();
  }

  // ---------------------------------------------------------------- captura
  /** La captura se dibuja con la escala más alta que quepa (hasta 8x): las pequeñas ganan píxeles y las muy grandes bajan para no pasar los topes de lado y de área. */
  const ESCALA_CAPTURA = 8;
  const PIXELES_MAXIMOS = 36000000;
  const LADO_MAXIMO = 6900;
  // Ancho con el que se dibuja cada captura, para que salga casi cuadrada sin importar el tamaño de la ventana
  const ANCHO_VENTANA_CAPTURA = { completa: 2240, calculo: 1800, presupuesto: 1440 };
  const ANCHO_BASE_CALCULO = 1240;
  const ANCHO_MAXIMO_CALCULO = 1800;
  const ANCHO_PRESUPUESTO = 820;
  const ANCHO_DOS_COLUMNAS = 1500;
  const ENCABEZADO_PRESUPUESTO = 110;
  const ESCALA_PREVIA = 0.2;

  function escalaCaptura(ancho, alto) {
    const porArea = Math.sqrt(PIXELES_MAXIMOS / (ancho * alto));
    const porLado = LADO_MAXIMO / Math.max(ancho, alto);
    return Math.max(0.5, Math.min(ESCALA_CAPTURA, porArea, porLado));
  }

  /** Dibuja la captura: una pasada pequeña mide el tamaño real y la definitiva usa la escala que cabe. */
  async function dibujarCaptura(objetivo, parte) {
    const opciones = {
      backgroundColor: getComputedStyle(document.body).getPropertyValue("--lienzo").trim() || "#EEF2F6",
      logging: false,
      windowWidth: ANCHO_VENTANA_CAPTURA[parte],
      onclone: (documento) => prepararCaptura(documento, parte),
    };
    const previo = await window.html2canvas(objetivo, { ...opciones, scale: ESCALA_PREVIA });
    const escala = escalaCaptura(previo.width / ESCALA_PREVIA, previo.height / ESCALA_PREVIA);
    return window.html2canvas(objetivo, { ...opciones, scale: escala });
  }

  const PARTES_CAPTURA = [
    ["completa", "Completa", "Cálculo y presupuesto"],
    ["calculo", "Solo cálculo", "Personas, servicios y condiciones de pago"],
    ["presupuesto", "Solo presupuesto", "La tabla con costos netos y PVP"],
  ];

  function capturar(parte = "completa") {
    return conCarga($("#boton-captura"), () => hacerCaptura(parte));
  }

  function abrirMenuCaptura() {
    const ancla = $("#boton-captura-opciones");
    if (flotante && flotante.ancla === ancla) {
      cerrarFlotante();
      return;
    }
    const menu = crear(`<div class="flotante menu-captura" role="menu"></div>`);
    PARTES_CAPTURA.forEach(([parte, nombre, detalle]) => {
      const opcion = crear(
        `<button type="button" class="opcion-captura" role="menuitem"><strong></strong><span></span></button>`
      );
      $("strong", opcion).textContent = nombre;
      $("span", opcion).textContent = detalle;
      opcion.addEventListener("click", () => {
        cerrarFlotante(true);
        capturar(parte);
      });
      menu.append(opcion);
    });
    ancla.setAttribute("aria-expanded", "true");
    abrirFlotante(menu, ancla);
    $("button", menu).focus();
  }

  async function hacerCaptura(parte = "completa") {
    const boton = $("#boton-captura");
    if (boton.disabled) return;
    if (!(await exigirPago())) return;
    boton.disabled = true;
    cerrarFlotante(true);
    ocultarAyuda();
    try {
      const objetivo = parte === "presupuesto" ? $("#tarjeta-desglose") : $("#app");
      const lienzo = await dibujarCaptura(objetivo, parte);
      const respuesta = await api.copiar_captura(lienzo.toDataURL("image/png"), {
        parte,
        estado: estadoCompleto(),
        referencia: negociacionActual ? negociacionActual.referencia : "",
        negociacion: negociacionActual ? negociacionActual.negociacion : "",
      });
      if (respuesta && respuesta.ok) {
        if (respuesta.copiada && respuesta.archivo) avisar(`Captura copiada y guardada · ${respuesta.archivo}`, "exito", 3200);
        else if (respuesta.archivo) avisar(`Captura guardada (no se pudo copiar) · ${respuesta.archivo}`, "error", 4000);
        else avisar("Captura copiada (no se pudo guardar el archivo)", "error", 4000);
        boton.classList.add("hecho");
        boton.innerHTML = icono("i-check");
        setTimeout(() => {
          boton.classList.remove("hecho");
          boton.innerHTML = icono("i-camara");
        }, 1200);
      } else {
        avisar((respuesta && respuesta.mensaje) || "No se pudo copiar la captura.", "error", 3500);
      }
    } catch (error) {
      reportar(error && error.stack ? error.stack : error);
      avisar("No se pudo copiar la captura.", "error", 3500);
    } finally {
      boton.disabled = false;
    }
  }

  /** Copia toda la cotización como texto para pegarla en otra calculadora. */
  function copiarDatos() {
    return conCarga($("#boton-copiar-datos"), copiarCalculo);
  }

  async function copiarCalculo() {
    cerrarFlotante(true);
    const respuesta = await api.copiar_datos(estadoCompleto());
    if (!respuesta || !respuesta.ok) {
      avisar((respuesta && respuesta.mensaje) || "No se pudieron copiar los datos.", "error", 3500);
      return;
    }
    const boton = $("#boton-copiar-datos");
    boton.classList.add("hecho");
    boton.innerHTML = icono("i-check");
    setTimeout(() => {
      boton.classList.remove("hecho");
      boton.innerHTML = icono("i-copiar");
    }, 1200);
    avisar("Datos copiados: pégalos en otra calculadora con el botón de pegar.", "exito", 3200);
  }

  /** Pega los datos copiados desde otra calculadora (pide confirmar si ya hay datos escritos). */
  function pegarDatos() {
    return conCarga($("#boton-pegar"), pegarCalculo);
  }

  async function pegarCalculo() {
    if (hayDialogo()) return;
    cerrarFlotante(true);
    const respuesta = await api.pegar_datos();
    if (!respuesta || !respuesta.ok) {
      avisar((respuesta && respuesta.mensaje) || "No se pudieron pegar los datos.", "error", 4000);
      return;
    }
    if (hayDatos()) {
      const aceptado = await confirmar({
        titulo: "¿Pegar los datos copiados?",
        mensaje: "Se reemplaza lo que tienes escrito en esta calculadora por los datos copiados.",
        aceptar: "Pegar",
      });
      if (!aceptado) return;
    }
    restaurarEstado(respuesta.estado);
    avisar("Datos pegados: cambia lo que necesites.", "exito", 3000);
  }

  /** Ajusta el clon que dibuja html2canvas para que se vea igual que la pantalla. */
  function prepararCaptura(documento, parte = "completa") {
    const ventana = documento.defaultView;
    documento.getElementById("app").classList.add("capturando");
    if (parte === "calculo") {
      documento.getElementById("tarjeta-desglose").remove();
      ensancharCalculo(documento);
    } else {
      // El desglose sale en la captura aunque esté plegado en la pantalla
      documento.getElementById("bloque-desglose").classList.remove("cerrado");
      const botonDesglose = documento.getElementById("boton-desglose");
      if (botonDesglose) botonDesglose.remove();
    }

    // html2canvas no resuelve <use>: se copia el dibujo del símbolo dentro de cada ícono
    // y se fijan los colores calculados, porque el SVG se dibuja aparte, sin la hoja de estilos.
    documento.querySelectorAll("#app svg use").forEach((uso) => {
      const svg = uso.closest("svg");
      const simbolo = documento.getElementById((uso.getAttribute("href") || "").slice(1));
      if (simbolo) {
        svg.setAttribute("viewBox", simbolo.getAttribute("viewBox"));
        Array.from(simbolo.childNodes).forEach((nodo) => {
          const copia = nodo.cloneNode(true);
          // html2canvas ya les copió estilos calculados fuera del ícono (relleno negro): se quitan
          if (copia.nodeType === 1) {
            copia.removeAttribute("style");
            copia.querySelectorAll("[style]").forEach((hijo) => hijo.removeAttribute("style"));
          }
          svg.append(copia);
        });
      }
      uso.remove();
    });
    documento.querySelectorAll("#app svg").forEach((svg) => {
      const estilo = ventana.getComputedStyle(svg);
      svg.setAttribute("width", parseFloat(estilo.width) || 16);
      svg.setAttribute("height", parseFloat(estilo.height) || 16);
      [
        ["stroke", estilo.stroke],
        ["fill", estilo.fill],
        ["stroke-width", estilo.strokeWidth],
        ["stroke-linecap", estilo.strokeLinecap],
        ["stroke-linejoin", estilo.strokeLinejoin],
        ["stroke-dasharray", estilo.strokeDasharray],
        ["stroke-dashoffset", estilo.strokeDashoffset],
      ].forEach(([atributo, valor]) => {
        if (valor) svg.setAttribute(atributo, valor);
      });
      // Como imagen se dibuja siempre; como SVG suelto html2canvas a veces lo omite.
      const copia = svg.cloneNode(true);
      copia.removeAttribute("style");
      copia.removeAttribute("class");
      copia.setAttribute("xmlns", "http://www.w3.org/2000/svg");
      const imagen = documento.createElement("img");
      imagen.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(copia.outerHTML)}`;
      imagen.width = parseFloat(estilo.width) || 16;
      imagen.height = parseFloat(estilo.height) || 16;
      imagen.style.cssText = `display:block;flex:none;width:${imagen.width}px;height:${imagen.height}px;position:relative;z-index:1`;
      svg.replaceWith(imagen);
    });

    // La lista de Misceláneos también se pinta como caja con su texto, sin la flecha.
    documento.querySelectorAll("#app .selector-boton").forEach((boton) => {
      const caja = documento.createElement("div");
      const estilo = ventana.getComputedStyle(boton);
      caja.className = `${boton.className} campo-captura`;
      caja.style.width = estilo.width;
      caja.style.height = estilo.height;
      caja.textContent = boton.textContent.trim();
      boton.replaceWith(caja);
    });

    // Los campos se cambian por cajas con el mismo aspecto: html2canvas no centra bien su texto.
    documento.querySelectorAll("#app input:not([type=checkbox]), #app select").forEach((campo) => {
      const caja = documento.createElement("div");
      const estilo = ventana.getComputedStyle(campo);
      caja.className = `${campo.className} campo-captura`;
      caja.style.width = estilo.width;
      caja.style.height = estilo.height;
      let valor = campo.tagName === "SELECT" ? (campo.options[campo.selectedIndex] || {}).text || "" : campo.value;
      if (!valor && campo.placeholder) {
        valor = campo.placeholder;
        caja.classList.add("marcador");
      }
      caja.textContent = valor;
      if (estilo.textAlign === "right" || estilo.textAlign === "end") caja.classList.add("derecha");
      if (estilo.textAlign === "center") caja.classList.add("centro");
      campo.replaceWith(caja);
    });

    if (parte === "completa") disponerCompleta(documento);
    else if (parte === "presupuesto") formarPresupuesto(documento);
  }

  /** El cálculo se ensancha cuando es largo, para que la imagen no quede alta. */
  function ensancharCalculo(documento) {
    const app = documento.getElementById("app");
    app.style.width = `${ANCHO_BASE_CALCULO}px`;
    const alto = app.offsetHeight;
    app.style.width = `${Math.min(ANCHO_MAXIMO_CALCULO, Math.max(ANCHO_BASE_CALCULO, alto))}px`;
  }

  /** Presupuesto debajo del cálculo o a su derecha: se queda con la disposición más cercana a un cuadrado. */
  function disponerCompleta(documento) {
    const app = documento.getElementById("app");
    const tarjeta = documento.getElementById("tarjeta-desglose");
    const principal = documento.getElementById("principal");
    const medir = (ancho) => {
      app.style.width = `${ancho}px`;
      return app.offsetHeight / ancho;
    };
    // Una imagen alta se penaliza más: es la que Bitrix24 manda como archivo
    const desviacion = (proporcion) => (proporcion > 1 ? Math.log(proporcion) * 1.5 : -Math.log(proporcion));
    const apilada = medir(1440);
    documento.querySelector(".cuerpo").append(tarjeta);
    tarjeta.style.cssText = `flex:none;width:${ANCHO_PRESUPUESTO}px;align-self:flex-start;margin:0`;
    const lado = medir(ANCHO_VENTANA_CAPTURA.completa);
    if (desviacion(apilada) <= desviacion(lado)) {
      principal.append(tarjeta);
      tarjeta.removeAttribute("style");
      medir(1440);
    }
  }

  /** Ancho del presupuesto solo: más angosto si es corto y en dos columnas si es muy largo. */
  function formarPresupuesto(documento) {
    const tarjeta = documento.getElementById("tarjeta-desglose");
    const fijar = (ancho) => (tarjeta.style.cssText = `width:${ancho}px;max-width:none;flex:none`);
    fijar(ANCHO_PRESUPUESTO);
    const alto = tarjeta.offsetHeight;
    // Con dos columnas la altura baja a la mitad más el encabezado; se elige la forma más cercana a un cuadrado
    const desviacion = (proporcion) => (proporcion > 1 ? Math.log(proporcion) * 1.5 : -Math.log(proporcion));
    const altoDos = (alto - ENCABEZADO_PRESUPUESTO) / 2 + ENCABEZADO_PRESUPUESTO;
    if (desviacion(alto / ANCHO_PRESUPUESTO) <= desviacion(altoDos / ANCHO_DOS_COLUMNAS)) {
      fijar(Math.min(ANCHO_PRESUPUESTO, Math.max(700, alto)));
      return;
    }
    const tabla = documento.querySelector("#contenido-desglose .tabla-desglose");
    const filas = Array.from(tabla.querySelectorAll("tbody tr"));
    const total = filas.pop();
    const bloques = [];
    filas.forEach((fila) => {
      if (fila.classList.contains("grupo")) bloques.push([]);
      if (bloques.length && !fila.classList.contains("separador")) bloques[bloques.length - 1].push(fila);
    });
    const columnas = tabla.querySelectorAll("thead th").length;
    const separador = () => {
      const fila = documento.createElement("tr");
      fila.className = "separador";
      fila.append(Object.assign(documento.createElement("td"), { colSpan: columnas }));
      return fila;
    };
    const mitad = bloques.reduce((suma, bloque) => suma + bloque.length, 0) / 2;
    const segunda = tabla.cloneNode(true);
    [tabla, segunda].forEach((parte) => parte.querySelector("tbody").replaceChildren());
    let contadas = 0;
    bloques.forEach((bloque) => {
      const destino = contadas < mitad ? tabla : segunda;
      const cuerpo = destino.querySelector("tbody");
      if (cuerpo.children.length) cuerpo.append(separador());
      bloque.forEach((fila) => cuerpo.append(fila));
      contadas += bloque.length;
    });
    segunda.querySelector("tbody").append(total);
    const envoltura = documento.createElement("div");
    envoltura.style.cssText = "display:flex;gap:20px;align-items:flex-start";
    tabla.replaceWith(envoltura);
    envoltura.append(tabla, segunda);
    [tabla, segunda].forEach((parte) => (parte.style.cssText = "flex:1;min-width:0"));
    fijar(ANCHO_DOS_COLUMNAS);
  }

  window.__prepararCaptura = prepararCaptura; // usado por las pruebas de la vista previa

  // -------------------------------------------------------- ayudas y avisos
  let ayudaObjetivo = null;
  let ayudaTemporizador = null;

  function mostrarAyuda(objetivo) {
    if (flotante && flotante.ancla === objetivo) return; // con su lista abierta, el botón no necesita globo
    const ayuda = $("#ayuda");
    ayuda.textContent = objetivo.dataset.ayuda;
    const caja = objetivo.getBoundingClientRect();
    ayuda.style.left = "0px";
    ayuda.style.top = "0px";
    ayuda.classList.add("visible");
    const ancho = ayuda.offsetWidth;
    const alto = ayuda.offsetHeight;
    let arriba = caja.bottom + 8;
    if (arriba + alto > window.innerHeight - 6) arriba = caja.top - alto - 8;
    const izquierda = Math.min(Math.max(6, caja.left + caja.width / 2 - ancho / 2), window.innerWidth - ancho - 6);
    ayuda.style.left = `${izquierda}px`;
    ayuda.style.top = `${arriba}px`;
  }

  function ocultarAyuda() {
    clearTimeout(ayudaTemporizador);
    ayudaObjetivo = null;
    $("#ayuda").classList.remove("visible");
  }

  document.addEventListener("mouseover", (evento) => {
    const objetivo = evento.target.closest("[data-ayuda]");
    if (objetivo === ayudaObjetivo) return;
    ocultarAyuda();
    if (!objetivo || !objetivo.dataset.ayuda) return;
    ayudaObjetivo = objetivo;
    ayudaTemporizador = setTimeout(() => mostrarAyuda(objetivo), RETARDO_AYUDA_MS);
  });
  document.addEventListener("mouseleave", ocultarAyuda);
  document.addEventListener("mousedown", ocultarAyuda, true);

  function avisar(mensaje, tipo = "info", duracion = 2600) {
    const contenedor = $("#avisos");
    while (contenedor.children.length >= 3) contenedor.firstElementChild.remove();
    const simbolo = tipo === "exito" ? "i-check" : tipo === "error" ? "i-alerta" : "i-alerta";
    const aviso = crear(`<div class="aviso ${tipo}" role="status">${icono(simbolo)}<span></span></div>`);
    texto($("span", aviso), mensaje);
    contenedor.append(aviso);
    setTimeout(() => {
      aviso.classList.add("saliendo");
      aviso.addEventListener("animationend", () => aviso.remove(), { once: true });
      setTimeout(() => aviso.remove(), 400);
    }, duracion);
  }

  // --------------------------------------------------------------- diálogos
  function abrirDialogo({ titulo, contenido, botones = [], cerrable = true, clase = "", icono: simbolo = "", botonCerrar = false, alTeclear = null, enfocar = null }) {
    const capa = crear('<div class="capa-modal"><div class="dialogo" role="dialog" aria-modal="true"><div class="cab-dialogo"><h2></h2></div><div class="contenido-dialogo"></div><div class="acciones"></div></div></div>');
    const dialogo = $(".dialogo", capa);
    if (clase) dialogo.classList.add(...clase.split(" "));
    texto($("h2", capa), titulo);
    if (simbolo) $(".cab-dialogo", capa).prepend(crear(icono(simbolo)));
    const zona = $(".contenido-dialogo", capa);
    if (typeof contenido === "string") zona.append(texto(document.createElement("p"), contenido));
    else if (contenido) zona.append(contenido);
    const anterior = document.activeElement;
    let cerrado = false;

    function cerrar() {
      if (cerrado) return;
      cerrado = true;
      dialogosAbiertos.splice(dialogosAbiertos.indexOf(cerrar), 1);
      capa.classList.add("cerrando");
      const retirar = () => capa.remove();
      capa.addEventListener("animationend", retirar, { once: true });
      setTimeout(retirar, 400);
      document.removeEventListener("keydown", teclas, true);
      if (anterior && document.contains(anterior)) anterior.focus();
    }

    function teclas(evento) {
      // Con dos ventanas abiertas, solo responde la de arriba.
      const abiertas = $$(".capa-modal:not(.cerrando)");
      if (abiertas[abiertas.length - 1] !== capa) return;
      if (alTeclear && alTeclear(evento, cerrar)) {
        evento.preventDefault();
      } else if (evento.key === "Escape" && cerrable) {
        evento.preventDefault();
        cerrar();
      } else if (evento.key === "Tab") {
        const enfocables = $$("button:not([disabled]), input", dialogo).filter((e) => e.offsetParent !== null);
        if (!enfocables.length) return;
        const primero = enfocables[0];
        const ultimo = enfocables[enfocables.length - 1];
        if (evento.shiftKey && document.activeElement === primero) {
          evento.preventDefault();
          ultimo.focus();
        } else if (!evento.shiftKey && document.activeElement === ultimo) {
          evento.preventDefault();
          primero.focus();
        }
      } else if (teclaCtrl(evento) && !["c", "v", "x", "a", "z", "y"].includes(evento.key.toLowerCase())) {
        evento.preventDefault(); // los atajos de la calculadora no actúan detrás de la ventana
      }
    }

    if (botonCerrar && cerrable) {
      const x = crear(`<button type="button" class="boton-icono cerrar-dialogo" aria-label="Cerrar" data-ayuda="Cerrar · Esc">${icono("i-cerrar")}</button>`);
      x.addEventListener("click", cerrar);
      $(".cab-dialogo", capa).append(x);
    }
    const botonesCreados = botones.map((definicion) => {
      const boton = texto(crear(`<button type="button" class="boton ${definicion.clase || "suave"}"></button>`), definicion.texto);
      if (definicion.atajo) boton.append(texto(crear('<span class="atajo-boton"></span>'), definicion.atajo));
      boton.addEventListener("click", () => (definicion.accion ? conCarga(boton, () => definicion.accion(cerrar, boton)) : cerrar()));
      $(".acciones", capa).append(boton);
      return boton;
    });
    if (!botones.length) $(".acciones", capa).remove();
    document.addEventListener("keydown", teclas, true);
    dialogosAbiertos.push(cerrar);
    ocultarAyuda();
    document.body.append(capa);
    const principal = enfocar || $(".boton.primario", capa) || $("button", capa);
    if (principal) principal.focus();
    return { capa, dialogo, cerrar, botones: botonesCreados };
  }

  const dialogosAbiertos = [];

  function cerrarDialogos() {
    dialogosAbiertos.slice().reverse().forEach((cerrar) => cerrar());
  }

  function hayDialogo() {
    return Boolean($(".capa-modal:not(.cerrando)"));
  }

  /** Pregunta antes de algo que no se puede deshacer. Devuelve una promesa con true/false. */
  function confirmar({ titulo, mensaje, aceptar = "Aceptar", peligro = false }) {
    return new Promise((resolver) => {
      let respondido = false;
      const { capa } = abrirDialogo({
        titulo,
        contenido: mensaje,
        clase: "medio",
        botones: [
          { texto: "Cancelar", clase: "suave", accion: (cerrar) => { respondido = true; resolver(false); cerrar(); } },
          { texto: aceptar, clase: peligro ? "peligro" : "primario", accion: (cerrar) => { respondido = true; resolver(true); cerrar(); } },
        ],
      });
      new MutationObserver((_, observador) => {
        if (!document.body.contains(capa) || capa.classList.contains("cerrando")) {
          observador.disconnect();
          if (!respondido) resolver(false);
        }
      }).observe(capa, { attributes: true, attributeFilter: ["class"] });
    });
  }

  function mostrarNovedades(notas) {
    const contenido = document.createElement("div");
    notas.secciones.forEach((seccion) => {
      contenido.append(texto(document.createElement("h3"), seccion.titulo));
      const lista = document.createElement("ul");
      seccion.elementos.forEach((elemento) => {
        const item = crear('<li><span class="vineta"></span><span></span></li>');
        texto(item.firstElementChild, seccion.vineta);
        texto(item.lastElementChild, elemento);
        lista.append(item);
      });
      contenido.append(lista);
    });
    abrirDialogo({
      titulo: `¡Actualización v${notas.version}!`,
      contenido,
      botones: [{ texto: "Entendido", clase: "primario" }],
    });
  }

  async function revisarActualizacion() {
    const info = await api.buscar_actualizacion();
    if (!info || !info.version) return;
    abrirDialogo({
      titulo: "Actualización disponible",
      contenido: `Hay una versión nueva (${info.version}).\nTu versión es la ${info.actual}.\n\n¿Quieres actualizar ahora?`,
      botones: [
        { texto: "Ahora no", clase: "suave" },
        {
          texto: "Actualizar",
          clase: "primario",
          accion: (cerrar) => {
            cerrar();
            descargarActualizacion(info);
          },
        },
      ],
    });
  }

  function descargarActualizacion(info) {
    const contenido = crear('<div><div class="progreso"><div class="relleno"></div></div><div class="porcentaje">0 %</div></div>');
    const { cerrar } = abrirDialogo({
      titulo: `Descargando la versión ${info.version}…`,
      contenido,
      cerrable: false,
    });
    const relleno = $(".relleno", contenido);
    const porcentaje = $(".porcentaje", contenido);

    function fallo(mensaje) {
      cerrar();
      abrirDialogo({ titulo: "Actualización", contenido: mensaje, botones: [{ texto: "Entendido", clase: "primario" }] });
    }

    async function seguir(estado) {
      if (estado.estado === "error") {
        fallo(estado.mensaje);
        return;
      }
      const avance = Math.round((estado.progreso || 0) * 100);
      relleno.style.width = `${avance}%`;
      porcentaje.textContent = `${avance} %`;
      if (estado.estado === "listo") {
        porcentaje.textContent = "Instalando…";
        const resultado = await api.instalar_actualizacion();
        if (!resultado || !resultado.ok) fallo((resultado && resultado.mensaje) || "No se pudo instalar la actualización.");
        return;
      }
      setTimeout(async () => seguir(await api.estado_descarga()), SONDEO_DESCARGA_MS);
    }

    api.descargar_actualizacion().then(seguir);
  }


  // ------------------------------------------------------------- historial
  function estadoCompleto() {
    return { ...leerEstado(), con_descuento: $("#con-descuento").checked };
  }

  function ponerInsignia(cantidad) {
    const insignia = $("#insignia-historial");
    const antes = insignia.textContent;
    insignia.hidden = !cantidad;
    texto(insignia, String(cantidad || 0));
    if (antes !== insignia.textContent && !primeraVez) {
      insignia.classList.remove("salto");
      void insignia.offsetWidth;
      insignia.classList.add("salto");
    }
  }

  function hayDatos() {
    const personas = $$("#personas input").some((e) => (e.dataset.tipo === "ADULTOS" ? e.value !== "1" : e.value !== "0"));
    const montos = filas.some((fila) => Object.values(fila.entradas).some((e) => textoEditable(e.value) !== ""));
    return personas || montos || filas.some((fila) => !fila.fijo);
  }

  /** Vuelve a cargar en la calculadora una cotización guardada. */
  function restaurarEstado(estado) {
    cerrarFlotante(true);
    ocultarAyuda();
    const personas = estado.personas || {};
    $$("#personas input").forEach((entrada) => {
      const valor = parseInt(personas[entrada.dataset.tipo], 10);
      entrada.value = String(Number.isFinite(valor) ? Math.min(99, Math.max(0, valor)) : entrada.dataset.tipo === "ADULTOS" ? 1 : 0);
    });
    filas.filter((fila) => !fila.fijo).forEach((fila) => fila.elemento.remove());
    filas = filas.filter((fila) => fila.fijo);
    $$("#cuerpo-servicios .aviso-fila").forEach((franja) => franja.remove());
    filas.forEach((fila) => {
      Object.values(fila.entradas).forEach((entrada) => {
        entrada.value = "$ 0.00";
        entrada.classList.remove("invalido", "alerta");
      });
      Object.values(fila.marcas).forEach((casilla) => (casilla.checked = false));
      if (fila.desglose) fila.desglose.limpiar();
    });
    $("#repartir").checked = Boolean(estado.repartir);
    pintarModoReparto();

    const usados = new Set();
    (estado.servicios || []).forEach((servicio) => {
      if (!servicio || !config.servicios[servicio.base]) return;
      const esExtra = Boolean(servicio.extra) && (config.extras || []).includes(servicio.base);
      let fila = esExtra ? null : filas.find((f) => f.fijo && f.base === servicio.base && !usados.has(f));
      if (!fila) fila = agregarFila(servicio.base, { enfocar: false, animar: false, calcular: false, extra: esExtra });
      usados.add(fila);
      if (fila.descripcion) fila.descripcion.value = servicio.descripcion || "";
      if (fila.subtipo && servicio.subtipo) fila.subtipo.value = servicio.subtipo;
      Object.entries(servicio.incluye || {}).forEach(([tipo, valor]) => {
        if (fila.marcas[tipo]) fila.marcas[tipo].checked = Boolean(valor);
      });
      Object.entries(servicio.montos || {}).forEach(([clave, valor]) => {
        if (fila.entradas[clave]) fila.entradas[clave].value = String(valor || "$ 0.00");
      });
      if (fila.desglose && servicio.desglose) fila.desglose.cargar(servicio.desglose);
    });

    $("#redondear").checked = estado.redondear !== false;
    $("#con-descuento").checked = Boolean(estado.con_descuento);
    aplicarDescuento();
    $("#no-reembolsable").checked = Boolean(estado.no_reembolsable);
    $("#fecha-viaje").value = estado.fecha_viaje || "";
    $("#fecha-cancelacion").value = estado.fecha_cancelacion || "";
    $("#fecha-cancelacion-crucero").value = estado.fecha_cancelacion_crucero || "";
    $("#ajuste-nuevo").value = estado.ajuste_nuevo || "";
    cargarVisacuotas(estado.visacuotas);
    actualizarColumnas();
    calcular(false);
  }

  let abriendoGuardar = false;

  async function abrirGuardar() {
    if (abriendoGuardar || hayDialogo()) return;
    abriendoGuardar = true;
    try {
      if (temporizador) await calcular(false);
      const estado = estadoCompleto();
      const previo = await api.preparar_guardado(estado);
      if (previo && previo.pago) {
        señalarPago(previo);
        return;
      }
      if (!previo || !previo.ok) {
        avisar((previo && previo.mensaje) || "Revisa la cotización antes de guardarla.", "error", 3500);
        return;
      }
      if (previo.monto_pvp <= 0) {
        avisar("La cotización está en $ 0.00: escribe los montos antes de guardarla.", "error", 3500);
        return;
      }
      mostrarGuardar(estado, previo);
    } finally {
      abriendoGuardar = false;
    }
  }

  function mostrarGuardar(estado, previo) {
    const servicios = previo.servicios.length ? ` · ${previo.servicios.join(", ")}` : "";
    const contenido = crear(`
      <div>
        <p class="sub"></p>
        <div class="form-campo">
          <label for="guardar-enlace">Enlace de negociación</label>
          <input class="campo" id="guardar-enlace" autocomplete="off" spellcheck="false" placeholder="Pega aquí el enlace de Bitrix24" />
          <span class="ayuda-campo" id="guardar-ayuda">Pega el enlace de la negociación.</span>
        </div>
        <div class="form-campo">
          <label for="guardar-referencia">Nombre de la negociación <span>(opcional)</span></label>
          <input class="campo" id="guardar-referencia" autocomplete="off" maxlength="80" placeholder="Ej.: Familia López · Cancún" />
        </div>
        <div class="resumen-guardar">
          <div><div class="et"></div><div class="det"></div></div>
          <div><div class="grande"></div><div class="q"></div></div>
        </div>
      </div>`);
    const titulo = historialTitulo || "este mes";
    texto($(".sub", contenido), `Se guarda en el historial de ${titulo.toLowerCase()} con la configuración completa de la calculadora.`);
    texto($(".resumen-guardar .et", contenido), "Monto que se guarda · Total PVP");
    if (estado.con_descuento) $(".resumen-guardar .q", contenido).after(texto(crear('<div class="q"></div>'), `Con descuento ${previo.descuento}`));
    texto($(".resumen-guardar .det", contenido), `${previo.personas_texto}${servicios}`);
    texto($(".resumen-guardar .grande", contenido), previo.pvp);
    texto($(".resumen-guardar .q", contenido), previo.pvp_q);
    const enlace = $("#guardar-enlace", contenido);
    const referencia = $("#guardar-referencia", contenido);
    const ayuda = $("#guardar-ayuda", contenido);
    if (negociacionActual) {
      enlace.value = negociacionActual.enlace;
      referencia.value = negociacionActual.referencia;
    }

    let revision = 0;
    async function revisar() {
      const mia = ++revision;
      const r = await api.revisar_enlace(enlace.value);
      if (mia !== revision || !r) return;
      ayuda.className = `ayuda-campo ${r.tono}`;
      texto(ayuda, r.tono === "exito" ? `✓ ${r.mensaje}` : r.mensaje);
      enlace.classList.toggle("invalido", r.tono === "error");
      return r;
    }
    enlace.addEventListener("input", revisar);
    enlace.addEventListener("focus", () => enlace.select());
    if (enlace.value) revisar();

    let ocupado = false;
    async function guardar(cerrar, accion = "comprobar", id = null) {
      if (ocupado) return;
      const revisado = await revisar();
      if (!revisado || !revisado.valido) {
        enlace.classList.add("invalido");
        enlace.focus();
        return;
      }
      ocupado = true;
      try {
        const r = await api.guardar_negociacion({ enlace: enlace.value, referencia: referencia.value, estado, accion, id });
        if (r && r.ok) {
          cerrar();
          const reg = r.registro;
          negociacionActual = { id: reg.id, enlace: reg.enlace, negociacion: reg.negociacion, referencia: reg.referencia };
          avisar(r.actualizado ? "Negociación actualizada en el historial" : "Negociación guardada en el historial", "exito", 2200);
          refrescarInsignia();
        } else if (r && r.duplicado) {
          preguntarDuplicado(r, (nuevaAccion, idRepetido) => guardar(cerrar, nuevaAccion, idRepetido));
        } else {
          avisar((r && r.mensaje) || "No se pudo guardar.", "error", 3500);
          if (r && r.campo === "enlace") enlace.focus();
        }
      } finally {
        ocupado = false;
      }
    }

    abrirDialogo({
      titulo: "Guardar negociación",
      icono: "i-guardar",
      clase: "medio",
      contenido,
      enfocar: enlace.value ? referencia : enlace,
      botones: [
        { texto: "Cancelar", clase: "suave" },
        { texto: "Guardar", clase: "primario", atajo: aPlataforma("Ctrl+G"), accion: (cerrar) => guardar(cerrar) },
      ],
      alTeclear: (evento, cerrar) => {
        const tecla = evento.key.toLowerCase();
        if ((evento.key === "Enter" && evento.target.tagName === "INPUT") || (teclaCtrl(evento) && tecla === "g")) {
          guardar(cerrar);
          return true;
        }
        return false;
      },
    });
  }

  function preguntarDuplicado(respuesta, elegir) {
    const repetido = respuesta.duplicado;
    const cuando = repetido.hoy ? `hoy a las ${repetido.hora}` : `el ${repetido.fecha} a las ${repetido.hora}`;
    const contenido = crear("<div><p></p><p class=\"sub\">Actualizar reemplaza el monto y la configuración guardada; no crea otra fila.</p></div>");
    const nombre = repetido.referencia || (repetido.negociacion ? `la negociación ${repetido.negociacion}` : "este enlace");
    texto($("p", contenido), `${nombre[0].toUpperCase()}${nombre.slice(1)} se guardó ${cuando} con ${repetido.monto}.\nAhora la calculadora tiene ${respuesta.nuevo_monto}.`);
    abrirDialogo({
      titulo: "Esta negociación ya está guardada",
      clase: "medio",
      contenido,
      botones: [
        { texto: "Cancelar", clase: "suave" },
        { texto: "Guardar como otra", clase: "suave", accion: (cerrar) => { cerrar(); elegir("nuevo"); } },
        { texto: "Actualizar", clase: "primario", accion: (cerrar) => { cerrar(); elegir("actualizar", repetido.id); } },
      ],
    });
  }

  async function refrescarInsignia() {
    const r = await api.historial_resumen();
    if (r && r.ok) {
      historialTitulo = r.titulo;
      ponerInsignia(r.cantidad);
    }
    return r;
  }

  function filaHistorial(registro, alCambiar) {
    const fila = crear(`
      <div class="fila-hist">
        <span class="hora"></span>
        <span class="ref"></span>
        <button type="button" class="enlace"><span></span>${icono("i-enlace")}</button>
        <span class="pers"></span>
        <div class="monto"><span class="copiable"></span><span class="linea-q"><span class="copiable"></span></span></div>
        <div class="acc">
          <button type="button" class="boton-icono reabrir" data-ayuda="Reabrir en la calculadora" aria-label="Reabrir en la calculadora">${icono("i-reabrir")}</button>
          <button type="button" class="boton-icono quitar" data-ayuda="Quitar del historial" aria-label="Quitar del historial">${icono("i-basura")}</button>
        </div>
      </div>`);
    texto($(".hora", fila), registro.hora);
    const ref = $(".ref", fila);
    texto(ref, registro.referencia || "Sin nombre");
    ref.classList.toggle("vacia", !registro.referencia);
    if (registro.referencia) ref.title = registro.referencia;
    const enlace = $(".enlace", fila);
    texto($("span", enlace), registro.negociacion ? `Negociación ${registro.negociacion}` : "Abrir enlace");
    enlace.dataset.ayuda = registro.enlace;
    enlace.addEventListener("click", () =>
      conCarga(enlace, async () => {
        const r = await api.abrir_enlace(registro.enlace);
        if (!r || !r.ok) avisar((r && r.mensaje) || "No se pudo abrir el enlace.", "error", 3000);
      })
    );
    texto($(".pers", fila), registro.personas);
    const [usd, q] = $$(".copiable", fila);
    texto(usd, registro.monto);
    texto(q, registro.monto_q);
    if (registro.con_descuento) {
      const etiqueta = texto(crear('<span class="etq-desc"></span>'), "con descuento");
      etiqueta.dataset.ayuda = `Con descuento por pago en efectivo: ${registro.descuento}`;
      $(".linea-q", fila).prepend(etiqueta);
    }
    const botonReabrir = $(".reabrir", fila);
    botonReabrir.addEventListener("click", () => conCarga(botonReabrir, () => reabrir(registro)));
    const botonQuitar = $(".quitar", fila);
    botonQuitar.addEventListener("click", () => conCarga(botonQuitar, async () => {
      const nombre = registro.referencia || (registro.negociacion ? `la negociación ${registro.negociacion}` : "esta negociación");
      const si = await confirmar({
        titulo: "¿Quitar del historial?",
        mensaje: `Se quitará ${nombre} (${registro.monto}) del historial de este mes.`,
        aceptar: "Quitar",
        peligro: true,
      });
      if (!si) return;
      const r = await api.quitar_negociacion(registro.id);
      if (!r || !r.ok) {
        avisar((r && r.mensaje) || "No se pudo quitar.", "error", 3000);
        return;
      }
      if (negociacionActual && negociacionActual.id === registro.id) negociacionActual = null;
      fila.classList.add("saliendo");
      setTimeout(alCambiar, 180);
    }));
    fila.dataset.busqueda = [registro.referencia, registro.negociacion, registro.enlace, registro.personas, registro.monto, registro.hora]
      .join(" ")
      .toLowerCase();
    return fila;
  }

  async function reabrir(registro) {
    const r = await api.abrir_negociacion(registro.id);
    if (!r || !r.ok) {
      avisar((r && r.mensaje) || "No se pudo abrir.", "error", 3000);
      return;
    }
    const mismo = negociacionActual && negociacionActual.id === r.id;
    if (hayDatos() && !mismo) {
      const si = await confirmar({
        titulo: "¿Reabrir esta cotización?",
        mensaje: "Lo que tienes ahora en la calculadora se reemplazará. Si lo necesitas, guárdalo antes.",
        aceptar: "Reabrir",
      });
      if (!si) return;
    }
    cerrarDialogos();
    restaurarEstado(r.estado || {});
    negociacionActual = { id: r.id, enlace: r.enlace, negociacion: r.negociacion, referencia: r.referencia };
    const nombre = r.referencia || (r.negociacion ? `Negociación ${r.negociacion}` : "Cotización");
    avisar(`${nombre} cargada en la calculadora`, "exito", 2200);
  }

  function esqueletoHistorial() {
    const lista = crear('<div class="lista-hist"></div>');
    [70, 100, 100, 100, 60, 100, 100].forEach((ancho, i) =>
      lista.append(crear(`<div class="barra-esqueleto ${i % 3 ? "alta" : ""}" style="width:${ancho}%"></div>`))
    );
    return lista;
  }

  async function abrirHistorial() {
    if (hayDialogo()) return;
    const contenido = crear(`
      <div class="contenido-historial" style="display:contents">
        <div class="chips">
          <div class="chip-dato"><div class="et">Negociaciones</div><div class="v" id="hist-cantidad">—</div></div>
          <div class="chip-dato"><div class="et">Total del mes</div><div class="v"><span class="copiable" id="hist-total">—</span><small class="copiable" id="hist-total-q"></small></div></div>
          <div class="chip-dato"><div class="et">Hoy</div><div class="v"><span id="hist-hoy">—</span><small class="copiable" id="hist-hoy-total"></small></div></div>
        </div>
        <div class="barra-hist">
          <label class="buscar">${icono("i-buscar")}<input class="campo" id="hist-buscar" autocomplete="off" placeholder="Buscar por nombre, número o monto" /></label>
          <span class="espacio"></span>
          <button type="button" class="boton suave" id="hist-carpeta">${icono("i-carpeta")}Abrir carpeta</button>
          <button type="button" class="boton suave" id="hist-excel">${icono("i-excel")}Exportar a Excel</button>
        </div>
        <div class="aviso-reinicio" id="hist-reinicio">${icono("i-alerta")}<span></span></div>
      </div>`);
    let lista = esqueletoHistorial();
    contenido.append(lista);
    const { dialogo } = abrirDialogo({
      titulo: "Historial",
      icono: "i-reloj",
      clase: "ancho",
      contenido,
      botonCerrar: true,
      enfocar: $("#hist-buscar", contenido),
      alTeclear: (evento) => {
        if (teclaCtrl(evento) && evento.key.toLowerCase() === "h") return true;
        return false;
      },
    });
    const buscar = $("#hist-buscar", contenido);
    const botonCarpeta = $("#hist-carpeta", contenido);
    botonCarpeta.addEventListener("click", () => conCarga(botonCarpeta, () => api.abrir_carpeta("raiz")));
    const botonExcel = $("#hist-excel", contenido);
    botonExcel.addEventListener("click", () =>
      conCarga(botonExcel, async () => {
        const r = await api.exportar_historial();
        if (r && r.ok) avisar(`Excel creado · ${r.archivo}`, "exito", 3200);
        else avisar((r && r.mensaje) || "No se pudo crear el Excel.", "error", 4000);
      })
    );

    async function cargar() {
      const r = await refrescarInsignia();
      if (!document.body.contains(dialogo)) return;
      if (!r || !r.ok) {
        avisar((r && r.mensaje) || "No se pudo leer el historial.", "error", 4000);
        return;
      }
      texto($("h2", dialogo), `Historial · ${r.titulo}`);
      texto($("#hist-cantidad", contenido), String(r.cantidad));
      texto($("#hist-total", contenido), r.total);
      texto($("#hist-total-q", contenido), r.total_q);
      texto($("#hist-hoy", contenido), String(r.hoy_cantidad));
      texto($("#hist-hoy-total", contenido), r.hoy_total);
      const reinicio = $("#hist-reinicio", contenido);
      reinicio.classList.toggle("problema", Boolean(r.aviso));
      $("span", reinicio).innerHTML = "";
      if (r.aviso) texto($("span", reinicio), r.aviso);
      else {
        $("span", reinicio).append("El ", texto(document.createElement("b"), r.reinicio), " se guarda una copia en Excel de este mes y el historial empieza de nuevo.");
      }

      const nueva = crear('<div class="lista-hist"></div>');
      if (!r.cantidad) {
        nueva.append(crear(`<div class="vacio-hist">${icono("i-reloj")}<div>Todavía no hay negociaciones este mes.</div><div>Usa <b>Guardar</b> o <kbd>${aPlataforma("Ctrl")}</kbd>+<kbd>G</kbd> para agregar la primera.</div></div>`));
      } else {
        nueva.append(crear('<div class="fila-hist encab-hist"><span>Hora</span><span>Nombre</span><span>Enlace de negociación</span><span>Personas</span><span style="text-align:right">Monto</span><span></span></div>'));
        r.dias.forEach((dia) => {
          const grupo = crear('<div class="grupo-dia"><div class="dia-hist"><b></b><span class="cuenta"></span><span class="tot copiable"></span></div></div>');
          texto($("b", grupo), dia.titulo);
          texto($(".cuenta", grupo), `${dia.cantidad} ${dia.cantidad === 1 ? "negociación" : "negociaciones"}`);
          texto($(".tot", grupo), dia.total);
          dia.registros.forEach((registro) => grupo.append(filaHistorial(registro, cargar)));
          nueva.append(grupo);
        });
        nueva.append(crear('<div class="vacio-hist sin-resultados" hidden>No hay negociaciones que coincidan con la búsqueda.</div>'));
      }
      lista.replaceWith(nueva);
      lista = nueva;
      filtrar();
    }

    function filtrar() {
      const termino = buscar.value.trim().toLowerCase();
      let visibles = 0;
      $$(".grupo-dia", lista).forEach((grupo) => {
        let enGrupo = 0;
        $$(".fila-hist", grupo).forEach((fila) => {
          const ver = !termino || fila.dataset.busqueda.includes(termino);
          fila.hidden = !ver;
          if (ver) enGrupo += 1;
        });
        grupo.hidden = !enGrupo;
        visibles += enGrupo;
      });
      const sinResultados = $(".sin-resultados", lista);
      if (sinResultados) sinResultados.hidden = visibles > 0;
    }
    buscar.addEventListener("input", filtrar);
    cargar();
  }

  /** Diccionario de servicios: de la A a la Z, con buscador y cada servicio plegado hasta que lo abres. */
  function construirDiccionario() {
    const servicios = Object.keys(config.servicios)
      .map((base) => ({ base, ...config.servicios[base] }))
      .sort((a, b) => a.nombre.localeCompare(b.nombre, "es", { sensitivity: "base" }));
    const panel = crear(`
      <div class="contenido-funciones diccionario">
        <div class="dic-barra">
          <label class="buscador">${icono("i-buscar")}<input type="text" autocomplete="off" spellcheck="false" /></label>
          <span class="dic-contador"></span>
        </div>
        <div class="progreso-busqueda"></div>
        <div class="dic-lista"></div>
      </div>`);
    const entrada = $("input", panel);
    entrada.placeholder = "Buscar un servicio o una palabra (por ejemplo: barco, equipaje, visa)";
    entrada.setAttribute("aria-label", "Buscar en el diccionario de servicios");
    const lista = $(".dic-lista", panel);
    const contador = $(".dic-contador", panel);
    let espera = null;

    function ficha(servicio, consulta, abierta) {
      const detalle = servicio.por_persona
        ? "Se escribe el precio por persona"
        : "Se escribe el total de cada grupo";
      const chips = [detalle];
      if (servicio.fijo) chips.push("Siempre incluido");
      if ((config.extras || []).includes(servicio.base)) chips.push("Se pueden agregar extras");
      if (servicio.base === config.miscelaneos) chips.push("Se puede agregar varias veces");
      const tarjeta = crear(`
        <article class="dic-item">
          <button type="button" class="dic-cabeza" aria-expanded="false">
            <span class="dic-nombre"></span>
            ${icono("i-chevron")}
          </button>
          <div class="dic-detalle"><div class="dic-interior"><div class="dic-contenido">
            <div class="dic-descripcion"></div>
            <div class="dic-chips"></div>
            <div class="dic-refs"></div>
          </div></div></div>
        </article>`);
      const nombre = $(".dic-nombre", tarjeta);
      Busqueda.marcar(servicio.nombre, consulta).forEach(([trozo, resaltado]) => {
        if (resaltado) nombre.append(texto(document.createElement("mark"), trozo));
        else nombre.append(document.createTextNode(trozo));
      });
      texto($(".dic-descripcion", tarjeta), servicio.descripcion);
      chips.forEach((chip) => $(".dic-chips", tarjeta).append(texto(crear('<span class="dic-chip"></span>'), chip)));
      if (servicio.base === config.miscelaneos) {
        const opciones = crear('<div class="dic-opciones"><b>Opciones:</b></div>');
        config.opciones_miscelaneos.forEach((opcion) =>
          opciones.append(texto(crear('<span class="dic-chip opcion"></span>'), opcion.etiqueta))
        );
        $(".dic-contenido", tarjeta).insertBefore(opciones, $(".dic-refs", tarjeta));
      }
      const refs = $(".dic-refs", tarjeta);
      if (servicio.referencias.length) {
        refs.append(texto(document.createElement("b"), "También se busca como:"));
        servicio.referencias.forEach((ref) => refs.append(texto(crear('<span class="dic-chip ref"></span>'), ref)));
      }
      const cabeza = $(".dic-cabeza", tarjeta);
      const alternar = (abrir) => {
        const nuevo = abrir === undefined ? !tarjeta.classList.contains("abierta") : abrir;
        tarjeta.classList.toggle("abierta", nuevo);
        cabeza.setAttribute("aria-expanded", String(nuevo));
      };
      cabeza.addEventListener("click", () => alternar());
      if (abierta) requestAnimationFrame(() => alternar(true));
      return tarjeta;
    }

    function pintar(consulta) {
      const elementos = servicios.map((servicio) => ({
        id: servicio.base,
        nombre: servicio.nombre,
        referencias: referenciasDe(servicio.base),
      }));
      const resultado = Busqueda.buscar(consulta, elementos);
      const porBase = new Map(servicios.map((servicio) => [servicio.base, servicio]));
      const total = resultado.coincidencias.length + resultado.relacionados.length + resultado.similares.length;
      lista.replaceChildren();
      const grupo = (items, rotulo) => {
        if (!items.length) return;
        if (rotulo) lista.append(texto(crear('<div class="rotulo-lista"></div>'), rotulo));
        items.forEach((elemento) => lista.append(ficha(porBase.get(elemento.id), consulta, total === 1)));
      };
      grupo(resultado.coincidencias, null);
      grupo(resultado.relacionados, "Relacionados");
      grupo(resultado.similares, "Similares");
      if (!total) {
        const vacio = crear('<div class="sin-resultados"><b></b><span>Prueba con otra palabra o con menos letras.</span></div>');
        texto($("b", vacio), `No encontré «${consulta.trim()}»`);
        lista.append(vacio);
      }
      texto(
        contador,
        consulta.trim()
          ? `${total} ${total === 1 ? "resultado" : "resultados"}`
          : `${servicios.length} servicios · de la A a la Z`
      );
      lista.classList.remove("nueva");
      void lista.offsetWidth;
      lista.classList.add("nueva");
    }

    entrada.addEventListener("input", () => {
      clearTimeout(espera);
      if (!entrada.value.trim()) {
        panel.classList.remove("buscando");
        pintar("");
        return;
      }
      panel.classList.add("buscando");
      espera = setTimeout(() => {
        panel.classList.remove("buscando");
        pintar(entrada.value);
      }, RETARDO_BUSQUEDA_MS);
    });
    pintar("");
    panel.enfocarBusqueda = () => entrada.focus();
    return panel;
  }

  function abrirFunciones(pestana = "funciones") {
    if (hayDialogo()) return;
    const atajo = (...teclas) =>
      aPlataforma(teclas.join("+"))
        .split("+")
        .map((t) => `<kbd>${t}</kbd>`)
        .join("+");
    // [ícono, título, descripción, imagen opcional de img/guia]
    const funciones = [
      ["i-mas", "Boletos, diseñadores y cruceros extra", "Con «Boleto extra», «Diseñador extra» y «Crucero extra» agregas todos los que necesites. Quedan agrupados con su conteo, cada uno con el mismo porcentaje que el principal, y puedes ponerles una descripción.", "servicios"],
      ["i-moneda", "Visacuotas", "Elige el banco y la cantidad de cuotas (con la escala o escribiéndola). Banco Industrial permite hasta 18 sin recargo y los demás bancos hasta 12; si pasas ese máximo se agrega un 5 % y se muestra la cuota mensual.", "visacuotas"],
      ["i-calendario", "Monto para reservar y fecha límite de pago", "El monto suma los boletos, los seguros, las entradas a eventos y los cruceros (el 20 % si faltan 4 meses o más para la cancelación del crucero; si falta menos, completos), cada uno con su porcentaje, se ve en dólares y en quetzales, y a un lado ves qué servicios incluye. La fecha límite de pago sale en verde con un mes o más, en amarillo desde 15 días y en rojo con menos, con el tiempo que queda. Con un crucero aparece su fecha de cancelación y su propia fecha límite de pago (60 días antes de esa cancelación).", "pago"],
      ["i-lista", "Detalles de pago", "Precio por persona, total en dólares y quetzales, y la cuota de visacuotas. Toca cualquier cifra para copiarla tal como se ve.", "presupuesto"],
      ["i-lista", "Presupuesto", "Costo y PVP de cada servicio, con lo que se cotizó en el Diseñador. Es de uso interno: no se envía al cliente. Siempre sale en la captura, aunque esté plegado.", "desglose"],
      ["i-mensaje", "Generar mensaje", "Arma el mensaje con el costo de cada servicio, el IMP y el total, listo para copiar y mandar a Reservas. Puedes editarlo antes de copiarlo.", "desglose"],
      ["i-guardar", "Guardar negociación", `Guarda el enlace de Bitrix24, el nombre de la negociación (opcional), el Total PVP y toda la configuración. ${atajo("Ctrl", "G")}`, "guardar"],
      ["i-intercambiar", "Otras herramientas", `La caja de abajo se despliega con un clic y tiene dos ayudas. La conversión pasa quetzales a dólares o al revés con el botón ⇄, a ${config.tipo_cambio}. El ajuste compara el precio por adulto que quieres ofrecer contra el actual. Ninguno cambia el presupuesto.`, "herramientas"],
      ["i-luna", "Modo claro y oscuro", "El botón de la luna, arriba a la derecha, cambia el tema. La calculadora recuerda tu elección.", "tema_oscuro"],
      ["i-reloj", "Historial", `Negociaciones del mes por día. Abre el enlace o copia montos con un clic, y reabre cualquier cotización. El día 2 de cada mes se guarda un Excel y empieza de nuevo. ${atajo("Ctrl", "H")}`],
      ["i-camara", "Tomar captura", `Copia la calculadora completa como imagen y la guarda en la carpeta Capturas con fecha, nombre de la negociación, personas y monto. La flecha de al lado deja elegir solo el cálculo (hasta las condiciones de pago) o solo el presupuesto. Cada imagen se arma casi cuadrada, para que Bitrix24 la muestre como imagen y no como archivo. ${atajo("Ctrl", "Shift", "S")}`],
      ["i-copiar", "Copiar cálculo", "Guarda todos los datos de la cotización para pegarlos en otra calculadora."],
      ["i-pegar", "Pegar cálculo", "Carga el cálculo copiado en esta calculadora, para armar una cotización parecida cambiando solo lo necesario."],
      ["i-reparto", "Repartir monto", `Para cotizaciones atípicas: escribes un solo total por servicio y se reparte adulto ${config.pesos_reparto.ADULTOS} · niño ${config.pesos_reparto["NIÑOS"]} · infante ${config.pesos_reparto.INFANTES}.`],
      ["i-redondear", "Redondear", "Redondea cada precio por persona al entero más cercano (50.49 → 50, 50.50 → 51)."],
      ["i-etiqueta", "PVP con descuento", "Muestra también el precio por pago único en efectivo (PVP ÷ 1.05)."],
    ];
    const atajos = [
      [["Ctrl", "Enter"], "Calcular"], [["Ctrl", "G"], "Guardar negociación"],
      [["Ctrl", "Shift", "S"], "Tomar captura"], [["Ctrl", "H"], "Abrir historial"],
      [["Ctrl", "L"], "Limpiar todo"], [["Enter"], "Pasar al siguiente campo"],
      [["F1"], "Abrir esta ventana"], [["Esc"], "Cerrar ventanas"],
    ];
    const panelFunciones = crear(`
      <div class="contenido-funciones">
        <div class="dic-barra">
          <label class="buscador">${icono("i-buscar")}<input type="text" autocomplete="off" spellcheck="false" /></label>
          <span class="dic-contador"></span>
        </div>
        <div class="funciones-grid"></div>
        <div class="sin-resultados" hidden><b></b><span>Prueba con otra palabra o con menos letras.</span></div>
        <h3 class="seccion-f">Atajos de teclado</h3>
        <div class="tabla-atajos"></div>
        <h3 class="seccion-f">Carpeta de la calculadora</h3>
        <div class="carpeta-f">${icono("i-carpeta")}<b>Documentos › Calculadora D&amp;T</b><span>Historial, Capturas (por mes) y Respaldos Excel</span>
          <button type="button" class="boton suave" id="funciones-carpeta">Abrir carpeta</button></div>
      </div>`);
    const tablaAtajos = $(".tabla-atajos", panelFunciones);
    const filasAtajos = atajos.map(([teclas, accion]) => {
      const par = [crear(`<span>${atajo(...teclas)}</span>`), texto(crear("<span></span>"), accion)];
      tablaAtajos.append(...par);
      return par;
    });
    const rejilla = $(".funciones-grid", panelFunciones);
    funciones.forEach(([simbolo, titulo, descripcion, imagen]) => {
      const tarjeta = crear(`<div class="funcion"><span class="ic">${icono(simbolo)}</span><b></b><p>${descripcion}</p></div>`);
      texto($("b", tarjeta), titulo);
      if (imagen) {
        tarjeta.classList.add("con-imagen");
        const foto = crear(`<img class="guia" src="img/guia/${imagen}.png" alt="" loading="lazy" />`);
        foto.alt = `Así se ve: ${titulo}`;
        tarjeta.append(foto);
      }
      rejilla.append(tarjeta);
    });
    // Buscador: oculta lo que no coincide (por título, por palabras de la descripción o por las teclas)
    const tarjetas = Array.from(rejilla.children);
    const quitarEtiquetas = (html) => html.replace(/<[^>]+>/g, " ").split(/\s+/).filter((palabra) => palabra.length > 2);
    const elementos = [
      ...funciones.map(([, titulo, descripcion], i) => ({ id: `f${i}`, nombre: titulo, referencias: quitarEtiquetas(descripcion) })),
      ...atajos.map(([teclas, accion], i) => ({ id: `a${i}`, nombre: accion, referencias: teclas })),
    ];
    const contadorFunciones = $(".dic-contador", panelFunciones);
    const entradaFunciones = $(".buscador input", panelFunciones);
    entradaFunciones.placeholder = "Buscar una función o un atajo (por ejemplo: captura, cuotas, Ctrl)";
    entradaFunciones.setAttribute("aria-label", "Buscar en funciones y atajos");
    let esperaFunciones = null;
    // Resalta las palabras buscadas dentro de un elemento sin tocar su estructura (teclas, íconos)
    const originales = new Map();
    function resaltar(elemento, consulta) {
      if (!originales.has(elemento)) originales.set(elemento, elemento.innerHTML);
      elemento.innerHTML = originales.get(elemento);
      if (!consulta) return;
      const recorrido = document.createTreeWalker(elemento, NodeFilter.SHOW_TEXT);
      const nodos = [];
      while (recorrido.nextNode()) nodos.push(recorrido.currentNode);
      nodos.forEach((nodo) => {
        const trozos = Busqueda.marcar(nodo.data, consulta);
        if (!trozos.some(([, resaltado]) => resaltado)) return;
        const fragmento = document.createDocumentFragment();
        trozos.forEach(([trozo, resaltado]) =>
          fragmento.append(resaltado ? texto(document.createElement("mark"), trozo) : document.createTextNode(trozo))
        );
        nodo.replaceWith(fragmento);
      });
    }

    function filtrarFunciones(consulta) {
      const buscando = Boolean(consulta.trim());
      const resultado = buscando ? Busqueda.buscar(consulta, elementos) : null;
      const visibles = new Set(
        resultado ? [...resultado.coincidencias, ...resultado.relacionados, ...resultado.similares].map((e) => e.id) : elementos.map((e) => e.id)
      );
      const termino = buscando ? consulta : "";
      tarjetas.forEach((tarjeta, i) => {
        tarjeta.hidden = !visibles.has(`f${i}`);
        resaltar($("b", tarjeta), termino);
        resaltar($("p", tarjeta), termino);
      });
      filasAtajos.forEach((par, i) => {
        par.forEach((celda) => (celda.hidden = !visibles.has(`a${i}`)));
        resaltar(par[1], termino);
      });
      const hayAtajos = atajos.some((_, i) => visibles.has(`a${i}`));
      $$(".seccion-f", panelFunciones)[0].hidden = !hayAtajos;
      tablaAtajos.hidden = !hayAtajos;
      const total = visibles.size;
      const vacio = $(".sin-resultados", panelFunciones);
      vacio.hidden = total > 0;
      if (!total) texto($("b", vacio), `No encontré «${consulta.trim()}»`);
      texto(contadorFunciones, buscando ? `${total} ${total === 1 ? "resultado" : "resultados"}` : "");
    }
    entradaFunciones.addEventListener("input", () => {
      clearTimeout(esperaFunciones);
      esperaFunciones = setTimeout(() => filtrarFunciones(entradaFunciones.value), RETARDO_BUSQUEDA_MS);
    });
    panelFunciones.enfocarBusqueda = () => entradaFunciones.focus();
    const botonCarpetaFunciones = $("#funciones-carpeta", panelFunciones);
    botonCarpetaFunciones.addEventListener("click", () => conCarga(botonCarpetaFunciones, () => api.abrir_carpeta("raiz")));
    const panelServicios = construirDiccionario();
    const ventana = crear(`
      <div class="funciones-ventana">
        <div class="pestanas" role="tablist" aria-label="Funciones y especificaciones"></div>
        <div class="paneles"></div>
      </div>`);
    const definiciones = [
      { id: "funciones", titulo: "Funciones y atajos", panel: panelFunciones },
      { id: "servicios", titulo: "Servicios", panel: panelServicios },
    ];
    const botonesPestana = definiciones.map((definicion) => {
      const boton = texto(crear('<button type="button" class="pestana" role="tab"></button>'), definicion.titulo);
      boton.id = `pestana-${definicion.id}`;
      boton.setAttribute("aria-controls", `panel-${definicion.id}`);
      definicion.panel.id = `panel-${definicion.id}`;
      definicion.panel.setAttribute("role", "tabpanel");
      definicion.panel.setAttribute("aria-labelledby", boton.id);
      $(".pestanas", ventana).append(boton);
      $(".paneles", ventana).append(definicion.panel);
      return boton;
    });
    function mostrar(id, enfocar = true) {
      definiciones.forEach((definicion, indice) => {
        const activa = definicion.id === id;
        botonesPestana[indice].classList.toggle("activa", activa);
        botonesPestana[indice].setAttribute("aria-selected", String(activa));
        botonesPestana[indice].tabIndex = activa ? 0 : -1;
        definicion.panel.hidden = !activa;
      });
      if (enfocar && id === "servicios") panelServicios.enfocarBusqueda();
    }
    botonesPestana.forEach((boton, indice) => {
      boton.addEventListener("click", () => mostrar(definiciones[indice].id));
      boton.addEventListener("keydown", (evento) => {
        if (evento.key !== "ArrowLeft" && evento.key !== "ArrowRight") return;
        evento.preventDefault();
        const destino = (indice + (evento.key === "ArrowRight" ? 1 : -1) + definiciones.length) % definiciones.length;
        mostrar(definiciones[destino].id, false);
        botonesPestana[destino].focus();
      });
    });
    mostrar(pestana, false);
    abrirDialogo({
      titulo: "Funciones y especificaciones",
      icono: "i-funciones",
      clase: "ancho",
      contenido: ventana,
      botonCerrar: true,
      alTeclear: (evento) => evento.key === "F1",
      enfocar: pestana === "servicios" ? $("input", panelServicios) : botonesPestana[0],
    });
  }

  // ---------------------------------------------------------------- eventos
  function conectarEventos() {
    $("#agregar-servicio").addEventListener("click", abrirMenuServicios);
    $("#boton-calcular").addEventListener("click", () => conCarga($("#boton-calcular"), () => calcular(true)));
    $("#boton-limpiar").addEventListener("click", limpiar);
    $("#boton-captura").addEventListener("click", () => capturar());
    $("#boton-captura-opciones").addEventListener("click", abrirMenuCaptura);
    $("#boton-copiar-datos").addEventListener("click", copiarDatos);
    $("#boton-pegar").addEventListener("click", pegarDatos);
    $("#boton-guardar").addEventListener("click", () => conCarga($("#boton-guardar"), abrirGuardar));
    $("#boton-historial").addEventListener("click", () => conCarga($("#boton-historial"), abrirHistorial));
    $("#boton-funciones").addEventListener("click", () => abrirFunciones());
    $("#enlace-carpeta").addEventListener("click", () => conCarga($("#enlace-carpeta"), () => api.abrir_carpeta("raiz")));
    document.addEventListener("click", (evento) => {
      const cifra = evento.target.closest(".copiable");
      if (cifra && !window.getSelection().toString()) copiarCifra(cifra);
    });
    $("#boton-desglose").addEventListener("click", alternarDesglose);
    $("#boton-mensaje").addEventListener("click", generarMensaje);
    $("#boton-herramientas").addEventListener("click", alternarHerramientas);
    $("#redondear").addEventListener("change", () => calcular(false));
    $("#repartir").addEventListener("change", () => aplicarReparto());
    $("#con-descuento").addEventListener("change", aplicarDescuento);
    conectarVisacuotas();
    $("#boton-tema").addEventListener("click", alternarTema);
    $("#no-reembolsable").addEventListener("change", () => {
      $$(".fecha-campo .campo").forEach((campo) => campo.classList.remove("falta"));
      calcular(false);
    });

    ["fecha-viaje", "fecha-cancelacion", "fecha-cancelacion-crucero"].forEach((id) => {
      const entrada = $(`#${id}`);
      entrada.addEventListener("input", () => {
        const nuevo = conDiagonales(entrada.value);
        if (nuevo !== entrada.value) entrada.value = nuevo;
        entrada.classList.remove("falta");
        programarCalculo();
      });
      entrada.addEventListener("keydown", (evento) => {
        if (evento.key === "Enter" && !teclaCtrl(evento)) {
          evento.preventDefault();
          calcular(false);
        }
      });
      entrada.addEventListener("blur", () => calcular(false));
    });
    $$("[data-calendario]").forEach((boton) =>
      boton.addEventListener("click", () => abrirCalendario($(`#${boton.dataset.calendario}`), boton))
    );

    // Convertidor Q <-> $: aparte del presupuesto
    const conversion = $("#herramienta-conversion");
    const montoConvertir = $("#convertir-q");
    const intercambiar = $("#convertir-intercambiar");
    let convirtiendo = 0;
    async function convertir() {
      const mia = ++convirtiendo;
      const respuesta = await api.convertir_moneda(montoConvertir.value, conversion.dataset.origen);
      if (mia !== convirtiendo || !respuesta) return;
      montoConvertir.classList.toggle("invalido", !respuesta.valido);
      poner($("#convertir-usd"), respuesta.resultado);
    }
    function describirConversion() {
      const deDolares = conversion.dataset.origen === "USD";
      texto($("#convertir-prefijo"), deDolares ? "$" : "Q");
      intercambiar.setAttribute("aria-label", deDolares ? "Cambiar a quetzales → dólares" : "Cambiar a dólares → quetzales");
      intercambiar.dataset.ayuda = deDolares ? "Ahora: dólares → quetzales. Clic para invertir" : "Ahora: quetzales → dólares. Clic para invertir";
      conversion.dataset.ayuda = `${deDolares ? "Dólares a quetzales" : "Quetzales a dólares"} (tipo de cambio ${config.tipo_cambio}) · solo para consultar, no cambia el presupuesto`;
    }
    window.__ponerOrigenConversion = (origen) => {
      conversion.dataset.origen = origen;
      describirConversion();
    };
    montoConvertir.addEventListener("input", convertir);
    montoConvertir.addEventListener("focus", () => montoConvertir.select());
    montoConvertir.addEventListener("keydown", (evento) => {
      if (evento.key === "Enter") montoConvertir.blur();
    });
    intercambiar.addEventListener("click", () => {
      conversion.dataset.origen = conversion.dataset.origen === "USD" ? "GTQ" : "USD";
      conversion.classList.remove("girando");
      void conversion.offsetWidth;
      conversion.classList.add("girando");
      describirConversion();
      convertir();
    });
    conversion.addEventListener("animationend", () => conversion.classList.remove("girando"));
    describirConversion();

    const ajuste = $("#ajuste-nuevo");
    conectarMonto(ajuste, null, () => programarCalculo(), true);

    document.addEventListener("keydown", (evento) => {
      if (hayDialogo()) return;
      const tecla = evento.key.toLowerCase();
      const atajo =
        evento.key === "F1" ? () => abrirFunciones()
        : teclaCtrl(evento) && evento.shiftKey && tecla === "s" ? () => capturar()
        : teclaCtrl(evento) && !evento.shiftKey && tecla === "g" ? abrirGuardar
        : teclaCtrl(evento) && !evento.shiftKey && tecla === "h" ? abrirHistorial
        : teclaCtrl(evento) && !evento.shiftKey && tecla === "l" ? limpiar
        : null;
      if (atajo) {
        evento.preventDefault();
        cerrarFlotante(true);
        atajo();
        return;
      }
      if (evento.key === "Enter" && teclaCtrl(evento)) {
        evento.preventDefault();
        if (document.activeElement && document.activeElement.classList.contains("monto")) {
          formatear(document.activeElement, document.activeElement.id === "ajuste-nuevo");
        }
        calcular(true);
      } else if (evento.key === "Escape" && flotante) {
        const ancla = flotante.ancla;
        cerrarFlotante();
        ancla.focus();
      }
    });
    document.addEventListener("mousedown", (evento) => {
      if (flotante && !flotante.elemento.contains(evento.target) && !flotante.ancla.contains(evento.target)) {
        cerrarFlotante();
      }
    });
    $("#principal").addEventListener("scroll", () => {
      cerrarFlotante();
      ocultarAyuda();
    });
    window.addEventListener("resize", () => cerrarFlotante(true));
  }
})();
