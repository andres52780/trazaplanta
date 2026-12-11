/* Prueba del servidor de Google Apps Script con una simulación de
   SpreadsheetApp, DriveApp y demás servicios de Google.
   La simulación convierte textos a números o fechas como lo hace
   Google Sheets cuando la celda no tiene formato de texto.
   Ejecutar:  node tests/gas.test.js  */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), crypto = require('crypto');

let fallos = 0, total = 0;
function ok(c, m) { total++; if (!c) { fallos++; console.log('  ✗ ' + m); } }
function seccion(t) { console.log('• ' + t); }

// ---------- Simulación de Google
let nId = 0; const ARCHIVOS = {}, CARPETAS = {};
function convertir(v, fmt) {
  if (fmt === '@' || typeof v !== 'string') return v;
  if (/^-?\d+(\.\d+)?(e\d+)?$/i.test(v)) return Number(v);
  if (/^\d{4}-\d{2}-\d{2}/.test(v)) return new Date(v.replace(' ', 'T'));
  if (v === 'TRUE' || v === 'FALSE') return v === 'TRUE';
  return v;
}
function encadenable(obj) { return new Proxy(obj, { get(t, k) { if (k in t) return t[k]; return () => encadenable(t); } }); }
function Hoja(nombre) { this.nombre = nombre; this.filas = []; this.fmts = []; this.oculta = false; }
Hoja.prototype = {
  getName() { return this.nombre; }, setName(n) { this.nombre = n; return this; },
  getLastRow() { return this.filas.length; },
  getLastColumn() { return (this.filas[0] || []).length; },
  getMaxRows() { return Math.max(1000, this.filas.length); },
  insertRowsAfter() { return this; },
  getRange(r, c, nr, nc) { return encadenable(new Rango(this, r, c, nr || 1, nc || 1)); },
  deleteRow(i) { this.filas.splice(i - 1, 1); this.fmts.splice(i - 1, 1); },
  hideSheet() { this.oculta = true; return this; }
};
['hideColumns', 'setColumnWidths', 'setFrozenRows', 'setRowHeight'].forEach(m => { Hoja.prototype[m] = function () { return this; }; });
function Rango(h, r, c, nr, nc) { this.h = h; this.r = r; this.c = c; this.nr = nr; this.nc = nc; }
Rango.prototype = {
  getValues() { const o = []; for (let i = 0; i < this.nr; i++) { const f = this.h.filas[this.r - 1 + i] || []; const fila = []; for (let j = 0; j < this.nc; j++) fila.push(f[this.c - 1 + j] === undefined ? '' : f[this.c - 1 + j]); o.push(fila); } return o; },
  setNumberFormats(m) { for (let i = 0; i < this.nr; i++) { const k = this.r - 1 + i; this.h.fmts[k] = this.h.fmts[k] || []; for (let j = 0; j < this.nc; j++) this.h.fmts[k][this.c - 1 + j] = m[i][j]; } return encadenable(this); },
  setValues(m) { for (let i = 0; i < this.nr; i++) { const k = this.r - 1 + i; while (this.h.filas.length <= k) { this.h.filas.push([]); this.h.fmts.push([]); } for (let j = 0; j < this.nc; j++) { const fmt = (this.h.fmts[k] || [])[this.c - 1 + j]; this.h.filas[k][this.c - 1 + j] = convertir(m[i][j], fmt); } } return encadenable(this); },
  createTextFinder(t) { const self = this; let ent = false; const f = { matchEntireCell(b) { ent = b; return f; }, matchCase() { return f; }, findNext() { const v = self.getValues(); for (let i = 0; i < v.length; i++) for (let j = 0; j < v[i].length; j++) { const s = String(v[i][j]); if (ent ? s === t : s.indexOf(t) >= 0) return { getRow: () => self.r + i }; } return null; } }; return f; },
  getRow() { return this.r; }
};
function Libro(nombre) { this.id = 'ss' + (++nId); this.nombre = nombre; this.hojas = [new Hoja('Hoja 1')]; ARCHIVOS[this.id] = this; }
Libro.prototype = {
  getId() { return this.id; }, getUrl() { return 'https://docs.google.com/spreadsheets/d/' + this.id; },
  getSheets() { return this.hojas; }, getSheetByName(n) { return this.hojas.find(h => h.nombre === n) || null; },
  insertSheet(n) { const h = new Hoja(n); this.hojas.push(h); return h; }
};
function Carpeta(n) { this.id = 'f' + (++nId); this.n = n; CARPETAS[this.id] = this; }
Carpeta.prototype = { getId() { return this.id; }, getUrl() { return 'https://drive.google.com/drive/folders/' + this.id; }, createFolder(n) { return new Carpeta(n); } };
const props = {}, cache = {}, logs = [];
const mails = [];
const ctx = {
  console: { log: (...a) => logs.push(a.join(' ')), error: console.error },
  SpreadsheetApp: { create: n => new Libro(n), openById: id => { if (!ARCHIVOS[id]) throw new Error('no existe ' + id); return ARCHIVOS[id]; } },
  DriveApp: { createFolder: n => new Carpeta(n), getFolderById: id => CARPETAS[id], getFileById: id => ({ moveTo() { } }) },
  MailApp: { getRemainingDailyQuota: () => 100, sendEmail: (o) => mails.push(o) },
  PropertiesService: { getScriptProperties: () => ({ getProperty: k => props[k] || null, setProperty: (k, v) => { props[k] = v; }, setProperties: o => Object.assign(props, o) }) },
  CacheService: { getScriptCache: () => ({ get: k => (k in cache ? cache[k] : null), put: (k, v) => { cache[k] = v; }, remove: k => { delete cache[k]; } }) },
  LockService: { getScriptLock: () => ({ tryLock: () => true, releaseLock() { } }) },
  Utilities: {
    getUuid: () => crypto.randomUUID(),
    formatDate: (d, tz, f) => { const z = n => String(n).padStart(2, '0'); return d.getFullYear() + '-' + z(d.getMonth() + 1) + '-' + z(d.getDate()) + ' ' + z(d.getHours()) + ':' + z(d.getMinutes()); }
  },
  Session: { getScriptTimeZone: () => 'America/Bogota' },
  ContentService: { MimeType: { JSON: 'json' }, createTextOutput: s => ({ setMimeType() { return { contenido: s }; } }) },
  HtmlService: { createHtmlOutput: h => ({ setTitle() { return { html: h }; } }) },
  ScriptApp: { getService: () => ({ getUrl: () => 'https://script.google.com/macros/s/PRUEBA/exec' }) },
  JSON, Date, Math, Object, Array, String, Number, RegExp, Error, WeakMap, isFinite, parseInt, parseFloat
};
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(__dirname, '../backend/Core.gs'), 'utf8').replace(/^var TP =/m, 'TP ='), ctx, { filename: 'Core.gs' });
vm.runInContext(fs.readFileSync(path.join(__dirname, '../backend/Code.gs'), 'utf8'), ctx, { filename: 'Code.gs' });
const post = (o) => JSON.parse(ctx.doPost({ postData: { contents: JSON.stringify(o) } }).contenido);

