/* =====================================================================
   TrazaPlanta · VISTAS DE OPERACIÓN
   Recepción, producción, empaque, despacho y pedidos.
   ===================================================================== */
'use strict';

// ---------- Líneas de lotes por FEFO (compartido por producción, empaque y despacho)
function lineaLoteMP(m, l, conDanados) {
  return '<tr class="ln"><td data-l="Lote"><select class="lot" aria-label="Lote de ' + esc(m.nombre) + '">' + lotOptions(m.id, l.id) + '</select></td>' +
    '<td data-l="Cantidad usada"><div class="qty"><input type="number" class="q" min="0" step="any" inputmode="decimal" value="' + TP.n3(l.cantidad) + '" aria-label="Cantidad"><span>' + esc(m.unidad) + '</span></div></td>' +
    (conDanados ? '<td data-l="Dañados o desperdicio"><div class="qty"><input type="number" class="dn" min="0" step="any" inputmode="decimal" value="' + TP.n3(l.danados || 0) + '" aria-label="Dañados"><span>' + esc(m.unidad) + '</span></div></td>' : '') +
    '<td class="act"><button type="button" class="btn sm ghost danger" data-act="quitarLinea">Quitar</button></td></tr>';
}
function lineasMP(m, cantidad, conDanados) {
  var a = TP.asignarFEFO(lotesDisp(m.id), dispLote, cantidad);
  var ls = a.lineas.length ? a.lineas : [{ id: '', cantidad: cantidad }];
  var col = conDanados ? 4 : 3;
  return ls.map(function (l) { return lineaLoteMP(m, l, conDanados); }).join('') +
    (a.faltante > 0 ? '<tr class="falta"><td colspan="' + col + '">' + pill('Faltan ' + fmtN(a.faltante) + ' ' + m.unidad, 'bad') + ' No hay existencias suficientes de ' + esc(m.nombre) + '. Registre el ingreso pendiente o ajuste la cantidad.</td></tr>' : '');
}
function lineaLotePT(rid, l, esIng) {
  var u = unidadRct(RCT(rid));
  return '<tr class="ln"><td data-l="Lote"><select class="lot" aria-label="Lote">' + ptLotOptions(rid, l.id) + '</select></td>' +
    '<td data-l="Cantidad (' + esc(u) + ')"><div class="qty"><input type="number" class="q" min="0" step="' + (u === 'und' && !esIng ? '1' : 'any') + '" inputmode="decimal" value="' + TP.n3(l.cantidad) + '" aria-label="Cantidad"><span>' + esc(u) + '</span></div></td>' +
    '<td class="act"><button type="button" class="btn sm ghost danger" data-act="quitarLinea">Quitar</button></td></tr>';
}
function lineasPT(rid, cantidad, esIng) {
  if (!rid) return '';
  var rc = RCT(rid), u = unidadRct(rc);
  var a = TP.asignarFEFO(lotesPT(rid), dispOP, cantidad);
  var ls = a.lineas.length ? a.lineas : [{ id: '', cantidad: cantidad }];
  return ls.map(function (l) { return lineaLotePT(rid, l, esIng); }).join('') +
    (a.faltante > 0 ? '<tr class="falta"><td colspan="3">' + pill('Faltan ' + fmtN(a.faltante) + ' ' + esc(u), 'bad') + (esIng ? ' No hay existencias suficientes del semielaborado ' + esc(nomRct(rid)) + '. Produzca un lote primero o ajuste la cantidad.' : ' No hay producto terminado suficiente de ' + esc(nomRct(rid)) + '. Despache lo disponible o produzca primero.') + '</td></tr>' : '');
}
function reemplazarLineas(tb, html) { $$('tr.ln, tr.falta', tb).forEach(function (t) { t.remove(); }); tb.insertAdjacentHTML('beforeend', html); }
function siguienteLoteLibre(tb, lista) { var usados = $$('select.lot', tb).map(function (s) { return s.value; }); var l = lista.filter(function (x) { return usados.indexOf(x.id) < 0; })[0]; return l ? l.id : ''; }

/* ---------------------------------------------------------------------
   RECEPCIÓN
   --------------------------------------------------------------------- */
