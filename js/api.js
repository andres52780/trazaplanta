/* =====================================================================
   TrazaPlanta · DATOS Y SINCRONIZACIÓN
   ---------------------------------------------------------------------
   - Habla con el servidor (Google Apps Script) o con el servidor demo.
   - Guarda una copia de los datos de la planta en el equipo (IndexedDB)
     para que la app abra rápido y funcione sin internet.
   - Todo registro nuevo entra a una «cola de envío» (outbox): se muestra
     de inmediato y se envía al servidor en cuanto hay conexión. Si el
     servidor lo rechaza, queda marcado con el error para reintentar o
     descartar desde «Mi cuenta».
   ===================================================================== */
'use strict';

var CFG = Object.assign({ API_URL: '', APP_URL: '', SOPORTE: '', SW: true }, window.TRAZA_CONFIG || {});
var DEMO = !CFG.API_URL;

// Estado global de la aplicación
var S = {
  ses: null,            // { token, usuario:{usuario,nombre,rol,plantaId,cambiarClave}, plantas:[{id,nombre}] }
  plantaId: null,       // planta abierta
  D: null,              // datos de la planta abierta: { insumos:[], proveedores:[], ... }
  desde: 0,             // marca de tiempo para sincronización incremental
  outbox: [],           // operaciones pendientes de enviar
  online: true,
  enviando: false, cargando: false,
  ultimaSync: 0,
  view: 'inicio', f: {}, sel: {},
  sucio: false,         // hay cambios que pintar cuando se cierre la ventana abierta
  installEvt: null,
  oculto: 0             // momento en que la app pasó a segundo plano
};

// ---------- Almacenamiento local
var LS = {
  get: function (k) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } },
  set: function (k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* sin espacio o bloqueado */ } },
  del: function (k) { try { localStorage.removeItem(k); } catch (e) { /* nada */ } }
};
var KV = (function () {
  var mem = {}, dbp = null;
  function abrir() {
    if (dbp) return dbp;
    dbp = new Promise(function (res, rej) {
      try {
        var r = indexedDB.open('trazaplanta', 1);
        r.onupgradeneeded = function () { r.result.createObjectStore('kv'); };
        r.onsuccess = function () { res(r.result); };
        r.onerror = function () { rej(r.error); };
        r.onblocked = function () { rej(new Error('IndexedDB bloqueado')); };
      } catch (e) { rej(e); }
    });
    dbp.catch(function () { /* se usa memoria */ });
    return dbp;
  }
  function tx(modo, fn) {
    return abrir().then(function (db) {
      return new Promise(function (res, rej) {
        var t = db.transaction('kv', modo), q = fn(t.objectStore('kv'));
        t.oncomplete = function () { res(q ? q.result : undefined); };
        t.onerror = function () { rej(t.error); }; t.onabort = function () { rej(t.error); };
      });
    });
  }
  return {
    get: function (k) { return tx('readonly', function (s) { return s.get(k); }).then(function (v) { return v === undefined ? mem[k] : v; }, function () { return mem[k]; }); },
    set: function (k, v) { mem[k] = v; return tx('readwrite', function (s) { return s.put(v, k); }).catch(function () { /* queda en memoria */ }); },
    del: function (k) { delete mem[k]; return tx('readwrite', function (s) { return s.delete(k); }).catch(function () { /* nada */ }); }
  };
})();
function copiaDatos(D) { var o = {}; TP.COLECCIONES.forEach(function (c) { o[c] = (D[c] || []).map(function (r) { return r; }); }); return o; }
function claveDatos(p) { return 'd:' + S.ses.usuario.usuario + ':' + p; }
function claveOutbox() { return 'o:' + S.ses.usuario.usuario; }
function guardarCache() { if (!S.ses || !S.plantaId || !S.D) return Promise.resolve(); return KV.set(claveDatos(S.plantaId), { D: copiaDatos(S.D), desde: S.desde, t: Date.now() }); }
function guardarOutbox() { if (!S.ses) return Promise.resolve(); return KV.set(claveOutbox(), S.outbox); }
function cargarOutbox() { return KV.get(claveOutbox()).then(function (o) { S.outbox = Array.isArray(o) ? o : []; }); }
function vacio() { var D = {}; TP.COLECCIONES.forEach(function (c) { D[c] = []; }); return D; }