// ---------- Pruebas
seccion('Antes de instalar');
let r = post({ accion: 'login', usuario: 'andres', clave: 'x' });
ok(!r.ok && /instalar/.test(r.error), 'mensaje claro si no se ha instalado');
ok(/sin instalar/.test(ctx.doGet().html), 'página de estado indica que falta instalar');

seccion('Instalación');
ctx.instalar();
const clave = (logs.find(l => /CLAVE TEMPORAL/.test(l)) || '').split(':').pop().trim();
ok(/^[a-z]{4}-\d{4}$/.test(clave), 'instalar() muestra la clave temporal');
const maestro = ARCHIVOS[props.MASTER_ID];
ok(['Plantas', 'Usuarios', 'Actividad', 'Sesiones', 'Config'].every(n => maestro.getSheetByName(n)), 'libro maestro con sus 5 hojas');
ok(maestro.getSheetByName('Sesiones').oculta, 'hoja de sesiones oculta');
logs.length = 0; ctx.instalar(); ok(logs.some(l => /ya estaba instalado/.test(l)), 'instalar() dos veces no duplica');

seccion('Ingreso del administrador');
r = post({ accion: 'login', usuario: 'andres', clave });
ok(r.ok && r.data.usuario.rol === 'super' && r.data.usuario.cambiarClave, 'administrador entra y debe cambiar la clave: ' + r.error);
let tA = r.data.token;
r = post({ accion: 'clave', token: tA, actual: clave, nueva: 'Andres-2026' });
ok(r.ok, 'cambia su clave');
r = post({ accion: 'login', usuario: 'andres', clave: 'Andres-2026' }); tA = r.data.token;
ok(r.ok && !r.data.usuario.cambiarClave, 'entra con la clave nueva');
const usuariosVals = maestro.getSheetByName('Usuarios').filas[1];
ok(typeof usuariosVals[11] === 'string' && usuariosVals[11].length === 64, 'el hash se guarda como texto (Sheets no lo convierte en número)');
ok(usuariosVals[5] === 'Sí', 'sí/no legible en la hoja');