V.recepcion = {
  planta: true,
  shell: function () {
    var f = F();
    return head('Operación', 'Recepción de insumos', 'Cada ingreso registra el lote del proveedor, un lote interno y la inspección de calidad. Elija una materia prima en el filtro para ver solo sus ingresos y el total recibido.', '<button class="btn pri" data-act="nuevo" data-coll="recepciones">Registrar ingreso</button>') +
      '<div class="toolbar"><select class="w-mat" data-f="ins" aria-label="Materia prima">' + insOptions(f.ins, null, 'Todas las materias primas e insumos') + '</select><select data-f="prv" class="opc" aria-label="Proveedor">' + listaOptions(S.D.proveedores, f.prv, 'Todos los proveedores') + '</select><select data-f="estado" class="opc" aria-label="Estado"><option value="">Todos los estados</option>' + TP.ESTADOS_REC.map(function (e) { return opt(e, e, f.estado); }).join('') + '</select><input type="search" data-f="q" value="' + esc(f.q) + '" placeholder="Lote, factura o código" aria-label="Buscar lote"><label class="dt opc">Desde <input type="date" data-f="desde" value="' + esc(f.desde) + '"></label><label class="dt opc">Hasta <input type="date" data-f="hasta" value="' + esc(f.hasta) + '"></label>' + filtroAnulados(f) + '<button class="btn sm ghost opc" data-act="limpiarFiltros">Limpiar filtros</button><span class="grow"></span>' + TBLBTN + '</div><div id="tbl"></div>';
  },
  table: function () {
    var f = F(), q = f.q.trim().toLowerCase();
    if (!S.D.recepciones.length) return empty('Aún no hay ingresos registrados.', '<button class="btn pri" data-act="nuevo" data-coll="recepciones">Registrar el primer ingreso</button>');
    var rows = S.D.recepciones.filter(function (r) { return (f.anul || !r.anulado) && (!f.ins || r.insumoId === f.ins) && (!f.prv || r.proveedorId === f.prv) && (!f.estado || r.estado === f.estado) && (!f.desde || r.fecha >= f.desde) && (!f.hasta || r.fecha <= f.hasta) && (!q || [r.codigo, r.loteInterno, r.loteProveedor, r.factura].join(' ').toLowerCase().indexOf(q) >= 0); }).sort(porFechaDesc('fecha'));
    var m = f.ins ? INS(f.ins) : null, sum;
    if (m) {
      var okr = rows.filter(function (r) { return !r.anulado && r.estado !== 'Rechazado'; });
      sum = '<div class="sumbar"><div><span>Insumo</span><b>' + esc((m.codigo ? m.codigo + ' · ' : '') + m.nombre) + '</b></div><div><span>Ingresos</span><b>' + rows.filter(function (r) { return !r.anulado; }).length + '</b></div><div><span>Total recibido aceptado</span><b>' + fmtN(okr.reduce(function (s, r) { return s + num(r.cantidad); }, 0)) + ' ' + esc(m.unidad) + '</b></div><div><span>Disponible hoy</span><b>' + fmtN(rows.reduce(function (s, r) { return s + dispLote(r); }, 0)) + ' ' + esc(m.unidad) + '</b></div><div><span>Rechazados</span><b>' + rows.filter(function (r) { return !r.anulado && r.estado === 'Rechazado'; }).length + '</b></div></div>';
    } else sum = '<p class="count">' + rows.length + ' ingresos de ' + Object.keys(rows.reduce(function (o, r) { o[r.insumoId] = 1; return o; }, {})).length + ' insumos distintos. Elija una materia prima para ver su total.</p>';
    if (!rows.length) return sum + empty('Ningún ingreso coincide con los filtros.');
    return sum + tabla([{ h: 'Ingreso' }, { h: 'Insumo' }, { h: 'Proveedor' }, { h: 'Lote proveedor' }, { h: 'Lote interno' }, { h: 'Recibido', c: 'num' }, { h: 'Disponible', c: 'num' }, { h: 'Vence' }, { h: 'Calidad' }, { c: 'act' }],
      rows.map(function (r) {
        var mm = INS(r.insumoId), p = PRV(r.proveedorId), u = esc(mm ? mm.unidad : ''), disp = dispLote(r);
        return { id: r.id, cls: clsFila(r), c: [cod(r) + '<div class="sub">' + fmtD(r.fecha) + '</div>', '<b>' + esc(mm ? mm.nombre : '(eliminado)') + '</b><div class="sub">' + esc(mm && mm.codigo || '') + '</div>' + marcas(r), esc(p ? p.nombre : '—'), '<span class="mono">' + esc(r.loteProveedor) + '</span>', lotTxt(r, 'loteInterno'), fmtN(r.cantidad) + ' ' + u, fmtN(disp) + ' ' + u, vencPill(r.fechaVenc), estPill(r.estado),
          '<button class="btn sm" data-act="verRec" data-id="' + r.id + '">Ver</button>' + (disp > 0 && !r._pend && !r.anulado ? '<button class="btn sm ghost" data-act="nuevaBaja" data-tipo="MP" data-id="' + r.id + '">Dar de baja</button>' : '') + (r.loteInterno ? '<button class="btn sm ghost" data-act="rastrear" data-lot="' + esc(r.loteInterno) + '">Rastrear</button>' : '') + accionEditar('recepciones', r) + accionAnular('recepciones', r)] };
      }), { sel: true });
  }
};
function prvOptions(iid, sel) {
  var todos = S.D.proveedores.filter(function (p) { return !p.anulado || p.id === sel; }).sort(alfa);
  var sug = todos.filter(function (p) { return (p.insumos || []).indexOf(iid) >= 0; }), otros = todos.filter(function (p) { return sug.indexOf(p) < 0; });
  var o = function (p) { return opt(p.id, p.nombre + (p.estado && p.estado !== 'Aprobado' ? ' · ' + p.estado : ''), sel); };
  return '<option value="">Seleccione proveedor…</option>' + (sug.length ? '<optgroup label="Proveedores de este insumo">' + sug.map(o).join('') + '</optgroup>' + (otros.length ? '<optgroup label="Otros proveedores">' + otros.map(o).join('') + '</optgroup>' : '') : todos.map(o).join(''));
}
FORMS.recepciones = function (id) {
  if (!act(S.D.insumos).length) { toast('Primero registre insumos en «Materias primas e insumos».', 'warn'); return; }
  if (!act(S.D.proveedores).length) { toast('Primero registre al menos un proveedor.', 'warn'); return; }
  var prev = id ? REC(id) : null;
  var r = prev || { fecha: TP.hoy(), insumoId: F('recepcion').ins || '', proveedorId: '', loteProveedor: '', loteInterno: '', cantidad: '', fechaFab: '', fechaVenc: '', factura: '', temperatura: '', checks: null, estado: 'Aprobado', recibio: yo().nombre, obs: '' };
  var usado = prev ? usoLote(prev.id) + bajasLote(prev.id) : 0, m = INS(r.insumoId);
  if (!prev && r.insumoId && !r.proveedorId) { var pv = act(S.D.proveedores).filter(function (p) { return (p.insumos || []).indexOf(r.insumoId) >= 0; })[0]; if (pv) r.proveedorId = pv.id; }
  openModal(prev ? 'Corregir ingreso ' + (prev.codigo || '') : 'Registrar ingreso de insumo', '<form id="fRec" onsubmit="return false">' +
    '<h3 class="sec">1. Qué ingresa</h3><div class="grid">' +
    fld('Fecha de recepción', '<input type="date" id="rc_fecha" value="' + esc(r.fecha) + '">', 'req') +
    fld('Materia prima o insumo', '<select id="rc_ins" data-chg="recIns"' + (usado > 0 ? ' disabled' : '') + '>' + insOptions(r.insumoId) + '</select>' + (usado > 0 ? '<small>No se puede cambiar: el lote ya tiene consumos.</small>' : ''), 'span2 req') +
    fld('Proveedor', '<select id="rc_prv">' + prvOptions(r.insumoId, r.proveedorId) + '</select>', 'req') +
    fld('Lote del proveedor', '<input id="rc_lp" class="mono" value="' + esc(r.loteProveedor) + '" placeholder="Si no trae, escriba S/L" autocomplete="off">', 'req') +
    fld('Lote interno', '<input id="rc_li" class="mono" value="' + esc(prev ? r.loteInterno : '') + '" placeholder="Se asigna automáticamente" autocomplete="off"><small>Formato: código-AAMMDD-consecutivo. Déjelo vacío.</small>') +
    fld('Cantidad recibida', '<div class="qty"><input type="number" id="rc_cant" min="0" step="any" inputmode="decimal" value="' + esc(r.cantidad) + '"><span id="rc_u">' + esc(m ? m.unidad : '') + '</span></div>' + (usado > 0 ? '<small>Mínimo ' + fmtN(usado) + ' (ya consumido).</small>' : ''), 'req') +
    fld('Factura o remisión', '<input id="rc_fac" value="' + esc(r.factura) + '">') +
    fld('Fecha de fabricación', '<input type="date" id="rc_ff" value="' + esc(r.fechaFab) + '">') +
    fld('Fecha de vencimiento', '<input type="date" id="rc_fv" value="' + esc(r.fechaVenc) + '">') +
    fld('Temperatura al recibir (°C)', '<input type="number" step="0.1" inputmode="decimal" id="rc_temp" data-inp="recTempCheck" value="' + esc(r.temperatura) + '" placeholder="Refrigerados y congelados"><small id="rc_temp_msg"></small>') +
    '</div><h3 class="sec">2. Inspección de calidad</h3><div id="rc_checks">' + (m ? checksHTML(TP.checksPara(m), 'rk', r.checks) : '<p class="muted">Seleccione el insumo para ver los criterios de inspección.</p>') + '</div>' +
    (puedeReg('costos') ? '<h3 class="sec">3. Costo de compra (privado)</h3><div class="grid">' +
      fld('Costo unitario (por ' + esc(m ? m.unidad : 'unidad') + ')', '<input type="number" id="rc_cu" min="0" step="any" inputmode="decimal" value="' + esc(r.costoUnitario || '') + '" placeholder="0">') +
      fld('IVA compra (%)', '<input type="number" id="rc_iva" min="0" max="100" step="any" value="' + esc(r.ivaPct || '') + '" placeholder="0">') +
      '<label class="dt" style="align-self:end;padding-bottom:8px"><input type="checkbox" id="rc_sin"' + (r.sinCosto ? ' checked' : '') + '> Sin costo / muestra / bonificación</label></div>' : '') +
    '<h3 class="sec">' + (puedeReg('costos') ? '4' : '3') + '. Decisión</h3><div class="grid">' +
    fld('Estado del lote', '<select id="rc_est">' + TP.ESTADOS_REC.map(function (e) { return opt(e, e, r.estado); }).join('') + '</select><small>Rechazado: queda registrado pero no entra al inventario.</small>', 'req') +
    fld('Recibido por', '<input id="rc_rec" value="' + esc(r.recibio) + '">') +
    fld('Observaciones y acciones tomadas', '<textarea id="rc_obs" rows="2">' + esc(r.obs) + '</textarea>', 'span2') + '</div>' + motivoHTML(prev) + '</form>',
    { footer: (prev ? '' : '<button class="btn" data-act="guardarRec" data-mas="1">Guardar y registrar otro</button>') + '<button class="btn pri" data-act="guardarRec" data-id="' + (id || '') + '">Guardar ingreso</button>' });
  CHG.ckCambio();
  actualizarRangoTempRec(m);
};
function actualizarRangoTempRec(m) {
  var msg = $('#rc_temp_msg'), el = $('#rc_temp'); if (!msg || !el) return;
  m = m || INS($('#rc_ins').value);
  if (!m || (!m.tempMin && !m.tempMax)) { msg.innerHTML = ''; el.style.borderColor = ''; return; }
  var rng = (m.tempMin || '—') + ' a ' + (m.tempMax || '—') + ' °C', v = el.value.trim();
  if (!v) { msg.innerHTML = 'Rango permitido: ' + esc(rng); el.style.borderColor = ''; return; }
  var x = TP.num(v), okR = (!m.tempMin || x >= TP.num(m.tempMin)) && (!m.tempMax || x <= TP.num(m.tempMax));
  el.style.borderColor = okR ? 'var(--ok)' : 'var(--bad)';
  msg.innerHTML = okR ? '<span style="color:var(--ok)">Dentro de rango (' + esc(rng) + ')</span>' : '<span style="color:var(--bad);font-weight:600">¡Fuera de rango! (' + esc(rng) + ')</span>';
}
function guardarRec(b) {
  var prev = b.dataset.id ? REC(b.dataset.id) : null;
  var iid = $('#rc_ins').disabled && prev ? prev.insumoId : $('#rc_ins').value, m = INS(iid);
  var rec = { fecha: $('#rc_fecha').value, insumoId: iid, proveedorId: $('#rc_prv').value, loteProveedor: $('#rc_lp').value, loteInterno: $('#rc_li').value, cantidad: $('#rc_cant').value, factura: $('#rc_fac').value, fechaFab: $('#rc_ff').value, fechaVenc: $('#rc_fv').value, temperatura: $('#rc_temp').value, estado: $('#rc_est').value, recibio: $('#rc_rec').value, obs: $('#rc_obs').value, checks: m ? readChecks(TP.checksPara(m), 'rk', $('#fRec')) : [] };
  if ($('#rc_cu')) { rec.sinCosto = $('#rc_sin').checked; rec.costoUnitario = rec.sinCosto ? 0 : $('#rc_cu').value; rec.ivaPct = $('#rc_iva').value; }
  if (!guardarRegistro('recepciones', rec, prev)) return;
  if (b.dataset.mas) { var f = rec.fecha; FORMS.recepciones(); $('#rc_fecha').value = f; } else closeModal();
}
function verRec(id) {
  var r = REC(id), m = INS(r.insumoId), p = PRV(r.proveedorId), u = m ? m.unidad : '', usos = [];
  act(S.D.producciones).forEach(function (o) { o.consumos.forEach(function (c) { if (c.recepcionId === id) usos.push([o.fecha, o, 'Producción · ' + nomRct(o.recetaId), o.lote, num(c.cantidad)]); }); });
  act(S.D.empaques).forEach(function (e) { e.lineas.forEach(function (l) { if (l.recepcionId === id) { var o = OPR(e.opId); usos.push([e.fecha, e, 'Empaque', o ? o.lote : '', num(l.cantidad) + num(l.danados)]); } }); });
  act(S.D.bajas).filter(function (b) { return b.tipo === 'MP' && b.refId === id; }).forEach(function (b) { usos.push([b.fecha, b, 'Baja: ' + b.motivo, '', num(b.cantidad)]); });
  openModal('Ingreso ' + (r.codigo || '(por asignar)'), '<div class="sumbar"><div><span>Insumo</span><b>' + esc(m ? m.nombre : '') + '</b></div><div><span>Lote interno</span><b class="mono">' + esc(r.loteInterno || 'por asignar') + '</b></div><div><span>Recibido</span><b>' + fmtN(r.cantidad) + ' ' + esc(u) + '</b></div><div><span>Disponible</span><b>' + fmtN(dispLote(r)) + ' ' + esc(u) + '</b></div><div><span>Estado</span><b>' + estPill(r.estado) + '</b></div></div>' +
    '<div class="kvs"><div><span>Proveedor</span>' + esc(p ? p.nombre : '—') + '</div><div><span>Lote proveedor</span><span class="mono">' + esc(r.loteProveedor) + '</span></div><div><span>Fecha recepción</span>' + fmtD(r.fecha) + '</div><div><span>Factura</span>' + esc(r.factura || '—') + '</div><div><span>Fabricación</span>' + fmtD(r.fechaFab) + '</div><div><span>Vencimiento</span>' + vencPill(r.fechaVenc) + '</div><div><span>Temperatura</span>' + (r.temperatura !== '' && r.temperatura != null ? esc(r.temperatura) + ' °C' : '—') + '</div><div><span>Recibido por</span>' + esc(r.recibio || '—') + '</div>' +
    (verCostos() ? '<div><span>Costo unitario</span>' + (r.sinCosto ? 'Sin costo' : num(r.costoUnitario) ? copU(r.costoUnitario) + (num(r.ivaPct) ? ' + IVA ' + fmtN(r.ivaPct) + '%' : '') : '—') + '</div><div><span>Valor total</span>' + (r.sinCosto ? cop(0) : num(r.costoUnitario) ? cop(num(r.costoUnitario) * num(r.cantidad)) : '—') + '</div>' : '') + '</div>' +
    '<h3 class="sec">Inspección de calidad</h3>' + ckTabla(r.checks) + (r.obs ? '<p><b>Observaciones:</b> ' + esc(r.obs) + '</p>' : '') +
    '<h3 class="sec">Movimientos del lote</h3>' + (usos.length ? tabla([{ h: 'Fecha' }, { h: 'Registro' }, { h: 'Uso' }, { h: 'Lote destino' }, { h: 'Cantidad', c: 'num' }], usos.map(function (x) { return { c: [fmtD(x[0]), cod(x[1]), esc(x[2]), '<span class="mono">' + esc(x[3]) + '</span>', fmtN(x[4]) + ' ' + esc(u)] }; })) : '<p class="muted">Este lote aún no tiene consumos.</p>') + infoRegistro(r),
    { wide: true, footer: (dispLote(r) > 0 && !r._pend && !r.anulado ? '<button class="btn" data-act="nuevaBaja" data-tipo="MP" data-id="' + r.id + '">Dar de baja</button>' : '') + (r.loteInterno ? '<button class="btn pri" data-act="rastrear" data-lot="' + esc(r.loteInterno) + '">Rastrear lote</button>' : '') });
}

