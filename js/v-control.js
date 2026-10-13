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
      var m = INS(r.insumoId), u = m ? m.unidad : '', n = m ? m.nombre : 'Insumo';
      if (r.fechaVenc) {
        var d = TP.difDias(hoy, r.fechaVenc);
        if (d < 0) A.push({ k: 'bad', p: 'Vencido', t: n + ' · lote ' + r.loteInterno, s: 'Venció el ' + fmtD(r.fechaVenc) + ' y aún tiene ' + fmtN(dispLote(r)) + ' ' + u + '. Registre la baja.', lot: r.loteInterno });
        else if (d <= 15) A.push({ k: 'warn', p: 'Vence en ' + d + ' d', t: n + ' · lote ' + r.loteInterno, s: 'Disponible ' + fmtN(dispLote(r)) + ' ' + u + '. Úselo primero.', lot: r.loteInterno });
      }
      if (r.estado === 'Condicionado') A.push({ k: 'warn', p: 'Condicionado', t: n + ' · lote ' + r.loteInterno, s: 'Aceptado con observaciones. Revise antes de usar.', lot: r.loteInterno });
    });
    act(D.insumos).forEach(function (m) { if (num(m.stockMin) > 0) { var s = stockIns(m.id); if (s < num(m.stockMin)) A.push({ k: s <= 0 ? 'bad' : 'warn', p: s <= 0 ? 'Agotado' : 'Bajo mínimo', t: m.nombre, s: 'Disponible ' + fmtN(s) + ' ' + m.unidad + ' · mínimo ' + fmtN(m.stockMin) + ' ' + m.unidad, v: 'inventario' }); } });
    act(D.producciones).forEach(function (o) {
      var d = dispOP(o), n = nomRct(o.recetaId);
      if (d > 0 && o.fechaVenc) { var dd = TP.difDias(hoy, o.fechaVenc); if (dd < 0) A.push({ k: 'bad', p: 'Producto vencido', t: n + ' · lote ' + o.lote, s: fmtN(d) + ' und vencidas en bodega.', lot: o.lote }); else if (dd <= 5) A.push({ k: 'warn', p: 'Vence en ' + dd + ' d', t: n + ' · lote ' + o.lote, s: fmtN(d) + ' und por despachar.', lot: o.lote }); }
      var pe = pendEmp(o); if (pe > 0) A.push({ k: 'info', p: 'Por empacar', t: n + ' · lote ' + (o.lote || 'por asignar'), s: fmtN(pe) + ' und pendientes de empaque.', v: 'empaque' });
    });
    var orden = { bad: 0, warn: 1, info: 2 }; A.sort(function (a, b) { return orden[a.k] - orden[b.k]; });
    var urg = pedidosPendientes().sort(function (a, b) { return String(a.fechaEntrega).localeCompare(String(b.fechaEntrega)); }).slice(0, 6);
    var ptDisp = act(D.producciones).reduce(function (s, o) { return s + dispOP(o); }, 0);
    var actv = [];
    act(D.recepciones).forEach(function (r) { var m = INS(r.insumoId); actv.push({ f: r.fecha, c: r.creado, r: r, t: 'Ingreso de ' + (m ? m.nombre : 'insumo'), s: fmtN(r.cantidad) + ' ' + (m ? m.unidad : '') + ' · lote ' + (r.loteInterno || 'por asignar') }); });
    act(D.producciones).forEach(function (o) { actv.push({ f: o.fecha, c: o.creado, r: o, t: 'Producción de ' + nomRct(o.recetaId), s: fmtN(o.cantidadProducida) + ' und · lote ' + (o.lote || 'por asignar') }); });
    act(D.empaques).forEach(function (e) { var o = OPR(e.opId); actv.push({ f: e.fecha, c: e.creado, r: e, t: 'Empaque de producto', s: fmtN(e.unidades) + ' und · lote ' + (o ? o.lote : '') }); });
    act(D.despachos).forEach(function (d) { actv.push({ f: d.fecha, c: d.creado, r: d, t: 'Despacho a ' + nomCli(d.clienteId), s: fmtN(d.items.reduce(function (s, i) { return s + num(i.cantidad); }, 0)) + ' und' }); });
    actv.sort(function (a, b) { return String(b.f).localeCompare(String(a.f)) || String(b.c || '').localeCompare(String(a.c || '')); });
    var FL = [['recepcion', 'REC', 'Recepción', act(D.recepciones).length + ' ingresos'], ['inventario', 'INV', 'Bodega de insumos', lotes.length + ' lotes con existencia'], ['produccion', 'OP', 'Producción', act(D.producciones).length + ' órdenes'], ['empaque', 'EMQ', 'Empaque', act(D.empaques).length + ' registros'], ['inventario', 'PT', 'Producto terminado', fmtN(ptDisp) + ' und disponibles'], ['despacho', 'DES', 'Despacho', act(D.despachos).length + ' despachos'], ['trazabilidad', 'TRZ', 'Trazabilidad', 'Rastrear un lote']];
    var opMes = act(D.producciones).filter(function (o) { return String(o.fecha).indexOf(mes) === 0; }), dsMes = act(D.despachos).filter(function (d) { return String(d.fecha).indexOf(mes) === 0; });
    return head('Panel de la planta', esc(nombrePlanta()), 'Resumen del ' + fmtD(hoy) + '. Siga el flujo del proceso de izquierda a derecha.', '<button class="btn" data-act="nuevo" data-coll="recepciones">Registrar ingreso</button><button class="btn" data-act="nuevaOP">Nueva producción</button><button class="btn pri" data-act="nuevoDES">Nuevo despacho</button>') +
      '<div class="flow-w"><div class="flow">' + FL.map(function (x) { return '<button data-act="ir" data-v="' + x[0] + '"' + (x[1] === 'PT' ? ' data-t="pt"' : '') + '><span class="tag">' + x[1] + '</span><b>' + x[2] + '</b><em>' + x[3] + '</em></button>'; }).join('') + '</div></div>' +
      '<div class="kpis"><div class="kpi"><span>Insumos en catálogo</span><b>' + act(D.insumos).length + '</b><small>' + act(D.insumos).filter(TP.esEmpaque).length + ' son empaques</small></div>' +
      '<div class="kpi"><span>Lotes de insumo activos</span><b>' + lotes.length + '</b><small>con existencia en bodega</small></div>' +
      '<div class="kpi"><span>Producción del mes</span><b>' + fmtN(opMes.reduce(function (s, o) { return s + num(o.cantidadProducida); }, 0)) + '</b><small>und en ' + opMes.length + ' órdenes</small></div>' +
      '<div class="kpi"><span>Despachado en el mes</span><b>' + fmtN(dsMes.reduce(function (s, d) { return s + d.items.reduce(function (x, i) { return x + num(i.cantidad); }, 0); }, 0)) + '</b><small>und en ' + dsMes.length + ' despachos</small></div></div>' +
      '<div class="cols2"><div class="stack">' +
      '<section class="card"><header><h2>Pedidos por entregar</h2><button class="btn sm" data-act="ir" data-v="pedidos">Ver todos</button></header>' + (urg.length ? '<ul class="list">' + urg.map(function (p) { return '<li>' + entregaPill(p) + '<div class="tx"><b>' + esc(nomCli(p.clienteId)) + '</b><span>' + (p.items || []).map(function (i) { return esc(nomRct(i.recetaId)) + ' × ' + fmtN(i.cantidad); }).join(' · ') + '</span></div>' + (p._pend ? '' : '<button class="btn sm pri" data-act="despacharPed" data-id="' + p.id + '">Despachar</button>') + '</li>'; }).join('') + '</ul>' : '<p class="okmsg">No hay pedidos pendientes.</p>') + '</section>' +
      '<section class="card"><header><h2>Alertas que requieren atención</h2>' + pill(A.length + ' alertas', A.some(function (a) { return a.k === 'bad'; }) ? 'bad' : A.length ? 'warn' : 'ok') + '</header>' + (A.length ? '<ul class="list">' + A.slice(0, 14).map(function (a) { return '<li>' + pill(a.p, a.k) + '<div class="tx"><b>' + esc(a.t) + '</b><span>' + esc(a.s) + '</span></div>' + (a.lot ? '<button class="btn sm ghost" data-act="rastrear" data-lot="' + esc(a.lot) + '">Rastrear</button>' : '<button class="btn sm ghost" data-act="ir" data-v="' + a.v + '">Ver</button>') + '</li>'; }).join('') + '</ul>' : '<p class="okmsg">Sin alertas. Inventario, vencimientos y empaque al día.</p>') + '</section></div>' +
      '<section class="card"><header><h2>Actividad reciente</h2></header>' + (actv.length ? '<ul class="list">' + actv.slice(0, 10).map(function (a) { return '<li><span class="when">' + fmtD(a.f) + '</span><div class="tx"><b>' + esc(a.t) + '</b><span>' + esc(a.s) + '</span></div>' + cod(a.r) + '</li>'; }).join('') + '</ul>' : '<p class="okmsg">Aún no hay movimientos. Empiece por registrar sus insumos en el catálogo.</p>') + '</section></div>';
  }
};