seccion('Plantas y usuarios');
r = post({ accion: 'admin.planta', token: tA, planta: { nombre: 'Lácteos San José', ciudad: 'Chía', nit: '900123456' } });
ok(r.ok && r.data.enlace, 'crea la planta y su hoja en Drive: ' + r.error);
const pid = r.data.id, libroPlanta = ARCHIVOS[r.data.hojaId];
ok(libroPlanta && TP_HOJAS().every(n => libroPlanta.getSheetByName(n)), 'hoja de la planta con una pestaña por módulo');
r = post({ accion: 'admin.usuario', token: tA, nuevo: true, usuario: { usuario: 'operario1', nombre: 'Juan Operario', rol: 'usuario', plantaId: pid } });
ok(r.ok, 'crea usuario de planta');
const cOp = r.data.clave;
r = post({ accion: 'login', usuario: 'operario1', clave: cOp }); const tO = r.data.token;
ok(r.ok && r.data.plantas.length === 1 && r.data.plantas[0].enlace === '', 'usuario ve solo su planta y no el enlace a la hoja');
r = post({ accion: 'clave', token: tO, actual: cOp, nueva: 'juan12345' }); ok(r.ok, 'operario cambia clave');

seccion('Registros en la hoja de la planta');
const id = () => TP_UID();
const iH = id();
r = post({ accion: 'escribir', token: tO, plantaId: pid, op: 'crear', coll: 'insumos', rec: { id: iH, nombre: 'Leche cruda', tipo: 'Materia prima', unidad: 'L', stockMin: 100 } });
ok(r.ok && r.data.rec.codigo === 'MP-001', 'insumo MP-001');
const pv = id();
r = post({ accion: 'escribir', token: tO, plantaId: pid, op: 'crear', coll: 'proveedores', rec: { id: pv, nombre: 'Finca El Prado', nit: '123', insumos: [iH] } });
ok(r.ok && r.data.rec.codigo === 'PRV-001', 'proveedor PRV-001');
const rc = id(); const f = '2026-10-13';
r = post({ accion: 'escribir', token: tO, plantaId: pid, op: 'crear', coll: 'recepciones', rec: { id: rc, fecha: f, insumoId: iH, proveedorId: pv, loteProveedor: '00123', cantidad: 500, fechaVenc: '2026-10-16', temperatura: '4', estado: 'Aprobado', checks: [{ t: 'Olor', v: 'C' }] } });
ok(r.ok && r.data.rec.loteInterno === 'MP-001-261013-1', 'recepción con lote interno: ' + (r.error || r.data.rec.loteInterno));
const hRec = libroPlanta.getSheetByName('Recepciones');
const enc = hRec.filas[0], fila = hRec.filas[1];
ok(fila[0] === rc, 'columna A = id');
ok(JSON.parse(fila[1]).loteProveedor === '00123', 'columna B guarda los datos exactos (el lote 00123 no pierde los ceros)');
ok(fila[enc.indexOf('Lote proveedor')] === '00123', 'columna legible conserva 00123 como texto');
ok(fila[enc.indexOf('Cantidad')] === 500, 'cantidad como número para sumar en Sheets');
ok(fila[enc.indexOf('Insumo')] === 'MP-001 · Leche cruda', 'nombre legible del insumo');
ok(typeof fila[enc.indexOf('Fecha')] === 'string', 'fecha guardada como texto, sin conversión automática');
ok(fila[enc.indexOf('Estado del registro')] === 'Activo', 'estado del registro');

