/* Prueba de humo de todas las vistas y formularios de TrazaPlanta en Node.
   Ejecutar: node tests/ui.test.js */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');

const RAIZ = path.dirname(__dirname);
const JS = ['config.js', 'core.js', 'core-sanitario.js', 'core-calidad.js', 'core-costos.js', 'xlsx.js', 'demo-server.js', 'ui.js', 'api.js', 'v-maestros.js', 'v-operacion.js', 'v-control.js', 'v-importar.js', 'v-sanitario.js', 'v-calidad.js', 'v-costos.js', 'v-admin.js', 'v-cuenta.js', 'app.js'];

function mkEl(id) {
  return {
    id: id || '', innerHTML: '', textContent: '', value: '', hidden: false,
    dataset: {}, style: {}, options: [], rows: [],
    classList: { add() {}, remove() {}, toggle() {}, contains() { return false; } },
    addEventListener() {}, remove() {}, focus() {}, select() {}, click() {},
    scrollIntoView() {}, insertAdjacentHTML() {}, closest() { return null; },
    querySelector() { return null; }, querySelectorAll() { return []; },
    appendChild() {}
  };
}
const els = {};
['login', 'app', 'top', 'side', 'view', 'modal', 'cf', 'toast', 'upd', 'tbl'].forEach(id => { els[id] = mkEl(id); });

const ctx = {
  window: null, document: null, navigator: {}, location: { hash: '', origin: 'https://test', pathname: '/' },
  localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
  Intl: Intl, Date, Math, Object, Array, String, Number, RegExp, Error, WeakMap, Promise, JSON, URL, Blob,
  Uint8Array, Uint32Array, TextEncoder, isFinite, parseInt, parseFloat, encodeURIComponent, unescape,
  setTimeout: () => 0, clearTimeout: () => {}, setInterval: () => 0,
  console
};
ctx.window = ctx;
ctx.window.addEventListener = () => {};
ctx.document = {
  title: '', body: { style: {}, appendChild() {} },
  getElementById: (id) => els[id] || null,
  querySelector: (sel) => {
    const m = /^#([A-Za-z0-9_]+)$/.exec(sel);
    return m ? (els[m[1]] || null) : null;
  },
  querySelectorAll: () => [],
  createElement: () => mkEl('tmp'),
  addEventListener() {}
};

vm.createContext(ctx);
for (const f of JS) {
  let code = fs.readFileSync(path.join(RAIZ, 'js', f), 'utf8');
  if (f === 'config.js') code = 'window.TRAZA_CONFIG = { API_URL: "", APP_URL: "", SOPORTE: "", SW: false };';
  vm.runInContext(code, ctx, { filename: f });
}

let fallos = 0, total = 0;
function ok(cond, msg) { total++; if (!cond) { fallos++; console.log('  ✗ ' + msg); } }

// Cargar datos demo
const db = ctx.sembrarDemo();
const pid = 'pldemo1';
ctx.S.ses = { token: 't', usuario: { usuario: 'andres', nombre: 'Andrés', rol: 'super', plantaId: '*' }, plantas: db.plantas };
ctx.S.plantaId = pid;
ctx.S.D = db.datos[pid];
ctx.TP.tocar(ctx.S.D);

console.log('• Renderizado de todas las vistas');
const vistas = ['inicio', 'importar', 'insumos', 'proveedores', 'clientes', 'recetas', 'recepcion', 'produccion', 'empaque', 'despacho', 'pedidos', 'inventario', 'trazabilidad', 'condiciones', 'evaluaciones', 'temperaturas', 'vehiculos', 'recall', 'pqrs', 'costos', 'compras', 'gastos', 'personal', 'costolote', 'ventas', 'valinv', 'cierre', 'guia', 'cuenta', 'maestro', 'usuarios'];
for (const v of vistas) {
  ctx.S.view = v;
  const h = ctx.V[v].shell();
  ok(typeof h === 'string' && h.length > 50, 'shell de ' + v);
  if (ctx.V[v].table) {
    const t = ctx.V[v].table();
    ok(typeof t === 'string' && t.length > 10, 'table de ' + v);
  }
}

console.log('• Pestañas de inventario y trazabilidad');
for (const tab of ['resumen', 'lotes', 'pt', 'bajas']) {
  ctx.S.view = 'inventario';
  ctx.F('inventario').tab = tab;
  const t = ctx.V.inventario.table();
  ok(typeof t === 'string' && t.includes('sel-all'), 'inventario tab ' + tab + ' tiene casillas de selección');
}
ctx.S.view = 'trazabilidad';
ctx.F('trazabilidad').q = ctx.S.D.producciones[0].lote;
ok(ctx.V.trazabilidad.table().includes('trace'), 'trazabilidad de lote PT');
ctx.F('trazabilidad').q = ctx.S.D.recepciones[0].loteInterno;
ok(ctx.V.trazabilidad.table().includes('trace'), 'trazabilidad de lote MP');

console.log('• Modales principales (receta, baja, ficha)');
ctx.FORMS.recetas();
ok(els.modal.innerHTML.includes('r_dest') && els.modal.innerHTML.includes('r_uni'), 'modal receta incluye destino y unidad');
ctx.nuevaBaja();
ok(els.modal.innerHTML.includes('bj_q') && els.modal.innerHTML.includes('bj_fisico'), 'modal baja incluye buscador y estandarización física');
ctx.verRct(ctx.S.D.recetas[0].id);
ok(els.modal.innerHTML.includes('Ficha técnica'), 'modal ficha técnica de receta');
ctx.verOP(ctx.S.D.producciones[0].id);
ok(els.modal.innerHTML.includes('Orden'), 'modal detalle de orden de producción');
for (const tab of ['dia', 'mes', 'areas']) {
  ctx.S.view = 'condiciones'; ctx.F('condiciones').tab = tab;
  ok(ctx.V.condiciones.table().includes('sel-all'), 'condiciones tab ' + tab + ' seleccionable');
}
for (const tab of ['dia', 'mes', 'equipos']) {
  ctx.S.view = 'temperaturas'; ctx.F('temperaturas').tab = tab;
  ok(ctx.V.temperaturas.table().includes('sel-all'), 'temperaturas tab ' + tab + ' seleccionable');
}
for (const tab of ['mp', 'ep', 'pt', 'kardex']) {
  ctx.S.view = 'valinv'; ctx.F('valinv').tab = tab;
  ok(typeof ctx.V.valinv.table() === 'string', 'valinv tab ' + tab);
}
ctx.S.view = 'inicio';
const iniH = ctx.V.inicio.shell();
ok(iniH.includes('bajarTodasAlertas') || (ctx._alertasBajaActuales && ctx._alertasBajaActuales.length === 0), 'panel alertas soporta baja masiva');

console.log('• Modales sanitarios, calidad y costos (sin errores de ejecución)');
for (const act of ['nuevaVeh', 'nuevaTemp', 'nuevoEq', 'nuevoRecall', 'nuevaPqr', 'nuevaArea', 'nuevaCondicion', 'nuevaEvalProv', 'nuevoGasto']) {
  els.modal.innerHTML = '';
  ctx.A[act]({ dataset: {} });
  ok(els.modal.innerHTML.length > 50, 'modal ' + act + ' abre sin errores');
}
els.modal.innerHTML = ''; ctx.FORMS.empleados();
ok(els.modal.innerHTML.length > 50 && ctx.pct(0.25) === '25,0 %', 'modal empleados y pct() funcionan sin errores');

console.log('\n' + (total - fallos) + ' de ' + total + ' pruebas correctas.');
process.exit(fallos ? 1 : 0);
