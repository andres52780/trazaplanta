/* =====================================================================
   TrazaPlanta · UTILIDADES DE INTERFAZ
   Formatos, tablas, ventanas, avisos, verificaciones y atajos de datos.
   ===================================================================== */
'use strict';

var $ = function (s, r) { return (r || document).querySelector(s); };
var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
var ACT_EXT = {}, CHG_EXT = {}, INP_EXT = {};
function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
var NF = new Intl.NumberFormat('es-CO', { maximumFractionDigits: 3 });
var NFP = new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 0 });
var NFP2 = new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 2 });
function fmtN(x) { return NF.format(TP.n3(x)); }
function cop(x) { return NFP.format(Math.round(num(x))); }
function copU(x) { var n = num(x); return Math.abs(n) > 0 && Math.abs(n) < 100 ? NFP2.format(Math.round(n * 100) / 100) : NFP.format(Math.round(n)); }
function pct(x) { return TP.n2(x * 100).toFixed(1).replace('.', ',') + ' %'; }
function fmtD(s) { if (!s) return '—'; var p = String(s).slice(0, 10).split('-'); return p.length === 3 ? p[2] + '/' + p[1] + '/' + p[0] : String(s); }
function fmtDH(s) { if (!s) return '—'; var t = String(s); if (t.indexOf('T') > 0) { var d = new Date(t); if (!isNaN(d)) t = TP.marcaLocal(d.getTime()); } return fmtD(t.slice(0, 10)) + (t.length > 10 ? ' ' + t.slice(11, 16) : ''); }
function opt(v, l, sel) { return '<option value="' + esc(v) + '"' + (String(sel == null ? '' : sel) === String(v) ? ' selected' : '') + '>' + esc(l) + '</option>'; }
function pill(t, k) { return '<span class="pill ' + (k || '') + '">' + esc(t) + '</span>'; }
function fld(label, ctrl, cls) { return '<label class="fld ' + (cls || '') + '"><span>' + label + '</span>' + ctrl + '</label>'; }
function head(eb, title, desc, actions) { return '<header class="vh"><div><div class="eyebrow">' + eb + '</div><h1>' + title + '</h1>' + (desc ? '<p>' + desc + '</p>' : '') + '</div>' + (actions ? '<div class="vh-a">' + actions + '</div>' : '') + '</header>'; }
function empty(msg, btn) { return '<div class="empty"><p>' + msg + '</p>' + (btn || '') + '</div>'; }
function num(v) { return TP.num(v); }

// ---------- Selección de filas para reportes
function selKey() {
  var ft = F(S.view);
  if (S.view === 'inventario') return 'inventario:' + (ft.tab || 'resumen');
  return ft && ft.tab ? S.view + ':' + ft.tab : S.view;
}
function selMap() { var k = selKey(); if (!S.sel[k]) S.sel[k] = {}; return S.sel[k]; }
function selIdsVisibles() {
  var t = $('#tbl table'); if (!t) return [];
  return $$('tbody tr input.sel-row', t).map(function (c) { return c.value; });
}
function actualizarSelUI() {
  var t = $('#tbl table'); if (!t) return;
  var map = selMap(), vis = $$('tbody tr input.sel-row', t), chks = vis.filter(function (c) { return c.checked; });
  vis.forEach(function (c) {
    if (c.checked) map[c.value] = true; else delete map[c.value];
    var tr = c.closest('tr'); if (tr) tr.classList.toggle('sel-on', c.checked);
  });
  var all = $('.sel-all', t);
  if (all) {
    all.checked = vis.length > 0 && chks.length === vis.length;
    all.indeterminate = chks.length > 0 && chks.length < vis.length;
  }
  var totSel = Object.keys(map).filter(function (k) { return map[k]; }).length;
  var bar = $('#selBar');
  if (bar) {
    bar.hidden = !totSel;
    var nEl = $('.sel-n', bar);
    if (nEl) nEl.textContent = chks.length + (totSel !== chks.length ? ' visibles (' + totSel + ' en total)' : '') + (chks.length === 1 ? ' fila seleccionada para Excel' : ' filas seleccionadas para Excel');
  }
}