/* ---------------------------------------------------------------------
   PRODUCCIÓN
   --------------------------------------------------------------------- */
V.produccion = {
  planta: true,
  shell: function () {
    var f = F();
    return head('Operación', 'Producción', 'Elija la receta y el número de tandas: el sistema calcula cada ingrediente y propone los lotes que vencen primero. Solo confirme o cambie el lote; el inventario se descuenta al guardar.', '<button class="btn" data-act="nuevaBaja" data-tipo="PT">Dar de baja</button><button class="btn pri" data-act="nuevaOP">Nueva orden de producción</button>') +
      '<div class="toolbar"><select data-f="rct" aria-label="Producto">' + listaOptions(S.D.recetas, f.rct, 'Todos los productos / mezclas') + '</select><select data-f="destino" class="opc" aria-label="Destino"><option value="">Todos los destinos</option>' + TP.DESTINOS_RCT.map(function (d) { return opt(d, TP.DESTINOS_LBL[d], f.destino); }).join('') + '</select><input type="search" class="w-search" data-f="q" value="' + esc(f.q) + '" placeholder="Lote de producto u orden" aria-label="Buscar"><label class="dt opc">Desde <input type="date" data-f="desde" value="' + esc(f.desde) + '"></label><label class="dt opc">Hasta <input type="date" data-f="hasta" value="' + esc(f.hasta) + '"></label>' + filtroAnulados(f) + '<button class="btn sm ghost opc" data-act="limpiarFiltros">Limpiar filtros</button><span class="grow"></span>' + TBLBTN + '</div><div id="tbl"></div>';
  },
  table: function () {
    var f = F(), q = f.q.trim().toLowerCase();
    if (!S.D.producciones.length) return empty('Aún no hay órdenes de producción.', '<button class="btn pri" data-act="nuevaOP">Registrar producción</button>');
    var rows = S.D.producciones.filter(function (o) {
      var r = RCT(o.recetaId);
      return (f.anul || !o.anulado) && (!f.rct || o.recetaId === f.rct) && (!f.destino || (r && TP.destinoReceta(r) === f.destino)) && (!f.desde || o.fecha >= f.desde) && (!f.hasta || o.fecha <= f.hasta) && (!q || [o.lote, o.codigo, r ? r.nombre : ''].join(' ').toLowerCase().indexOf(q) >= 0);
    }).sort(porFechaDesc('fecha'));
    if (!rows.length) return empty('Ninguna orden coincide.');
    return '<p class="count">' + rows.length + ' órdenes de producción</p>' + tabla([{ h: 'Orden' }, { h: 'Producto / mezcla' }, { h: 'Lote producto' }, { h: 'Tandas', c: 'num' }, { h: 'Producido', c: 'num' }, { h: 'Rendimiento', c: 'num' }, { h: 'Empacado / usado', c: 'num' }, { h: 'Disponible', c: 'num' }, { h: 'Vence' }, { c: 'act' }],
      rows.map(function (o) {
        var r = RCT(o.recetaId), u = esc(unidadRct(r)), teo = r ? num(r.rendimiento) * num(o.tandas) : 0, rend = teo ? num(o.cantidadProducida) / teo * 100 : 0, disp = dispOP(o);
        var usoTotal = TP.n3(empOP(o.id) + usoOP(o.id));
        return { id: o.id, cls: clsFila(o), c: [cod(o) + '<div class="sub">' + fmtD(o.fecha) + '</div>', '<b>' + esc(r ? r.nombre : '(eliminada)') + '</b>' + (r && TP.esRecetaMP(r) ? '<div class="sub">' + esc(TP.DESTINOS_LBL[TP.destinoReceta(r)]) + '</div>' : '') + (o.liberado && o.liberado !== 'Liberado' ? '<div class="pills">' + estPill(o.liberado) + '</div>' : '') + marcas(o), lotTxt(o, 'lote'), fmtN(o.tandas), fmtN(o.cantidadProducida) + ' ' + u, teo ? pill(fmtN(rend) + ' %', rend >= 95 ? 'ok' : rend >= 85 ? 'warn' : 'bad') : '—', fmtN(usoTotal) + ' ' + u, fmtN(disp) + ' ' + u, vencPill(o.fechaVenc),
          '<button class="btn sm" data-act="verOP" data-id="' + o.id + '">Ver</button>' + (disp > 0 && !o._pend && !o.anulado ? '<button class="btn sm ghost" data-act="nuevaBaja" data-tipo="PT" data-id="' + o.id + '">Dar de baja</button>' : '') + (o.lote ? '<button class="btn sm ghost" data-act="rastrear" data-lot="' + esc(o.lote) + '">Rastrear</button>' : '') + accionAnular('producciones', o)] };
      }), { sel: true });
  }
};
function grupoIng(it, tandas) {
  if (it.recetaId) {
    var sub = RCT(it.recetaId); if (!sub) return '';
    var u = unidadRct(sub), teoSub = TP.n3(num(it.cantidad) * tandas);
    return '<tbody class="grp" data-rct-ing="' + sub.id + '" data-base="' + num(it.cantidad) + '"><tr class="gh"><td colspan="3"><div class="ghx"><b>' + esc(sub.nombre) + '</b>' + cod(sub) + pill('Semielaborado', 'info') +
      '<span class="muted">Teórico: <b class="teo">' + fmtN(teoSub) + '</b> ' + esc(u) + '</span><span class="muted">En bodega: ' + fmtN(stockPT(sub.id)) + ' ' + esc(u) + '</span>' +
      '<button type="button" class="btn sm" data-act="otroLoteIng">Agregar otro lote</button></div></td></tr>' + lineasPT(sub.id, teoSub, true) + '</tbody>';
  }
  var m = INS(it.insumoId); if (!m) return '';
  var teo = TP.n3(num(it.cantidad) * tandas);
  return '<tbody class="grp" data-mat="' + m.id + '" data-base="' + num(it.cantidad) + '"><tr class="gh"><td colspan="3"><div class="ghx"><b>' + esc(m.nombre) + '</b>' + cod(m) +
    '<span class="muted">Teórico: <b class="teo">' + fmtN(teo) + '</b> ' + esc(m.unidad) + '</span><span class="muted">En bodega: ' + fmtN(stockIns(m.id)) + ' ' + esc(m.unidad) + '</span>' +
    '<button type="button" class="btn sm" data-act="otroLote">Agregar otro lote</button></div></td></tr>' + lineasMP(m, teo, false) + '</tbody>';
}
function nuevaOP() {
  var rs = act(S.D.recetas).sort(alfa);
  if (!rs.length) { toast('Primero cree una receta en «Recetas y productos».', 'warn'); return; }
  openModal('Nueva orden de producción', '<form id="fOP" onsubmit="return false"><div class="grid">' +
    fld('Fecha de producción', '<input type="date" id="op_fecha" value="' + TP.hoy() + '" data-chg="opAuto">', 'req') +
    fld('Producto o receta', '<select id="op_rct" data-chg="opReceta">' + rs.map(function (r) { return opt(r.id, (r.codigo ? r.codigo + ' · ' : '') + r.nombre + (TP.esRecetaMP(r) ? ' [MP]' : '')); }).join('') + '</select>', 'span2 req') +
    fld('Número de tandas', '<input type="number" id="op_tandas" min="0.01" step="any" inputmode="decimal" value="1" data-inp="opTandas"><small>Use decimales para media tanda (0,5).</small>', 'req') +
    fld('Lote de producto / mezcla', '<input id="op_lote" class="mono" data-inp="manual" autocomplete="off"><small>Se asigna solo. Cámbielo solo si su empresa usa otro formato.</small>') +
    fld('Fecha de vencimiento', '<input type="date" id="op_venc" data-chg="manual">') +
    fld('Responsable', '<input id="op_resp" value="' + esc(yo().nombre) + '">') +
    fld('Hora inicio', '<input type="time" id="op_hi">') +
    fld('Hora fin', '<input type="time" id="op_hf">') +
    fld('Operarios en proceso', '<input type="number" id="op_ops" min="1" step="1" value="1">') +
    '<div class="fld"><span>Producción teórica</span><output id="op_teo" class="out"></output></div></div>' +
    '<h3 class="sec">1. Ingredientes y lotes utilizados</h3><p class="hint">El lote propuesto es el que vence primero (FEFO). Incluye materias primas compradas y lotes de recetas semielaboradas. Si cambia el número de tandas, las cantidades se recalculan.</p>' +
    '<div class="tw"><table class="t tf"><thead><tr><th>Lote</th><th>Cantidad usada</th><th class="act"></th></tr></thead><tbody id="op_vacio"></tbody></table></div>' +
    '<h3 class="sec">2. Pasos del proceso</h3><div id="op_pasos"></div>' +
    '<h3 class="sec">3. Resultado y liberación de calidad</h3><div class="grid">' +
    fld('Cantidad producida (<span id="op_u1">und</span>)', '<input type="number" id="op_cant" min="0" step="any" inputmode="decimal">', 'req') +
    fld('Merma de proceso (<span id="op_u2">und</span>)', '<input type="number" id="op_merma" min="0" step="any" inputmode="decimal" value="0"><small>Producto defectuoso o descartado.</small>') +
    fld('Estado de liberación', '<select id="op_lib">' + (TP.ESTADOS_LIB || ['Liberado', 'Retenido', 'Rechazado']).map(function (e) { return opt(e, e, 'Liberado'); }).join('') + '</select><small>Retenido o Rechazado bloquea el despacho y uso.</small>', 'req') +
    fld('Observaciones de calidad', '<input id="op_obscal" placeholder="Opcional · hallazgos sensoriales, textura, pH…">', 'span2') +
    fld('Observaciones generales', '<textarea id="op_obs" rows="2"></textarea>', 'span-all') + '</div></form>',
    { wide: true, footer: '<button class="btn pri" data-act="guardarOP">Registrar producción</button>' });
  CHG.opReceta();
}
function guardarOP() {
  var r = RCT($('#op_rct').value); if (!r) return err('Seleccione la receta.');
  var consumos = [];
  $$('#fOP tbody.grp').forEach(function (tb) {
    $$('tr.ln', tb).forEach(function (tr) {
      var q = num($('.q', tr).value);
      if (q > 0) {
        if (tb.dataset.rctIng) consumos.push({ insumoId: '', recetaId: tb.dataset.rctIng, recepcionId: '', opOrigenId: $('.lot', tr).value, cantidad: q });
        else consumos.push({ insumoId: tb.dataset.mat, recetaId: '', recepcionId: $('.lot', tr).value, opOrigenId: '', cantidad: q });
      }
    });
  });
  var faltan = r.ingredientes.filter(function (i) {
    if (i.recetaId) return RCT(i.recetaId) && !consumos.some(function (c) { return c.recetaId === i.recetaId; });
    return INS(i.insumoId) && !consumos.some(function (c) { return c.insumoId === i.insumoId; });
  }).map(function (i) { return i.recetaId ? nomRct(i.recetaId) : nomIns(i.insumoId); });
  var lt = $('#op_lote');
  var rec = { fecha: $('#op_fecha').value, recetaId: r.id, tandas: $('#op_tandas').value, lote: lt.dataset.manual ? lt.value : '', fechaVenc: $('#op_venc').value, responsable: $('#op_resp').value, horaInicio: $('#op_hi').value, horaFin: $('#op_hf').value, operarios: $('#op_ops').value, consumos: consumos,
    pasos: $$('#op_pasos .step').map(function (s, i) { var p = r.pasos[i]; return { texto: p.texto, parametro: p.parametro, requisito: p.requisito || '', tipoControl: p.tipoControl || '', pcc: p.pcc, valor: $('.sv', s).value, cumple: $('.sc', s).checked }; }),
    cantidadProducida: $('#op_cant').value, merma: $('#op_merma').value, liberado: $('#op_lib').value, obsCalidad: $('#op_obscal').value, obs: $('#op_obs').value };
  if (guardarRegistro('producciones', rec, null)) { closeModal(); if (faltan.length) toast('Se registró sin: ' + faltan.join(', ') + '.', 'warn'); }
}
function verOP(id) {
  var o = OPR(id), r = RCT(o.recetaId), u = esc(unidadRct(r)), teo = r ? num(r.rendimiento) * num(o.tandas) : 0, disp = dispOP(o);
  var ems = act(S.D.empaques).filter(function (e) { return e.opId === id; }), des = [], usosOP = [];
  act(S.D.despachos).forEach(function (d) { d.items.forEach(function (i) { if (i.opId === id) des.push({ d: d, i: i }); }); });
  act(S.D.producciones).forEach(function (ox) { (ox.consumos || []).forEach(function (c) { if (c.opOrigenId === id) usosOP.push({ o: ox, c: c }); }); });
  var co = verCostos() && TP.COST && TP.COST.op ? TP.COST.op(S.D, id) : null;
  openModal('Orden ' + (o.codigo || '(por asignar)'), '<div class="sumbar"><div><span>Producto</span><b>' + esc(r ? r.nombre : '') + '</b></div><div><span>Lote</span><b class="mono">' + esc(o.lote || 'por asignar') + '</b></div><div><span>Producido</span><b>' + fmtN(o.cantidadProducida) + ' ' + u + '</b></div><div><span>Liberación</span><b>' + estPill(o.liberado || 'Liberado') + '</b></div><div><span>Disponible</span><b>' + fmtN(disp) + ' ' + u + '</b></div></div>' +
    '<div class="kvs"><div><span>Fecha</span>' + fmtD(o.fecha) + '</div><div><span>Vence</span>' + vencPill(o.fechaVenc) + '</div><div><span>Tandas</span>' + fmtN(o.tandas) + ' (teórico ' + fmtN(teo) + ' ' + u + ' · rend. ' + (teo ? fmtN(num(o.cantidadProducida) / teo * 100) + ' %' : '—') + ')</div><div><span>Merma de proceso</span>' + fmtN(o.merma) + ' ' + u + '</div><div><span>Horario / operarios</span>' + (o.horaInicio || o.horaFin ? esc(o.horaInicio || '—') + ' a ' + esc(o.horaFin || '—') : '—') + (num(o.operarios) ? ' · ' + fmtN(o.operarios) + ' operarios' : '') + '</div><div><span>Responsable</span>' + esc(o.responsable || '—') + '</div></div>' +
    (o.obsCalidad ? '<p class="hint"><b>Calidad:</b> ' + esc(o.obsCalidad) + '</p>' : '') +
    (co ? '<div class="sumbar" style="margin-top:10px"><div><span>Costo MP + emp.</span><b>' + cop(co.mp + co.ep) + '</b></div><div><span>MOD + CIF</span><b>' + cop(co.mo + co.cif) + '</b></div><div><span>Costo total lote</span><b>' + cop(co.total) + '</b></div><div><span>Costo unitario</span><b>' + copU(co.unit) + '</b></div></div>' : '') +
    '<h3 class="sec">Ingredientes y lotes</h3>' + tabla([{ h: 'Ingrediente' }, { h: 'Lote interno / origen' }, { h: 'Lote proveedor' }, { h: 'Proveedor / origen' }, { h: 'Cantidad', c: 'num' }], o.consumos.map(function (c) {
      if (c.recetaId) {
        var sub = RCT(c.recetaId), opO = OPR(c.opOrigenId);
        return { c: [esc(sub ? sub.nombre : '(receta)') + ' ' + pill('Semielaborado', 'info'), '<span class="mono">' + esc(opO ? opO.lote : '') + '</span>', '—', 'Producción ' + cod(opO || {}), fmtN(c.cantidad) + ' ' + esc(unidadRct(sub))] };
      }
      var m = INS(c.insumoId), rc = REC(c.recepcionId), p = rc ? PRV(rc.proveedorId) : null;
      return { c: [esc(m ? m.nombre : ''), '<span class="mono">' + esc(rc ? rc.loteInterno : '') + '</span>', '<span class="mono">' + esc(rc ? rc.loteProveedor : '') + '</span>', esc(p ? p.nombre : ''), fmtN(c.cantidad) + ' ' + esc(m ? m.unidad : '')] };
    })) +
    '<h3 class="sec">Registro del proceso</h3>' + (o.pasos.length ? tabla([{ h: '#' }, { h: 'Paso' }, { h: 'Parámetro / requisito' }, { h: 'Valor registrado' }, { h: 'Resultado' }], o.pasos.map(function (p, i) { return { c: [i + 1, esc(p.texto) + ' ' + (p.pcc ? pill('PCC', 'bad') : '') + (p.tipoControl ? ' ' + pill(p.tipoControl, '') : ''), esc([p.parametro, p.requisito].filter(Boolean).join(' · ') || '—'), esc(p.valor || '—'), p.cumple ? pill('Cumple', 'ok') : pill('No cumple', 'bad')] }; })) : '<p class="muted">Sin pasos.</p>') +
    (usosOP.length ? '<h3 class="sec">Usado como materia prima en</h3>' + tabla([{ h: 'Orden' }, { h: 'Fecha' }, { h: 'Producto destino' }, { h: 'Lote destino' }, { h: 'Cantidad usada', c: 'num' }], usosOP.map(function (x) { return { c: [cod(x.o), fmtD(x.o.fecha), esc(nomRct(x.o.recetaId)), '<span class="mono">' + esc(x.o.lote) + '</span>', fmtN(x.c.cantidad) + ' ' + u] }; })) : '') +
    '<h3 class="sec">Empaque</h3>' + (ems.length ? ems.map(function (e) { return '<p>' + cod(e) + ' ' + fmtD(e.fecha) + ' · ' + fmtN(e.unidades) + ' ' + u + ' · ' + e.lineas.map(function (l) { var rc = REC(l.recepcionId); return esc(nomIns(l.insumoId)) + ' × ' + fmtN(l.cantidad) + ' (lote ' + esc(rc ? rc.loteInterno : '') + ')'; }).join('; ') + '</p>'; }).join('') : '<p class="muted">Pendiente por empacar: ' + fmtN(pendEmp(o)) + ' ' + u + '.</p>') +
    '<h3 class="sec">Despachos</h3>' + (des.length ? tabla([{ h: 'Despacho' }, { h: 'Fecha' }, { h: 'Cliente' }, { h: 'Cantidad', c: 'num' }], des.map(function (x) { return { c: [cod(x.d), fmtD(x.d.fecha), esc(nomCli(x.d.clienteId)), fmtN(x.i.cantidad) + ' ' + u] }; })) : '<p class="muted">Sin despachos.</p>') +
    (o.obs ? '<p><b>Observaciones:</b> ' + esc(o.obs) + '</p>' : '') + infoRegistro(o),
    { wide: true, footer: (disp > 0 && !o._pend && !o.anulado ? '<button class="btn" data-act="nuevaBaja" data-tipo="PT" data-id="' + o.id + '">Dar de baja</button>' : '') + (o.lote ? '<button class="btn pri" data-act="rastrear" data-lot="' + esc(o.lote) + '">Rastrear lote</button>' : '') });
}