// ---------- Llamadas al servidor
function ErrorRed(msg) { this.name = 'ErrorRed'; this.message = msg || 'Sin conexión'; }
ErrorRed.prototype = Object.create(Error.prototype);
var servidorDemo = null;
function llamar(payload) {
  payload = Object.assign({}, payload);
  if (S.ses && payload.accion !== 'login') payload.token = S.ses.token;
  if (DEMO) {
    if (!servidorDemo) servidorDemo = crearServidorDemo();
    return new Promise(function (res) { setTimeout(function () { res(JSON.parse(JSON.stringify(servidorDemo.handle(JSON.parse(JSON.stringify(payload)))))); }, 180); });
  }
  var ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
  var tm = setTimeout(function () { if (ctrl) ctrl.abort(); }, 45000);
  return fetch(CFG.API_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(payload), signal: ctrl ? ctrl.signal : undefined, redirect: 'follow', cache: 'no-store' })
    .then(function (r) {
      if (!r.ok) throw new ErrorRed('El servidor respondió ' + r.status);
      return r.text().then(function (t) {
        try { return JSON.parse(t); } catch (e) { throw new ErrorRed('El servidor no respondió como se esperaba. Revise la dirección API_URL en config.js y que la implementación esté publicada para «Cualquier usuario».'); }
      });
    }, function (e) { throw new ErrorRed(e && e.name === 'AbortError' ? 'El servidor tardó demasiado en responder.' : 'Sin conexión con el servidor.'); })
    .finally(function () { clearTimeout(tm); });
}

// ---------- Sesión
function iniciarSesion(usuario, clave) {
  return llamar({ accion: 'login', usuario: usuario, clave: clave }).then(function (r) {
    if (!r.ok) throw new Error(r.error);
    S.ses = { token: r.data.token, usuario: r.data.usuario, plantas: r.data.plantas };
    LS.set('tp.ses', S.ses); S.online = true;
    return cargarOutbox();
  });
}
function cerrarSesion() {
  var p = S.ses ? llamar({ accion: 'salir' }).catch(function () { /* sin conexión: igual se cierra */ }) : Promise.resolve();
  return p.then(function () { S.ses = null; S.D = null; S.plantaId = null; S.outbox = []; S.f = {}; S.sel = {}; LS.del('tp.ses'); });
}
function sesionExpirada() {
  S.ses = null; S.D = null; S.plantaId = null; LS.del('tp.ses');
  closeModal(); mostrarLogin('Su sesión terminó. Ingrese de nuevo. Los registros pendientes de envío se conservan en este equipo.');
}
function ping(apertura) {
  if (!S.ses) return Promise.resolve();
  return llamar({ accion: 'ping', apertura: !!apertura, plantaId: S.plantaId || '' }).then(function (r) {
    if (r.ok) {
      var prevPerm = JSON.stringify(S.ses.usuario.permisos || {});
      S.online = true; S.ses.usuario = r.data.usuario; S.ses.plantas = r.data.plantas; LS.set('tp.ses', S.ses);
      var cambiaronPerm = JSON.stringify(S.ses.usuario.permisos || {}) !== prevPerm;
      if (S.plantaId && !S.ses.plantas.some(function (p) { return p.id === S.plantaId; })) { S.plantaId = null; S.D = null; elegirPlantaInicial(); }
      else if (cambiaronPerm) { render(); if (S.plantaId) sincronizar(true); }
      if (S.ses.usuario.cambiarClave) pedirCambioClave(true);
      renderSide();
    } else if (r.code === 'SESION') sesionExpirada();
  }, function () { S.online = false; pintarEstado(); });
}

