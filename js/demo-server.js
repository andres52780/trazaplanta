/* =====================================================================
   TrazaPlanta · SERVIDOR DE DEMOSTRACIÓN
   ---------------------------------------------------------------------
   Se usa cuando config.js NO tiene API_URL. Corre el mismo motor del
   servidor real (TP.Engine de core.js) pero guarda todo en memoria y en
   el localStorage de este navegador. Sirve para probar y capacitar.
   ===================================================================== */
'use strict';

// Almacén en memoria. Implementa el «Contrato del almacén» (README.md).
function MemStore(persistir) {
  this.db = null;
  this.persistir = persistir || function () {};
  this.memCache = {};
}
(function () {
  var cp = function (o) { return o == null ? null : JSON.parse(JSON.stringify(o)); };
  MemStore.prototype = {
    cargar: function (db) { this.db = db; },
    guardar: function () { this.persistir(this.db); },
    now: function () { return Date.now(); },
    lock: function (fn) { return fn(); },
    cacheGet: function (k) { var c = this.memCache[k]; return c && c.exp > Date.now() ? c.v : null; },
    cachePut: function (k, v, ttl) { this.memCache[k] = { v: String(v), exp: Date.now() + ttl * 1000 }; },
    getUser: function (u) { return cp(this.db.usuarios.filter(function (x) { return x.usuario === u; })[0]); },
    getUsers: function () { return cp(this.db.usuarios); },
    putUser: function (u) { var a = this.db.usuarios, i = a.map(function (x) { return x.usuario; }).indexOf(u.usuario); if (i >= 0) a[i] = cp(u); else a.push(cp(u)); this.guardar(); },
    getPlanta: function (id) { return cp(this.db.plantas.filter(function (x) { return x.id === id; })[0]); },
    getPlantas: function () { return cp(this.db.plantas); },
    putPlanta: function (p) { var a = this.db.plantas, i = a.map(function (x) { return x.id; }).indexOf(p.id); if (i >= 0) a[i] = cp(p); else a.push(cp(p)); this.guardar(); },
    crearPlanta: function (p) {
      p.enlace = ''; p.hojaId = 'demo';
      this.db.plantas.push(cp(p));
      var d = {}; TP.COLECCIONES.forEach(function (c) { d[c] = []; });
      this.db.datos[p.id] = d; this.guardar();
    },
    getSesion: function (h) { return cp(this.db.sesiones.filter(function (s) { return s.hash === h; })[0]); },
    putSesion: function (s) { this.db.sesiones.push(cp(s)); this.db.sesiones = this.db.sesiones.slice(-200); this.guardar(); },
    delSesion: function (h) { this.db.sesiones = this.db.sesiones.filter(function (s) { return s.hash !== h; }); this.guardar(); },
    delSesionesDe: function (u) { this.db.sesiones = this.db.sesiones.filter(function (s) { return s.usuario !== u; }); this.guardar(); },
    getActividad: function (clave) { return cp(this.db.actividad.filter(function (a) { return a.clave === clave; })[0]); },
    putActividad: function (a) { var l = this.db.actividad, i = l.map(function (x) { return x.clave; }).indexOf(a.clave); if (i >= 0) l[i] = cp(a); else l.push(cp(a)); this.guardar(); },
    listActividad: function (f) {
      f = f || {};
      return cp(this.db.actividad.filter(function (a) { return (!f.desde || a.fecha >= f.desde) && (!f.hasta || a.fecha <= f.hasta) && (!f.plantaId || a.plantaId === f.plantaId); }));
    },
    getConfig: function (k) { return this.db.config[k] == null ? '' : this.db.config[k]; },
    setConfig: function (k, v) { this.db.config[k] = String(v); this.guardar(); },
    getColl: function (p, c) { var d = this.db.datos[p]; return d ? cp(d[c] || []) : []; },
    insertar: function (p, c, r) { this.db.datos[p][c].push(cp(r)); this.guardar(); },
    insertarLote: function (p, c, lista) {
      if (!lista || !lista.length) return;
      var a = this.db.datos[p][c];
      lista.forEach(function (r) { a.push(cp(r)); });
      this.guardar();
    },
    reemplazar: function (p, c, r) { var a = this.db.datos[p][c]; for (var i = 0; i < a.length; i++) if (a[i].id === r.id) { a[i] = cp(r); this.guardar(); return; } a.push(cp(r)); this.guardar(); }
  };
})();

// Clave de acceso de todos los usuarios de demostración.
var DEMO_CLAVE = 'demo1234';
var DEMO_USUARIOS = [
  { usuario: 'andres', nombre: 'Andrés (administrador)', rol: 'super', correo: 'andres52780@gmail.com' },
  { usuario: 'laura', nombre: 'Laura Méndez', rol: 'jefe', planta: 0, permisos: { costos: 'e' } },
  { usuario: 'carlos', nombre: 'Carlos Ortiz', rol: 'usuario', planta: 0, permisos: { costos: 'n' } },
  { usuario: 'marta', nombre: 'Marta Gil', rol: 'usuario', planta: 1 }
];

