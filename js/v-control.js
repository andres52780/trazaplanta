/* =====================================================================
   TrazaPlanta · VISTAS DE CONTROL
   Panel de la planta, inventario (con bajas) y trazabilidad.
   ===================================================================== */
'use strict';

/* ---------------------------------------------------------------------
   PANEL DE LA PLANTA
   --------------------------------------------------------------------- */
V.inicio = {
  planta: true,
  shell: function () {
    var hoy = TP.hoy(), mes = hoy.slice(0, 7), D = S.D;
    var lotes = act(D.recepciones).filter(function (r) { return dispLote(r) > 0; });
    var A = [];
    lotes.forEach(function (r) {
      var m = INS(r.insumoId), u = m ? m.unidad : '', n = m ? m.nombre : 'Insumo', dl = dispLote(r);
      if (r.fechaVenc) {
        var d = TP.difDias(hoy, r.fechaVenc);
        if (d < 0) A.push({ k: 'bad', p: 'Vencido', t: n + ' · lote ' + r.loteInterno, s: 'Venció el ' + fmtD(r.fechaVenc) + ' y aún tiene ' + fmtN(dl) + ' ' + u + '. Registre la baja.', lot: r.loteInterno, bajaTipo: 'MP', bajaId: r.id, bajaMot: 'Vencimiento', bajaCant: dl, vencido: true });
        else if (d <= 15) A.push({ k: 'warn', p: 'Vence en ' + d + ' d', t: n + ' · lote ' + r.loteInterno, s: 'Disponible ' + fmtN(dl) + ' ' + u + '. Úselo primero.', lot: r.loteInterno, bajaTipo: 'MP', bajaId: r.id, bajaMot: 'Vencimiento', bajaCant: dl });
      }
      if (r.estado === 'Condicionado') A.push({ k: 'warn', p: 'Condicionado', t: n + ' · lote ' + r.loteInterno, s: 'Aceptado con observaciones. Revise antes de usar.', lot: r.loteInterno, bajaTipo: 'MP', bajaId: r.id, bajaMot: 'Contaminación o no conformidad', bajaCant: dl });
    });
    act(D.insumos).forEach(function (m) { if (num(m.stockMin) > 0) { var s = stockIns(m.id); if (s < num(m.stockMin)) A.push({ k: s <= 0 ? 'bad' : 'warn', p: s <= 0 ? 'Agotado' : 'Bajo mínimo', t: m.nombre, s: 'Disponible ' + fmtN(s) + ' ' + m.unidad + ' · mínimo ' + fmtN(m.stockMin) + ' ' + m.unidad, v: 'inventario', insId: s > 0 ? m.id : '' }); } });
    act(D.producciones).forEach(function (o) {
      var d = dispOP(o), rc = RCT(o.recetaId), n = nomRct(o.recetaId), u = unidadRct(rc);
      if (d > 0 && o.fechaVenc) { var dd = TP.difDias(hoy, o.fechaVenc); if (dd < 0) A.push({ k: 'bad', p: 'Producto vencido', t: n + ' · lote ' + o.lote, s: fmtN(d) + ' ' + u + ' vencidas en bodega.', lot: o.lote, bajaTipo: 'PT', bajaId: o.id, bajaMot: 'Vencimiento', bajaCant: d, vencido: true }); else if (dd <= 5) A.push({ k: 'warn', p: 'Vence en ' + dd + ' d', t: n + ' · lote ' + o.lote, s: fmtN(d) + ' ' + u + ' por despachar o usar.', lot: o.lote, bajaTipo: 'PT', bajaId: o.id, bajaMot: 'Vencimiento', bajaCant: d }); }
      if (o.liberado === 'Retenido' && d > 0) A.push({ k: 'warn', p: 'Lote retenido', t: n + ' · lote ' + (o.lote || 'sin lote'), s: esc(o.obsCalidad || 'Retenido por control de calidad.'), lot: o.lote, v: 'produccion', bajaTipo: 'PT', bajaId: o.id, bajaMot: 'Contaminación o no conformidad', bajaCant: d });
      var pe = pendEmp(o); if (pe > 0) A.push({ k: 'info', p: 'Por empacar', t: n + ' · lote ' + (o.lote || 'por asignar'), s: fmtN(pe) + ' ' + u + ' pendientes de empaque.', v: 'empaque' });
    });
    if (window.ALERTAS_EXTRA) window.ALERTAS_EXTRA.forEach(function (fn) { try { A = A.concat(fn(D, hoy) || []); } catch (e) { /* noop */ } });
    var orden = { bad: 0, warn: 1, info: 2 }; A.sort(function (a, b) { return orden[a.k] - orden[b.k]; });
    window._alertasBajaActuales = A.filter(function (a) { return !!a.bajaId; });
    var nBaj = window._alertasBajaActuales.length;
    var verTodas = !!S._verTodasAlertas, limA = verTodas ? A.length : 18;
    var urg = pedidosPendientes().sort(function (a, b) { return String(a.fechaEntrega).localeCompare(String(b.fechaEntrega)); }).slice(0, 6);
    var ptDisp = act(D.producciones).reduce(function (s, o) { return s + dispOP(o); }, 0);
    var actv = [];
    act(D.recepciones).forEach(function (r) { var m = INS(r.insumoId); actv.push({ f: r.fecha, c: r.creado, r: r, t: 'Ingreso de ' + (m ? m.nombre : 'insumo'), s: fmtN(r.cantidad) + ' ' + (m ? m.unidad : '') + ' · lote ' + (r.loteInterno || 'por asignar') }); });
    act(D.producciones).forEach(function (o) { actv.push({ f: o.fecha, c: o.creado, r: o, t: 'Producción de ' + nomRct(o.recetaId), s: fmtN(o.cantidadProducida) + ' ' + unidadRct(RCT(o.recetaId)) + ' · lote ' + (o.lote || 'por asignar') }); });
    act(D.empaques).forEach(function (e) { var o = OPR(e.opId); actv.push({ f: e.fecha, c: e.creado, r: e, t: 'Empaque de producto', s: fmtN(e.unidades) + ' und · lote ' + (o ? o.lote : '') }); });
    act(D.despachos).forEach(function (d) { actv.push({ f: d.fecha, c: d.creado, r: d, t: 'Despacho a ' + nomCli(d.clienteId), s: fmtN(d.items.reduce(function (s, i) { return s + num(i.cantidad); }, 0)) + ' und' }); });
    actv.sort(function (a, b) { return String(b.f).localeCompare(String(a.f)) || String(b.c || '').localeCompare(String(a.c || '')); });
    var FL = [['recepcion', 'REC', 'Recepción', act(D.recepciones).length + ' ingresos'], ['inventario', 'INV', 'Bodega de insumos', lotes.length + ' lotes con existencia'], ['produccion', 'OP', 'Producción', act(D.producciones).length + ' órdenes'], ['empaque', 'EMQ', 'Empaque', act(D.empaques).length + ' registros'], ['inventario', 'PT', 'Producto terminado', fmtN(ptDisp) + ' disponibles'], ['despacho', 'DES', 'Despacho', act(D.despachos).length + ' despachos'], ['trazabilidad', 'TRZ', 'Trazabilidad', 'Rastrear un lote']];
    var opMes = act(D.producciones).filter(function (o) { return String(o.fecha).indexOf(mes) === 0; }), dsMes = act(D.despachos).filter(function (d) { return String(d.fecha).indexOf(mes) === 0; });
    var extrasPanel = (window.PANEL_EXTRA || []).map(function (fn) { try { return fn(D, hoy) || ''; } catch (e) { return ''; } }).join('');
    return head('Panel de la planta', esc(nombrePlanta()), 'Resumen del ' + fmtD(hoy) + '. Siga el flujo del proceso de izquierda a derecha.', '<button class="btn" data-act="ir" data-v="importar">Importar Excel</button><button class="btn" data-act="nuevaBaja">Dar de baja / Merma</button><button class="btn" data-act="nuevo" data-coll="recepciones">Registrar ingreso</button><button class="btn" data-act="nuevaOP">Nueva producción</button><button class="btn pri" data-act="nuevoDES">Nuevo despacho</button>') +
      '<div class="flow-w"><div class="flow">' + FL.map(function (x) { return '<button data-act="ir" data-v="' + x[0] + '"' + (x[1] === 'PT' ? ' data-t="pt"' : '') + '><span class="tag">' + x[1] + '</span><b>' + x[2] + '</b><em>' + x[3] + '</em></button>'; }).join('') + '</div></div>' +
      '<div class="kpis"><div class="kpi"><span>Insumos en catálogo</span><b>' + act(D.insumos).length + '</b><small>' + act(D.insumos).filter(TP.esEmpaque).length + ' son empaques</small></div>' +
      '<div class="kpi"><span>Lotes de insumo activos</span><b>' + lotes.length + '</b><small>con existencia en bodega</small></div>' +
      '<div class="kpi"><span>Producción del mes</span><b>' + fmtN(opMes.reduce(function (s, o) { return s + num(o.cantidadProducida); }, 0)) + '</b><small>und/kg en ' + opMes.length + ' órdenes</small></div>' +
      '<div class="kpi"><span>Despachado en el mes</span><b>' + fmtN(dsMes.reduce(function (s, d) { return s + d.items.reduce(function (x, i) { return x + num(i.cantidad); }, 0); }, 0)) + '</b><small>und en ' + dsMes.length + ' despachos</small></div></div>' +
      extrasPanel +
      '<div class="cols2"><div class="stack">' +
      '<section class="card"><header><h2>Pedidos por entregar</h2><button class="btn sm" data-act="ir" data-v="pedidos">Ver todos</button></header>' + (urg.length ? '<ul class="list">' + urg.map(function (p) { return '<li>' + entregaPill(p) + '<div class="tx"><b>' + esc(nomCli(p.clienteId)) + '</b><span>' + (p.items || []).map(function (i) { return esc(nomRct(i.recetaId)) + ' × ' + fmtN(i.cantidad); }).join(' · ') + '</span></div>' + (p._pend ? '' : '<button class="btn sm pri" data-act="despacharPed" data-id="' + p.id + '">Despachar</button>') + '</li>'; }).join('') + '</ul>' : '<p class="okmsg">No hay pedidos pendientes.</p>') + '</section>' +
      '<section class="card"><header><h2>Alertas que requieren atención</h2><div class="vh-a" style="gap:6px;flex-wrap:wrap">' + (nBaj && puedeReg('inventario') ? '<label class="dt" style="font-size:12px"><input type="checkbox" id="al_all" data-chg="alSelTodas"> Todas</label><button class="btn sm" data-act="bajaContinuaGuiada" title="Revisar y dar de baja cada alerta una tras otra">En continuo (1 a 1)</button><button class="btn sm pri" data-act="bajarTodasAlertas" id="btnBajaLote">Bajar todas en continuo (' + nBaj + ')</button>' : '') + pill(A.length + ' alertas', A.some(function (a) { return a.k === 'bad'; }) ? 'bad' : A.length ? 'warn' : 'ok') + '</div></header>' + (A.length ? '<ul class="list">' + A.slice(0, limA).map(function (a) {
        var acts = '', chk = a.bajaId && puedeReg('inventario') ? '<input type="checkbox" class="al-chk" data-tipo="' + a.bajaTipo + '" data-id="' + a.bajaId + '" data-cant="' + (a.bajaCant || '') + '" data-mot="' + esc(a.bajaMot || '') + '" data-tit="' + esc(a.t) + '" data-chg="alSelOne" aria-label="Seleccionar alerta">' : '';
        if (a.bajaId) acts += '<button class="btn sm" data-act="bajaAlerta" data-tipo="' + a.bajaTipo + '" data-id="' + a.bajaId + '" data-mot="' + esc(a.bajaMot || '') + '" data-cant="' + (a.bajaCant || '') + '">Dar de baja</button>';
        else if (a.insId) acts += '<button class="btn sm" data-act="bajaInsumo" data-id="' + a.insId + '">Dar de baja</button>';
        acts += a.lot ? '<button class="btn sm ghost" data-act="rastrear" data-lot="' + esc(a.lot) + '">Rastrear</button>' : '<button class="btn sm ghost" data-act="ir" data-v="' + a.v + '">Ver</button>';
        return '<li class="al-row">' + chk + pill(a.p, a.k) + '<div class="tx"><b>' + esc(a.t) + '</b><span>' + esc(a.s) + '</span></div><div class="li-a">' + acts + '</div></li>';
      }).join('') + '</ul>' + (A.length > 18 ? '<div style="padding:10px 14px;border-top:1px solid var(--line);text-align:center"><button class="btn sm ghost" data-act="toggleAlertas">' + (verTodas ? 'Mostrar menos alertas' : 'Ver todas las ' + A.length + ' alertas') + '</button></div>' : '') : '<p class="okmsg">Sin alertas. Inventario, vencimientos y empaque al día.</p>') + '</section></div>' +
      '<section class="card"><header><h2>Actividad reciente</h2></header>' + (actv.length ? '<ul class="list">' + actv.slice(0, 10).map(function (a) { return '<li><span class="when">' + fmtD(a.f) + '</span><div class="tx"><b>' + esc(a.t) + '</b><span>' + esc(a.s) + '</span></div>' + cod(a.r) + '</li>'; }).join('') + '</ul>' : '<p class="okmsg">Aún no hay movimientos. Empiece por registrar sus insumos en el catálogo.</p>') + '</section></div>';
  }
};
function actualizarBotonBajaAlertas() {
  var b = $('#btnBajaLote'), all = $('#al_all'), chks = $$('.al-chk'), nSel = chks.filter(function (c) { return c.checked; }).length;
  var nTot = (window._alertasBajaActuales || []).length;
  if (b) b.textContent = nSel ? 'Bajar seleccionadas (' + nSel + ')' : 'Bajar todas en continuo (' + nTot + ')';
  if (all) { all.checked = chks.length > 0 && nSel === chks.length; all.indeterminate = nSel > 0 && nSel < chks.length; }
}
Object.assign(CHG_EXT, {
  alSelTodas: function (el) { $$('.al-chk').forEach(function (c) { c.checked = el.checked; }); actualizarBotonBajaAlertas(); },
  alSelOne: function () { actualizarBotonBajaAlertas(); },
  bmMotAll: function (el) { $$('#fBajaMas .bm-mot').forEach(function (s) { s.value = el.value; }); },
  bmFiltro: function (el) {
    var fl = el.value;
    $$('#fBajaMas .bm-row').forEach(function (tr) {
      var show = fl === 'todas' || (fl === 'vencidos' && tr.dataset.venc === '1') || (fl === 'MP' && tr.dataset.tipo === 'MP') || (fl === 'PT' && tr.dataset.tipo === 'PT');
      tr.hidden = !show;
      var qInp = $('.bm-q', tr);
      if (qInp) qInp.disabled = !show;
    });
    actualizarResumenBajaMas();
  }
});
function actualizarResumenBajaMas() {
  var vis = $$('#fBajaMas .bm-row').filter(function (tr) { return !tr.hidden && num($('.bm-q', tr).value) > 0; }).length;
  var btn = $('#btnConfirmBajaMas');
  if (btn) btn.textContent = 'Dar de baja en continuo (' + vis + ' ' + (vis === 1 ? 'lote' : 'lotes') + ')';
}
function recopilarLotesAlertas(soloSel) {
  var sel = soloSel ? $$('.al-chk:checked').map(function (c) { return { tipo: c.dataset.tipo, id: c.dataset.id, mot: c.dataset.mot || '' }; }) : [];
  var src = sel.length ? sel : (window._alertasBajaActuales || []).map(function (a) { return { tipo: a.bajaTipo, id: a.bajaId, mot: a.bajaMot || '', vencido: !!a.vencido, etiqueta: a.p || '' }; });
  var vistos = {}, items = [];
  src.forEach(function (x) {
    var k = x.tipo + ':' + x.id; if (vistos[k]) return; vistos[k] = 1;
    if (x.tipo === 'MP') {
      var r = REC(x.id), m = r ? INS(r.insumoId) : null, d = r ? dispLote(r) : 0;
      if (r && !r._pend && d > 0) items.push({ tipo: 'MP', refId: r.id, nom: m ? m.nombre : 'Insumo', lote: r.loteInterno || r.codigo, u: m ? m.unidad : '', disp: d, mot: x.mot || 'Vencimiento', vencido: !!x.vencido, etiqueta: x.etiqueta || '' });
    } else {
      var o = OPR(x.id), rc = o ? RCT(o.recetaId) : null, d2 = o ? dispOP(o) : 0;
      if (o && !o._pend && d2 > 0) items.push({ tipo: 'PT', refId: o.id, nom: rc ? rc.nombre : 'Producto', lote: o.lote || o.codigo, u: unidadRct(rc), disp: d2, mot: x.mot || 'Vencimiento', vencido: !!x.vencido, etiqueta: x.etiqueta || '' });
    }
  });
  return items;
}
function modalBajaAlertas() {
  var items = recopilarLotesAlertas(true);
  if (!items.length) return toast('No hay lotes con saldo disponible para dar de baja en las alertas.', 'warn');
  var nVenc = items.filter(function (x) { return x.vencido; }).length;
  var nMP = items.filter(function (x) { return x.tipo === 'MP'; }).length;
  var nPT = items.filter(function (x) { return x.tipo === 'PT'; }).length;
  var motDef = nVenc === items.length ? 'Vencimiento' : (TP.MOTIVOS.indexOf('Pérdida por descuido / operación (empresa)') >= 0 ? 'Pérdida por descuido / operación (empresa)' : TP.MOTIVOS[0]);
  openModal('Dar de baja alertas en continuo (' + items.length + ' ' + (items.length === 1 ? 'lote' : 'lotes') + ')', '<form id="fBajaMas" onsubmit="return false">' +
    '<p class="hint">Esta herramienta procesa todas las alertas en bloques continuos directo al servidor hasta dejarlas en cero. Puede filtrar, ajustar cantidades o quitar filas antes de confirmar.</p>' +
    '<div class="grid">' +
    fld('Qué alertas incluir', '<select id="bm_filtro" data-chg="bmFiltro">' + opt('todas', 'Todas las alertas (' + items.length + ')', 'todas') + (nVenc ? opt('vencidos', 'Solo vencidos (' + nVenc + ')', 'todas') : '') + (nMP ? opt('MP', 'Solo insumos MP (' + nMP + ')', 'todas') : '') + (nPT ? opt('PT', 'Solo producto terminado PT (' + nPT + ')', 'todas') : '') + '</select>') +
    fld('Fecha de baja', '<input type="date" id="bm_fecha" value="' + TP.hoy() + '">', 'req') +
    fld('Motivo general (aplica a todos)', '<select id="bm_mot" data-chg="bmMotAll">' + TP.MOTIVOS.map(function (m) { return opt(m, m, motDef); }).join('') + '</select>', 'span2 req') +
    fld('Responsable', '<input id="bm_resp" value="' + esc(yo().nombre) + '">') +
    fld('Observación / soporte', '<input id="bm_obs" value="Baja continua desde alertas de planta" placeholder="Ej.: saneamiento de inventario / vencimientos">', 'span2') + '</div>' +
    '<div id="bm_prog" hidden style="margin:12px 0;padding:10px 12px;border-radius:8px;background:var(--pri-soft);color:var(--pri-dark);font-weight:500"></div>' +
    '<div class="tw" style="margin-top:12px;max-height:42vh;overflow:auto"><table class="t"><thead><tr><th>Tipo</th><th>Ítem y lote</th><th class="num">Disponible</th><th>Cant. a bajar</th><th>Motivo</th><th></th></tr></thead><tbody>' +
    items.map(function (it) {
      var mRow = it.vencido ? 'Vencimiento' : motDef;
      return '<tr class="bm-row" data-tipo="' + it.tipo + '" data-ref="' + it.refId + '" data-disp="' + it.disp + '" data-venc="' + (it.vencido ? '1' : '0') + '"><td>' + pill(it.tipo, it.tipo === 'MP' ? 'info' : '') + '</td><td><b>' + esc(it.nom) + '</b><div class="sub mono">' + esc(it.lote) + (it.etiqueta ? ' · ' + esc(it.etiqueta) : '') + '</div></td><td class="num">' + fmtN(it.disp) + ' ' + esc(it.u) + '</td><td><div class="qty"><input type="number" class="bm-q" min="0" max="' + it.disp + '" step="any" value="' + it.disp + '"><span>' + esc(it.u) + '</span></div></td><td><select class="bm-mot">' + TP.MOTIVOS.map(function (m) { return opt(m, m, mRow); }).join('') + '</select></td><td><button type="button" class="btn sm ghost" data-act="bmQuitar">✕</button></td></tr>';
    }).join('') + '</tbody></table></div></form>',
    { wide: true, footer: '<button class="btn pri" id="btnConfirmBajaMas" data-act="guardarBajaMasiva">Dar de baja en continuo (' + items.length + ' lotes)</button>' });
}
function ejecutarBajaContinuaServidor(entrada, items, onProgreso) {
  var TAM = 40, chunks = [];
  for (var i = 0; i < items.length; i += TAM) chunks.push(items.slice(i, i + TAM));
  if (!S.online && !DEMO) {
    return chunks.reduce(function (p, ch) {
      return p.then(function () {
        return guardar({ op: 'bajaMasiva', coll: 'bajas', id: TP.uid(), entrada: Object.assign({}, entrada, { items: ch }) });
      });
    }, Promise.resolve()).then(function () { return { hechos: items.length, offline: true }; });
  }
  var hechos = 0, errores = [];
  return chunks.reduce(function (p, ch, idx) {
    return p.then(function () {
      if (onProgreso) onProgreso('Enviando bloque ' + (idx + 1) + ' de ' + chunks.length + ' (' + hechos + '/' + items.length + ' lotes dados de baja)…');
      return llamar({
        accion: 'escribir', plantaId: S.plantaId, op: 'bajaMasiva', coll: 'bajas', id: TP.uid(),
        entrada: Object.assign({}, entrada, { items: ch })
      }).then(function (r) {
        if (!r.ok) {
          if (r.code === 'SESION') { sesionExpirada(); throw new Error(r.error); }
          errores.push('Bloque ' + (idx + 1) + ': ' + r.error);
          return;
        }
        var recs = [r.data.rec].concat((r.data.extra || []).map(function (x) { return x.rec; })).filter(Boolean);
        recs.forEach(function (rec) { fusionar(S.D, 'bajas', rec); });
        TP.tocar(S.D);
        hechos += ch.length;
        if (onProgreso) onProgreso('Guardados ' + hechos + ' de ' + items.length + ' lotes en el servidor…');
      });
    });
  }, Promise.resolve()).then(function () {
    return guardarCache().then(function () { return { hechos: hechos, errores: errores }; });
  });
}
function guardarBajaMasiva(b) {
  var items = [], bad = null;
  $$('#fBajaMas .bm-row').forEach(function (tr) {
    if (tr.hidden) return;
    var q = num($('.bm-q', tr).value), disp = num(tr.dataset.disp);
    if (!(q > 0)) return;
    if (q > disp + 1e-9) bad = tr;
    items.push({ tipo: tr.dataset.tipo, refId: tr.dataset.ref, cantidad: q, modo: Math.abs(q - disp) < 1e-6 ? 'todo' : 'parcial', motivo: $('.bm-mot', tr).value });
  });
  if (!items.length) return err('Indique al menos un lote con cantidad mayor a 0.');
  if (bad) return err('Una cantidad supera el disponible actual.');
  b.disabled = true; b.textContent = 'Procesando en continuo…';
  var prog = $('#bm_prog'); if (prog) { prog.hidden = false; prog.textContent = 'Iniciando baja continua de ' + items.length + ' lotes…'; }
  var entrada = { fecha: $('#bm_fecha').value, motivo: $('#bm_mot').value, responsable: $('#bm_resp').value, obs: $('#bm_obs').value };
  ejecutarBajaContinuaServidor(entrada, items, function (msg) { if (prog) prog.textContent = msg; }).then(function (res) {
    closeModal();
    render();
    if (res.offline) toast('Se encolaron ' + res.hechos + ' bajas (se enviarán al volver internet).', 'warn');
    else if (res.errores && res.errores.length) toast('Bajas guardadas: ' + res.hechos + '. Hubo ' + res.errores.length + ' advertencias: ' + res.errores[0], 'warn');
    else toast('Listo: ' + res.hechos + ' alertas dadas de baja en el servidor.', 'ok');
  }, function (e) {
    b.disabled = false; actualizarResumenBajaMas();
    err(e && e.message ? e.message : 'No se pudo completar la baja continua.');
  });
}
var BAJA_COLA = { lista: [], idx: 0, hechos: 0, fecha: '', resp: '' };
function iniciarBajaContinuaGuiada() {
  var lista = recopilarLotesAlertas(false);
  if (!lista.length) return toast('No hay alertas pendientes de baja.', 'ok');
  BAJA_COLA = { lista: lista, idx: 0, hechos: 0, fecha: TP.hoy(), resp: yo().nombre };
  pintarPasoBajaContinua();
}
function pintarPasoBajaContinua() {
  while (BAJA_COLA.idx < BAJA_COLA.lista.length) {
    var it = BAJA_COLA.lista[BAJA_COLA.idx];
    var disp = it.tipo === 'MP' ? (REC(it.refId) ? dispLote(REC(it.refId)) : 0) : (OPR(it.refId) ? dispOP(OPR(it.refId)) : 0);
    if (disp > 0) { it.disp = disp; break; }
    BAJA_COLA.idx++;
  }
  if (BAJA_COLA.idx >= BAJA_COLA.lista.length) {
    closeModal(); render();
    return toast(BAJA_COLA.hechos ? 'Baja continua finalizada: ' + BAJA_COLA.hechos + ' lotes dados de baja.' : 'No se registraron bajas.', 'ok');
  }
  var cur = BAJA_COLA.lista[BAJA_COLA.idx], rest = BAJA_COLA.lista.length - BAJA_COLA.idx;
  var motDef = cur.mot && TP.MOTIVOS.indexOf(cur.mot) >= 0 ? cur.mot : 'Vencimiento';
  openModal('Baja continua · Alerta ' + (BAJA_COLA.idx + 1) + ' de ' + BAJA_COLA.lista.length, '<form id="fBajaCont" onsubmit="return false">' +
    '<div style="padding:10px 12px;border-radius:8px;background:var(--warn-soft);margin-bottom:12px">' +
    pill(cur.tipo, cur.tipo === 'MP' ? 'info' : '') + ' ' + (cur.etiqueta ? pill(cur.etiqueta, cur.vencido ? 'bad' : 'warn') : '') +
    '<div style="margin-top:6px"><b>' + esc(cur.nom) + '</b> · lote <span class="mono">' + esc(cur.lote) + '</span></div>' +
    '<div class="sub">Disponible actual: <b>' + fmtN(cur.disp) + ' ' + esc(cur.u) + '</b> · Quedan ' + rest + ' alertas en la cola</div></div>' +
    '<div class="grid">' +
    fld('Fecha de baja', '<input type="date" id="bc_fecha" value="' + esc(BAJA_COLA.fecha) + '">', 'req') +
    fld('Cantidad a bajar (' + esc(cur.u) + ')', '<input type="number" id="bc_cant" min="0.001" max="' + cur.disp + '" step="any" value="' + cur.disp + '">', 'req') +
    fld('Motivo', '<select id="bc_mot">' + TP.MOTIVOS.map(function (m) { return opt(m, m, motDef); }).join('') + '</select>', 'span2 req') +
    fld('Responsable', '<input id="bc_resp" value="' + esc(BAJA_COLA.resp) + '">') +
    fld('Observación', '<input id="bc_obs" value="Baja continua desde alertas de planta">') + '</div></form>',
    { footer: '<button class="btn ghost" data-act="bcOmitir">Omitir →</button><button class="btn" data-act="bcBajarRestantes">Bajar las ' + rest + ' restantes</button><button class="btn pri" data-act="bcConfirmar">Dar de baja y seguir →</button>' });
}
function bcConfirmar(b) {
  var cur = BAJA_COLA.lista[BAJA_COLA.idx]; if (!cur) return;
  var q = num($('#bc_cant').value);
  if (!(q > 0) || q > cur.disp + 1e-9) return err('Indique una cantidad válida (máx. ' + fmtN(cur.disp) + ').', '#bc_cant');
  BAJA_COLA.fecha = $('#bc_fecha').value; BAJA_COLA.resp = $('#bc_resp').value;
  var entrada = { fecha: BAJA_COLA.fecha, motivo: $('#bc_mot').value, responsable: BAJA_COLA.resp, obs: $('#bc_obs').value };
  var item = [{ tipo: cur.tipo, refId: cur.refId, cantidad: q, modo: Math.abs(q - cur.disp) < 1e-6 ? 'todo' : 'parcial', motivo: entrada.motivo }];
  b.disabled = true; b.textContent = 'Guardando…';
  ejecutarBajaContinuaServidor(entrada, item).then(function () {
    BAJA_COLA.hechos++; BAJA_COLA.idx++;
    pintarPasoBajaContinua();
  }, function (e) { b.disabled = false; b.textContent = 'Dar de baja y seguir →'; err(e && e.message ? e.message : 'Error al guardar.'); });
}
function bcOmitir() { BAJA_COLA.idx++; pintarPasoBajaContinua(); }
function bcBajarRestantes(b) {
  var rem = BAJA_COLA.lista.slice(BAJA_COLA.idx).map(function (it) {
    var disp = it.tipo === 'MP' ? (REC(it.refId) ? dispLote(REC(it.refId)) : 0) : (OPR(it.refId) ? dispOP(OPR(it.refId)) : 0);
    return disp > 0 ? { tipo: it.tipo, refId: it.refId, cantidad: disp, modo: 'todo', motivo: $('#bc_mot').value } : null;
  }).filter(Boolean);
  if (!rem.length) { BAJA_COLA.idx = BAJA_COLA.lista.length; return pintarPasoBajaContinua(); }
  b.disabled = true; b.textContent = 'Bajando ' + rem.length + ' lotes…';
  var entrada = { fecha: $('#bc_fecha').value, motivo: $('#bc_mot').value, responsable: $('#bc_resp').value, obs: $('#bc_obs').value };
  ejecutarBajaContinuaServidor(entrada, rem).then(function (res) {
    BAJA_COLA.hechos += res.hechos; BAJA_COLA.idx = BAJA_COLA.lista.length;
    pintarPasoBajaContinua();
  }, function (e) { b.disabled = false; err(e && e.message ? e.message : 'Error al guardar.'); });
}