/* ---------------------------------------------------------------------
   INVENTARIO
   --------------------------------------------------------------------- */
V.inventario = {
  planta: true,
  shell: function () {
    var f = F(), T = [['resumen', 'Resumen por insumo'], ['lotes', 'Insumos por lote'], ['pt', 'Producto terminado'], ['bajas', 'Bajas y pérdidas']];
    var filtros = f.tab === 'pt' || f.tab === 'bajas' ? '<input type="search" class="w-search" data-f="q" value="' + esc(f.q) + '" placeholder="Buscar producto o lote" aria-label="Buscar">' :
      '<input type="search" class="w-search" data-f="q" value="' + esc(f.q) + '" placeholder="Buscar insumo, código o lote" aria-label="Buscar"><select data-f="tipo" aria-label="Tipo"><option value="">Todos los tipos</option>' + TP.TIPOS.map(function (t) { return opt(t.k, t.k, f.tipo); }).join('') + '</select>';
    if (f.tab === 'lotes') filtros += '<select data-f="ins" class="w-mat" aria-label="Insumo">' + insOptions(f.ins, null, 'Todos los insumos') + '</select>';
    if (f.tab === 'lotes' || f.tab === 'pt') filtros += '<label class="dt"><input type="checkbox" data-f="agot"' + (f.agot ? ' checked' : '') + '> Mostrar agotados</label>';
    return head('Control', 'Inventario', 'Existencias calculadas en tiempo real: lo recibido, menos lo usado en producción y empaque, menos las bajas registradas.', '<button class="btn pri" data-act="nuevaBaja">Registrar baja o pérdida</button>') +
      '<div class="tabs" role="tablist">' + T.map(function (t) { return '<button role="tab" aria-selected="' + (f.tab === t[0]) + '" data-act="invTab" data-t="' + t[0] + '">' + t[1] + '</button>'; }).join('') + '</div>' +
      '<div class="toolbar">' + filtros + '<span class="grow"></span>' + TBLBTN + '</div><div id="tbl"></div>';
  },
  table: function () {
    var f = F(), q = f.q.trim().toLowerCase();
    if (f.tab === 'resumen') {
      var rows = act(S.D.insumos).filter(function (m) { return (!f.tipo || m.tipo === f.tipo) && (!q || (m.nombre + ' ' + m.codigo).toLowerCase().indexOf(q) >= 0); }).sort(alfa);
      if (!rows.length) return empty('No hay insumos que mostrar.');
      return tabla([{ h: 'Código' }, { h: 'Insumo' }, { h: 'Tipo' }, { h: 'Recibido aceptado', c: 'num' }, { h: 'Usado', c: 'num' }, { h: 'Bajas', c: 'num' }, { h: 'Disponible', c: 'num' }, { h: 'Mínimo', c: 'num' }, { h: 'Estado' }, { c: 'act' }],
        rows.map(function (m) {
          var rs = act(S.D.recepciones).filter(function (r) { return r.insumoId === m.id && r.estado !== 'Rechazado'; });
          var rec = rs.reduce(function (s, r) { return s + num(r.cantidad); }, 0), uso = rs.reduce(function (s, r) { return s + usoLote(r.id); }, 0), bj = rs.reduce(function (s, r) { return s + bajasLote(r.id); }, 0), d = stockIns(m.id), u = esc(m.unidad);
          var st = d <= 0 ? pill('Agotado', 'bad') : num(m.stockMin) > 0 && d < num(m.stockMin) ? pill('Bajo mínimo', 'warn') : pill('OK', 'ok');
          return { c: [cod(m), '<b>' + esc(m.nombre) + '</b>', esc(m.tipo), fmtN(rec) + ' ' + u, fmtN(uso) + ' ' + u, fmtN(bj) + ' ' + u, '<b>' + fmtN(d) + ' ' + u + '</b>', num(m.stockMin) ? fmtN(m.stockMin) + ' ' + u : '—', st, '<button class="btn sm ghost" data-act="invLotes" data-id="' + m.id + '">Ver lotes</button>'] };
        }));
    }
    if (f.tab === 'lotes') {
      var ls = act(S.D.recepciones).filter(function (r) { var m = INS(r.insumoId); return m && (!f.tipo || m.tipo === f.tipo) && (!f.ins || r.insumoId === f.ins) && (f.agot || dispLote(r) > 0) && (!q || [m.nombre, m.codigo, r.loteInterno, r.loteProveedor].join(' ').toLowerCase().indexOf(q) >= 0); })
        .sort(function (a, b) { return alfa(INS(a.insumoId), INS(b.insumoId)) || TP.fefo(a, b); });
      if (!ls.length) return empty(f.agot ? 'No hay lotes que coincidan.' : 'No hay lotes con existencia que coincidan. Marque «Mostrar agotados» para ver el historial.');
      return tabla([{ h: 'Insumo' }, { h: 'Lote interno' }, { h: 'Lote proveedor' }, { h: 'Proveedor' }, { h: 'Ingreso' }, { h: 'Vence' }, { h: 'Recibido', c: 'num' }, { h: 'Usado', c: 'num' }, { h: 'Bajas', c: 'num' }, { h: 'Disponible', c: 'num' }, { h: 'Calidad' }, { c: 'act' }],
        ls.map(function (r) {
          var m = INS(r.insumoId), p = PRV(r.proveedorId), u = esc(m.unidad);
          return { c: ['<b>' + esc(m.nombre) + '</b><div class="sub">' + esc(m.codigo || '') + '</div>', lotTxt(r, 'loteInterno'), '<span class="mono">' + esc(r.loteProveedor) + '</span>', esc(p ? p.nombre : ''), fmtD(r.fecha), vencPill(r.fechaVenc), fmtN(r.cantidad) + ' ' + u, fmtN(usoLote(r.id)) + ' ' + u, fmtN(bajasLote(r.id)) + ' ' + u, '<b>' + fmtN(dispLote(r)) + ' ' + u + '</b>', estPill(r.estado),
            (dispLote(r) > 0 && !r._pend ? '<button class="btn sm ghost" data-act="nuevaBaja" data-tipo="MP" data-id="' + r.id + '">Dar de baja</button>' : '') + (r.loteInterno ? '<button class="btn sm ghost" data-act="rastrear" data-lot="' + esc(r.loteInterno) + '">Rastrear</button>' : '')] };
        }));
    }
    if (f.tab === 'pt') {
      var ps = act(S.D.producciones).filter(function (o) { return (f.agot || dispOP(o) > 0) && (!q || [o.lote, nomRct(o.recetaId)].join(' ').toLowerCase().indexOf(q) >= 0); }).sort(function (a, b) { return String(a.fechaVenc || '9').localeCompare(String(b.fechaVenc || '9')); });
      var sum = '<div class="sumbar">' + (act(S.D.recetas).sort(alfa).map(function (r) { return '<div><span>' + esc(r.nombre) + '</span><b>' + fmtN(stockPT(r.id)) + ' und</b></div>'; }).join('') || '<div><span>Sin productos</span><b>0</b></div>') + '</div>';
      if (!ps.length) return sum + empty('No hay producto terminado con existencia.');
      return sum + tabla([{ h: 'Producto' }, { h: 'Lote' }, { h: 'Producción' }, { h: 'Vence' }, { h: 'Producido', c: 'num' }, { h: 'Empacado', c: 'num' }, { h: 'Despachado', c: 'num' }, { h: 'Bajas', c: 'num' }, { h: 'Disponible', c: 'num' }, { c: 'act' }],
        ps.map(function (o) {
          return { c: ['<b>' + esc(nomRct(o.recetaId)) + '</b>', lotTxt(o, 'lote'), fmtD(o.fecha), vencPill(o.fechaVenc), fmtN(o.cantidadProducida), fmtN(empOP(o.id)), fmtN(despOP(o.id)), fmtN(bajasOP(o.id)), '<b>' + fmtN(dispOP(o)) + ' und</b>',
            (dispOP(o) > 0 && !o._pend ? '<button class="btn sm ghost" data-act="nuevaBaja" data-tipo="PT" data-id="' + o.id + '">Dar de baja</button>' : '') + (o.lote ? '<button class="btn sm ghost" data-act="rastrear" data-lot="' + esc(o.lote) + '">Rastrear</button>' : '')] };
        }));
    }
    var bs = S.D.bajas.filter(function (b) { var L = bajaInfo(b); return (!b.anulado || f.anul) && (!q || (L.lote + ' ' + L.item).toLowerCase().indexOf(q) >= 0); }).sort(porFechaDesc('fecha'));
    if (!bs.length) return empty('No hay bajas registradas.');
    return tabla([{ h: 'Fecha' }, { h: 'Tipo' }, { h: 'Ítem' }, { h: 'Lote' }, { h: 'Cantidad', c: 'num' }, { h: 'Motivo' }, { h: 'Observación' }, { h: 'Responsable' }, { c: 'act' }],
      bs.map(function (b) { var L = bajaInfo(b); return { cls: clsFila(b), c: [fmtD(b.fecha) + marcas(b), b.tipo === 'MP' ? 'Insumo' : 'Producto terminado', esc(L.item), '<span class="mono">' + esc(L.lote) + '</span>', fmtN(b.cantidad) + ' ' + esc(L.u), pill(b.motivo, 'warn'), esc(b.obs || ''), esc(b.responsable || ''), accionAnular('bajas', b)] }; }));
  }
};
function bajaInfo(b) {
  if (b.tipo === 'MP') { var r = REC(b.refId), m = r ? INS(r.insumoId) : null; return { item: m ? m.nombre : '', lote: r ? r.loteInterno : '', u: m ? m.unidad : '' }; }
  var o = OPR(b.refId); return { item: o ? nomRct(o.recetaId) : '', lote: o ? o.lote : '', u: 'und' };
}
function bajaOpciones(tipo, sel) {
  if (tipo === 'MP') {
    var rs = act(S.D.recepciones).filter(function (r) { return dispLote(r) > 0; }).sort(function (a, b) { return alfa(INS(a.insumoId), INS(b.insumoId)) || TP.fefo(a, b); });
    return rs.length ? '<option value="">Seleccione el lote…</option>' + rs.map(function (r) { var m = INS(r.insumoId); return opt(r.id, m.nombre + ' · ' + (r.loteInterno || 'por asignar') + ' · disp. ' + fmtN(dispLote(r)) + ' ' + m.unidad, sel); }).join('') : '<option value="">No hay lotes con existencia</option>';
  }
  var os = act(S.D.producciones).filter(function (o) { return dispOP(o) > 0; });
  return os.length ? '<option value="">Seleccione el lote…</option>' + os.map(function (o) { return opt(o.id, nomRct(o.recetaId) + ' · ' + (o.lote || 'por asignar') + ' · disp. ' + fmtN(dispOP(o)) + ' und', sel); }).join('') : '<option value="">No hay producto disponible</option>';
}
function nuevaBaja(tipo, refId) {
  tipo = tipo || 'MP';
  openModal('Registrar baja o pérdida', '<form id="fBaja" onsubmit="return false"><p class="hint">La baja descuenta la cantidad del lote y queda como evidencia de la pérdida.</p><div class="grid">' +
    fld('Tipo', '<select id="bj_tipo" data-chg="bajaTipo">' + opt('MP', 'Insumo o empaque', tipo) + opt('PT', 'Producto terminado', tipo) + '</select>', 'req') +
    fld('Lote', '<select id="bj_lote">' + bajaOpciones(tipo, refId) + '</select>', 'span2 req') +
    fld('Cantidad', '<input type="number" id="bj_cant" min="0" step="any" inputmode="decimal">', 'req') +
    fld('Motivo', '<select id="bj_mot">' + TP.MOTIVOS.map(function (m) { return opt(m, m); }).join('') + '</select>', 'req') +
    fld('Fecha', '<input type="date" id="bj_fecha" value="' + TP.hoy() + '">', 'req') +
    fld('Responsable', '<input id="bj_resp" value="' + esc(yo().nombre) + '">') +
    fld('Observación', '<textarea id="bj_obs" rows="2" placeholder="Qué pasó y qué se hizo con el producto"></textarea>', 'span-all') + '</div></form>',
    { footer: '<button class="btn pri" data-act="guardarBaja">Registrar baja</button>' });
}
function guardarBaja() {
  var rec = { tipo: $('#bj_tipo').value, refId: $('#bj_lote').value, cantidad: $('#bj_cant').value, motivo: $('#bj_mot').value, fecha: $('#bj_fecha').value, responsable: $('#bj_resp').value, obs: $('#bj_obs').value };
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
function trazaMP(r) {
  var m = INS(r.insumoId), p = PRV(r.proveedorId), u = m ? m.unidad : '', usos = {};
  act(S.D.producciones).forEach(function (o) { o.consumos.forEach(function (c) { if (c.recepcionId === r.id) { usos[o.id] = usos[o.id] || { o: o, c: 0, via: 'Ingrediente' }; usos[o.id].c += num(c.cantidad); } }); });
  act(S.D.empaques).forEach(function (e) { e.lineas.forEach(function (l) { if (l.recepcionId === r.id) { var o = OPR(e.opId); if (!o) return; usos[o.id] = usos[o.id] || { o: o, c: 0, via: 'Empaque ' + (e.codigo || '') }; usos[o.id].c += num(l.cantidad) + num(l.danados); } }); });
  var U = Object.keys(usos).map(function (k) { return usos[k]; });
  var usado = usoLote(r.id), bj = bajasLote(r.id), disp = dispLote(r), rech = r.estado === 'Rechazado' && !r.anulado ? num(r.cantidad) : 0;
  var conc = num(r.cantidad) ? (usado + bj + disp + rech) / num(r.cantidad) * 100 : 0;
  return '<section class="card trace"><header><div><span class="eyebrow">Lote de insumo</span><h2>' + esc(r.loteInterno || 'por asignar') + '</h2><p>' + esc(m ? m.nombre : '') + ' · ' + esc(m && m.codigo || '') + ' · lote del proveedor <span class="mono">' + esc(r.loteProveedor) + '</span></p></div>' + (r.anulado ? pill('Anulado', 'bad') : estPill(r.estado)) + '</header>' +
    '<div class="chain"><div><h3>Origen · un paso atrás</h3><div class="node"><b>' + esc(p ? p.nombre : 'Proveedor eliminado') + '</b>' + kv([['Código', esc(p && p.codigo || '')], ['NIT', esc(p && p.nit || '')], ['Contacto', esc(p ? [p.contacto, p.telefono].filter(Boolean).join(' · ') : '')]]) + '</div>' +
    '<div class="node"><b>Recepción ' + cod(r) + '</b>' + kv([['Fecha', fmtD(r.fecha)], ['Cantidad', fmtN(r.cantidad) + ' ' + esc(u)], ['Factura', esc(r.factura || '—')], ['Vence', fmtD(r.fechaVenc)], ['Temperatura', r.temperatura !== '' && r.temperatura != null ? esc(r.temperatura) + ' °C' : '—'], ['Calidad', ckSummary(r.checks)], ['Recibió', esc(r.recibio || '—')]]) + '</div></div>' +
    '<div><h3>Uso en planta</h3>' + (U.length ? U.map(function (x) { return '<div class="node"><b>' + esc(nomRct(x.o.recetaId)) + '</b>' + kv([['Orden', cod(x.o)], ['Lote producto', '<span class="mono">' + esc(x.o.lote) + '</span>'], ['Fecha', fmtD(x.o.fecha)], ['Uso', esc(x.via)], ['Cantidad usada', fmtN(x.c) + ' ' + esc(u)]]) + '</div>'; }).join('') : '<p class="muted">Este lote no se ha usado en producción.</p>') + '</div>' +
    '<div><h3>Destino · un paso adelante</h3>' + (U.length ? nodosDespacho(U.map(function (x) { return x.o.id; })) : '<p class="muted">Sin destino aún.</p>') + '</div></div>' +
    '<div class="bal"><div><span>Recibido</span><b>' + fmtN(r.cantidad) + ' ' + esc(u) + '</b></div><div><span>Usado</span><b>' + fmtN(usado) + ' ' + esc(u) + '</b></div><div><span>Bajas</span><b>' + fmtN(bj) + ' ' + esc(u) + '</b></div>' + (rech ? '<div><span>Rechazado</span><b>' + fmtN(rech) + ' ' + esc(u) + '</b></div>' : '') + '<div><span>En bodega</span><b>' + fmtN(disp) + ' ' + esc(u) + '</b></div><div><span>Conciliación</span><b>' + fmtN(conc) + ' %</b></div></div></section>';
}
function trazaPT(o) {
  var r = RCT(o.recetaId), ems = act(S.D.empaques).filter(function (e) { return e.opId === o.id; });
  var desp = despOP(o.id), bj = bajasOP(o.id), disp = dispOP(o), conc = num(o.cantidadProducida) ? (desp + bj + disp) / num(o.cantidadProducida) * 100 : 0;
  var nodoMP = function (c, etiqueta) { var m = INS(c.insumoId), rc = REC(c.recepcionId), p = rc ? PRV(rc.proveedorId) : null; return '<div class="node"><b>' + esc(m ? m.nombre : '') + '</b>' + kv([['Lote interno', '<span class="mono">' + esc(rc ? rc.loteInterno : '') + '</span>'], ['Lote proveedor', '<span class="mono">' + esc(rc ? rc.loteProveedor : '') + '</span>'], ['Proveedor', esc(p ? p.nombre : '')], ['Recibido', fmtD(rc ? rc.fecha : '')], [etiqueta, fmtN(c.cantidad) + ' ' + esc(m ? m.unidad : '')]]) + '</div>'; };
  return '<section class="card trace"><header><div><span class="eyebrow">Lote de producto terminado</span><h2>' + esc(o.lote || 'por asignar') + '</h2><p>' + esc(r ? r.nombre : '') + ' · orden ' + cod(o) + ' · producido el ' + fmtD(o.fecha) + ' · vence ' + fmtD(o.fechaVenc) + '</p></div>' + (o.anulado ? pill('Anulado', 'bad') : pill(disp > 0 ? fmtN(disp) + ' und en planta' : 'Sin existencia en planta', disp > 0 ? 'info' : '')) + '</header>' +
    '<div class="chain"><div><h3>Origen · insumos y empaques</h3>' + o.consumos.map(function (c) { return nodoMP(c, 'Usado'); }).join('') + ems.map(function (e) { return e.lineas.map(function (l) { return nodoMP({ insumoId: l.insumoId, recepcionId: l.recepcionId, cantidad: num(l.cantidad) + num(l.danados) }, 'Empaques usados'); }).join(''); }).join('') + '</div>' +
    '<div><h3>Proceso</h3><div class="node"><b>Producción ' + cod(o) + '</b>' + kv([['Fecha', fmtD(o.fecha)], ['Tandas', fmtN(o.tandas)], ['Producido', fmtN(o.cantidadProducida) + ' und'], ['Merma', fmtN(o.merma) + ' und'], ['Responsable', esc(o.responsable || '—')]]) + '</div>' +
    o.pasos.filter(function (p) { return p.pcc || p.valor; }).map(function (p) { return '<div class="node"><b>' + esc(p.texto) + ' ' + (p.pcc ? pill('PCC', 'bad') : '') + '</b>' + kv([['Parámetro', esc(p.parametro || '—')], ['Registrado', esc(p.valor || '—')], ['Resultado', p.cumple ? pill('Cumple', 'ok') : pill('No cumple', 'bad')]]) + '</div>'; }).join('') +
    ems.map(function (e) { return '<div class="node"><b>Empaque ' + cod(e) + '</b>' + kv([['Fecha', fmtD(e.fecha)], ['Unidades', fmtN(e.unidades)], ['Verificación', estPill(e.estado)]]) + '</div>'; }).join('') + '</div>' +
    '<div><h3>Destino · clientes</h3>' + nodosDespacho([o.id]) + '</div></div>' +
    '<div class="bal"><div><span>Producido</span><b>' + fmtN(o.cantidadProducida) + ' und</b></div><div><span>Despachado</span><b>' + fmtN(desp) + ' und</b></div><div><span>Bajas</span><b>' + fmtN(bj) + ' und</b></div><div><span>En planta</span><b>' + fmtN(disp) + ' und</b></div><div><span>Conciliación</span><b>' + fmtN(conc) + ' %</b></div></div></section>';
}