/* ---------------------------------------------------------------------
   EMPAQUE
   --------------------------------------------------------------------- */
V.empaque = {
  planta: true,
  shell: function () {
    var f = F(), pend = act(S.D.producciones).filter(function (o) { return pendEmp(o) > 0; });
    return head('Operación', 'Empaque', 'Qué lote de empaque se usó en cada lote de producto, cuántas unidades van por empaque y la verificación de sellado, rotulado y peso.', '<button class="btn pri" data-act="nuevoEMQ">Registrar empaque</button>') +
      (pend.length ? '<div class="sumbar"><div><span>Lotes pendientes por empacar</span><b>' + pend.length + '</b></div>' + pend.slice(0, 4).map(function (o) { return '<div><span>' + esc(o.lote || 'por asignar') + '</span><b>' + fmtN(pendEmp(o)) + ' ' + esc(unidadRct(RCT(o.recetaId))) + '</b></div>'; }).join('') + '</div>' : '') +
      '<div class="toolbar"><select data-f="rct" aria-label="Producto">' + listaOptions(S.D.recetas, f.rct, 'Todos los productos') + '</select><select data-f="estado" class="opc" aria-label="Verificación"><option value="">Todas las verificaciones</option>' + opt('Conforme', 'Conforme', f.estado) + opt('No conforme', 'No conforme', f.estado) + '</select><input type="search" class="w-search" data-f="q" value="' + esc(f.q) + '" placeholder="Lote de producto o código" aria-label="Buscar"><label class="dt opc">Desde <input type="date" data-f="desde" value="' + esc(f.desde) + '"></label><label class="dt opc">Hasta <input type="date" data-f="hasta" value="' + esc(f.hasta) + '"></label>' + filtroAnulados(f) + '<button class="btn sm ghost opc" data-act="limpiarFiltros">Limpiar filtros</button><span class="grow"></span>' + TBLBTN + '</div><div id="tbl"></div>';
  },
  table: function () {
    var f = F(), q = f.q.trim().toLowerCase();
    if (!S.D.empaques.length) return empty('Aún no hay registros de empaque.', '<button class="btn pri" data-act="nuevoEMQ">Registrar empaque</button>');
    var rows = S.D.empaques.filter(function (e) { var o = OPR(e.opId); return (f.anul || !e.anulado) && (!f.rct || (o && o.recetaId === f.rct)) && (!f.estado || e.estado === f.estado) && (!f.desde || e.fecha >= f.desde) && (!f.hasta || e.fecha <= f.hasta) && (!q || (e.codigo + ' ' + (o ? o.lote + ' ' + nomRct(o.recetaId) : '')).toLowerCase().indexOf(q) >= 0); }).sort(porFechaDesc('fecha'));
    if (!rows.length) return empty('Ningún registro coincide.');
    return '<p class="count">' + rows.length + ' registros de empaque</p>' + tabla([{ h: 'Registro' }, { h: 'Lote producto' }, { h: 'Producto' }, { h: 'Und. empacadas', c: 'num' }, { h: 'Empaques y lotes usados' }, { h: 'Verificación' }, { c: 'act' }],
      rows.map(function (e) {
        var o = OPR(e.opId);
        return { id: e.id, cls: clsFila(e), c: [cod(e) + '<div class="sub">' + fmtD(e.fecha) + '</div>' + marcas(e), '<span class="mono">' + esc(o ? o.lote : '') + '</span>', esc(o ? nomRct(o.recetaId) : ''), fmtN(e.unidades),
          e.lineas.map(function (l) { var rc = REC(l.recepcionId); return esc(nomIns(l.insumoId)) + ': ' + fmtN(l.cantidad) + (num(l.danados) ? ' + ' + fmtN(l.danados) + ' dañados' : '') + ' <span class="sub mono">' + esc(rc ? rc.loteInterno : '') + '</span><div class="sub">' + fmtN(l.upe) + ' und de producto por empaque</div>'; }).join(''),
          estPill(e.estado), accionAnular('empaques', e)] };
      }), { sel: true });
  }
};
function grupoEmp(e, und) {
  var m = INS(e.insumoId), upe = num(e.upe) || 1, req = und > 0 ? Math.ceil(und / upe) : 0;
  var cab = e.libre ? '<select class="em" data-chg="emqMat" aria-label="Empaque">' + insOptions(e.insumoId, TP.esEmpaque, 'Seleccione empaque…') + '</select>' : '<b>' + esc(m.nombre) + '</b>' + cod(m);
  return '<tbody class="grp" data-mat="' + (m ? m.id : '') + '"><tr class="gh"><td colspan="4"><div class="ghx">' + cab +
    '<label>Und. de producto por empaque <input type="number" class="upe" min="1" step="any" inputmode="decimal" value="' + upe + '" data-inp="emqGrupo"></label>' +
    '<span class="muted">Requeridos: <b class="req">' + req + '</b>' + (m ? ' ' + esc(m.unidad) : '') + '</span>' +
    '<button type="button" class="btn sm" data-act="otroLoteEmp">Agregar otro lote</button><button type="button" class="btn sm ghost danger" data-act="quitarGrupo">Quitar empaque</button></div></td></tr>' +
    (m ? lineasMP(m, req, true) : '') + '</tbody>';
}
function nuevoEMQ() {
  var ops = act(S.D.producciones).filter(function (o) { return pendEmp(o) > 0; }).sort(function (a, b) { return String(a.fecha).localeCompare(String(b.fecha)); });
  if (!ops.length) { toast('No hay lotes de producción pendientes por empacar.', 'warn'); return; }
  openModal('Registrar empaque de producto', '<form id="fEMQ" onsubmit="return false"><div class="grid">' +
    fld('Fecha', '<input type="date" id="em_fecha" value="' + TP.hoy() + '">', 'req') +
    fld('Lote de producto a empacar', '<select id="em_op" data-chg="emqOP">' + ops.map(function (o) { return opt(o.id, (o.lote || 'lote por asignar') + ' · ' + nomRct(o.recetaId) + ' · pendiente ' + fmtN(pendEmp(o)) + ' und'); }).join('') + '</select>', 'span2 req') +
    fld('Unidades de producto a empacar', '<input type="number" id="em_und" min="1" step="any" inputmode="decimal" data-inp="emqTodos">', 'req') +
    fld('Responsable', '<input id="em_resp" value="' + esc(yo().nombre) + '">') + '</div>' +
    '<h3 class="sec">1. Empaques y lotes utilizados</h3><p class="hint">Los empaques requeridos se calculan con las unidades por empaque de la receta. Ajuste la cantidad real usada y registre los dañados.</p>' +
    '<div class="tw"><table class="t tf" id="em_tabla"><thead><tr><th>Lote de empaque</th><th>Cantidad usada</th><th>Dañados</th><th class="act"></th></tr></thead></table></div>' +
    '<button type="button" class="btn sm addrow" data-act="emqAgregar">Agregar otro empaque</button>' +
    '<h3 class="sec">2. Verificación del empaque</h3>' + checksHTML(TP.CK_EMQ, 'ek') +
    '<div class="grid" style="margin-top:14px">' + fld('Peso o contenido promedio verificado', '<input id="em_peso" placeholder="Ej.: 452 g (declarado 450 g)">') + fld('Observaciones', '<textarea id="em_obs" rows="2"></textarea>', 'span2') + '</div></form>',
    { wide: true, footer: '<button class="btn pri" data-act="guardarEMQ">Registrar empaque</button>' });
  CHG.emqOP();
}
function guardarEMQ() {
  var und = num($('#em_und').value), lineas = [];
  $$('#em_tabla tbody.grp').forEach(function (tb) {
    var mid = tb.dataset.mat; if (!mid) return;
    var upe = num($('.upe', tb).value);
    $$('tr.ln', tb).forEach(function (tr) { var q = num($('.q', tr).value), dn = num($('.dn', tr).value); if (q + dn > 0) lineas.push({ insumoId: mid, upe: upe, requeridos: upe > 0 ? Math.ceil(und / upe) : 0, recepcionId: $('.lot', tr).value, cantidad: q, danados: dn }); });
  });
  var rec = { fecha: $('#em_fecha').value, opId: $('#em_op').value, unidades: und, lineas: lineas, checks: readChecks(TP.CK_EMQ, 'ek', $('#fEMQ')), peso: $('#em_peso').value, responsable: $('#em_resp').value, obs: $('#em_obs').value };
  if (guardarRegistro('empaques', rec, null)) closeModal();
}