/* ---------------------------------------------------------------------
   INVENTARIO
   --------------------------------------------------------------------- */
V.inventario = {
  planta: true,
  shell: function () {
    var f = F(), T = [['resumen', 'Resumen por insumo'], ['lotes', 'Insumos por lote'], ['pt', 'Productos y mezclas'], ['bajas', 'Bajas y pérdidas']];
    var filtros = f.tab === 'pt' ? '<input type="search" class="w-search" data-f="q" value="' + esc(f.q) + '" placeholder="Buscar producto, mezcla o lote" aria-label="Buscar"><select data-f="destino" class="opc" aria-label="Destino"><option value="">Todos los destinos</option>' + TP.DESTINOS_RCT.map(function (d) { return opt(d, TP.DESTINOS_LBL[d], f.destino); }).join('') + '</select>' :
      f.tab === 'bajas' ? '<input type="search" class="w-search" data-f="q" value="' + esc(f.q) + '" placeholder="Buscar ítem, lote o responsable" aria-label="Buscar"><select data-f="motivo" aria-label="Motivo"><option value="">Todos los motivos</option>' + TP.MOTIVOS.map(function (m) { return opt(m, m, f.motivo); }).join('') + '</select><label class="dt opc">Desde <input type="date" data-f="desde" value="' + esc(f.desde) + '"></label><label class="dt opc">Hasta <input type="date" data-f="hasta" value="' + esc(f.hasta) + '"></label>' + filtroAnulados(f) :
      '<input type="search" class="w-search" data-f="q" value="' + esc(f.q) + '" placeholder="Buscar insumo, código o lote" aria-label="Buscar"><select data-f="tipo" aria-label="Tipo"><option value="">Todos los tipos</option>' + TP.TIPOS.map(function (t) { return opt(t.k, t.k, f.tipo); }).join('') + '</select>';
    if (f.tab === 'resumen') filtros += '<select data-f="estado" class="opc" aria-label="Estado">' + opt('', 'Todos los estados', f.estado) + opt('ok', 'Disponible (OK)', f.estado) + opt('bajo', 'Bajo mínimo', f.estado) + opt('agot', 'Agotado', f.estado) + '</select>';
    if (f.tab === 'lotes') filtros += '<select data-f="ins" class="w-mat" aria-label="Insumo">' + insOptions(f.ins, null, 'Todos los insumos') + '</select>';
    if (f.tab === 'lotes' || f.tab === 'pt') filtros += '<label class="dt opc">Desde <input type="date" data-f="desde" value="' + esc(f.desde) + '"></label><label class="dt opc">Hasta <input type="date" data-f="hasta" value="' + esc(f.hasta) + '"></label><label class="dt"><input type="checkbox" data-f="agot"' + (f.agot ? ' checked' : '') + '> Mostrar agotados</label>';
    filtros += '<button class="btn sm ghost opc" data-act="limpiarFiltros">Limpiar filtros</button>';
    return head('Control', 'Inventario', 'Existencias calculadas en tiempo real: lo recibido o producido, menos lo usado y despachado, menos las bajas registradas.', (verCostos() ? '<button class="btn ghost" data-act="ir" data-v="valinv">Inventario valorizado</button>' : '') + (puedeReg('costos') ? '<button class="btn" data-act="conteoFisico">Conteo físico</button>' : '') + '<button class="btn pri" data-act="nuevaBaja">Registrar baja o merma</button>') +
      '<div class="tabs" role="tablist">' + T.map(function (t) { return '<button role="tab" aria-selected="' + (f.tab === t[0]) + '" data-act="invTab" data-t="' + t[0] + '">' + t[1] + '</button>'; }).join('') + '</div>' +
      '<div class="toolbar">' + filtros + '<span class="grow"></span>' + TBLBTN + '</div><div id="tbl"></div>';
  },
  table: function () {
    var f = F(), q = f.q.trim().toLowerCase();
    if (f.tab === 'resumen') {
      var rows = act(S.D.insumos).filter(function (m) {
        if (f.tipo && m.tipo !== f.tipo) return false;
        if (q && (m.nombre + ' ' + m.codigo).toLowerCase().indexOf(q) < 0) return false;
        if (f.estado) {
          var d0 = stockIns(m.id);
          if (f.estado === 'agot' && !(d0 <= 0)) return false;
          if (f.estado === 'bajo' && !(d0 > 0 && num(m.stockMin) > 0 && d0 < num(m.stockMin))) return false;
          if (f.estado === 'ok' && (d0 <= 0 || (num(m.stockMin) > 0 && d0 < num(m.stockMin)))) return false;
        }
        return true;
      }).sort(alfa);
      if (!rows.length) return empty('No hay insumos que mostrar.');
      return '<p class="count">' + rows.length + ' insumos</p>' + tabla([{ h: 'Código' }, { h: 'Insumo' }, { h: 'Tipo' }, { h: 'Recibido aceptado', c: 'num' }, { h: 'Usado', c: 'num' }, { h: 'Bajas', c: 'num' }, { h: 'Disponible', c: 'num' }, { h: 'Mínimo', c: 'num' }, { h: 'Estado' }, { c: 'act' }],
        rows.map(function (m) {
          var rs = act(S.D.recepciones).filter(function (r) { return r.insumoId === m.id && r.estado !== 'Rechazado'; });
          var rec = rs.reduce(function (s, r) { return s + num(r.cantidad); }, 0), uso = rs.reduce(function (s, r) { return s + usoLote(r.id); }, 0), bj = rs.reduce(function (s, r) { return s + bajasLote(r.id); }, 0), d = stockIns(m.id), u = esc(m.unidad);
          var st = d <= 0 ? pill('Agotado', 'bad') : num(m.stockMin) > 0 && d < num(m.stockMin) ? pill('Bajo mínimo', 'warn') : pill('OK', 'ok');
          return { id: m.id, c: [cod(m), '<b>' + esc(m.nombre) + '</b>', esc(m.tipo), fmtN(rec) + ' ' + u, fmtN(uso) + ' ' + u, fmtN(bj) + ' ' + u, '<b>' + fmtN(d) + ' ' + u + '</b>', num(m.stockMin) ? fmtN(m.stockMin) + ' ' + u : '—', st,
            (d > 0 ? '<button class="btn sm ghost" data-act="bajaInsumo" data-id="' + m.id + '">Dar de baja</button>' : '') + '<button class="btn sm ghost" data-act="invLotes" data-id="' + m.id + '">Ver lotes</button>'] };
        }), { sel: true });
    }
    if (f.tab === 'lotes') {
      var ls = act(S.D.recepciones).filter(function (r) { var m = INS(r.insumoId); return m && (!f.tipo || m.tipo === f.tipo) && (!f.ins || r.insumoId === f.ins) && (!f.desde || r.fecha >= f.desde) && (!f.hasta || r.fecha <= f.hasta) && (f.agot || dispLote(r) > 0) && (!q || [m.nombre, m.codigo, r.loteInterno, r.loteProveedor].join(' ').toLowerCase().indexOf(q) >= 0); })
        .sort(function (a, b) { return alfa(INS(a.insumoId), INS(b.insumoId)) || TP.fefo(a, b); });
      if (!ls.length) return empty(f.agot ? 'No hay lotes que coincidan.' : 'No hay lotes con existencia que coincidan. Marque «Mostrar agotados» para ver el historial.');
      return '<p class="count">' + ls.length + ' lotes</p>' + tabla([{ h: 'Insumo' }, { h: 'Lote interno' }, { h: 'Lote proveedor' }, { h: 'Proveedor' }, { h: 'Ingreso' }, { h: 'Vence' }, { h: 'Recibido', c: 'num' }, { h: 'Usado', c: 'num' }, { h: 'Bajas', c: 'num' }, { h: 'Disponible', c: 'num' }, { h: 'Calidad' }, { c: 'act' }],
        ls.map(function (r) {
          var m = INS(r.insumoId), p = PRV(r.proveedorId), u = esc(m.unidad);
          return { id: r.id, c: ['<b>' + esc(m.nombre) + '</b><div class="sub">' + esc(m.codigo || '') + '</div>', lotTxt(r, 'loteInterno'), '<span class="mono">' + esc(r.loteProveedor) + '</span>', esc(p ? p.nombre : ''), fmtD(r.fecha), vencPill(r.fechaVenc), fmtN(r.cantidad) + ' ' + u, fmtN(usoLote(r.id)) + ' ' + u, fmtN(bajasLote(r.id)) + ' ' + u, '<b>' + fmtN(dispLote(r)) + ' ' + u + '</b>', estPill(r.estado),
            (dispLote(r) > 0 && !r._pend ? '<button class="btn sm ghost" data-act="nuevaBaja" data-tipo="MP" data-id="' + r.id + '">Dar de baja</button>' : '') + (r.loteInterno ? '<button class="btn sm ghost" data-act="rastrear" data-lot="' + esc(r.loteInterno) + '">Rastrear</button>' : '')] };
        }), { sel: true });
    }
    if (f.tab === 'pt') {
      var ps = act(S.D.producciones).filter(function (o) { var rc = RCT(o.recetaId); return (!f.destino || (rc && TP.destinoReceta(rc) === f.destino)) && (!f.desde || o.fecha >= f.desde) && (!f.hasta || o.fecha <= f.hasta) && (f.agot || dispOP(o) > 0) && (!q || [o.lote, nomRct(o.recetaId)].join(' ').toLowerCase().indexOf(q) >= 0); }).sort(function (a, b) { return String(a.fechaVenc || '9').localeCompare(String(b.fechaVenc || '9')); });
      var sum = '<div class="sumbar">' + (act(S.D.recetas).filter(function (r) { return !f.destino || TP.destinoReceta(r) === f.destino; }).sort(alfa).map(function (r) { return '<div><span>' + esc(r.nombre) + (TP.esRecetaMP(r) ? ' · MP' : '') + '</span><b>' + fmtN(stockPT(r.id)) + ' ' + esc(unidadRct(r)) + '</b></div>'; }).join('') || '<div><span>Sin productos</span><b>0</b></div>') + '</div>';
      if (!ps.length) return sum + empty('No hay lotes con existencia.');
      return sum + '<p class="count">' + ps.length + ' lotes</p>' + tabla([{ h: 'Producto / mezcla' }, { h: 'Lote' }, { h: 'Producción' }, { h: 'Vence' }, { h: 'Producido', c: 'num' }, { h: 'Empacado', c: 'num' }, { h: 'Despachado / Usado MP', c: 'num' }, { h: 'Bajas', c: 'num' }, { h: 'Disponible', c: 'num' }, { c: 'act' }],
        ps.map(function (o) {
          var rc = RCT(o.recetaId), u = esc(unidadRct(rc)), salida = TP.n3(despOP(o.id) + usoOP(o.id));
          return { id: o.id, c: ['<b>' + esc(nomRct(o.recetaId)) + '</b>' + (rc && TP.esRecetaMP(rc) ? '<div class="sub">' + esc(TP.DESTINOS_LBL[TP.destinoReceta(rc)]) + '</div>' : ''), lotTxt(o, 'lote'), fmtD(o.fecha), vencPill(o.fechaVenc), fmtN(o.cantidadProducida) + ' ' + u, fmtN(empOP(o.id)) + ' ' + u, fmtN(salida) + ' ' + u, fmtN(bajasOP(o.id)) + ' ' + u, '<b>' + fmtN(dispOP(o)) + ' ' + u + '</b>',
            (dispOP(o) > 0 && !o._pend ? '<button class="btn sm ghost" data-act="nuevaBaja" data-tipo="PT" data-id="' + o.id + '">Dar de baja</button>' : '') + (o.lote ? '<button class="btn sm ghost" data-act="rastrear" data-lot="' + esc(o.lote) + '">Rastrear</button>' : '')] };
        }), { sel: true });
    }
    var bs = S.D.bajas.filter(function (b) { var L = bajaInfo(b); return (!b.anulado || f.anul) && (!f.motivo || b.motivo === f.motivo) && (!f.desde || b.fecha >= f.desde) && (!f.hasta || b.fecha <= f.hasta) && (!q || [L.lote, L.item, b.responsable, b.obs, b.codigo].join(' ').toLowerCase().indexOf(q) >= 0); }).sort(porFechaDesc('fecha'));
    if (!bs.length) return empty('No hay bajas registradas.');
    return '<p class="count">' + bs.length + ' bajas registradas</p>' + tabla([{ h: 'Fecha' }, { h: 'Tipo' }, { h: 'Ítem' }, { h: 'Lote' }, { h: 'Cantidad', c: 'num' }, { h: 'Motivo' }, { h: 'Observación' }, { h: 'Responsable' }, { c: 'act' }],
      bs.map(function (b) { var L = bajaInfo(b); return { id: b.id, cls: clsFila(b), c: [fmtD(b.fecha) + marcas(b), L.tipoTxt, esc(L.item), '<span class="mono">' + esc(L.lote) + '</span>', fmtN(b.cantidad) + ' ' + esc(L.u), pill(b.motivo, 'warn'), esc(b.obs || ''), esc(b.responsable || ''), accionAnular('bajas', b)] }; }), { sel: true });
  }
};
function bajaInfo(b) {
  if (b.tipo === 'MP') { var r = REC(b.refId), m = r ? INS(r.insumoId) : null; return { tipoTxt: 'Insumo', item: m ? m.nombre : '', lote: r ? r.loteInterno : '', u: m ? m.unidad : '' }; }
  var o = OPR(b.refId), rc = o ? RCT(o.recetaId) : null;
  var t = rc && TP.destinoReceta(rc) === 'MP' ? 'Semielaborado (MP)' : 'Producto terminado';
  return { tipoTxt: t, item: o ? nomRct(o.recetaId) : '', lote: o ? o.lote : '', u: unidadRct(rc) };
}
function lotesParaBaja(tipo, q, filtro) {
  q = String(q || '').trim().toLowerCase(); filtro = filtro || {};
  var out = [];
  if (!tipo || tipo === 'MP') {
    act(S.D.recepciones).filter(function (r) {
      if (!(dispLote(r) > 0)) return false;
      if (filtro.insId && r.insumoId !== filtro.insId) return false;
      var m = INS(r.insumoId); if (!m) return false;
      if (q && [m.nombre, m.codigo, r.loteInterno, r.loteProveedor].join(' ').toLowerCase().indexOf(q) < 0) return false;
      return true;
    }).sort(function (a, b) { return alfa(INS(a.insumoId), INS(b.insumoId)) || TP.fefo(a, b); }).forEach(function (r) {
      var m = INS(r.insumoId);
      out.push({ tipo: 'MP', id: r.id, nombre: m.nombre, codigo: m.codigo || '', lote: r.loteInterno || 'por asignar', disp: dispLote(r), u: m.unidad, venc: r.fechaVenc || '' });
    });
  }
  if (!tipo || tipo === 'PT') {
    act(S.D.producciones).filter(function (o) {
      if (!(dispOP(o) > 0)) return false;
      if (filtro.rctId && o.recetaId !== filtro.rctId) return false;
      var rc = RCT(o.recetaId);
      if (q && [o.lote, o.codigo, rc ? rc.nombre : '', rc ? rc.codigo : ''].join(' ').toLowerCase().indexOf(q) < 0) return false;
      return true;
    }).sort(function (a, b) { return String(a.fechaVenc || '9999').localeCompare(String(b.fechaVenc || '9999')); }).forEach(function (o) {
      var rc = RCT(o.recetaId), u = unidadRct(rc);
      out.push({ tipo: 'PT', id: o.id, nombre: (rc ? rc.nombre : '(receta)') + (rc && TP.esRecetaMP(rc) ? ' [MP]' : ''), codigo: rc && rc.codigo || '', lote: o.lote || 'por asignar', disp: dispOP(o), u: u, venc: o.fechaVenc || '' });
    });
  }
  return out;
}
function bajaOpciones(tipo, sel, q, filtro) {
  var ls = lotesParaBaja(tipo, q, filtro);
  if (!ls.length) return '<option value="">No hay lotes con existencia que coincidan</option>';
  return (ls.length > 1 || !sel ? '<option value="">Seleccione el lote…</option>' : '') + ls.map(function (x) {
    return opt(x.tipo + ':' + x.id, (x.tipo === 'MP' ? '[Insumo] ' : '[Prod.] ') + x.nombre + ' · ' + x.lote + ' · disp. ' + fmtN(x.disp) + ' ' + x.u + (x.venc ? ' · vence ' + fmtD(x.venc) : ''), sel ? (tipo + ':' + sel) : '');
  }).join('');
}
function bajaDispActual() {
  var v = ($('#bj_lote') || {}).value || '';
  if (!v || v.indexOf(':') < 0) return null;
  var p = v.split(':'), tipo = p[0], id = p[1];
  if (tipo === 'MP') { var r = REC(id), m = r ? INS(r.insumoId) : null; return r ? { tipo: 'MP', id: id, disp: dispLote(r), u: m ? m.unidad : '', lote: r.loteInterno, nombre: m ? m.nombre : '' } : null; }
  var o = OPR(id), rc = o ? RCT(o.recetaId) : null;
  return o ? { tipo: 'PT', id: id, disp: dispOP(o), u: unidadRct(rc), lote: o.lote, nombre: rc ? rc.nombre : '' } : null;
}
function actualizarInfoBaja() {
  var info = bajaDispActual(), el = $('#bj_disp'), uEl = $('#bj_u'), uEl2 = $('#bj_u2');
  if (el) el.innerHTML = info ? 'Disponible en lote <b>' + esc(info.lote) + '</b>: <b>' + fmtN(info.disp) + ' ' + esc(info.u) + '</b>' : '<span class="muted">Seleccione un lote para ver su existencia disponible.</span>';
  if (uEl) uEl.textContent = info ? info.u : '';
  if (uEl2) uEl2.textContent = info ? info.u : '';
}
function nuevaBaja(tipo, refId, opts) {
  opts = opts || {};
  tipo = tipo || '';
  var q = opts.q || '', filtro = { insId: opts.insId || '', rctId: opts.rctId || '' };
  var lista = lotesParaBaja(tipo, q, filtro);
  if (!refId && lista.length === 1) { tipo = lista[0].tipo; refId = lista[0].id; }
  var selKeyVal = refId && tipo ? tipo + ':' + refId : '';
  var motDef = opts.motivo && TP.MOTIVOS.indexOf(opts.motivo) >= 0 ? opts.motivo : TP.MOTIVOS[0];
  openModal('Registrar baja, merma o estandarización', '<form id="fBaja" data-ins="' + esc(filtro.insId) + '" data-rct="' + esc(filtro.rctId) + '" onsubmit="return false">' +
    '<p class="hint">Busque cualquier insumo, semielaborado o producto terminado y registre la pérdida o ajuste por conteo físico. Queda trazado como merma.</p>' +
    '<div class="grid">' +
    fld('Buscador rápido (nombre, código o lote)', '<input type="search" id="bj_q" value="' + esc(q) + '" placeholder="Ej.: queso, salsa, PT-001, vencido…" data-inp="bajaBuscar">', 'span2') +
    fld('Tipo', '<select id="bj_tipo" data-chg="bajaTipo">' + opt('', 'Todos (insumos y productos)', tipo) + opt('MP', 'Insumo o empaque', tipo) + opt('PT', 'Producto terminado / semielaborado', tipo) + '</select>') +
    fld('Lote con existencia', '<select id="bj_lote" data-chg="bajaLote">' + bajaOpciones(tipo || (lista[0] && refId ? tipo : ''), refId, q, filtro) + '</select>', 'span-all req') +
    '</div><div id="bj_disp" class="hint" style="margin:6px 0 12px"></div>' +
    '<div class="grid">' +
    fld('Cantidad a dar de baja (merma)', '<div class="qty"><input type="number" id="bj_cant" min="0" step="any" inputmode="decimal" value="' + esc(opts.cantidad != null ? opts.cantidad : '') + '"><span id="bj_u"></span></div><div style="margin-top:6px"><button type="button" class="btn sm" data-act="bajaTotal">Baja total (dejar en 0)</button></div>', 'req') +
    fld('O estandarizar según stock físico real', '<div class="qty"><input type="number" id="bj_fisico" min="0" step="any" inputmode="decimal" placeholder="Conteo físico" data-inp="bajaFisico"><span id="bj_u2"></span></div><small>Si escribe cuánto queda realmente, calcula la diferencia como merma.</small>') +
    fld('Motivo', '<select id="bj_mot">' + TP.MOTIVOS.map(function (m) { return opt(m, m, motDef); }).join('') + '</select>', 'req') +
    fld('Fecha', '<input type="date" id="bj_fecha" value="' + TP.hoy() + '">', 'req') +
    fld('Responsable', '<input id="bj_resp" value="' + esc(yo().nombre) + '">') +
    fld('Observación', '<textarea id="bj_obs" rows="2" placeholder="Qué pasó, qué se hizo con el producto o por qué se estandarizó"></textarea>', 'span-all') + '</div></form>',
    { footer: '<button class="btn pri" data-act="guardarBaja">Registrar baja</button>' });
  if (selKeyVal) $('#bj_lote').value = selKeyVal;
  actualizarInfoBaja();
}
function guardarBaja() {
  var v = ($('#bj_lote') || {}).value || '';
  if (!v || v.indexOf(':') < 0) return err('Seleccione el lote a dar de baja.', '#bj_lote');
  var p = v.split(':');
  var rec = { tipo: p[0], refId: p[1], cantidad: $('#bj_cant').value, motivo: $('#bj_mot').value, fecha: $('#bj_fecha').value, responsable: $('#bj_resp').value, obs: $('#bj_obs').value };
  if (guardarRegistro('bajas', rec, null)) closeModal();
}