// ---------- Planta abierta
function abrirPlanta(id) {
  S.plantaId = id; S.D = null; S.desde = 0; S.sel = {};
  LS.set('tp.planta.' + S.ses.usuario.usuario, id);
  render();
  return KV.get(claveDatos(id)).then(function (c) {
    if (S.plantaId !== id) return;
    S.D = c && c.D ? c.D : vacio();
    TP.COLECCIONES.forEach(function (k) { if (!Array.isArray(S.D[k])) S.D[k] = []; });
    S.outbox.filter(function (o) { return o.plantaId === id; }).forEach(function (o) { aplicarOptimista(o, S.D, false); });
    S.desde = c && c.desde || 0;
    TP.tocar(S.D); render();
    return sincronizar(!S.desde);
  });
}
function elegirPlantaInicial() {
  var ps = S.ses.plantas || [], ult = LS.get('tp.planta.' + S.ses.usuario.usuario);
  var p = ps.filter(function (x) { return x.id === ult; })[0] || ps[0];
  if (p) return abrirPlanta(p.id);
  S.plantaId = null; S.D = null; render(); return Promise.resolve();
}

// ---------- Sincronización (traer cambios)
function idsPendientes(p) {
  var o = {};
  S.outbox.forEach(function (op) {
    if (op.plantaId !== p) return;
    o[(op.rec && op.rec.id) || op.id] = 1;
    if (op.antesExtra) o[op.antesExtra.rec.id] = 1;
    (op.antesLista || []).forEach(function (x) { o[x.id] = 1; });
  });
  return o;
}
function fusionar(D, coll, rec) {
  var a = D[coll];
  for (var i = 0; i < a.length; i++) if (a[i].id === rec.id) { a[i] = rec; return; }
  a.push(rec);
}
function sincronizar(completo) {
  if (!S.ses || !S.plantaId) return Promise.resolve();
  if (S.cargando && S.cargandoPlanta === S.plantaId && !completo) return Promise.resolve();
  var p = S.plantaId, seq = (S._syncSeq = (S._syncSeq || 0) + 1);
  S.cargando = true; S.cargandoPlanta = p; pintarEstado();
  return enviar().then(function () {
    if (seq !== S._syncSeq || p !== S.plantaId) return null;
    return llamar({ accion: 'pull', plantaId: p, desde: completo ? 0 : S.desde });
  }).then(function (r) {
    if (!r) return;
    if (!r.ok) { if (r.code === 'SESION') { sesionExpirada(); return; } toast(r.error, 'bad'); return; }
    S.online = true; S.ultimaSync = Date.now();
    if (seq !== S._syncSeq || p !== S.plantaId) return;
    var pend = idsPendientes(p), hubo = false;
    if (r.data.completo) {
      var D = vacio();
      TP.COLECCIONES.forEach(function (c) { D[c] = r.data.colecciones[c] || []; });
      S.outbox.filter(function (o) { return o.plantaId === p; }).forEach(function (o) { aplicarOptimista(o, D, false); });
      S.D = D; hubo = true;
    } else {
      TP.COLECCIONES.forEach(function (c) { (r.data.colecciones[c] || []).forEach(function (rec) { if (!pend[rec.id]) { fusionar(S.D, c, rec); hubo = true; } }); });
    }
    S.desde = r.data.serverTime - 120000;
    TP.tocar(S.D);
    return guardarCache().then(function () { if (hubo) refrescarVista(); });
  }).catch(function (e) {
    if (seq !== S._syncSeq || p !== S.plantaId) return;
    if (e instanceof ErrorRed) { S.online = false; if (completo && S.D && !S.D.insumos.length) toast(e.message, 'warn'); }
    else console.error(e);
  }).finally(function () {
    if (seq === S._syncSeq) { S.cargando = false; S.cargandoPlanta = null; pintarEstado(); }
  });
}