// Tabla de lista que se convierte en tarjetas en el celular.
// cols: [{h:'Título', c:'num|act'}]; filas: [{id:'...', c:[celdas html], cls:''}]; opts: { sel: true }
function tabla(cols, filas, opts) {
  opts = opts || {};
  var sel = !!opts.sel, map = sel ? selMap() : null;
  var visIds = sel ? filas.map(function (f, idx) { return f.id != null ? String(f.id) : 'r' + idx; }) : [];
  var chkCount = sel ? visIds.filter(function (id) { return !!map[id]; }).length : 0;
  var allChk = sel && visIds.length > 0 && chkCount === visIds.length;
  var bar = sel ? '<div id="selBar" class="selbar"' + (chkCount ? '' : ' hidden') + '><span class="sel-n">' + chkCount + (chkCount === 1 ? ' fila seleccionada para Excel' : ' filas seleccionadas para Excel') + '</span><span class="grow"></span><button type="button" class="btn sm" data-act="xlsxTabla">Descargar seleccionados (.xlsx)</button><button type="button" class="btn sm ghost" data-act="limpiarSel">Quitar selección</button></div>' : '';
  var thSel = sel ? '<th class="sel-c"><input type="checkbox" class="sel-all"' + (allChk ? ' checked' : '') + ' title="Seleccionar o quitar todos los visibles" aria-label="Seleccionar todos"></th>' : '';
  return bar + '<div class="tw"><table class="t rsp"><thead><tr>' + thSel + cols.map(function (c) { return '<th class="' + (c.c || '') + '">' + (c.h || '<span class="sr">Acciones</span>') + '</th>'; }).join('') + '</tr></thead><tbody>' +
    filas.map(function (f, idx) {
      var rid = sel ? (f.id != null ? String(f.id) : 'r' + idx) : '';
      var isChk = sel && !!map[rid];
      var tdSel = sel ? '<td class="sel-c" data-l="Seleccionar"><input type="checkbox" class="sel-row" value="' + esc(rid) + '"' + (isChk ? ' checked' : '') + ' aria-label="Seleccionar fila"></td>' : '';
      return '<tr class="' + (f.cls || '') + (isChk ? ' sel-on' : '') + '">' + tdSel + f.c.map(function (v, i) { var c = cols[i] || {}; return '<td class="' + (c.c || '') + '" data-l="' + esc(c.h || '') + '">' + (v == null ? '' : v) + '</td>'; }).join('') + '</tr>';
    }).join('') +
    '</tbody></table></div>';
}

// ---------- Atajos de datos de la planta abierta
function INS(id) { return TP.porId(S.D.insumos, id); }
function PRV(id) { return TP.porId(S.D.proveedores, id); }
function CLI(id) { return TP.porId(S.D.clientes, id); }
function RCT(id) { return TP.porId(S.D.recetas, id); }
function REC(id) { return TP.porId(S.D.recepciones, id); }
function OPR(id) { return TP.porId(S.D.producciones, id); }
function PED(id) { return TP.porId(S.D.pedidos, id); }
function act(a) { return TP.act(a); }
function usoLote(id) { return TP.usoLote(S.D, id); }
function bajasLote(id) { return TP.bajasLote(S.D, id); }
function dispLote(r) { return TP.dispLote(S.D, r); }
function stockIns(id) { return TP.stockInsumo(S.D, id); }
function lotesDisp(id) { return TP.lotesDisp(S.D, id); }
function despOP(id) { return TP.despOP(S.D, id); }
function bajasOP(id) { return TP.bajasOP(S.D, id); }
function empOP(id) { return TP.empOP(S.D, id); }
function usoOP(id) { return TP.usoOP(S.D, id); }
function dispOP(o) { return TP.dispOP(S.D, o); }
function pendEmp(o) { return TP.pendEmp(S.D, o); }
function lotesPT(rid) { return TP.lotesPT(S.D, rid); }
function stockPT(rid) { return TP.stockPT(S.D, rid); }
function unidadRct(r) { return TP.unidadReceta(r); }
function alfa(a, b) { return String(a.nombre).localeCompare(String(b.nombre), 'es', { sensitivity: 'base' }); }
function porFechaDesc(campo) { return function (a, b) { return String(b[campo] || '').localeCompare(String(a[campo] || '')) || String(b.creado || '').localeCompare(String(a.creado || '')); }; }
function nomIns(id) { var m = INS(id); return m ? m.nombre : '(insumo eliminado)'; }
function nomRct(id) { var r = RCT(id); return r ? r.nombre : '(producto eliminado)'; }
function nomCli(id) { var c = CLI(id); return c ? c.nombre : '(cliente eliminado)'; }

