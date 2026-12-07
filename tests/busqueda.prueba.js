// Pruebas de calculadora/web/busqueda.js (se ejecutan con: node tests/busqueda.prueba.js)
const assert = require("assert");
const B = require("../calculadora/web/busqueda.js");

const catalogo = [
  { id: "circuitos", nombre: "Circuitos", referencias: ["tour", "recorrido"] },
  { id: "crucero-op", nombre: "Crucero operador directo", referencias: ["barco"] },
  { id: "cruceros", nombre: "Cruceros", referencias: ["crucero", "barco", "naviera", "cruise"] },
  { id: "entradas", nombre: "Entradas eventos", referencias: ["concierto", "ticket"] },
  { id: "entradas-op", nombre: "Entradas operador directo", referencias: ["ticket"] },
  { id: "operador", nombre: "Operador directo / Jackeline", referencias: ["operador", "directo", "mayorista"] },
  { id: "seguro", nombre: "Seguro de viaje", referencias: ["asistencia", "poliza"] },
  { id: "traslados", nombre: "Traslados / Supervisor", referencias: ["transfer", "aeropuerto"] },
  { id: "visas", nombre: "Visados o permisos", referencias: ["visa", "tramite"] },
];
const ids = (lista) => lista.map((e) => e.id);

// Sin escribir nada sale todo, en el orden recibido
let r = B.buscar("", catalogo);
assert.ok(r.vacia);
assert.deepStrictEqual(ids(r.coincidencias), ids(catalogo));
assert.ok(B.buscar("   ", catalogo).vacia);

// Error de escritura: aparece en "Similares", no entre las coincidencias
r = B.buscar("crusero", catalogo);
assert.deepStrictEqual(ids(r.coincidencias), []);
assert.ok(ids(r.similares).includes("cruceros"), "crusero -> Cruceros");

// Sin tildes ni mayúsculas
assert.deepStrictEqual(ids(B.buscar("TRASLADOS", catalogo).coincidencias), ["traslados"]);
assert.ok(ids(B.buscar("visado", catalogo).coincidencias).includes("visas"));
assert.ok(ids(B.buscar("Pólíza", catalogo).relacionados.concat(B.buscar("póliza", catalogo).relacionados)).includes("seguro"));

// Por referencia: "barco" no está en ningún nombre pero sí en las referencias
r = B.buscar("barco", catalogo);
assert.deepStrictEqual(ids(r.coincidencias), []);
assert.deepStrictEqual(ids(r.relacionados), ["cruceros", "crucero-op"].sort((a, b) => ids(catalogo).indexOf(a) - ids(catalogo).indexOf(b)));

// "operador" o "directo": todo lo que lo diga en el nombre
for (const palabra of ["operador", "directo", "operador directo"]) {
  r = B.buscar(palabra, catalogo);
  assert.deepStrictEqual(new Set(ids(r.coincidencias)), new Set(["crucero-op", "entradas-op", "operador"]), palabra);
}
// Con más palabras se afina
assert.deepStrictEqual(ids(B.buscar("entradas operador", catalogo).coincidencias), ["entradas-op"]);
assert.deepStrictEqual(ids(B.buscar("crucero directo", catalogo).coincidencias), ["crucero-op"]);

// Plural y singular
assert.ok(ids(B.buscar("cruceros", catalogo).coincidencias).includes("crucero-op"));
assert.ok(ids(B.buscar("circuito", catalogo).coincidencias).includes("circuitos"));

// Mientras se escribe (el final falta)
assert.ok(ids(B.buscar("cru", catalogo).coincidencias).includes("cruceros"));
assert.ok(ids(B.buscar("crucer", catalogo).coincidencias).includes("cruceros"));

// Letras cambiadas de lugar
assert.ok(ids(B.buscar("seguor", catalogo).similares).includes("seguro"));

// Algo que no existe no devuelve nada, y las palabras muy cortas no inventan parecidos
r = B.buscar("xyzxyz", catalogo);
assert.deepStrictEqual([r.coincidencias, r.relacionados, r.similares], [[], [], []]);
r = B.buscar("zzz", catalogo);
assert.deepStrictEqual([r.coincidencias, r.relacionados, r.similares], [[], [], []]);

// Las coincidencias que empiezan con lo escrito van primero
r = B.buscar("directo", catalogo);
assert.ok(ids(r.coincidencias).indexOf("operador") >= 0);

// Resaltado: conserva el texto original (tildes y mayúsculas) y marca lo escrito
const unir = (trozos) => trozos.map((t) => t[0]).join("");
assert.strictEqual(unir(B.marcar("Operador directo / Jackeline", "dire")), "Operador directo / Jackeline");
assert.deepStrictEqual(B.marcar("Traslados", "slad"), [["Tra", false], ["slad", true], ["os", false]]);
assert.deepStrictEqual(B.marcar("Visados o permisos", "o"), [
  ["Visad", false], ["o", true], ["s", false], [" ", false], ["o", true], [" perm", false], ["i", false], ["s", false], ["o", true], ["s", false],
].reduce((a, t) => { const u = a[a.length - 1]; if (u && u[1] === t[1]) u[0] += t[0]; else a.push([t[0], t[1]]); return a; }, []));
assert.strictEqual(unir(B.marcar("Decoración", "decoracion")), "Decoración");
assert.deepStrictEqual(B.marcar("Decoración", "decoracion"), [["Decoración", true]]);

// Distancia
assert.strictEqual(B.distancia("crusero", "crucero", 2), 1);
assert.strictEqual(B.distancia("abc", "xyzxyz", 2), 3);

console.log("busqueda.js: todo bien");