// ---------- Escritura (cola de envío)
function guardar(op) {
  op.plantaId = S.plantaId; op.cid = TP.uid(); op.t = Date.now();
  aplicarOptimista(op, S.D, true);
  S.outbox.push(op); TP.tocar(S.D);
  return Promise.all([guardarOutbox(), guardarCache()]).then(function () {
    render(); pintarEstado();
    if (!S.online && !DEMO) toast('Guardado en este equipo. Se enviará al servidor cuando haya internet.', 'warn');
    enviar();
  });
}
function aplicarOptimista(op, D, snap) {
  var me = S.ses ? S.ses.usuario.usuario : '';
  var uObj = S.ses ? S.ses.usuario : { usuario: me, nombre: me, rol: 'usuario', permisos: {} };
  if (TP.EXT && TP.EXT.ops && TP.EXT.ops[op.op]) {
    if (snap) op.antesLista = [];
    TP.EXT.ops[op.op]({
      u: uObj, p: op.plantaId, D: D, coll: op.coll, req: op, planta: { id: op.plantaId },
      ok: function (d) { return { ok: true, data: d }; },
      fail: function (m) { return { ok: false, error: m }; },
      iso: TP.ahora,
      marca: function () { return Date.now(); },
      nivel: function (m) { return TP.nivel(uObj, m); },
      registrarActividad: function () {},
      alertar: function () {},
      guardarCambio: function (_p, D2, coll2, rec2) {
        var prev2 = TP.porId(D2[coll2], rec2.id);
        if (snap) op.antesLista.push({ coll: coll2, id: rec2.id, prev: prev2 ? TP.copia(prev2) : null });
        rec2._pend = true;
        fusionar(D2, coll2, rec2);
      }
    });
    return;
  }
  if (op.op === 'crear') {
    var r = TP.limpiar(op.coll, op.rec); r.id = op.rec.id;
    if (TP.EXT && TP.EXT.privados && TP.EXT.privados[op.coll] && TP.nivel(uObj, 'costos') !== 'e') TP.EXT.privados[op.coll].quitar(r);
    TP.preparar(D, op.coll, r, null);
    r.codigo = ''; r.creadoPor = me; r.creado = new Date(op.t).toISOString(); r.anulado = false; r._pend = true;
    if (op._err) r._err = op._err;
    if (op.coll === 'recepciones' && !r.loteInterno) { var ins = TP.porId(D.insumos, r.insumoId); if (ins && ins.codigo) { r.loteInterno = TP.genLoteMP(D, ins, r.fecha, r.id); r._prov = true; } }
    if (op.coll === 'producciones' && !r.lote) { var rc = TP.porId(D.recetas, r.recetaId); if (rc && rc.codigo) { r.lote = TP.genLotePT(D, rc, r.fecha); r._prov = true; } }
    fusionar(D, op.coll, r);
    if (op.coll === 'despachos' && r.pedidoId) {
      var pd = TP.porId(D.pedidos, r.pedidoId);
      if (pd) { if (snap) op.antesExtra = { coll: 'pedidos', rec: TP.copia(pd) }; fusionar(D, 'pedidos', Object.assign({}, pd, { estado: 'Despachado', despachoId: r.id, _pend: true })); }
    }
    if (op.coll === 'recepciones') {
      var pv = TP.porId(D.proveedores, r.proveedorId);
      if (pv && (pv.insumos || []).indexOf(r.insumoId) < 0) fusionar(D, 'proveedores', Object.assign({}, pv, { insumos: (pv.insumos || []).concat([r.insumoId]) }));
    }
    return;
  }
  var id = op.id || (op.rec && op.rec.id), prev = TP.porId(D[op.coll], id);
  if (!prev) return;
  if (snap) op.antes = TP.copia(prev);
  var marca = { _pend: true }; if (op._err) marca._err = op._err;
  if (op.op === 'editar') {
    var n = TP.limpiar(op.coll, op.rec);
    if (TP.EXT && TP.EXT.privados && TP.EXT.privados[op.coll] && TP.nivel(uObj, 'costos') !== 'e') TP.EXT.privados[op.coll].conservar(n, prev);
    TP.preparar(D, op.coll, n, prev);
    if (op.coll === 'recepciones' && !n.loteInterno) n.loteInterno = prev.loteInterno;
    fusionar(D, op.coll, Object.assign({}, prev, n, { id: prev.id, codigo: prev.codigo, mod: new Date().toISOString(), modPor: me, motivoMod: op.motivo }, marca));
  } else if (op.op === 'anular') {
    fusionar(D, op.coll, Object.assign({}, prev, { anulado: true, motivoAnul: op.motivo, anuladoPor: me }, marca));
    if (op.coll === 'despachos' && prev.pedidoId) {
      var pd2 = TP.porId(D.pedidos, prev.pedidoId);
      if (pd2 && pd2.despachoId === prev.id) { if (snap) op.antesExtra = { coll: 'pedidos', rec: TP.copia(pd2) }; fusionar(D, 'pedidos', Object.assign({}, pd2, { estado: 'Pendiente', despachoId: '', _pend: true })); }
    }
  } else if (op.op === 'reactivar') fusionar(D, op.coll, Object.assign({}, prev, { anulado: false }, marca));
  else if (op.op === 'estado') fusionar(D, op.coll, Object.assign({}, prev, { estado: op.estado, motivoEstado: op.motivo || '' }, marca));
}
function cuerpo(op) { return { accion: 'escribir', plantaId: op.plantaId, op: op.op, coll: op.coll, rec: op.rec, id: op.id, motivo: op.motivo, estado: op.estado, entrada: op.entrada }; }
function integrar(p, coll, rec) {
  if (p === S.plantaId && S.D) { fusionar(S.D, coll, rec); TP.tocar(S.D); return Promise.resolve(); }
  return KV.get(claveDatos(p)).then(function (c) { if (!c || !c.D) return; fusionar(c.D, coll, rec); return KV.set(claveDatos(p), c); });
}
function marcarError(op) {
  if (op.plantaId !== S.plantaId || !S.D) return;
  var r = TP.porId(S.D[op.coll], (op.rec && op.rec.id) || op.id);
  if (r) r._err = op._err;
  (op.antesLista || []).forEach(function (x) {
    var r2 = TP.porId(S.D[x.coll], x.id);
    if (r2) r2._err = op._err;
  });
  TP.tocar(S.D);
}
var enviadosLote = 0;
function enviar() {
  if (S.enviando || !S.ses) return Promise.resolve();
  S.enviando = true; pintarEstado();
  var hubo = false; enviadosLote = 0;
  function paso() {
    var op = S.outbox.filter(function (o) { return !o._err; })[0];
    if (!op) return Promise.resolve();
    return llamar(cuerpo(op)).then(function (r) {
      S.online = true;
      if (r.ok) {
        S.outbox = S.outbox.filter(function (o) { return o.cid !== op.cid; });
        var tareas = [integrar(op.plantaId, op.coll, r.data.rec)].concat((r.data.extra || []).map(function (x) { return integrar(op.plantaId, x.coll, x.rec); }));
        return Promise.all(tareas).then(function () { avisarExito(op, r.data.rec); hubo = true; return guardarOutbox(); }).then(paso);
      }
      if (r.code === 'SESION') { sesionExpirada(); return; }
      if (r.code === 'OCUPADO') return;
      op._err = r.error || 'Error desconocido'; marcarError(op); hubo = true;
      toast('No se pudo guardar: ' + op._err, 'bad');
      return guardarOutbox().then(paso);
    }, function (e) { if (e instanceof ErrorRed) { S.online = false; return; } throw e; });
  }
  return paso().catch(function (e) { console.error(e); }).finally(function () {
    S.enviando = false;
    if (enviadosLote > 2) toast('Se enviaron ' + enviadosLote + ' registros pendientes al servidor.', 'ok');
    var fin = hubo ? guardarCache().then(refrescarVista) : Promise.resolve();
    return fin.then(pintarEstado);
  });
}
function avisarExito(op, rec) {
  enviadosLote++;
  if ((op.op !== 'crear' && op.op !== 'bajaMasiva') || Date.now() - op.t > 60000) return;
  if (enviadosLote > 2) return;
  if (op.op === 'bajaMasiva') {
    var nItems = op.entrada && Array.isArray(op.entrada.items) ? op.entrada.items.length : 1;
    toast('Baja en lote guardada (' + nItems + ' ' + (nItems === 1 ? 'lote' : 'lotes') + ').', 'ok');
    return;
  }
  var n = TP.NOMBRES[op.coll][0], N = n.charAt(0).toUpperCase() + n.slice(1);
  var extra = op.coll === 'recepciones' ? ' · lote ' + rec.loteInterno : op.coll === 'producciones' ? ' · lote ' + rec.lote : '';
  var fem = ['recepciones', 'producciones', 'recetas', 'bajas', 'temperaturas', 'areas', 'condiciones', 'evalprov'].indexOf(op.coll) >= 0;
  toast(N + ' ' + (rec.codigo || '') + (fem ? ' guardada' : ' guardado') + extra, 'ok');
}
function reintentar(cid) {
  S.outbox.forEach(function (o) {
    if (o.cid !== cid) return;
    delete o._err;
    if (o.plantaId === S.plantaId && S.D) (o.antesLista || []).forEach(function (x) { var rx = TP.porId(S.D[x.coll], x.id); if (rx) delete rx._err; });
  });
  var r = opRegistro(cid); if (r) delete r._err;
  guardarOutbox().then(function () { render(); enviar(); });
}
function opRegistro(cid) {
  var op = S.outbox.filter(function (o) { return o.cid === cid; })[0];
  if (!op || op.plantaId !== S.plantaId || !S.D) return null;
  return TP.porId(S.D[op.coll], (op.rec && op.rec.id) || op.id) || (op.antesLista && op.antesLista[0] ? TP.porId(S.D[op.antesLista[0].coll], op.antesLista[0].id) : null);
}
function descartar(cid) {
  var op = S.outbox.filter(function (o) { return o.cid === cid; })[0]; if (!op) return Promise.resolve();
  S.outbox = S.outbox.filter(function (o) { return o.cid !== cid; });
  if (op.plantaId === S.plantaId && S.D) {
    if (op.antesLista) {
      op.antesLista.slice().reverse().forEach(function (x) {
        if (x.prev) fusionar(S.D, x.coll, x.prev);
        else S.D[x.coll] = S.D[x.coll].filter(function (r) { return r.id !== x.id; });
      });
    } else if (op.op === 'crear') S.D[op.coll] = S.D[op.coll].filter(function (r) { return r.id !== op.rec.id; });
    else if (op.antes) fusionar(S.D, op.coll, op.antes);
    if (op.antesExtra) fusionar(S.D, op.antesExtra.coll, op.antesExtra.rec);
    TP.tocar(S.D);
  }
  return Promise.all([guardarOutbox(), guardarCache()]).then(function () { render(); toast('Registro descartado.'); if (S.online) sincronizar(true); });
}

// ---------- Administración (requiere conexión)
function adminApi(sub, datos) {
  return llamar(Object.assign({ accion: 'admin.' + sub }, datos || {})).then(function (r) {
    if (r.ok) { S.online = true; return r.data; }
    if (r.code === 'SESION') { sesionExpirada(); throw new Error(r.error); }
    throw new Error(r.error);
  }, function (e) { S.online = false; pintarEstado(); throw new Error(e.message || 'Sin conexión.'); });
}