// ---------- Permisos
function yo() { return S.ses ? S.ses.usuario : null; }
function esSuper() { return !!S.ses && S.ses.usuario.rol === 'super'; }
function puedeEditar() { return TP.puede(yo(), 'editar'); }
function niv(mod) { return TP.nivel(yo(), mod); }
function puedeVer(mod) { return niv(mod) !== 'n'; }
function puedeReg(mod) { return niv(mod) === 'e'; }
function verCostos() { return puedeVer('costos'); }
function nombrePlanta(id) { var p = (S.ses && S.ses.plantas || []).filter(function (x) { return x.id === (id || S.plantaId); })[0]; return p ? p.nombre : ''; }

// ---------- Marcas de estado de un registro
function cod(r) { return r && r.codigo ? '<span class="code">' + esc(r.codigo) + '</span>' : '<span class="code prov" title="El código se asigna cuando el registro llega al servidor">por asignar</span>'; }
function marcas(r, catalogo) {
  var p = [];
  if (r._err) p.push(pill('No se pudo guardar', 'bad'));
  else if (r._pend) p.push(pill('Enviando…', 'info'));
  if (r.anulado) p.push(pill(catalogo ? 'Inactivo' : 'Anulado', 'bad'));
  else if (r.mod) p.push(pill('Corregido', ''));
  return p.length ? '<div class="pills">' + p.join('') + '</div>' : '';
}
function clsFila(r) { return r.anulado ? 'anul' : ''; }
function vencPill(f) {
  if (!f) return '<span class="muted">—</span>';
  var d = TP.difDias(TP.hoy(), f);
  if (d < 0) return pill('Vencido ' + fmtD(f), 'bad');
  if (d <= 15) return pill(fmtD(f) + ' · ' + d + ' d', 'warn');
  return '<span class="nowrap">' + fmtD(f) + '</span>';
}
function estPill(e) { return pill(e || '—', e === 'Aprobado' || e === 'Conforme' || e === 'Despachado' || e === 'Liberado' ? 'ok' : e === 'Condicionado' || e === 'Pendiente' || e === 'Retenido' || e === 'En proceso' ? 'warn' : e === 'Rechazado' || e === 'No conforme' || e === 'Cancelado' ? 'bad' : ''); }
function lotTxt(r, campo) { var v = r[campo]; if (!v) return '<span class="muted">por asignar</span>'; return '<span class="mono">' + esc(v) + '</span>' + (r._prov ? ' <span class="sub">(provisional)</span>' : ''); }