const rt = id();
r = post({ accion: 'escribir', token: tO, plantaId: pid, op: 'crear', coll: 'recetas', rec: { id: rt, nombre: 'Yogur natural', rendimiento: 100, vidaUtil: 21, ingredientes: [{ insumoId: iH, cantidad: 100 }], pasos: [{ texto: 'Pasteurizar', parametro: '85 °C 15 min', pcc: true }] } });
ok(r.ok, 'receta');
const op = id();
r = post({ accion: 'escribir', token: tO, plantaId: pid, op: 'crear', coll: 'producciones', rec: { id: op, fecha: f, recetaId: rt, tandas: 2, consumos: [{ insumoId: iH, recepcionId: rc, cantidad: 200 }], pasos: [{ texto: 'Pasteurizar', parametro: '85 °C 15 min', pcc: true, valor: '86 °C', cumple: true }], cantidadProducida: 195 } });
ok(r.ok && r.data.rec.lote === 'PT-001-261013-01', 'producción con lote PT: ' + (r.error || r.data.rec.lote));
r = post({ accion: 'escribir', token: tO, plantaId: pid, op: 'crear', coll: 'producciones', rec: { id: id(), fecha: f, recetaId: rt, tandas: 4, consumos: [{ insumoId: iH, recepcionId: rc, cantidad: 400 }], pasos: [{ texto: 'Pasteurizar', parametro: '', pcc: true, valor: '86', cumple: true }], cantidadProducida: 390 } });
ok(!r.ok && /solo tiene 300/.test(r.error), 'el servidor valida existencias con lo ya consumido: ' + r.error);

seccion('Lectura e integridad');
r = post({ accion: 'pull', token: tO, plantaId: pid, desde: 0 });
ok(r.ok && r.data.colecciones.recepciones[0].loteProveedor === '00123', 'pull devuelve los datos exactos');
ok(r.data.colecciones.proveedores[0].insumos[0] === iH, 'listas internas se conservan');
r = post({ accion: 'escribir', token: tO, plantaId: pid, op: 'editar', coll: 'insumos', rec: { id: iH, nombre: 'Leche', tipo: 'Materia prima', unidad: 'L' }, motivo: 'x' });
ok(r.code === 'PERMISO', 'operario no edita');
r = post({ accion: 'escribir', token: tA, plantaId: pid, op: 'editar', coll: 'insumos', rec: { id: iH, nombre: 'Leche cruda entera', tipo: 'Materia prima', unidad: 'L', stockMin: 100 }, motivo: 'Nombre completo' });
ok(r.ok, 'administrador corrige');
const hIns = libroPlanta.getSheetByName('Insumos');
ok(hIns.filas.length === 2, 'la corrección reemplaza la fila, no duplica');
ok(/Corregido/.test(hIns.filas[1].join('|')) && /Nombre completo/.test(hIns.filas[1].join('|')), 'la hoja muestra quién corrigió y por qué');