/* ---------------------------------------------------------------------
   DESPACHO
   --------------------------------------------------------------------- */
V.despacho = {
  planta: true,
  shell: function () {
    var f = F();
    return head('Operación', 'Despacho', 'Salida de producto terminado. Elija el cliente, cargue su pedido y confirme los lotes: el sistema propone los que vencen primero y descuenta el inventario.', '<button class="btn pri" data-act="nuevoDES">Nuevo despacho</button>') +
      '<div class="toolbar"><select data-f="cli" aria-label="Cliente">' + listaOptions(S.D.clientes, f.cli, 'Todos los clientes') + '</select><input type="search" class="w-search" data-f="q" value="' + esc(f.q) + '" placeholder="Código, remisión o lote" aria-label="Buscar"><label class="dt opc">Desde <input type="date" data-f="desde" value="' + esc(f.desde) + '"></label><label class="dt opc">Hasta <input type="date" data-f="hasta" value="' + esc(f.hasta) + '"></label>' + filtroAnulados(f) + '<button class="btn sm ghost opc" data-act="limpiarFiltros">Limpiar filtros</button><span class="grow"></span>' + TBLBTN + '</div><div id="tbl"></div>';
  },
  table: function () {
    var f = F(), q = f.q.trim().toLowerCase();
    if (!S.D.despachos.length) return empty('Aún no hay despachos.', '<button class="btn pri" data-act="nuevoDES">Registrar despacho</button>');
    var rows = S.D.despachos.filter(function (d) { return (f.anul || !d.anulado) && (!f.cli || d.clienteId === f.cli) && (!f.desde || d.fecha >= f.desde) && (!f.hasta || d.fecha <= f.hasta) && (!q || [d.codigo, d.remision, nomCli(d.clienteId)].concat(d.items.map(function (i) { var o = OPR(i.opId); return o ? o.lote + ' ' + nomRct(o.recetaId) : ''; })).join(' ').toLowerCase().indexOf(q) >= 0); }).sort(porFechaDesc('fecha'));
    if (!rows.length) return empty('Ningún despacho coincide.');
    return '<p class="count">' + rows.length + ' despachos</p>' + tabla([{ h: 'Despacho' }, { h: 'Cliente' }, { h: 'Productos y lotes' }, { h: 'Unidades', c: 'num' }, { h: 'Remisión' }, { h: 'Transporte' }, { c: 'act' }],
      rows.map(function (d) {
        var pd = d.pedidoId ? PED(d.pedidoId) : null;
        return { id: d.id, cls: clsFila(d), c: [cod(d) + '<div class="sub">' + fmtD(d.fecha) + '</div>' + marcas(d), '<b>' + esc(nomCli(d.clienteId)) + '</b>' + (pd ? '<div class="sub">Pedido ' + esc(pd.codigo || '') + '</div>' : ''),
          d.items.map(function (i) { var o = OPR(i.opId); return esc(o ? nomRct(o.recetaId) : '') + ' × ' + fmtN(i.cantidad) + '<div class="sub mono">' + esc(o ? o.lote : '') + '</div>'; }).join(''),
          fmtN(d.items.reduce(function (s, i) { return s + num(i.cantidad); }, 0)), esc(d.remision || '—'), esc(d.placa || '—') + '<div class="sub">' + ckSummary(d.checks) + '</div>',
          '<button class="btn sm" data-act="verDES" data-id="' + d.id + '">Ver</button>' + accionAnular('despachos', d)] };
      }), { sel: true });
  }
};
function grupoPT(rid, cant) {
  var rs = act(S.D.recetas).filter(function (r) { return TP.esRecetaPT(r) || r.id === rid; }).sort(alfa), r0 = rid ? RCT(rid) : null;
  return '<tbody class="grp" data-rct="' + (rid || '') + '"><tr class="gh"><td colspan="3"><div class="ghx"><select class="pr" data-chg="desProd" aria-label="Producto"><option value="">Seleccione producto…</option>' + rs.map(function (r) { return opt(r.id, r.nombre + ' · disp. ' + fmtN(stockPT(r.id)) + ' ' + unidadRct(r), rid); }).join('') + '</select>' +
    '<label>Cantidad <input type="number" class="cant" min="0" step="1" inputmode="numeric" value="' + (cant || '') + '" data-inp="desCant"></label>' +
    (puedeReg('costos') ? '<label>Precio u. <input type="number" class="pv" min="0" step="any" value="' + esc(r0 && r0.precioVenta ? r0.precioVenta : '') + '" style="max-width:98px" placeholder="0"></label><label>IVA % <input type="number" class="pi" min="0" max="100" step="any" value="' + esc(r0 && r0.ivaVenta ? r0.ivaVenta : '') + '" style="max-width:68px" placeholder="0"></label>' : '') +
    '<button type="button" class="btn sm" data-act="otroLotePT">Agregar otro lote</button><button type="button" class="btn sm ghost danger" data-act="quitarGrupo">Quitar producto</button></div></td></tr>' +
    lineasPT(rid, cant || 0) + '</tbody>';
}
function stockTabla() { var rs = act(S.D.recetas).filter(TP.esRecetaPT).sort(alfa); return '<table>' + (rs.map(function (r) { return '<tr><td>' + esc(r.nombre) + '</td><td class="num"><b>' + fmtN(stockPT(r.id)) + '</b> ' + esc(unidadRct(r)) + '</td></tr>'; }).join('') || '<tr><td class="muted">Sin productos.</td></tr>') + '</table>'; }
function nuevoDES(pre) {
  pre = pre || {};
  if (!act(S.D.clientes).length) { toast('Primero registre un cliente.', 'warn'); return; }
  if (!act(S.D.producciones).some(function (o) { var r = RCT(o.recetaId); return (!r || TP.esRecetaPT(r)) && dispOP(o) > 0; })) { toast('No hay producto terminado disponible para despachar.', 'warn'); return; }
  var pd = pre.pedidoId ? PED(pre.pedidoId) : null;
  openModal(pd ? 'Despachar pedido ' + (pd.codigo || '') : 'Nuevo despacho', '<form id="fDES" onsubmit="return false" data-pedido="' + esc(pre.pedidoId || '') + '"><div class="grid">' +
    fld('Fecha', '<input type="date" id="ds_fecha" value="' + TP.hoy() + '">', 'req') +
    fld('Cliente', '<select id="ds_cli" data-chg="desCli"' + (pd ? ' disabled' : '') + '>' + listaOptions(S.D.clientes, pre.clienteId || '', 'Seleccione cliente…', function (c) { return c.nombre + (c.codigo ? ' · ' + c.codigo : ''); }) + '</select>', 'span2 req') +
    fld('Remisión', '<input id="ds_rem">') +
    (puedeReg('costos') ? fld('Tipo de salida', '<select id="ds_tsal">' + (TP.COST ? TP.COST.TIPOS_SALIDA : ['Venta']).map(function (t) { return opt(t, t, 'Venta'); }).join('') + '</select>') + fld('Factura de venta', '<input id="ds_fac" placeholder="Ej.: FV-1024">') : '') + '</div><div id="ds_hab"></div>' +
    '<div class="split2" style="margin-top:6px"><div style="min-width:0"><h3 class="sec">1. Productos despachados</h3><div class="tw"><table class="t tf" id="ds_tabla"><thead><tr><th>Lote</th><th>Cantidad (und)</th><th class="act"></th></tr></thead></table></div><button type="button" class="btn sm addrow" data-act="desAgregar">Agregar producto</button></div>' +
    '<aside class="stockbox"><h4>Disponible hoy</h4>' + stockTabla() + '</aside></div>' +
    '<h3 class="sec">2. Transporte y condiciones</h3><div class="grid">' + fld('Placa del vehículo', '<input id="ds_placa" class="mono" autocomplete="off">') + fld('Conductor', '<input id="ds_cond">') + fld('Temperatura del producto o vehículo (°C)', '<input id="ds_temp" type="number" step="0.1" inputmode="decimal">') + fld('Responsable del despacho', '<input id="ds_resp" value="' + esc(yo().nombre) + '">') + '</div>' +
    '<div style="margin-top:14px">' + checksHTML(TP.CK_DES, 'dk') + '</div><div class="grid" style="margin-top:14px">' + fld('Observaciones', '<textarea id="ds_obs" rows="2"></textarea>', 'span-all') + '</div></form>',
    { wide: true, footer: '<button class="btn pri" data-act="guardarDES">Registrar despacho</button>' });
  if (pd) { (pd.items || []).forEach(function (i) { if (RCT(i.recetaId)) $('#ds_tabla').insertAdjacentHTML('beforeend', grupoPT(i.recetaId, i.cantidad)); }); CHG.desCli($('#ds_cli'), true); }
  else if (pre.clienteId) CHG.desCli($('#ds_cli'));
}
function cargarHabitual() {
  var c = CLI($('#ds_cli').value); if (!c) return;
  $$('#ds_tabla tbody.grp').forEach(function (t) { t.remove(); });
  (c.habituales || []).forEach(function (h) { if (RCT(h.recetaId)) $('#ds_tabla').insertAdjacentHTML('beforeend', grupoPT(h.recetaId, h.cantidad)); });
  if (!$('#ds_tabla tbody.grp')) $('#ds_tabla').insertAdjacentHTML('beforeend', grupoPT('', 0));
  toast('Pedido habitual cargado. Revise lotes y cantidades.');
}
function guardarDES() {
  var items = [];
  $$('#ds_tabla tbody.grp').forEach(function (tb) {
    var pv = $('.pv', tb) ? $('.pv', tb).value : '', pi = $('.pi', tb) ? $('.pi', tb).value : '';
    $$('tr.ln', tb).forEach(function (tr) {
      var q = num($('.q', tr).value);
      if (q > 0) {
        var it = { opId: $('.lot', tr).value, cantidad: q };
        if ($('#ds_tsal')) { it.precio = pv; it.iva = pi; }
        items.push(it);
      }
    });
  });
  var rec = { fecha: $('#ds_fecha').value, clienteId: $('#ds_cli').value, pedidoId: $('#fDES').dataset.pedido || '', remision: $('#ds_rem').value, items: items, placa: $('#ds_placa').value, conductor: $('#ds_cond').value, temperatura: $('#ds_temp').value, responsable: $('#ds_resp').value, checks: readChecks(TP.CK_DES, 'dk', $('#fDES')), obs: $('#ds_obs').value };
  if ($('#ds_tsal')) { rec.tipoSalida = $('#ds_tsal').value; rec.facturaVenta = $('#ds_fac').value; }
  if (guardarRegistro('despachos', rec, null)) closeModal();
}
function verDES(id) {
  var d = TP.porId(S.D.despachos, id), c = CLI(d.clienteId), pd = d.pedidoId ? PED(d.pedidoId) : null;
  var vtTotal = verCostos() && TP.COST ? TP.COST.salidas(S.D).filter(function (s) { return s.d.id === id; }).reduce(function (sum, s) { return sum + s.total; }, 0) : 0;
  openModal('Despacho ' + (d.codigo || '(por asignar)'), '<div class="sumbar"><div><span>Cliente</span><b>' + esc(c ? c.nombre : '') + '</b></div><div><span>Fecha</span><b>' + fmtD(d.fecha) + '</b></div><div><span>Remisión' + (d.facturaVenta ? ' / factura' : '') + '</span><b>' + esc([d.remision, d.facturaVenta].filter(Boolean).join(' · ') || '—') + '</b></div><div><span>Unidades</span><b>' + fmtN(d.items.reduce(function (s, i) { return s + num(i.cantidad); }, 0)) + '</b></div>' + (vtTotal ? '<div><span>Total venta</span><b>' + cop(vtTotal) + '</b></div>' : (pd ? '<div><span>Pedido</span><b>' + esc(pd.codigo || '') + '</b></div>' : '')) + '</div>' +
    tabla([{ h: 'Producto' }, { h: 'Lote' }, { h: 'Producción' }, { h: 'Vence' }, { h: 'Unidades', c: 'num' }], d.items.map(function (i) { var o = OPR(i.opId); return { c: [esc(o ? nomRct(o.recetaId) : ''), '<span class="mono">' + esc(o ? o.lote : '') + '</span>', fmtD(o ? o.fecha : ''), fmtD(o ? o.fechaVenc : ''), fmtN(i.cantidad)] }; })) +
    '<h3 class="sec">Transporte</h3><div class="kvs"><div><span>Placa</span>' + esc(d.placa || '—') + '</div><div><span>Conductor</span>' + esc(d.conductor || '—') + '</div><div><span>Temperatura</span>' + (d.temperatura !== '' && d.temperatura != null ? esc(d.temperatura) + ' °C' : '—') + '</div><div><span>Responsable</span>' + esc(d.responsable || '—') + '</div></div>' +
    '<div style="margin-top:12px">' + ckTabla(d.checks) + '</div>' + (d.obs ? '<p><b>Observaciones:</b> ' + esc(d.obs) + '</p>' : '') + infoRegistro(d), { wide: true });
}