// ---------- Opciones de listas desplegables
function insOptions(sel, filtro, ph) {
  filtro = filtro || function () { return true; };
  return '<option value="">' + esc(ph || 'Seleccione un insumo…') + '</option>' + TP.TIPOS.map(function (t) {
    var ms = S.D.insumos.filter(function (m) { return m.tipo === t.k && (!m.anulado || m.id === sel) && filtro(m); }).sort(alfa);
    return ms.length ? '<optgroup label="' + esc(t.k) + '">' + ms.map(function (m) { return opt(m.id, m.nombre + (m.codigo ? ' · ' + m.codigo : ''), sel); }).join('') + '</optgroup>' : '';
  }).join('');
}
function ingOptions(selVal, rctActualId) {
  var selIns = selVal && selVal.indexOf('I:') === 0 ? selVal.slice(2) : '';
  var selRct = selVal && selVal.indexOf('R:') === 0 ? selVal.slice(2) : '';
  var mp = TP.TIPOS.map(function (t) {
    var ms = S.D.insumos.filter(function (m) { return m.tipo === t.k && !TP.esEmpaque(m) && (!m.anulado || m.id === selIns); }).sort(alfa);
    return ms.length ? '<optgroup label="' + esc(t.k) + '">' + ms.map(function (m) { return opt('I:' + m.id, m.nombre + (m.codigo ? ' · ' + m.codigo : '') + ' (' + m.unidad + ')', selVal); }).join('') + '</optgroup>' : '';
  }).join('');
  var rs = S.D.recetas.filter(function (r) { return r.id !== rctActualId && (TP.esRecetaMP(r) || r.id === selRct) && (!r.anulado || r.id === selRct); }).sort(alfa);
  var rOpt = rs.length ? '<optgroup label="Recetas semielaboradas (materia prima)">' + rs.map(function (r) { return opt('R:' + r.id, r.nombre + (r.codigo ? ' · ' + r.codigo : '') + ' (' + unidadRct(r) + ')', selVal); }).join('') + '</optgroup>' : '';
  return '<option value="">Seleccione ingrediente o semielaborado…</option>' + rOpt + mp;
}
function rctPtOptions(sel, ph) {
  return '<option value="">' + esc(ph || 'Seleccione producto…') + '</option>' + S.D.recetas.filter(function (r) { return (!r.anulado && TP.esRecetaPT(r)) || r.id === sel; }).slice().sort(alfa).map(function (r) { return opt(r.id, r.nombre + (r.codigo ? ' · ' + r.codigo : ''), sel); }).join('');
}
function listaOptions(lista, sel, ph, etiqueta) {
  return '<option value="">' + esc(ph) + '</option>' + lista.filter(function (x) { return !x.anulado || x.id === sel; }).slice().sort(alfa).map(function (x) { return opt(x.id, etiqueta ? etiqueta(x) : x.nombre, sel); }).join('');
}
function lotOptions(iid, sel) {
  var m = INS(iid), lots = lotesDisp(iid);
  if (sel && !lots.some(function (r) { return r.id === sel; })) { var r0 = REC(sel); if (r0) lots.unshift(r0); }
  if (!lots.length) return '<option value="">Sin existencias · registre un ingreso</option>';
  return '<option value="">Seleccione el lote…</option>' + lots.map(function (r, i) {
    return '<option value="' + r.id + '"' + (sel === r.id ? ' selected' : '') + '>' + esc(r.loteInterno || 'lote por asignar') + ' · disp. ' + fmtN(dispLote(r)) + ' ' + esc(m ? m.unidad : '') + (r.fechaVenc ? ' · vence ' + fmtD(r.fechaVenc) : '') + (r.estado === 'Condicionado' ? ' · CONDICIONADO' : '') + (i === 0 ? ' (FEFO)' : '') + '</option>';
  }).join('');
}
function ptLotOptions(rid, sel) {
  var rc = RCT(rid), u = unidadRct(rc), lots = lotesPT(rid);
  if (sel && !lots.some(function (o) { return o.id === sel; })) { var o0 = OPR(sel); if (o0) lots.unshift(o0); }
  if (!lots.length) return '<option value="">Sin producto disponible</option>';
  return '<option value="">Seleccione el lote…</option>' + lots.map(function (o, i) {
    return '<option value="' + o.id + '"' + (sel === o.id ? ' selected' : '') + '>' + esc(o.lote || 'lote por asignar') + ' · disp. ' + fmtN(dispOP(o)) + ' ' + esc(u) + (o.fechaVenc ? ' · vence ' + fmtD(o.fechaVenc) : '') + (i === 0 ? ' (FEFO)' : '') + '</option>';
  }).join('');
}

