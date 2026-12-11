/* =====================================================================
   TrazaPlanta · CONTROLADOR PRINCIPAL
   Navegación, menú según el nivel del usuario, eventos y arranque.
   ===================================================================== */
'use strict';

var LOGO = '<svg viewBox="0 0 32 32" width="32" height="32" aria-hidden="true"><path d="M3 7.5A3.5 3.5 0 0 1 6.5 4H17l12 12-13 13L3 16z" fill="#0D6A62"/><circle cx="9.5" cy="10.5" r="2.4" fill="#fff"/><path d="M12.5 18.5l3.2 3.2 6.3-7" stroke="#fff" stroke-width="2.4" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>';
var TITULOS = {
  maestro: 'Panel maestro', usuarios: 'Usuarios', inicio: 'Panel de la planta', importar: 'Importar desde Excel',
  insumos: 'Materias primas e insumos', proveedores: 'Proveedores', clientes: 'Clientes', recetas: 'Recetas y productos',
  recepcion: 'Recepción de insumos', produccion: 'Producción', empaque: 'Empaque', despacho: 'Despacho', pedidos: 'Pedidos',
  inventario: 'Inventario', trazabilidad: 'Trazabilidad', condiciones: 'Áreas y condiciones ambientales', evaluaciones: 'Evaluación de proveedores',
  temperaturas: 'Temperaturas y equipos', vehiculos: 'Inspección de vehículos', recall: 'Recall y devoluciones', pqrs: 'PQRS de clientes',
  costos: 'Costos y finanzas', compras: 'Compras e IVA', gastos: 'Gastos mensuales', personal: 'Personal', costolote: 'Costo por lote', ventas: 'Ventas', valinv: 'Inventario valorizado', cierre: 'Cierre de mes',
  guia: 'Guía técnica', cuenta: 'Mi cuenta'
};
var VISTA_MOD = {
  insumos: 'insumos', proveedores: 'proveedores', clientes: 'clientes', recetas: 'recetas',
  recepcion: 'recepcion', produccion: 'produccion', empaque: 'empaque', despacho: 'despacho', pedidos: 'pedidos',
  inventario: 'inventario', trazabilidad: 'trazabilidad',
  condiciones: 'condiciones', evaluaciones: 'evaluaciones',
  temperaturas: 'temperaturas', vehiculos: 'vehiculos', recall: 'recall', pqrs: 'pqrs',
  costos: 'costos', compras: 'costos', gastos: 'costos', personal: 'costos', costolote: 'costos', ventas: 'costos', valinv: 'costos', cierre: 'costos'
};
var ACT_MOD = {
  nuevo: true, guardarIns: 'insumos', guardarPrv: 'proveedores', guardarCli: 'clientes', guardarRct: 'recetas', dupRct: 'recetas',
  guardarRec: 'recepcion', nuevaOP: 'produccion', guardarOP: 'produccion', nuevoEMQ: 'empaque', guardarEMQ: 'empaque',
  nuevoDES: 'despacho', guardarDES: 'despacho', despacharPed: 'despacho', cancelarPed: 'pedidos', reabrirPed: 'pedidos', guardarPed: 'pedidos',
  nuevaBaja: 'inventario', bajaInsumo: 'inventario', bajaReceta: 'inventario', bajaAlerta: 'inventario', bajarTodasAlertas: 'inventario', guardarBaja: 'inventario', guardarBajaMasiva: 'inventario', bajaContinuaGuiada: 'inventario', bcConfirmar: 'inventario', bcBajarRestantes: 'inventario',
  evaluarProv: 'evaluaciones', nuevaEvalProv: 'evaluaciones', guardarEvalProv: 'evaluaciones',
  areasRapidas: 'condiciones', nuevaArea: 'condiciones', guardarArea: 'condiciones', nuevaCondicion: 'condiciones', guardarCondicion: 'condiciones',
  nuevoEq: 'temperaturas', guardarEq: 'temperaturas', nuevaTemp: 'temperaturas', guardarTemp: 'temperaturas',
  nuevaVeh: 'vehiculos', guardarVeh: 'vehiculos', nuevoRecall: 'recall', guardarRecall: 'recall', seguirRecall: 'recall',
  nuevaPqr: 'pqrs', guardarPqr: 'pqrs', seguirPqr: 'pqrs', escalarPqr: 'recall',
  nuevoEmp: 'costos', guardarEmp: 'costos', nuevoGasto: 'costos', guardarGasto: 'costos', guardarAjustes: 'costos', costearModal: 'costos', costearOP: 'costos', precioDesModal: 'costos', guardarPrecioRct: 'costos', horasOPModal: 'costos', guardarHorasOP: 'costos', cerrarMes: 'costos', reabrirMes: 'costos', conteoFisico: 'inventario', guardarConteo: 'inventario', modalSaldoIni: 'costos', guardarSaldoIni: 'costos', modalRetiro: 'costos', guardarRetiro: 'costos'
};
var ACT_COLL = { nuevo: 'coll' };
var ACT_VER = { desactivar: true, anular: true, reactivar: true, cancelarPed: true, reabrirPed: true, editar: true };
function vistaPermitida(v) {
  if (v === 'maestro' || v === 'usuarios') return esSuper();
  var m = VISTA_MOD[v]; return !m || puedeVer(m);
}
function requisitoBoton(b) {
  var act = b.dataset.act;
  if (ACT_VER[act] && !puedeEditar()) return 'v';
  if (act === 'editar' || act === 'anular' || act === 'desactivar' || act === 'reactivar') return TP.MOD_COLL[b.dataset.coll] || null;
  if (ACT_COLL[act]) return TP.MOD_COLL[b.dataset[ACT_COLL[act]]] || null;
  var m = ACT_MOD[act]; if (!m) return null;
  return m === true ? null : m;
}
function botonPermitido(b) { var r = requisitoBoton(b); return !r || (r === 'v' ? puedeEditar() : puedeReg(r)); }
function ocultarSinPermiso(root) {
  if (!S.ses) return;
  $$('[data-act]', root || document).forEach(function (b) {
    if (!botonPermitido(b)) { b.hidden = true; b.setAttribute('data-sinperm', '1'); }
    else if (b.getAttribute('data-sinperm')) { b.hidden = false; b.removeAttribute('data-sinperm'); }
  });
}
var DEF = {
  insumos: { q: '', tipo: '', stock: '', orden: 'alfa', anul: false }, proveedores: { q: '', estado: '', anul: false }, clientes: { q: '', orden: 'alfa', anul: false }, recetas: { q: '', destino: '', anul: false },
  recepcion: { ins: '', prv: '', estado: '', q: '', desde: '', hasta: '', anul: false }, produccion: { q: '', rct: '', destino: '', desde: '', hasta: '', anul: false }, empaque: { q: '', rct: '', estado: '', desde: '', hasta: '', anul: false },
  despacho: { q: '', cli: '', desde: '', hasta: '', anul: false }, pedidos: { q: '', cli: '', estado: 'Pendiente', desde: '', hasta: '', anul: false }, inventario: { tab: 'resumen', q: '', tipo: '', ins: '', estado: '', destino: '', motivo: '', desde: '', hasta: '', agot: false, anul: false },
  trazabilidad: { q: '' }, maestro: { pl: '', desde: '', hasta: '' }, usuarios: { pl: '', q: '', inac: false },
  condiciones: { tab: 'dia', area: '', fecha: '', mes: '', dev: false, anul: false }, evaluaciones: { prv: '', desde: '', hasta: '', anul: false },
  temperaturas: { tab: 'dia', eq: '', fecha: '', mes: '', anul: false }, vehiculos: { q: '', desde: '', hasta: '', anul: false }, recall: { tab: 'activos', tipo: '', q: '', anul: false }, pqrs: { estado: '', q: '', anul: false },
  costos: { mes: '' }, compras: { mes: '', prv: '', anul: false }, gastos: { mes: '', periodo: '', desde: '', hasta: '', cat: '', anul: false }, personal: { tipo: '', anul: false }, costolote: { mes: '', rct: '' }, ventas: { mes: '', cli: '', tipo: '' }, valinv: { tab: 'mp', q: '', tipo: '' }, cierre: { mes: '' }
};
function F(v) {
  v = v || S.view;
  if (!S.f[v]) { S.f[v] = JSON.parse(JSON.stringify(DEF[v] || {})); if (v === 'maestro') { S.f[v].desde = TP.sumarDias(TP.hoy(), -6); S.f[v].hasta = TP.hoy(); } }
  return S.f[v];
}
function tituloVista() { return TITULOS[S.view] || 'TrazaPlanta'; }
function iniciales(n) { return String(n || '?').replace(/[^A-Za-zÁÉÍÓÚÑáéíóúñ ]/g, ' ').split(/\s+/).filter(Boolean).slice(0, 2).map(function (x) { return x.charAt(0).toUpperCase(); }).join(''); }