/* ---------------------------------------------------------------------
   TRAZABILIDAD
   --------------------------------------------------------------------- */
V.trazabilidad = {
  planta: true,
  shell: function () {
    var f = F(), lots = {};
    S.D.recepciones.forEach(function (r) { if (r.loteInterno) lots[r.loteInterno] = 1; if (r.loteProveedor) lots[r.loteProveedor] = 1; });
    S.D.producciones.forEach(function (o) { if (o.lote) lots[o.lote] = 1; });
    var recientesPT = act(S.D.producciones).filter(function (o) { return o.lote; }).sort(porFechaDesc('fecha')).slice(0, 4);
    var recientesMP = act(S.D.recepciones).filter(function (r) { return r.loteInterno; }).sort(porFechaDesc('fecha')).slice(0, 4);
    return head('Control', 'Trazabilidad', 'Escriba un lote de insumo (interno o del proveedor) o un lote de producto terminado. Verá de dónde vino, en qué se usó y a qué clientes llegó: la base de un retiro de producto o de un simulacro.') +
      '<form class="trz-form" data-submit="rastrear"><input id="trz_q" list="trz_dl" value="' + esc(f.q) + '" placeholder="Ej.: ' + esc(recientesPT[0] ? recientesPT[0].lote : 'PT-001-261013-01') + '" aria-label="Lote a rastrear" autocomplete="off" enterkeyhint="search"><datalist id="trz_dl">' + Object.keys(lots).map(function (l) { return '<option value="' + esc(l) + '">'; }).join('') + '</datalist><button class="btn pri" type="submit">Rastrear</button>' + (f.q ? '<button class="btn" type="button" data-act="copiarInforme">Copiar informe</button>' : '') + '</form>' +
      '<div class="chips"><span class="muted" style="font-size:13px">Recientes:</span>' + recientesPT.concat(recientesMP).map(function (x) { var l = x.lote || x.loteInterno; return '<button class="chip" data-act="rastrear" data-lot="' + esc(l) + '">' + esc(l) + '</button>'; }).join('') + '</div><div id="tbl"></div>';
  },
  table: function () {
    var q = F().q.trim().toLowerCase();
    if (!q) return empty('Escriba o elija un lote para ver su recorrido completo.');
    var recs = S.D.recepciones.filter(function (r) { return [r.loteInterno, r.loteProveedor, r.codigo].some(function (x) { return String(x || '').toLowerCase() === q; }); });
    var ops = S.D.producciones.filter(function (o) { return [o.lote, o.codigo].some(function (x) { return String(x || '').toLowerCase() === q; }); });
    if (!recs.length && !ops.length) {
      var sug = Object.keys(S.D.recepciones.map(function (r) { return r.loteInterno; }).concat(S.D.producciones.map(function (o) { return o.lote; })).filter(function (l) { return l && l.toLowerCase().indexOf(q) >= 0; }).reduce(function (o, l) { o[l] = 1; return o; }, {})).slice(0, 10);
      return empty('No se encontró ningún lote con ese código exacto.' + (sug.length ? '<br>Coincidencias parciales:' : ''), '<div class="chips" style="justify-content:center">' + sug.map(function (l) { return '<button class="chip" data-act="rastrear" data-lot="' + esc(l) + '">' + esc(l) + '</button>'; }).join('') + '</div>');
    }
    return recs.map(trazaMP).join('') + ops.map(trazaPT).join('');
  }
};
function kv(pares) { return '<dl class="kv">' + pares.filter(function (p) { return p[1] !== '' && p[1] != null; }).map(function (p) { return '<dt>' + p[0] + '</dt><dd>' + p[1] + '</dd>'; }).join('') + '</dl>'; }
function nodosDespacho(opIds) {
  var out = [];
  act(S.D.despachos).forEach(function (d) { d.items.forEach(function (i) { if (opIds.indexOf(i.opId) >= 0) { var c = CLI(d.clienteId), o = OPR(i.opId); out.push('<div class="node"><b>' + esc(c ? c.nombre : 'Cliente eliminado') + '</b>' + kv([['Despacho', cod(d)], ['Fecha', fmtD(d.fecha)], ['Lote', '<span class="mono">' + esc(o ? o.lote : '') + '</span>'], ['Unidades', fmtN(i.cantidad)], ['Remisión', esc(d.remision || '—')], ['Contacto', esc([c && c.contacto, c && c.telefono].filter(Boolean).join(' · ') || '—')]]) + '</div>'); } }); });
  return out.join('') || '<p class="muted">Sin despachos: el producto sigue en planta.</p>';
}
function opDescendientes(opId, vis) {
  vis = vis || {};
  if (vis[opId]) return [];
  vis[opId] = 1;
  var out = [opId];
  act(S.D.producciones).forEach(function (ox) {
    if ((ox.consumos || []).some(function (c) { return c.opOrigenId === opId; })) {
      opDescendientes(ox.id, vis).forEach(function (id) { if (out.indexOf(id) < 0) out.push(id); });
    }
  });
  return out;
}
function trazaMP(r) {
  var m = INS(r.insumoId), p = PRV(r.proveedorId), u = m ? m.unidad : '', usos = {};
  act(S.D.producciones).forEach(function (o) { o.consumos.forEach(function (c) { if (c.recepcionId === r.id) { usos[o.id] = usos[o.id] || { o: o, c: 0, via: 'Ingrediente' }; usos[o.id].c += num(c.cantidad); } }); });
  act(S.D.empaques).forEach(function (e) { e.lineas.forEach(function (l) { if (l.recepcionId === r.id) { var o = OPR(e.opId); if (!o) return; usos[o.id] = usos[o.id] || { o: o, c: 0, via: 'Empaque ' + (e.codigo || '') }; usos[o.id].c += num(l.cantidad) + num(l.danados); } }); });
  var U = Object.keys(usos).map(function (k) { return usos[k]; });
  var allOpIds = [];
  U.forEach(function (x) { opDescendientes(x.o.id).forEach(function (id) { if (allOpIds.indexOf(id) < 0) allOpIds.push(id); }); });
  var usado = usoLote(r.id), bj = bajasLote(r.id), disp = dispLote(r), rech = r.estado === 'Rechazado' && !r.anulado ? num(r.cantidad) : 0;
  var conc = num(r.cantidad) ? (usado + bj + disp + rech) / num(r.cantidad) * 100 : 0;
  return '<section class="card trace"><header><div><span class="eyebrow">Lote de insumo</span><h2>' + esc(r.loteInterno || 'por asignar') + '</h2><p>' + esc(m ? m.nombre : '') + ' · ' + esc(m && m.codigo || '') + ' · lote del proveedor <span class="mono">' + esc(r.loteProveedor) + '</span></p></div><div class="vh-a">' + (disp > 0 && !r.anulado && !r._pend ? '<button class="btn sm" data-act="nuevaBaja" data-tipo="MP" data-id="' + r.id + '">Dar de baja</button>' : '') + (r.anulado ? pill('Anulado', 'bad') : estPill(r.estado)) + '</div></header>' +
    '<div class="chain"><div><h3>Origen · un paso atrás</h3><div class="node"><b>' + esc(p ? p.nombre : 'Proveedor eliminado') + '</b>' + kv([['Código', esc(p && p.codigo || '')], ['NIT', esc(p && p.nit || '')], ['Contacto', esc(p ? [p.contacto, p.telefono].filter(Boolean).join(' · ') : '')]]) + '</div>' +
    '<div class="node"><b>Recepción ' + cod(r) + '</b>' + kv([['Fecha', fmtD(r.fecha)], ['Cantidad', fmtN(r.cantidad) + ' ' + esc(u)], ['Factura', esc(r.factura || '—')], ['Vence', fmtD(r.fechaVenc)], ['Temperatura', r.temperatura !== '' && r.temperatura != null ? esc(r.temperatura) + ' °C' : '—'], ['Calidad', ckSummary(r.checks)], ['Recibió', esc(r.recibio || '—')]]) + '</div></div>' +
    '<div><h3>Uso en planta</h3>' + (U.length ? U.map(function (x) { return '<div class="node"><b>' + esc(nomRct(x.o.recetaId)) + '</b>' + kv([['Orden', cod(x.o)], ['Lote producto', '<span class="mono">' + esc(x.o.lote) + '</span>'], ['Fecha', fmtD(x.o.fecha)], ['Uso', esc(x.via)], ['Cantidad usada', fmtN(x.c) + ' ' + esc(u)]]) + '</div>'; }).join('') : '<p class="muted">Este lote no se ha usado en producción.</p>') + '</div>' +
    '<div><h3>Destino · un paso adelante</h3>' + (allOpIds.length ? nodosDespacho(allOpIds) : '<p class="muted">Sin destino aún.</p>') + '</div></div>' +
    '<div class="bal"><div><span>Recibido</span><b>' + fmtN(r.cantidad) + ' ' + esc(u) + '</b></div><div><span>Usado</span><b>' + fmtN(usado) + ' ' + esc(u) + '</b></div><div><span>Bajas</span><b>' + fmtN(bj) + ' ' + esc(u) + '</b></div>' + (rech ? '<div><span>Rechazado</span><b>' + fmtN(rech) + ' ' + esc(u) + '</b></div>' : '') + '<div><span>En bodega</span><b>' + fmtN(disp) + ' ' + esc(u) + '</b></div><div><span>Conciliación</span><b>' + fmtN(conc) + ' %</b></div></div></section>';
}
function trazaPT(o) {
  var r = RCT(o.recetaId), u = unidadRct(r), ems = act(S.D.empaques).filter(function (e) { return e.opId === o.id; });
  var desp = despOP(o.id), bj = bajasOP(o.id), usoMP = usoOP(o.id), disp = dispOP(o);
  var conc = num(o.cantidadProducida) ? (desp + usoMP + bj + disp) / num(o.cantidadProducida) * 100 : 0;
  var nodoMP = function (c, etiqueta) {
    if (c.recetaId) {
      var sub = RCT(c.recetaId), opO = OPR(c.opOrigenId), su = unidadRct(sub);
      var subIngs = opO ? (opO.consumos || []).map(function (sc) {
        if (sc.recetaId) { var s2 = RCT(sc.recetaId), o2 = OPR(sc.opOrigenId); return esc(s2 ? s2.nombre : '') + ' (' + esc(o2 ? o2.lote : '') + ')'; }
        var sm = INS(sc.insumoId), src = REC(sc.recepcionId), sp = src ? PRV(src.proveedorId) : null;
        return esc(sm ? sm.nombre : '') + ' · ' + esc(src ? src.loteInterno : '') + (sp ? ' (' + esc(sp.nombre) + ')' : '');
      }).join('; ') : '';
      return '<div class="node"><b>' + esc(sub ? sub.nombre : '') + ' ' + pill('Semielaborado', 'info') + '</b>' + kv([['Lote semielaborado', '<span class="mono">' + esc(opO ? opO.lote : '') + '</span>'], ['Producción', opO ? fmtD(opO.fecha) : ''], [etiqueta, fmtN(c.cantidad) + ' ' + esc(su)], ['Componentes', subIngs || '—']]) + (opO && opO.lote ? '<div style="margin-top:6px"><button class="btn sm ghost" data-act="rastrear" data-lot="' + esc(opO.lote) + '">Rastrear mezcla</button></div>' : '') + '</div>';
    }
    var m = INS(c.insumoId), rc = REC(c.recepcionId), p = rc ? PRV(rc.proveedorId) : null;
    return '<div class="node"><b>' + esc(m ? m.nombre : '') + '</b>' + kv([['Lote interno', '<span class="mono">' + esc(rc ? rc.loteInterno : '') + '</span>'], ['Lote proveedor', '<span class="mono">' + esc(rc ? rc.loteProveedor : '') + '</span>'], ['Proveedor', esc(p ? p.nombre : '')], ['Recibido', fmtD(rc ? rc.fecha : '')], [etiqueta, fmtN(c.cantidad) + ' ' + esc(m ? m.unidad : '')]]) + '</div>';
  };
  var usosProd = [];
  act(S.D.producciones).forEach(function (ox) { (ox.consumos || []).forEach(function (c) { if (c.opOrigenId === o.id) usosProd.push({ o: ox, c: c }); }); });
  var allOpIds = opDescendientes(o.id);
  var tipoTitulo = r && TP.destinoReceta(r) === 'MP' ? 'Lote semielaborado (materia prima)' : 'Lote de producto terminado';
  return '<section class="card trace"><header><div><span class="eyebrow">' + tipoTitulo + '</span><h2>' + esc(o.lote || 'por asignar') + '</h2><p>' + esc(r ? r.nombre : '') + ' · orden ' + cod(o) + ' · producido el ' + fmtD(o.fecha) + ' · vence ' + fmtD(o.fechaVenc) + '</p></div><div class="vh-a">' + (disp > 0 && !o.anulado && !o._pend ? '<button class="btn sm" data-act="nuevaBaja" data-tipo="PT" data-id="' + o.id + '">Dar de baja</button>' : '') + (o.anulado ? pill('Anulado', 'bad') : pill(disp > 0 ? fmtN(disp) + ' ' + u + ' en planta' : 'Sin existencia en planta', disp > 0 ? 'info' : '')) + '</div></header>' +
    '<div class="chain"><div><h3>Origen · insumos y empaques</h3>' + o.consumos.map(function (c) { return nodoMP(c, 'Usado'); }).join('') + ems.map(function (e) { return e.lineas.map(function (l) { return nodoMP({ insumoId: l.insumoId, recepcionId: l.recepcionId, cantidad: num(l.cantidad) + num(l.danados) }, 'Empaques usados'); }).join(''); }).join('') + '</div>' +
    '<div><h3>Proceso</h3><div class="node"><b>Producción ' + cod(o) + '</b>' + kv([['Fecha', fmtD(o.fecha)], ['Tandas', fmtN(o.tandas)], ['Producido', fmtN(o.cantidadProducida) + ' ' + esc(u)], ['Merma', fmtN(o.merma) + ' ' + esc(u)], ['Responsable', esc(o.responsable || '—')]]) + '</div>' +
    o.pasos.filter(function (p) { return p.pcc || p.valor; }).map(function (p) { return '<div class="node"><b>' + esc(p.texto) + ' ' + (p.pcc ? pill('PCC', 'bad') : '') + '</b>' + kv([['Parámetro', esc(p.parametro || '—')], ['Registrado', esc(p.valor || '—')], ['Resultado', p.cumple ? pill('Cumple', 'ok') : pill('No cumple', 'bad')]]) + '</div>'; }).join('') +
    ems.map(function (e) { return '<div class="node"><b>Empaque ' + cod(e) + '</b>' + kv([['Fecha', fmtD(e.fecha)], ['Unidades', fmtN(e.unidades)], ['Verificación', estPill(e.estado)]]) + '</div>'; }).join('') + '</div>' +
    '<div><h3>Destino · uso y clientes</h3>' +
    (usosProd.length ? usosProd.map(function (x) { return '<div class="node"><b>Usado en ' + esc(nomRct(x.o.recetaId)) + '</b>' + kv([['Orden', cod(x.o)], ['Lote destino', '<span class="mono">' + esc(x.o.lote) + '</span>'], ['Fecha', fmtD(x.o.fecha)], ['Cantidad', fmtN(x.c.cantidad) + ' ' + esc(u)]]) + (x.o.lote ? '<div style="margin-top:6px"><button class="btn sm ghost" data-act="rastrear" data-lot="' + esc(x.o.lote) + '">Rastrear destino</button></div>' : '') + '</div>'; }).join('') : '') +
    nodosDespacho(allOpIds) + '</div></div>' +
    '<div class="bal"><div><span>Producido</span><b>' + fmtN(o.cantidadProducida) + ' ' + esc(u) + '</b></div>' + (usoMP > 0 || (r && TP.esRecetaMP(r)) ? '<div><span>Usado como MP</span><b>' + fmtN(usoMP) + ' ' + esc(u) + '</b></div>' : '') + '<div><span>Despachado</span><b>' + fmtN(desp) + ' ' + esc(u) + '</b></div><div><span>Bajas</span><b>' + fmtN(bj) + ' ' + esc(u) + '</b></div><div><span>En planta</span><b>' + fmtN(disp) + ' ' + esc(u) + '</b></div><div><span>Conciliación</span><b>' + fmtN(conc) + ' %</b></div></div></section>';
}