// ---------- Verificaciones Cumple / No cumple / N.A.
function checksHTML(list, prefix, values) {
  return '<div class="cks">' + list.map(function (t, i) {
    var f = (values || []).filter(function (x) { return x.t === t; })[0], v = f ? f.v : 'C';
    return '<div class="ck"><span>' + esc(t) + '</span><div class="seg" role="radiogroup" aria-label="' + esc(t) + '">' +
      [['C', 'Cumple'], ['NC', 'No cumple'], ['NA', 'N.A.']].map(function (x) { return '<label><input type="radio" name="' + prefix + i + '" value="' + x[0] + '"' + (v === x[0] ? ' checked' : '') + ' data-chg="ckCambio"><span>' + x[1] + '</span></label>'; }).join('') +
      '</div></div>';
  }).join('') + '</div><div class="warnbox" data-ckwarn hidden>Hay criterios marcados como «No cumple». Escriba en observaciones la acción tomada.</div>';
}
function readChecks(list, prefix, root) { return list.map(function (t, i) { var x = root.querySelector('input[name="' + prefix + i + '"]:checked'); return { t: t, v: x ? x.value : 'NA' }; }); }
function ckSummary(cks) { var nc = (cks || []).filter(function (c) { return c.v === 'NC'; }).length; return nc ? pill(nc + ' no conforme' + (nc > 1 ? 's' : ''), 'bad') : pill('Conforme', 'ok'); }
function ckTabla(cks) { return '<div class="tw"><table class="t"><tbody>' + (cks || []).map(function (c) { return '<tr><td>' + esc(c.t) + '</td><td class="act">' + (c.v === 'C' ? pill('Cumple', 'ok') : c.v === 'NC' ? pill('No cumple', 'bad') : pill('N.A.')) + '</td></tr>'; }).join('') + '</tbody></table></div>'; }

// ---------- Avisos
function toast(msg, kind, ms) {
  var t = document.createElement('div'); t.className = 'tst ' + (kind || ''); t.textContent = msg;
  $('#toast').appendChild(t); setTimeout(function () { t.remove(); }, ms || (kind === 'bad' || kind === 'warn' ? 6500 : 3600));
}