// ---------- Menú según nivel
function navGrupos() {
  var g = [];
  if (esSuper()) g.push({ g: 'Administración', items: [['maestro', 'Panel maestro', 'ADM'], ['usuarios', 'Usuarios', 'USR']] });
  g.push(
    { g: 'Planta', items: [['inicio', 'Panel de la planta', 'INI'], ['importar', 'Importar Excel', 'XLS']] },
    { g: 'Maestros', items: [['insumos', 'Materias primas e insumos', 'MP'], ['proveedores', 'Proveedores', 'PRV'], ['clientes', 'Clientes', 'CLI'], ['recetas', 'Recetas y productos', 'PT']] },
    { g: 'Operación', items: [['recepcion', 'Recepción de insumos', 'REC'], ['produccion', 'Producción', 'OP'], ['empaque', 'Empaque', 'EMQ'], ['despacho', 'Despacho', 'DES'], ['pedidos', 'Pedidos', 'PED']] },
    { g: 'Control y calidad', items: [['inventario', 'Inventario', 'INV'], ['trazabilidad', 'Trazabilidad', 'TRZ'], ['condiciones', 'Áreas y ambiente', 'AMB'], ['evaluaciones', 'Evaluación proveedores', 'EVL']] },
    { g: 'Control sanitario', items: [['temperaturas', 'Temperaturas y equipos', 'T°'], ['vehiculos', 'Inspección de vehículos', 'VEH'], ['recall', 'Recall y devoluciones', 'RCL'], ['pqrs', 'PQRS de clientes', 'PQR']] },
    { g: 'Costos y finanzas', items: [['costos', 'Resumen financiero', 'P&G'], ['compras', 'Compras e IVA', 'CMP'], ['gastos', 'Gastos mensuales', 'GST'], ['personal', 'Personal', 'NOM'], ['costolote', 'Costo por lote', 'CL'], ['ventas', 'Ventas', 'VTA'], ['valinv', 'Inventario valorizado', 'VAL'], ['cierre', 'Cierre de mes', 'CIE']] },
    { g: 'Ayuda', items: [['guia', 'Guía técnica', 'GUÍA'], ['cuenta', 'Mi cuenta', 'YO']] }
  );
  return g.map(function (gr) {
    return { g: gr.g, items: gr.items.filter(function (it) { return V[it[0]] && vistaPermitida(it[0]); }) };
  }).filter(function (gr) { return gr.items.length; });
}

// ---------- Estado de sincronización
function estadoSync() {
  var errs = S.outbox.filter(function (o) { return o._err; }).length, pend = S.outbox.length - errs, cls, t;
  if (errs) { cls = 'bad'; t = errs + (errs === 1 ? ' registro con error' : ' registros con error') + ' · revisar'; }
  else if (!S.online) { cls = 'warn'; t = 'Sin conexión' + (pend ? ' · ' + pend + ' por enviar' : ''); }
  else if (S.enviando || S.cargando) { cls = 'info'; t = 'Sincronizando…'; }
  else if (pend) { cls = 'info'; t = pend + ' por enviar'; }
  else if (DEMO) { cls = 'ok'; t = 'Datos de demostración'; }
  else { cls = 'ok'; t = 'Sincronizado' + (S.ultimaSync ? ' ' + horaCorta(S.ultimaSync) : ''); }
  return { cls: cls, txt: t, html: '<span class="dot ' + cls + '"></span><span>' + esc(t) + '</span>' };
}
function pintarEstado() {
  if (!S.ses) return;
  var e = estadoSync();
  $$('.sync').forEach(function (b) { b.innerHTML = e.html; });
  var d = $('#topSync .dot'); if (d) d.className = 'dot ' + e.cls;
}