/* ---------------------------------------------------------------------
   PEDIDOS (libreta de recordatorios; el inventario solo baja al despachar)
   --------------------------------------------------------------------- */
function entregaPill(p) {
  if (p.estado !== 'Pendiente' || p.anulado) return '<span class="nowrap">' + fmtD(p.fechaEntrega) + '</span>';
  var d = TP.difDias(TP.hoy(), p.fechaEntrega);
  if (d < 0) return pill('Atrasado ' + (-d) + ' d', 'bad');
  if (d === 0) return pill('Para hoy', 'warn');
  if (d === 1) return pill('Mañana', 'info');
  return '<span class="nowrap">' + fmtD(p.fechaEntrega) + ' · en ' + d + ' d</span>';
}
function existenciasPedido(p) {
  var falta = (p.items || []).map(function (i) { var s = stockPT(i.recetaId); return s < num(i.cantidad) ? 'Faltan ' + fmtN(num(i.cantidad) - s) + ' de ' + nomRct(i.recetaId) : ''; }).filter(Boolean);
  return falta.length ? falta.map(function (x) { return pill(x, 'bad'); }).join(' ') : pill('Hay existencias', 'ok');
}
function pedidosPendientes() { return act(S.D ? S.D.pedidos : []).filter(function (p) { return p.estado === 'Pendiente'; }); }
function pedidosUrgentes() { var h = TP.hoy(); return pedidosPendientes().filter(function (p) { return p.fechaEntrega <= h; }); }
V.pedidos = {
  planta: true,
  shell: function () {
    var f = F(), pend = pedidosPendientes(), h = TP.hoy();
    var hoy = pend.filter(function (p) { return p.fechaEntrega === h; }).length, atr = pend.filter(function (p) { return p.fechaEntrega < h; }).length, prox = pend.filter(function (p) { var d = TP.difDias(h, p.fechaEntrega); return d > 0 && d <= 7; }).length;
    return head('Operación', 'Pedidos', 'Libreta para anotar lo que piden los clientes y no olvidar la fecha de entrega. El inventario no cambia hasta que el pedido se despacha.', '<button class="btn pri" data-act="nuevo" data-coll="pedidos">Anotar pedido</button>') +
      '<div class="kpis"><div class="kpi"><span>Para hoy</span><b class="' + (hoy ? 'warn' : '') + '">' + hoy + '</b><small>entregas de ' + fmtD(h) + '</small></div><div class="kpi"><span>Atrasados</span><b class="' + (atr ? 'bad' : '') + '">' + atr + '</b><small>con fecha vencida sin despachar</small></div><div class="kpi"><span>Próximos 7 días</span><b>' + prox + '</b><small>por preparar</small></div><div class="kpi"><span>Pendientes</span><b>' + pend.length + '</b><small>en total</small></div></div>' +
      '<div class="tabs" role="tablist">' + [['Pendiente', 'Pendientes'], ['Despachado', 'Despachados'], ['Cancelado', 'Cancelados'], ['', 'Todos']].map(function (t) { return '<button role="tab" aria-selected="' + (f.estado === t[0]) + '" data-act="pedTab" data-t="' + t[0] + '">' + t[1] + '</button>'; }).join('') + '</div>' +
      '<div class="toolbar"><select data-f="cli" aria-label="Cliente">' + listaOptions(S.D.clientes, f.cli, 'Todos los clientes') + '</select><input type="search" class="w-search" data-f="q" value="' + esc(f.q) + '" placeholder="Código, cliente o nota" aria-label="Buscar"><label class="dt opc">Entrega desde <input type="date" data-f="desde" value="' + esc(f.desde) + '"></label><label class="dt opc">Hasta <input type="date" data-f="hasta" value="' + esc(f.hasta) + '"></label>' + filtroAnulados(f) + '<button class="btn sm ghost opc" data-act="limpiarFiltros">Limpiar filtros</button><span class="grow"></span>' + TBLBTN + '</div><div id="tbl"></div>';
  },
  table: function () {
    var f = F(), q = f.q.trim().toLowerCase();
    if (!S.D.pedidos.length) return empty('No hay pedidos anotados. Cuando un cliente le pida algo, anótelo aquí con la fecha de entrega.', '<button class="btn pri" data-act="nuevo" data-coll="pedidos">Anotar el primer pedido</button>');
    var rows = S.D.pedidos.filter(function (p) { return (f.anul || !p.anulado) && (!f.estado || p.estado === f.estado) && (!f.cli || p.clienteId === f.cli) && (!f.desde || p.fechaEntrega >= f.desde) && (!f.hasta || p.fechaEntrega <= f.hasta) && (!q || [p.codigo, p.nota, nomCli(p.clienteId)].join(' ').toLowerCase().indexOf(q) >= 0); })
      .sort(function (a, b) { return f.estado === 'Pendiente' ? String(a.fechaEntrega).localeCompare(String(b.fechaEntrega)) : String(b.fechaEntrega).localeCompare(String(a.fechaEntrega)); });
    if (!rows.length) return empty(f.estado === 'Pendiente' ? 'No hay pedidos pendientes. Todo está despachado.' : 'Ningún pedido coincide.');
    return '<p class="count">' + rows.length + ' pedidos</p>' + tabla([{ h: 'Pedido' }, { h: 'Cliente' }, { h: 'Productos' }, { h: 'Entrega' }, { h: 'Existencias' }, { h: 'Estado' }, { c: 'act' }],
      rows.map(function (p) {
        var b = '';
        if (!p.anulado && !p._pend && p.estado === 'Pendiente') b += '<button class="btn sm pri" data-act="despacharPed" data-id="' + p.id + '">Despachar</button><button class="btn sm ghost" data-act="cancelarPed" data-id="' + p.id + '">Cancelar</button>';
        if (!p.anulado && !p._pend && p.estado === 'Cancelado') b += '<button class="btn sm ghost" data-act="reabrirPed" data-id="' + p.id + '">Reabrir</button>';
        if (p.estado === 'Pendiente') b += accionEditar('pedidos', p);
        if (p.estado !== 'Despachado') b += accionAnular('pedidos', p);
        var de = p.despachoId ? TP.porId(S.D.despachos, p.despachoId) : null;
        return { id: p.id, cls: clsFila(p), c: [cod(p) + '<div class="sub">Pedido el ' + fmtD(p.fechaPedido) + '</div>' + marcas(p), '<b>' + esc(nomCli(p.clienteId)) + '</b>' + (p.nota ? '<div class="sub">' + esc(p.nota) + '</div>' : ''),
          (p.items || []).map(function (i) { return esc(nomRct(i.recetaId)) + ' × ' + fmtN(i.cantidad); }).join('<br>'), entregaPill(p), p.estado === 'Pendiente' && !p.anulado ? existenciasPedido(p) : '<span class="muted">—</span>',
          estPill(p.estado) + (de ? '<div class="sub">' + esc(de.codigo || '') + '</div>' : '') + (p.motivoEstado ? '<div class="sub">' + esc(p.motivoEstado) + '</div>' : ''), b] };
      }), { sel: true });
  }
};
function pedRow(i) { i = i || {}; return '<div class="dr ped"><select class="pp_r" data-chg="pedProd" aria-label="Producto">' + rctPtOptions(i.recetaId, 'Seleccione producto…') + '</select><input type="number" class="pp_q" min="1" step="1" inputmode="numeric" value="' + esc(i.cantidad == null ? '' : i.cantidad) + '" placeholder="Cantidad (und)" aria-label="Cantidad"><span class="u">' + (i.recetaId ? 'Disponible: ' + fmtN(stockPT(i.recetaId)) + ' ' + esc(unidadRct(RCT(i.recetaId))) : '') + '</span><button type="button" class="btn sm ghost danger" data-act="quitarFila">Quitar</button></div>'; }
FORMS.pedidos = function (id) {
  if (!act(S.D.clientes).length) { toast('Primero registre el cliente en «Clientes».', 'warn'); return; }
  if (!act(S.D.recetas).length) { toast('Primero registre los productos en «Recetas y productos».', 'warn'); return; }
  var prev = id ? PED(id) : null;
  var p = prev || { clienteId: '', fechaPedido: TP.hoy(), fechaEntrega: TP.hoy(), items: [{}], nota: '', recibio: yo().nombre };
  openModal(prev ? 'Corregir pedido ' + (prev.codigo || '') : 'Anotar pedido', '<form id="fPed" onsubmit="return false"><div class="grid">' +
    fld('Cliente', '<select id="pd_cli" data-chg="pedCli">' + listaOptions(S.D.clientes, p.clienteId, 'Seleccione cliente…') + '</select>', 'span2 req') +
    fld('Fecha en que pidió', '<input type="date" id="pd_fp" value="' + esc(p.fechaPedido) + '">', 'req') +
    fld('Fecha de entrega', '<input type="date" id="pd_fe" value="' + esc(p.fechaEntrega) + '"><small>Si lo pidió para hoy, deje la fecha de hoy.</small>', 'req') + '</div>' +
    '<div id="pd_hab"></div><h3 class="sec">Productos</h3><div class="rows" id="pd_items">' + (p.items.length ? p.items : [{}]).map(pedRow).join('') + '</div><button type="button" class="btn sm addrow" data-act="agregarFila" data-k="ped">Agregar producto</button>' +
    '<div class="grid" style="margin-top:16px">' + fld('Nota', '<textarea id="pd_nota" rows="2" placeholder="Ej.: llamó por teléfono, entregar antes de las 10 a. m.">' + esc(p.nota) + '</textarea>', 'span2') + fld('Tomó el pedido', '<input id="pd_rec" value="' + esc(p.recibio) + '">') + '</div>' + motivoHTML(prev) + '</form>',
    { footer: '<button class="btn pri" data-act="guardarPed" data-id="' + (id || '') + '">Guardar pedido</button>' });
  if (p.clienteId) CHG.pedCli($('#pd_cli'), true);
};
function guardarPed(b) {
  var prev = b.dataset.id ? PED(b.dataset.id) : null;
  var items = $$('#pd_items .dr').map(function (d) { return { recetaId: $('.pp_r', d).value, cantidad: $('.pp_q', d).value }; }).filter(function (i) { return i.recetaId; });
  var sin = items.filter(function (i) { return !(num(i.cantidad) > 0); })[0]; if (sin) return err('Escriba la cantidad de ' + nomRct(sin.recetaId) + '.');
  var rec = { clienteId: $('#pd_cli').value, fechaPedido: $('#pd_fp').value, fechaEntrega: $('#pd_fe').value, items: items, nota: $('#pd_nota').value, recibio: $('#pd_rec').value };
  if (guardarRegistro('pedidos', rec, prev)) closeModal();
}