// ---------- Ventanas
function modalAbierto() { return !!$('#modal').innerHTML; }
function openModal(title, body, o) {
  o = o || {};
  $('#modal').innerHTML = '<div class="ov"><div class="dlg ' + (o.wide ? 'wide' : o.narrow ? 'narrow' : '') + '" role="dialog" aria-modal="true" aria-label="' + esc(title) + '"><header><h2>' + esc(title) + '</h2>' + (o.fijo ? '' : '<button class="btn sm ghost" data-act="closeModal">Cerrar</button>') + '</header><div class="bd"><div class="merr" id="mErr" hidden></div>' + body + '</div>' + (o.sinPie ? '' : '<footer>' + (o.fijo ? '' : '<button class="btn" data-act="closeModal">' + (o.footer ? 'Cancelar' : 'Cerrar') + '</button>') + (o.footer || '') + '</footer>') + '</div></div>';
  document.body.style.overflow = 'hidden';
  if (!o.nofocus) setTimeout(function () { var f = $('#modal .bd input:not([type=hidden]):not([readonly]):not([type=radio]):not([type=checkbox]), #modal .bd select, #modal .bd textarea'); if (f && window.innerWidth > 640) f.focus(); }, 40);
}
function closeModal() {
  $('#modal').innerHTML = '';
  if (!$('#cf').innerHTML) document.body.style.overflow = '';
  if (S.sucio) { S.sucio = false; render(); }
}
var CF_FN = null;
function confirmBox(msg, fn, yes, conMotivo) {
  CF_FN = fn;
  $('#cf').innerHTML = '<div class="ov cf"><div class="dlg narrow" role="alertdialog" aria-modal="true"><header><h2>Confirmar</h2></header><div class="bd"><div class="merr" id="cfErr" hidden></div><p style="margin:0">' + msg + '</p>' +
    (conMotivo ? '<label class="fld req" style="margin-top:14px"><span>' + esc(conMotivo) + '</span><textarea id="cfMotivo" rows="2"></textarea></label>' : '') +
    '</div><footer><button class="btn" data-act="cfNo">Cancelar</button><button class="btn dz" data-act="cfSi">' + esc(yes || 'Confirmar') + '</button></footer></div></div>';
  document.body.style.overflow = 'hidden';
  setTimeout(function () { var x = $('#cfMotivo') || $('#cf [data-act=cfNo]'); if (x) x.focus(); }, 40);
}
function err(msg, sel) {
  var e = $('#mErr'); if (!e) { toast(msg, 'bad'); return false; }
  e.textContent = msg; e.hidden = false; e.scrollIntoView({ block: 'nearest' });
  if (sel) { var el = $(sel); if (el) el.focus(); }
  return false;
}
function copyText(t, okMsg) {
  var exito = function () { toast(okMsg || 'Copiado.', 'ok'); };
  var respaldo = function () {
    var dentro = modalAbierto();
    var html = '<p class="hint">Su equipo no permitió copiar automáticamente. Seleccione el texto y cópielo (Ctrl+C o mantener presionado → Copiar).</p><textarea id="cpy" rows="14" readonly style="font-family:var(--f-mono)">' + esc(t) + '</textarea>';
    if (dentro) { confirmBox(html, function () {}, 'Listo'); setTimeout(function () { var x = $('#cpy'); if (x) { x.focus(); x.select(); } }, 60); }
    else { openModal('Copiar texto', html, { nofocus: true }); setTimeout(function () { var x = $('#cpy'); if (x) { x.focus(); x.select(); } }, 60); }
  };
  try { if (navigator.clipboard && navigator.clipboard.writeText) { navigator.clipboard.writeText(t).then(exito, respaldo); return; } } catch (e) { /* respaldo */ }
  respaldo();
}
function descargar(nombre, texto, tipo) {
  try {
    var b = new Blob(['﻿' + texto], { type: tipo }), a = document.createElement('a');
    a.href = URL.createObjectURL(b); a.download = nombre; document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 800);
    toast('Descargando ' + nombre);
  } catch (e) { toast('No se pudo descargar. Use «Copiar para Excel».', 'warn'); }
}
function descargarBin(nombre, bytes, tipo) {
  try {
    var b = new Blob([bytes], { type: tipo }), a = document.createElement('a');
    a.href = URL.createObjectURL(b); a.download = nombre; document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 800);
    toast('Descargando ' + nombre, 'ok');
  } catch (e) { toast('No se pudo descargar el archivo. Use «Copiar para Excel».', 'warn'); }
}
function infoDatosTabla() {
  var t = $('#tbl table'); if (!t) return null;
  var chks = $$('tbody tr input.sel-row:checked', t);
  var soloSel = chks.length > 0;
  var filas = Array.prototype.filter.call(t.rows, function (r, i) {
    if (i === 0) return true;
    if (!soloSel) return true;
    var c = $('input.sel-row', r);
    return !!(c && c.checked);
  }).map(function (r) {
    return Array.prototype.filter.call(r.cells, function (c) {
      return !c.classList.contains('act') && !c.classList.contains('sel-c');
    }).map(function (c) { return c.innerText.replace(/\s+/g, ' ').trim(); });
  });
  return { rows: filas, seleccionados: chks.length, total: Math.max(0, t.rows.length - 1) };
}
function datosTabla() { var d = infoDatosTabla(); return d ? d.rows : null; }

// ---------- Fecha y hora
function horaCorta(ms) { var d = new Date(ms); return TP.z2(d.getHours()) + ':' + TP.z2(d.getMinutes()); }
function hace(fecha) { if (!fecha) return 'nunca'; var d = TP.difDias(String(fecha).slice(0, 10), TP.hoy()); return d <= 0 ? 'hoy' : d === 1 ? 'ayer' : 'hace ' + d + ' días'; }