function sembrarDemo() {
  var f = TP.hoy();
  var db = { version: 5, usuarios: [], plantas: [], sesiones: [], actividad: [], config: { umbralInactividad: '3' }, datos: {} };
  var st = new MemStore(); st.cargar(db);
  var plantas = [
    { id: 'pldemo1', nombre: 'Arepas y Panadería La Sabana', nit: '900.000.000-1', ciudad: 'Bogotá', contacto: 'Laura Méndez', telefono: '601 000 0000', activa: true, creada: TP.sumarDias(f, -40) + ' 08:00' },
    { id: 'pldemo2', nombre: 'Lácteos El Roble', nit: '900.000.000-2', ciudad: 'Chía', contacto: 'Marta Gil', telefono: '601 000 0001', activa: true, creada: TP.sumarDias(f, -30) + ' 08:00' }
  ];
  plantas.forEach(function (p) { st.crearPlanta(p); });
  TP.sembrarPlanta(st, 'pldemo1', TP.datosDemo(f));
  DEMO_USUARIOS.forEach(function (d) {
    var u = TP.crearUsuarioObj({ usuario: d.usuario, nombre: d.nombre, rol: d.rol, plantaId: d.rol === 'super' ? '*' : plantas[d.planta].id, correo: d.correo || '', cambiarClave: false, permisos: d.permisos || {} }, DEMO_CLAVE, 'demo-' + d.usuario);
    u.ultimoIngreso = TP.sumarDias(f, -1) + ' 07:15';
    db.usuarios.push(u);
  });
  // Actividad de ejemplo de los últimos 30 días
  var semilla = 7;
  function azar(n) { semilla = (semilla * 9301 + 49297) % 233280; return Math.floor(semilla / 233280 * n); }
  for (var i = 1; i <= 30; i++) {
    var fecha = TP.sumarDias(f, -i), dow = TP.parseF(fecha).getDay();
    if (dow !== 0) {
      var reg = 1 + azar(5);
      db.actividad.push({ clave: fecha + '|carlos', fecha: fecha, plantaId: 'pldemo1', planta: plantas[0].nombre, usuario: 'carlos', nombre: 'Carlos Ortiz', rol: 'usuario', primera: '06:' + TP.z2(10 + azar(40)), ultima: (14 + azar(3)) + ':' + TP.z2(azar(59)), aperturas: 1 + azar(5), registros: reg, detalle: { producciones: Math.ceil(reg / 2), empaques: Math.floor(reg / 2) } });
      if (azar(3) > 0) { var rl = azar(3), dl = azar(2); db.actividad.push({ clave: fecha + '|laura', fecha: fecha, plantaId: 'pldemo1', planta: plantas[0].nombre, usuario: 'laura', nombre: 'Laura Méndez', rol: 'jefe', primera: '07:' + TP.z2(azar(50)), ultima: '11:' + TP.z2(azar(59)), aperturas: 1 + azar(3), registros: rl + dl, detalle: { recepciones: rl, despachos: dl } }); }
    }
    if (i >= 9 && dow % 2 === 1) {
      var r2 = azar(4);
      db.actividad.push({ clave: fecha + '|marta', fecha: fecha, plantaId: 'pldemo2', planta: plantas[1].nombre, usuario: 'marta', nombre: 'Marta Gil', rol: 'usuario', primera: '08:' + TP.z2(azar(50)), ultima: '09:' + TP.z2(azar(59)), aperturas: 1 + azar(2), registros: r2, detalle: r2 ? { recepciones: r2 } : {} });
    }
  }
  db.actividad.forEach(function (a) { if (a.detalle) Object.keys(a.detalle).forEach(function (k) { if (!a.detalle[k]) delete a.detalle[k]; }); });
  return db;
}

function crearServidorDemo() {
  var KEY = 'tp.demo.v5', raw = null, db = null;
  try { raw = localStorage.getItem(KEY); } catch (e) { raw = null; }
  try { db = raw ? JSON.parse(raw) : null; } catch (e) { db = null; }
  var st = new MemStore(function (d) { try { localStorage.setItem(KEY, JSON.stringify(d)); } catch (e) { /* sin almacenamiento: sigue en memoria */ } });
  if (!db || db.version !== 5) db = sembrarDemo();
  st.cargar(db); st.guardar();
  var rnd = function () {
    try { if (typeof crypto !== 'undefined' && crypto.getRandomValues) { var a = new Uint32Array(3); crypto.getRandomValues(a); return Array.prototype.map.call(a, function (x) { return x.toString(36); }).join(''); } } catch (e) { /* respaldo */ }
    return Math.random().toString(36).slice(2, 12) + Math.random().toString(36).slice(2, 12);
  };
  return TP.Engine(st, { rnd: rnd });
}
function reiniciarDemo() { try { localStorage.removeItem('tp.demo.v5'); } catch (e) { /* nada */ } }

if (typeof module !== 'undefined' && module.exports) module.exports = { MemStore: MemStore, sembrarDemo: sembrarDemo, crearServidorDemo: crearServidorDemo, DEMO_CLAVE: DEMO_CLAVE };