seccion('Actividad diaria');
post({ accion: 'ping', token: tO, apertura: true, plantaId: pid });
post({ accion: 'ping', token: tO, apertura: true, plantaId: pid });
const hAct = maestro.getSheetByName('Actividad');
const filasOp = hAct.filas.filter(x => x[3] === 'operario1');
ok(filasOp.length === 1, 'una sola fila por día para el operario');
ok(filasOp[0][7] === 3, 'veces que abrió = 1 ingreso + 2 aperturas: ' + filasOp[0][7]);
ok(/1 recepción/.test(filasOp[0][9]) && /1 producción/.test(filasOp[0][9]), 'detalle legible: ' + filasOp[0][9]);
r = post({ accion: 'admin.resumen', token: tA });
ok(r.ok && r.data.plantas[0].diasSinRegistro === 0, 'resumen del panel maestro');

seccion('Sesiones');
r = post({ accion: 'salir', token: tO });
r = post({ accion: 'pull', token: tO, plantaId: pid });
ok(r.code === 'SESION', 'cerrar sesión invalida el token');
r = post({ accion: 'admin.usuario', token: tA, usuario: { usuario: 'operario1', nombre: 'Juan Operario', rol: 'usuario', plantaId: pid, activo: false } });
r = post({ accion: 'login', usuario: 'operario1', clave: 'juan12345' });
ok(!r.ok, 'usuario desactivado no entra');

seccion('Planta de práctica y nuevas hojas 3.1.0');
logs.length = 0; ctx.crearPlantaDemo();
ok(logs.some(l => /Usuario: practica/.test(l)), 'crearPlantaDemo() crea planta y usuario');
const demo = Object.values(ARCHIVOS).find(a => a.nombre === 'TrazaPlanta · Planta de práctica');
ok(demo && demo.getSheetByName('Recepciones').filas.length >= 15, 'planta de práctica con recepciones');
post({ accion: 'admin.config', token: tA, correos: 'calidad@ejemplo.com' });
const idAr = id();
const rAr = post({ accion: 'escribir', token: tA, plantaId: pid, op: 'crear', coll: 'areas', rec: { id: idAr, nombre: 'Cuarto frío', tipoZona: 'Almacenamiento refrigerado', tMin: '0', tMax: '4', hMin: '70', hMax: '90' } });
ok(rAr.ok && demo !== libroPlanta && libroPlanta.getSheetByName('Áreas de planta'), 'crea hoja Áreas de planta en GAS');
const rCn = post({ accion: 'escribir', token: tA, plantaId: pid, op: 'crear', coll: 'condiciones', rec: { id: id(), fecha: f, hora: '08:00', areaId: idAr, momento: 'Inicial', temperatura: '9.5', humedad: '80', checks: [], accion: 'Se cerró puerta y ajustó compresor' } });
ok(rCn.ok && mails.length >= 1, 'desviación ambiental en GAS envía correo de alerta (' + mails.length + ')');
logs.length = 0; ctx.restablecerClaveAdministrador();
ok(logs.some(l => /Nueva clave temporal/.test(l)), 'restablecerClaveAdministrador()');
logs.length = 0; ctx.verEnlaces(); ok(logs.some(l => /PRUEBA\/exec/.test(l)), 'verEnlaces() muestra la URL del servidor');
r = post('no es json'); ok(r.code === 'SESION' || r.code === 'FORMATO', 'solicitud extraña no rompe el servidor');

function TP_HOJAS() { return Object.values(ctx.TP.HOJA); }
function TP_UID() { return ctx.TP.uid(); }
console.log('\n' + (total - fallos) + ' de ' + total + ' pruebas correctas.');
process.exit(fallos ? 1 : 0);