// ---------- Pintado
function renderSide() {
  if (!S.ses || !$('#side')) return;
  var u = yo(), ps = S.ses.plantas || [], urg = S.D ? pedidosUrgentes().length : 0, errs = S.outbox.filter(function (o) { return o._err; }).length;
  $('#side').innerHTML = '<div class="brand">' + LOGO + '<div><b>TrazaPlanta</b><small>Trazabilidad de alimentos</small></div><button class="btn sm ghost x" data-act="menu">Cerrar</button></div>' +
    (esSuper() ? '<label class="plant"><span>Planta abierta</span><select data-chg="cambiarPlanta" aria-label="Planta abierta"><option value="">' + (ps.length ? 'Seleccione una planta…' : 'Sin plantas todavía') + '</option>' + ps.map(function (p) { return opt(p.id, p.nombre, S.plantaId); }).join('') + '</select></label>'
      : '<div class="plant"><span>Planta</span><b>' + esc(nombrePlanta() || '—') + '</b></div>') +
    '<div class="who"><span class="av">' + esc(iniciales(u.nombre)) + '</span><div><b>' + esc(u.nombre) + '</b><small>' + esc(TP.ROLES[u.rol] || '') + '</small></div></div>' +
    '<button class="sync" data-act="ir" data-v="cuenta">' + estadoSync().html + '</button>' +
    (S.plantaId && S.D && puedeReg('inventario') ? '<button class="btn sm side-baja" data-act="nuevaBaja">Dar de baja / Merma rápida</button>' : '') +
    '<nav class="nav" aria-label="Módulos">' + navGrupos().map(function (g) {
      return '<div class="nav-g"><div class="gl">' + g.g + '</div>' + g.items.map(function (it) {
        var b = it[0] === 'pedidos' && urg ? '<span class="badge" title="Pedidos para hoy o atrasados">' + urg + '</span>' : it[0] === 'cuenta' && errs ? '<span class="badge">' + errs + '</span>' : '<span></span>';
        return '<a href="#' + it[0] + '" data-act="ir" data-v="' + it[0] + '"' + (S.view === it[0] ? ' aria-current="page"' : '') + '><span class="tag">' + it[2] + '</span><span>' + it[1] + '</span>' + b + '</a>';
      }).join('') + '</div>';
    }).join('') + '</nav><div class="side-foot"><span>Versión ' + TP.VERSION + (DEMO ? ' · demostración' : '') + '</span></div>';
}
function renderTop() {
  var t = $('#top'); if (!t) return;
  var e = estadoSync();
  t.innerHTML = '<button class="btn sm" data-act="menu" aria-label="Abrir menú">Menú</button><div class="tt"><b>' + esc(tituloVista()) + '</b><small>' + esc(nombrePlanta() || 'TrazaPlanta') + '</small></div>' + (S.plantaId && S.D && puedeReg('inventario') ? '<button class="btn sm" data-act="nuevaBaja">Baja</button>' : '') + '<button class="btn sm ghost" data-act="ir" data-v="cuenta" id="topSync" aria-label="' + esc(e.txt) + '"><span class="dot ' + e.cls + '"></span></button>';
}
function banners() {
  var h = '';
  if (DEMO) h += '<div class="demo"><span><b>Modo demostración.</b> Datos ficticios guardados solo en este equipo. Para usar su servidor de Google, escriba su dirección en config.js.</span></div>';
  if (!S.online && !DEMO) h += '<div class="banner"><span><b>Sin conexión.</b> Puede seguir registrando: los datos quedan en este equipo y se envían solos al volver internet.</span></div>';
  var errs = S.outbox.filter(function (o) { return o._err; }).length;
  if (errs && S.view !== 'cuenta') h += '<div class="banner" style="background:var(--bad-soft);color:var(--bad)"><span><b>' + errs + (errs === 1 ? ' registro no se pudo guardar.' : ' registros no se pudieron guardar.') + '</b> Revise el motivo en Mi cuenta.</span><button class="btn sm" data-act="ir" data-v="cuenta">Revisar</button></div>';
  return h;
}
function sinPlanta() {
  if (esSuper()) return head('Planta', 'Seleccione una planta', (S.ses.plantas || []).length ? 'Elija en el menú la planta que quiere revisar, o ábrala desde el panel maestro.' : 'Aún no hay plantas. Créelas desde el panel maestro.', '<button class="btn pri" data-act="ir" data-v="maestro">Ir al panel maestro</button>');
  return empty('Su usuario no tiene una planta activa. Comuníquese con el administrador' + (CFG.SOPORTE ? ' (' + esc(CFG.SOPORTE) + ')' : '') + '.');
}
function render() {
  if (!S.ses) return;
  if (!vistaPermitida(S.view)) S.view = 'inicio';
  var v = V[S.view]; if (!v) { S.view = 'inicio'; v = V.inicio; }
  renderSide(); renderTop();
  var cont = $('#view');
  document.title = tituloVista() + ' · TrazaPlanta';
  if (v.planta && !S.plantaId) { cont.innerHTML = banners() + sinPlanta(); return; }
  if (v.planta && !S.D) { cont.innerHTML = '<div class="cargando">Cargando los datos de la planta…</div>'; return; }
  cont.innerHTML = banners() + v.shell();
  if (v.after) v.after();
  refresh();
  ocultarSinPermiso(cont);
}
function refresh() { var v = V[S.view], t = $('#tbl'); if (t && v && v.table && (!v.planta || S.D)) { t.innerHTML = v.table(); ocultarSinPermiso(t); } }
function refrescarVista() {
  if (!S.ses) return;
  renderSide(); renderTop();
  if (modalAbierto() || $('#cf').innerHTML) { S.sucio = true; return; }
  var a = document.activeElement;
  if (a && a.closest && a.closest('#view .toolbar, #view .trz-form')) { refresh(); return; }
  var y = window.scrollY; render(); window.scrollTo(0, y);
}
function ir(v) {
  S.view = V[v] && vistaPermitida(v) ? v : 'inicio';
  $('#app').classList.remove('menu');
  try { history.replaceState(null, '', '#' + S.view); } catch (e) { /* vista previa */ }
  render(); window.scrollTo(0, 0);
}
function mostrarApp() { $('#login').hidden = true; $('#login').innerHTML = ''; $('#app').hidden = false; }

// ---------- Acciones de los botones (data-act)
var A = {
  closeModal: function () { closeModal(); },
  cfNo: function () { CF_FN = null; $('#cf').innerHTML = ''; if (!modalAbierto()) document.body.style.overflow = ''; },
  cfSi: function () {
    var m = $('#cfMotivo'), lab = m ? m.closest('.fld') : null, req = lab && lab.classList.contains('req');
    if (m && req && m.value.trim().length < 3) { var e = $('#cfErr'); e.textContent = 'Escriba el motivo (al menos 3 letras).'; e.hidden = false; m.focus(); return; }
    var fn = CF_FN, mot = m ? m.value.trim() : ''; A.cfNo(); if (fn) fn(mot);
  },
  menu: function () { $('#app').classList.toggle('menu'); },
  masFiltros: function (b) { var t = b.closest('.toolbar'); t.classList.toggle('abierta'); b.textContent = t.classList.contains('abierta') ? 'Menos opciones' : 'Más opciones'; },
  ir: function (b) { if (b.dataset.t && b.dataset.v === 'inventario') F('inventario').tab = b.dataset.t; ir(b.dataset.v); },
  toc: function (b) { var el = document.getElementById(b.dataset.k); if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' }); },
  copiarTabla: function () {
    var d = infoDatosTabla(); if (!d || !d.rows.length) return toast('No hay tabla para copiar.', 'warn');
    copyText(d.rows.map(function (r) { return r.join('\t'); }).join('\n'), d.seleccionados ? 'Se copiaron ' + d.seleccionados + ' filas seleccionadas. Péguelas en Excel con Ctrl+V.' : 'Tabla copiada. Péguela en Excel con Ctrl+V.');
  },
  xlsxTabla: function () {
    var d = infoDatosTabla(); if (!d || !d.rows.length) return toast('No hay datos para exportar a Excel.', 'warn');
    var sub = 'Generado el ' + new Date().toLocaleString('es-CO') + ' · ' + (d.seleccionados ? d.seleccionados + ' filas seleccionadas' : d.total + ' filas');
    var bytes = TPXLSX.construir(d.rows, { hoja: tituloVista(), titulo: (nombrePlanta() || 'TrazaPlanta') + ' · ' + tituloVista(), subtitulo: sub });
    descargarBin(S.view + '-' + TP.hoy() + '.xlsx', bytes, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  },
  csvTabla: function () {
    var d = infoDatosTabla(); if (!d || !d.rows.length) return toast('No hay tabla para descargar.', 'warn');
    descargar(S.view + '-' + TP.hoy() + '.csv', d.rows.map(function (r) { return r.map(function (c) { return '"' + c.replace(/"/g, '""') + '"'; }).join(';'); }).join('\r\n'), 'text/csv;charset=utf-8');
  },
  limpiarSel: function () { S.sel[selKey()] = {}; $$('#tbl input.sel-row, #tbl input.sel-all').forEach(function (c) { c.checked = false; }); actualizarSelUI(); },
  limpiarFiltros: function () { S.f[S.view] = null; F(); render(); },

  // registros genéricos
  nuevo: function (b) { FORMS[b.dataset.coll](); },
  editar: function (b) { if (!puedeEditar()) return toast('Su usuario no puede corregir registros.', 'warn'); FORMS[b.dataset.coll](b.dataset.id); },
  desactivar: function (b) {
    var coll = b.dataset.coll, r = TP.porId(S.D[coll], b.dataset.id);
    confirmBox('¿Desactivar <b>' + esc(r.nombre) + '</b>? Dejará de aparecer para nuevos registros. Su historial se conserva y puede reactivarse.', function (mot) { guardar({ op: 'anular', coll: coll, id: r.id, motivo: mot }); }, 'Desactivar', 'Motivo');
  },
  anular: function (b) {
    var coll = b.dataset.coll, r = TP.porId(S.D[coll], b.dataset.id), dep = TP.dependencias(S.D, coll, r);
    if (dep) return toast(dep, 'warn');
    var desc = (r.codigo || '') + (r.lote ? ' · lote ' + r.lote : r.loteInterno ? ' · lote ' + r.loteInterno : '');
    var efecto = { recepciones: 'El lote sale del inventario.', producciones: 'Los insumos usados vuelven al inventario.', empaques: 'Los empaques usados vuelven al inventario.', despachos: 'El producto vuelve al inventario' + (r.pedidoId ? ' y el pedido queda pendiente otra vez.' : '.'), bajas: 'La cantidad vuelve al inventario del lote.', pedidos: 'El pedido deja de aparecer como pendiente.' }[coll] || '';
    confirmBox('¿Anular el registro <b>' + esc(desc) + '</b>? ' + efecto + ' El registro queda en el historial marcado como anulado.', function (mot) { guardar({ op: 'anular', coll: coll, id: r.id, motivo: mot }); }, 'Anular', 'Motivo de la anulación');
  },
  reactivar: function (b) { guardar({ op: 'reactivar', coll: b.dataset.coll, id: b.dataset.id }); },
  guardarIns: function (b) { guardarIns(b); }, guardarPrv: function (b) { guardarPrv(b); }, guardarCli: function (b) { guardarCli(b); }, guardarRct: function (b) { guardarRct(b); },
  guardarRec: function (b) { guardarRec(b); }, guardarOP: function () { guardarOP(); }, guardarEMQ: function () { guardarEMQ(); }, guardarDES: function () { guardarDES(); }, guardarPed: function (b) { guardarPed(b); }, guardarBaja: function () { guardarBaja(); },
  verIngresos: function (b) { S.f.recepcion = null; F('recepcion').ins = b.dataset.id; ir('recepcion'); },
  verPrvIng: function (b) { S.f.recepcion = null; F('recepcion').prv = b.dataset.id; ir('recepcion'); },
  cliHist: function (b) { cliHist(b.dataset.id); }, verRct: function (b) { verRct(b.dataset.id); },
  dupRct: function (b) { var r = TP.copia(RCT(b.dataset.id)); r.nombre += ' (copia)'; FORMS.recetas(null, r); },
  verRec: function (b) { verRec(b.dataset.id); }, verOP: function (b) { verOP(b.dataset.id); }, verDES: function (b) { verDES(b.dataset.id); },
  agregarFila: function (b) {
    var k = b.dataset.k, box = $({ ing: '#r_ing', paso: '#r_pasos', emp: '#r_emp', ped: '#pd_items' }[k]);
    box.insertAdjacentHTML('beforeend', { ing: ingRow, paso: pasoRow, emp: empRow, ped: pedRow }[k]());
    var x = $('input,select', box.lastElementChild); if (x) x.focus();
  },
  quitarFila: function (b) { var r = b.closest('.dr'), box = r.parentElement; if (box.children.length <= 1) { $$('input,select', r).forEach(function (x) { if (x.type === 'checkbox') x.checked = false; else x.value = ''; }); return; } r.remove(); },
  quitarLinea: function (b) { b.closest('tr').remove(); },
  quitarGrupo: function (b) { b.closest('tbody').remove(); },

  // producción, empaque y despacho
  nuevaOP: function () { nuevaOP(); },
  otroLote: function (b) { var tb = b.closest('tbody'), m = INS(tb.dataset.mat); insertarLinea(tb, lineaLoteMP(m, { id: siguienteLoteLibre(tb, lotesDisp(m.id)), cantidad: 0 }, false)); },
  otroLoteIng: function (b) { var tb = b.closest('tbody'), rid = tb.dataset.rctIng; insertarLinea(tb, lineaLotePT(rid, { id: siguienteLoteLibre(tb, lotesPT(rid)), cantidad: 0 }, true)); },
  nuevoEMQ: function () { nuevoEMQ(); },
  otroLoteEmp: function (b) { var tb = b.closest('tbody'), m = INS(tb.dataset.mat); if (!m) return toast('Elija primero el empaque.', 'warn'); insertarLinea(tb, lineaLoteMP(m, { id: siguienteLoteLibre(tb, lotesDisp(m.id)), cantidad: 0 }, true)); },
  emqAgregar: function () { $('#em_tabla').insertAdjacentHTML('beforeend', grupoEmp({ libre: true, upe: 1 }, num($('#em_und').value))); },
  nuevoDES: function () { nuevoDES(); },
  desAgregar: function () { $('#ds_tabla').insertAdjacentHTML('beforeend', grupoPT('', 0)); },
  otroLotePT: function (b) { var tb = b.closest('tbody'), rid = tb.dataset.rct; if (!rid) return toast('Elija primero el producto.', 'warn'); insertarLinea(tb, lineaLotePT(rid, { id: siguienteLoteLibre(tb, lotesPT(rid)), cantidad: 0 })); },
  cargarHabitual: function () { cargarHabitual(); },
  despacharPed: function (b) { var p = PED(b.dataset.id); if (!p) return; closeModal(); nuevoDES({ clienteId: p.clienteId, pedidoId: p.id }); },
  cancelarPed: function (b) { var p = PED(b.dataset.id); confirmBox('¿Cancelar el pedido <b>' + esc(p.codigo || '') + '</b> de ' + esc(nomCli(p.clienteId)) + '?', function (mot) { guardar({ op: 'estado', coll: 'pedidos', id: p.id, estado: 'Cancelado', motivo: mot }); }, 'Cancelar pedido', 'Motivo (opcional)'); },
  reabrirPed: function (b) { guardar({ op: 'estado', coll: 'pedidos', id: b.dataset.id, estado: 'Pendiente', motivo: 'Reabierto' }); },
  cargarHabPed: function () { var c = CLI($('#pd_cli').value); if (!c) return; $('#pd_items').innerHTML = (c.habituales || []).filter(function (h) { return RCT(h.recetaId); }).map(pedRow).join('') || pedRow(); },
  pedTab: function (b) { F('pedidos').estado = b.dataset.t; render(); },
  invTab: function (b) { F('inventario').tab = b.dataset.t; render(); },
  invLotes: function (b) { var f = F('inventario'); f.tab = 'lotes'; f.ins = b.dataset.id; f.q = ''; f.tipo = ''; render(); },
  nuevaBaja: function (b) { nuevaBaja(b.dataset.tipo, b.dataset.id); },
  bajaInsumo: function (b) { nuevaBaja('MP', null, { insId: b.dataset.id }); },
  bajaReceta: function (b) { if ($('#modal').innerHTML) closeModal(); nuevaBaja('PT', null, { rctId: b.dataset.id }); },
  bajaAlerta: function (b) { nuevaBaja(b.dataset.tipo, b.dataset.id, { motivo: b.dataset.mot, cantidad: b.dataset.cant }); },
  bajarTodasAlertas: function () { if (typeof modalBajaAlertas === 'function') modalBajaAlertas(); },
  guardarBajaMasiva: function (b) { if (typeof guardarBajaMasiva === 'function') guardarBajaMasiva(b); },
  bajaTotal: function () { var info = bajaDispActual(); if (!info) return toast('Seleccione primero un lote.', 'warn'); $('#bj_cant').value = info.disp; if ($('#bj_fisico')) $('#bj_fisico').value = 0; },
  rastrear: function (b) { closeModal(); F('trazabilidad').q = b.dataset.lot; ir('trazabilidad'); },
  copiarInforme: function () {
    var s = $$('#tbl .trace'); if (!s.length) return;
    copyText('INFORME DE TRAZABILIDAD · ' + nombrePlanta() + '\nGenerado: ' + new Date().toLocaleString('es-CO') + ' por ' + yo().nombre + '\nLote consultado: ' + F('trazabilidad').q + '\n\n' + s.map(function (x) { return x.innerText; }).join('\n\n────────\n\n'), 'Informe copiado. Péguelo en un documento como evidencia.');
  },

  // sesión y cuenta
  entrarDemo: function (b) { $('#lg_u').value = b.dataset.u; $('#lg_c').value = DEMO_CLAVE; hacerLogin(); },
  instalarApp: function () { instalarApp(); },
  cambiarClave: function () { pedirCambioClave(false); },
  guardarClave: function (b) { guardarClave(b); },
  salir: function () {
    var pend = S.outbox.length;
    confirmBox(pend ? 'Tiene <b>' + pend + '</b> registros sin enviar. Quedarán guardados en este equipo y se enviarán cuando vuelva a entrar con su usuario. ¿Salir de todas formas?' : '¿Cerrar la sesión en este equipo?', function () { cerrarSesion().then(function () { mostrarLogin(); }); }, 'Salir');
  },
  reiniciarDemo: function () { confirmBox('¿Borrar los cambios de la demostración y volver a los datos iniciales?', function () { reiniciarDemo(); servidorDemo = null; KV.del(claveOutbox()); KV.del(claveDatos('pldemo1')); KV.del(claveDatos('pldemo2')); S.outbox = []; cerrarSesion().then(function () { mostrarLogin('Datos de demostración reiniciados.'); }); }, 'Reiniciar'); },
  sincronizar: function () { enviar().then(function () { return sincronizar(false); }).then(function () { if (S.online) toast('Sincronizado.', 'ok'); else toast('Sin conexión con el servidor.', 'warn'); if (S.view === 'cuenta') render(); }); },
  recargarTodo: function () { sincronizar(true).then(function () { if (S.online) toast('Datos descargados de nuevo.', 'ok'); }); },
  reintentar: function (b) { reintentar(b.dataset.cid); },
  descartar: function (b) { confirmBox('¿Descartar este registro? No se enviará al servidor y desaparecerá de este equipo.', function () { descartar(b.dataset.cid); }, 'Descartar'); },

  // administración
  admRecargar: function () { ADM.resumen = null; ADM.actividad = null; pintarMaestro(); cargarResumen(); },
  formPlanta: function (b) { formPlanta(b.dataset.id); },
  guardarPlanta: function (b) { guardarPlanta(b); },
  abrirPlanta: function (b) { abrirPlanta(b.dataset.id); ir('inicio'); },
  verActividad: function (b) { F('maestro').pl = b.dataset.id; consultarActividad(); var x = $('#actividad'); if (x) { var s = $('#actividad select'); if (s) s.value = b.dataset.id; x.scrollIntoView({ behavior: 'smooth' }); } },
  admActividad: function () { consultarActividad(); },
  admUmbral: function () { adminApi('config', { umbral: $('#adm_umbral').value }).then(function (d) { ADM.resumen.umbral = d.umbral; pintarMaestro(); toast('Guardado.', 'ok'); }, function (e) { toast(e.message, 'bad'); }); },
  admCorreos: function () { adminApi('config', { correos: $('#adm_correos').value }).then(function (d) { ADM.resumen.correos = d.correos; pintarMaestro(); toast('Correos guardados.', 'ok'); }, function (e) { toast(e.message, 'bad'); }); },
  formUsuario: function (b) { formUsuario(b.dataset.u || null); },
  guardarUsuario: function (b) { guardarUsuario(b); },
  cargarUsuarios: function () { ADM.errorU = ''; refresh(); cargarUsuarios(); },
  restablecer: function (b) {
    var u = b.dataset.u;
    confirmBox('¿Restablecer la clave de <b>' + esc(u) + '</b>? Se generará una clave temporal y se cerrarán sus sesiones abiertas.', function () { adminApi('restablecer', { usuario: u }).then(function (r) { mensajeAcceso(r.usuario, r.clave, true); ADM.usuarios = null; cargarUsuarios(); }, function (e) { toast(e.message, 'bad'); }); }, 'Restablecer');
  },
  activarUsuario: function (b) {
    var u = (ADM.usuarios || []).filter(function (x) { return x.usuario === b.dataset.u; })[0]; if (!u) return;
    var fn = function () { adminApi('usuario', { nuevo: false, usuario: Object.assign({}, u, { activo: !u.activo }) }).then(function () { toast(u.activo ? 'Usuario desactivado.' : 'Usuario activado.', 'ok'); ADM.usuarios = null; cargarUsuarios(); }, function (e) { toast(e.message, 'bad'); }); };
    if (u.activo) confirmBox('¿Desactivar a <b>' + esc(u.nombre) + '</b>? No podrá entrar. Sus registros se conservan.', fn, 'Desactivar'); else fn();
  },
  copiarMensaje: function () { copyText(S.msjAcceso || '', 'Mensaje copiado. Péguelo en WhatsApp o en un correo.'); }
};
function insertarLinea(tb, html) { var f = $('tr.falta', tb); if (f) f.insertAdjacentHTML('beforebegin', html); else tb.insertAdjacentHTML('beforeend', html); }

// ---------- Cambios en listas (data-chg)
var CHG = {
  ckCambio: function () { $$('#modal form').forEach(function (f) { var w = $('[data-ckwarn]', f); if (w) w.hidden = !$('input[type=radio][value=NC]:checked', f); }); },
  filaUnidad: function (el) {
    var v = el.value || '', u = '';
    if (v.indexOf('R:') === 0) u = unidadRct(RCT(v.slice(2)));
    else { var m = INS(v.indexOf('I:') === 0 ? v.slice(2) : v); u = m ? m.unidad : ''; }
    $('.u', el.closest('.dr')).textContent = u;
  },
  rctDestino: function (el) { var x = $('#r_emp_opc'); if (x) x.textContent = el.value === 'MP' ? '(opcional para mezclas internas)' : ''; },
  recIns: function (el) {
    var m = INS(el.value), sel = $('#rc_prv'), cur = sel.value;
    $('#rc_u').textContent = m ? m.unidad : '';
    $('#rc_checks').innerHTML = m ? checksHTML(TP.checksPara(m), 'rk') : '';
    if (typeof actualizarRangoTempRec === 'function') actualizarRangoTempRec(m);
    sel.innerHTML = prvOptions(el.value, cur);
    if (!sel.value) { var p = act(S.D.proveedores).filter(function (x) { return (x.insumos || []).indexOf(el.value) >= 0; })[0]; if (p) sel.value = p.id; }
  },
  opReceta: function () {
    var r = RCT($('#op_rct').value), u = unidadRct(r), t = num($('#op_tandas').value) || 1, tabla = $('#fOP table.tf');
    $$('tbody', tabla).forEach(function (x) { x.remove(); });
    tabla.insertAdjacentHTML('beforeend', r.ingredientes.map(function (i) { return grupoIng(i, t); }).join('') || '<tbody><tr><td colspan="3" class="muted">La receta no tiene ingredientes.</td></tr></tbody>');
    $('#op_pasos').innerHTML = r.pasos.length ? '<div class="steps">' + r.pasos.map(function (p, i) {
      var rango = p.valMin || p.valMax ? ('Rango: ' + (p.valMin || '—') + ' a ' + (p.valMax || '—')) : '';
      return '<div class="step"><div class="sn">' + (i + 1) + '</div><div><div class="st">' + esc(p.texto) + ' ' + (p.pcc ? pill('PCC', 'bad') : '') + (p.tipoControl ? ' ' + pill(p.tipoControl, '') : '') + '</div>' + (p.parametro ? '<div class="sub">Parámetro: ' + esc(p.parametro) + '</div>' : '') + (p.requisito ? '<div class="sub">Calidad: ' + esc(p.requisito) + '</div>' : '') + (rango ? '<div class="sub mono">' + esc(rango) + '</div>' : '') + '</div><input class="sv" data-inp="opPasoVal" data-min="' + esc(p.valMin || '') + '" data-max="' + esc(p.valMax || '') + '" placeholder="' + (p.pcc ? 'Valor medido (obligatorio)' : 'Valor u observación') + '" aria-label="Registro del paso ' + (i + 1) + '"><label><input type="checkbox" class="sc" checked> Cumple</label></div>';
    }).join('') + '</div>' : '<p class="muted">Esta receta no tiene pasos registrados.</p>';
    $('#op_lote').dataset.manual = ''; $('#op_venc').dataset.manual = '';
    CHG.opAuto(); $('#op_teo').textContent = fmtN(num(r.rendimiento) * t) + ' ' + u;
    if ($('#op_u1')) $('#op_u1').textContent = u;
    if ($('#op_u2')) $('#op_u2').textContent = u;
  },
  opAuto: function () { var r = RCT($('#op_rct').value), f = $('#op_fecha').value; if (!r || !f) return; if (!$('#op_lote').dataset.manual) $('#op_lote').value = r.codigo ? TP.genLotePT(S.D, r, f) : ''; if (!$('#op_venc').dataset.manual) $('#op_venc').value = num(r.vidaUtil) > 0 ? TP.sumarDias(f, r.vidaUtil) : ''; },
  manual: function (el) { el.dataset.manual = '1'; },
  emqOP: function () {
    var o = OPR($('#em_op').value), r = o ? RCT(o.recetaId) : null, und = o ? pendEmp(o) : 0, t = $('#em_tabla');
    $('#em_und').value = und; $$('tbody', t).forEach(function (x) { x.remove(); });
    var gs = r ? (r.empaques || []).filter(function (e) { return INS(e.insumoId); }) : [];
    t.insertAdjacentHTML('beforeend', gs.length ? gs.map(function (e) { return grupoEmp(e, und); }).join('') : grupoEmp({ libre: true, upe: 1 }, und));
  },
  emqMat: function (el) { var tb = el.closest('tbody'); tb.dataset.mat = el.value; reconstruirEmp(tb); },
  desCli: function (el, mantener) {
    var c = CLI(el.value), h = c ? (c.habituales || []).filter(function (x) { return RCT(x.recetaId); }) : [];
    $('#ds_hab').innerHTML = c && !mantener ? '<div class="habit"><span>' + (h.length ? '<b>' + esc(c.nombre) + '</b> suele pedir: ' + h.map(function (x) { return esc(nomRct(x.recetaId)) + ' × ' + fmtN(x.cantidad) + ' <span class="muted">(disp. ' + fmtN(stockPT(x.recetaId)) + ')</span>'; }).join(' · ') : '<b>' + esc(c.nombre) + '</b> no tiene pedido habitual registrado.') + '</span>' + (h.length ? '<button type="button" class="btn sm pri" data-act="cargarHabitual">Cargar pedido habitual</button>' : '') + '</div>' : '';
    if (!$('#ds_tabla tbody.grp')) $('#ds_tabla').insertAdjacentHTML('beforeend', grupoPT('', 0));
  },
  desProd: function (el) {
    var tb = el.closest('tbody'), r = RCT(el.value);
    tb.dataset.rct = el.value;
    if ($('.pv', tb)) $('.pv', tb).value = r && r.precioVenta ? r.precioVenta : '';
    if ($('.pi', tb)) $('.pi', tb).value = r && r.ivaVenta ? r.ivaVenta : '';
    reemplazarLineas(tb, lineasPT(el.value, num($('.cant', tb).value)));
  },
  pedCli: function (el) { var c = CLI(el.value), h = c ? (c.habituales || []).filter(function (x) { return RCT(x.recetaId); }) : []; $('#pd_hab').innerHTML = h.length ? '<div class="habit"><span><b>' + esc(c.nombre) + '</b> suele pedir: ' + h.map(function (x) { return esc(nomRct(x.recetaId)) + ' × ' + fmtN(x.cantidad); }).join(' · ') + '</span><button type="button" class="btn sm pri" data-act="cargarHabPed">Cargar pedido habitual</button></div>' : ''; },
  pedProd: function (el) { var rc = RCT(el.value); $('.u', el.closest('.dr')).textContent = el.value ? 'Disponible: ' + fmtN(stockPT(el.value)) + ' ' + unidadRct(rc) : ''; },
  bajaTipo: function (el) { var f = $('#fBaja'); $('#bj_lote').innerHTML = bajaOpciones(el.value, '', $('#bj_q').value, { insId: f && f.dataset.ins || '', rctId: f && f.dataset.rct || '' }); actualizarInfoBaja(); },
  bajaLote: function () { if ($('#bj_fisico')) $('#bj_fisico').value = ''; actualizarInfoBaja(); },
  rolUsuario: function (el) { $('#us_plw').hidden = el.value === 'super'; },
  cambiarPlanta: function (el) { if (el.value) abrirPlanta(el.value); }
};
function reconstruirEmp(tb) {
  var m = INS(tb.dataset.mat), und = num($('#em_und').value), upe = num($('.upe', tb).value) || 1, req = und > 0 ? Math.ceil(und / upe) : 0;
  $('.req', tb).textContent = req;
  reemplazarLineas(tb, m ? lineasMP(m, req, true) : '');
}

// ---------- Escritura en campos (data-inp)
var INP = {
  manual: function (el) { el.dataset.manual = '1'; },
  opTandas: function () {
    var t = num($('#op_tandas').value), r = RCT($('#op_rct').value);
    $$('#fOP tbody.grp').forEach(function (tb) {
      var teo = TP.n3(num(tb.dataset.base) * t);
      $('.teo', tb).textContent = fmtN(teo);
      if (tb.dataset.rctIng) reemplazarLineas(tb, lineasPT(tb.dataset.rctIng, teo, true));
      else { var m = INS(tb.dataset.mat); reemplazarLineas(tb, lineasMP(m, teo, false)); }
    });
    $('#op_teo').textContent = r ? fmtN(num(r.rendimiento) * t) + ' ' + unidadRct(r) : '';
  },
  bajaBuscar: function (el) {
    var f = $('#fBaja'), cur = $('#bj_lote').value, curId = cur.indexOf(':') > 0 ? cur.split(':')[1] : '', curTipo = cur.indexOf(':') > 0 ? cur.split(':')[0] : ($('#bj_tipo').value || '');
    $('#bj_lote').innerHTML = bajaOpciones($('#bj_tipo').value, curId, el.value, { insId: f && f.dataset.ins || '', rctId: f && f.dataset.rct || '' });
    if (cur && $('#bj_lote option[value="' + cur + '"]')) $('#bj_lote').value = cur;
    else if (curTipo && $('#bj_lote').options.length === 1 && $('#bj_lote').value) actualizarInfoBaja();
    actualizarInfoBaja();
  },
  bajaFisico: function (el) {
    var info = bajaDispActual();
    if (!info) return;
    if (el.value === '') return;
    var fis = Math.max(0, num(el.value)), diff = Math.max(0, TP.n3(info.disp - fis));
    $('#bj_cant').value = diff;
    var mot = $('#bj_mot');
    if (mot && TP.MOTIVOS.indexOf('Estandarización de inventario') >= 0) mot.value = 'Estandarización de inventario';
  },
  emqTodos: function () { $$('#em_tabla tbody.grp').forEach(reconstruirEmp); },
  emqGrupo: function (el) { reconstruirEmp(el.closest('tbody')); },
  desCant: function (el) { var tb = el.closest('tbody'); reemplazarLineas(tb, lineasPT(tb.dataset.rct, num(el.value))); },
  sugerirUsuario: function (el) { var u = $('#us_usuario'); if (u && !u.dataset.manual) u.value = sugerirUsuario(el.value); },
  recTempCheck: function () { if (typeof actualizarRangoTempRec === 'function') actualizarRangoTempRec(); },
  opPasoVal: function (el) {
    var mn = el.dataset.min, mx = el.dataset.max;
    if (mn === '' && mx === '') return;
    var step = el.closest('.step'), chk = step ? $('.sc', step) : null, v = el.value.trim();
    if (!v) { el.style.borderColor = ''; return; }
    var x = TP.num(v.replace(/[^\d.,-]/g, ''));
    if (!isNaN(x)) {
      var okR = (mn === '' || x >= TP.num(mn)) && (mx === '' || x <= TP.num(mx));
      el.style.borderColor = okR ? 'var(--ok)' : 'var(--bad)';
      if (chk) chk.checked = okR;
    }
  }
};
Object.assign(A, ACT_EXT);
Object.assign(CHG, CHG_EXT);
Object.assign(INP, INP_EXT);

// ---------- Filtros (data-f)
function setF(t) {
  var k = t.dataset.f, f = F(), v = t.type === 'checkbox' ? t.checked : t.value;
  if (f[k] === v) return; f[k] = v;
  if (S.view === 'inventario' && (k === 'agot')) return render();
  refresh();
}

// ---------- Eventos globales
document.addEventListener('click', function (e) {
  var b = e.target.closest('[data-act]');
  if (!b) { if (e.target.classList && e.target.classList.contains('scrim')) $('#app').classList.remove('menu'); return; }
  if (b.tagName === 'A') e.preventDefault();
  var fn = A[b.dataset.act];
  if (fn) {
    var req = requisitoBoton(b);
    if (req === 'v' ? !puedeEditar() : (req && !puedeReg(req))) return toast('Su usuario no tiene permiso para hacer eso.', 'warn');
    try { fn(b, e); } catch (x) { console.error(x); toast('Ocurrió un error inesperado: ' + x.message, 'bad'); }
  }
});
document.addEventListener('input', function (e) {
  var t = e.target;
  if (t.id === 'us_usuario') t.dataset.manual = '1';
  if (t.dataset.f !== undefined && t.type !== 'checkbox' && t.tagName !== 'SELECT') setF(t);
  if (t.dataset.inp && INP[t.dataset.inp]) INP[t.dataset.inp](t, e);
});
document.addEventListener('change', function (e) {
  var t = e.target;
  if (t.classList && t.classList.contains('sel-all')) {
    var tbl = t.closest('table');
    if (tbl) $$('tbody tr input.sel-row', tbl).forEach(function (c) { c.checked = t.checked; });
    actualizarSelUI(); return;
  }
  if (t.classList && t.classList.contains('sel-row')) { actualizarSelUI(); return; }
  if (t.dataset.f !== undefined) setF(t);
  if (t.dataset.chg && CHG[t.dataset.chg]) { try { CHG[t.dataset.chg](t, e); } catch (x) { console.error(x); } }
});
document.addEventListener('submit', function (e) {
  var f = e.target; e.preventDefault();
  if (f.dataset.submit === 'login') hacerLogin();
  if (f.dataset.submit === 'rastrear') { F('trazabilidad').q = $('#trz_q').value.trim(); render(); }
});
document.addEventListener('keydown', function (e) {
  if (e.key === 'Escape') {
    if ($('#cf').innerHTML) A.cfNo();
    else if (modalAbierto() && $('#modal [data-act=closeModal]')) closeModal();
    else $('#app').classList.remove('menu');
  }
  if (e.key === 'Enter' && e.target.tagName === 'INPUT' && e.target.type !== 'search' && e.target.closest('#modal form')) {
    e.preventDefault(); var p = $('#modal footer .btn.pri'); if (p) p.click();
  }
});
window.addEventListener('online', function () { S.online = true; pintarEstado(); enviar().then(function () { return sincronizar(false); }); });
window.addEventListener('offline', function () { S.online = false; pintarEstado(); });
document.addEventListener('visibilitychange', function () {
  if (!S.ses) return;
  if (document.hidden) { S.oculto = Date.now(); return; }
  if (S.oculto && Date.now() - S.oculto > 30 * 60000) ping(true);
  S.oculto = 0;
  enviar().then(function () { return sincronizar(false); });
});
setInterval(function () {
  if (!S.ses || document.hidden) return;
  if (S.outbox.some(function (o) { return !o._err; })) enviar();
}, 30000);
setInterval(function () {
  if (!S.ses || document.hidden || !S.plantaId || modalAbierto()) return;
  sincronizar(false);
}, 180000);

// ---------- Instalación y actualizaciones
window.addEventListener('beforeinstallprompt', function (e) { e.preventDefault(); S.installEvt = e; renderLoginInstalar(); if (S.ses && S.view === 'cuenta' && !modalAbierto()) render(); });
window.addEventListener('appinstalled', function () { S.installEvt = null; toast('TrazaPlanta quedó instalada. Ábrala desde su icono.', 'ok'); renderLoginInstalar(); });
function registrarSW() {
  if (CFG.SW === false || !('serviceWorker' in navigator) || !/^https?:$/.test(location.protocol)) return;
  navigator.serviceWorker.register('sw.js').then(function (reg) {
    reg.addEventListener('updatefound', function () {
      var w = reg.installing; if (!w) return;
      w.addEventListener('statechange', function () { if (w.state === 'installed' && navigator.serviceWorker.controller) avisoActualizacion(w); });
    });
    if (reg.waiting && navigator.serviceWorker.controller) avisoActualizacion(reg.waiting);
    setInterval(function () { reg.update().catch(function () { /* sin conexión */ }); }, 3600000);
  }).catch(function () { /* el navegador no permite instalar */ });
  var recargando = false;
  navigator.serviceWorker.addEventListener('controllerchange', function () { if (recargando) return; recargando = true; location.reload(); });
}
function avisoActualizacion(w) {
  var u = $('#upd'); u.hidden = false;
  u.innerHTML = '<span>Hay una versión nueva de TrazaPlanta.</span><button class="btn sm pri" id="updBtn">Actualizar</button>';
  $('#updBtn').onclick = function () { u.innerHTML = '<span>Actualizando…</span>'; w.postMessage('saltar'); };
}

// ---------- Arranque
(function arrancar() {
  registrarSW();
  var h = ''; try { h = (location.hash || '').slice(1); } catch (e) { /* nada */ }
  S.ses = LS.get('tp.ses');
  if (!S.ses || !S.ses.token || !S.ses.usuario) { S.ses = null; mostrarLogin(); return; }
  cargarOutbox().then(function () {
    mostrarApp();
    S.view = V[h] && vistaPermitida(h) ? h : (esSuper() ? 'maestro' : 'inicio');
    elegirPlantaInicial();
    ping(true);
    if (typeof MutationObserver === 'function' && $('#modal')) {
      new MutationObserver(function () { ocultarSinPermiso($('#modal')); }).observe($('#modal'), { childList: true });
    }
  });
})();
