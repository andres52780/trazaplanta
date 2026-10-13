/* =====================================================================
   TrazaPlanta · VISTAS DE CATÁLOGO
   Insumos, proveedores, clientes y recetas + acciones comunes.
   ===================================================================== */
'use strict';
var V = {};
var TBLBTN = '<button class="btn sm ghost solo-movil" data-act="masFiltros">Más opciones</button><button class="btn sm opc" data-act="copiarTabla">Copiar para Excel</button>' + ((window.TRAZA_CONFIG || {}).DESCARGAS === false ? '' : '<button class="btn sm opc" data-act="csvTabla">Descargar CSV</button>');

// ---------- Acciones comunes de registro
function motivoHTML(prev) {
  return prev ? '<div class="motivo">' + fld('Motivo de la corrección', '<textarea id="motivo" rows="2" placeholder="Ej.: error de digitación en la cantidad"></textarea><small>Queda registrado quién corrigió, cuándo y por qué.</small>', 'req') + '</div>' : '';
}
function guardarRegistro(coll, rec, prev) {
  var r = TP.limpiar(coll, rec); r.id = prev ? prev.id : (rec.id || TP.uid());
  TP.preparar(S.D, coll, r, prev);
  if (prev && coll === 'recepciones' && !r.loteInterno) r.loteInterno = prev.loteInterno;
  var e = TP.validar(S.D, coll, r, prev); if (e) return err(e);
  if (prev) {
    var m = ($('#motivo') || {}).value || '';
    if (m.trim().length < 3) return err('Escriba el motivo de la corrección.', '#motivo');
    guardar({ op: 'editar', coll: coll, rec: Object.assign({}, rec, { id: prev.id }), motivo: m.trim() });
  } else guardar({ op: 'crear', coll: coll, rec: Object.assign({}, rec, { id: r.id }) });
  return true;
}
function accionesCatalogo(coll, r) {
  if (!puedeEditar() || r._pend) return '';
  if (r.anulado) return '<button class="btn sm ghost" data-act="reactivar" data-coll="' + coll + '" data-id="' + r.id + '">Reactivar</button>';
  return '<button class="btn sm ghost" data-act="editar" data-coll="' + coll + '" data-id="' + r.id + '">Editar</button><button class="btn sm ghost danger" data-act="desactivar" data-coll="' + coll + '" data-id="' + r.id + '">Desactivar</button>';
}
function accionEditar(coll, r) { return puedeEditar() && !r._pend && !r.anulado ? '<button class="btn sm ghost" data-act="editar" data-coll="' + coll + '" data-id="' + r.id + '">Editar</button>' : ''; }
function accionAnular(coll, r) { return puedeEditar() && !r._pend && !r.anulado ? '<button class="btn sm ghost danger" data-act="anular" data-coll="' + coll + '" data-id="' + r.id + '">Anular</button>' : ''; }
var FORMS = {};
function filtroAnulados(f, catalogo) { return '<label class="dt opc"><input type="checkbox" data-f="anul"' + (f.anul ? ' checked' : '') + '> ' + (catalogo ? 'Mostrar inactivos' : 'Mostrar anulados') + '</label>'; }
function infoRegistro(r) {
  var p = [['Registrado por', esc(r.creadoPor || '—') + ' · ' + fmtDH(r.creado)]];
  if (r.mod) p.push(['Corregido', esc(r.modPor || '') + ' · ' + fmtDH(r.mod) + ' · ' + esc(r.motivoMod || '')]);
  if (r.anulado) p.push(['Anulado', esc(r.anuladoPor || '') + ' · ' + fmtDH(r.fechaAnul) + ' · ' + esc(r.motivoAnul || '')]);
  return '<div class="kvs" style="margin-top:16px">' + p.map(function (x) { return '<div><span>' + x[0] + '</span>' + x[1] + '</div>'; }).join('') + '</div>';
}

/* ---------------------------------------------------------------------
   INSUMOS
   --------------------------------------------------------------------- */
V.insumos = {
  planta: true,
  shell: function () {
    var f = F();
    return head('Maestros', 'Materias primas e insumos', 'Todo lo que entra a la planta: ingredientes, aditivos, empaques y otros insumos. Cada uno recibe un código según su tipo y la lista se ordena alfabéticamente.', '<button class="btn pri" data-act="nuevo" data-coll="insumos">Nueva materia prima o insumo</button>') +
      '<div class="toolbar"><input type="search" class="w-search" data-f="q" value="' + esc(f.q) + '" placeholder="Buscar por nombre o código" aria-label="Buscar insumo"><select data-f="tipo" aria-label="Tipo"><option value="">Todos los tipos</option>' + TP.TIPOS.map(function (t) { return opt(t.k, t.k, f.tipo); }).join('') + '</select><select data-f="orden" aria-label="Orden">' + opt('alfa', 'Orden alfabético', f.orden) + opt('cod', 'Orden por código', f.orden) + opt('stock', 'Menor existencia primero', f.orden) + '</select>' + filtroAnulados(f, true) + '<span class="grow"></span>' + TBLBTN + '</div><div id="tbl"></div>';
  },
  table: function () {
    var f = F(), q = f.q.trim().toLowerCase();
    if (!S.D.insumos.length) return empty('Todavía no hay insumos registrados. Empiece por las materias primas que más usa.', '<button class="btn pri" data-act="nuevo" data-coll="insumos">Registrar el primer insumo</button>');
    var rows = S.D.insumos.filter(function (m) { return (f.anul || !m.anulado) && (!f.tipo || m.tipo === f.tipo) && (!q || (m.nombre + ' ' + (m.codigo || '')).toLowerCase().indexOf(q) >= 0); });
    if (f.orden === 'cod') rows.sort(function (a, b) { return String(a.codigo).localeCompare(String(b.codigo), 'es', { numeric: true }); });
    else if (f.orden === 'stock') rows.sort(function (a, b) { return stockIns(a.id) - stockIns(b.id); });
    else rows.sort(alfa);
    if (!rows.length) return empty('Ningún insumo coincide con la búsqueda.');
    return '<p class="count">' + rows.length + ' insumos</p>' + tabla(
      [{ h: 'Código' }, { h: 'Nombre' }, { h: 'Tipo' }, { h: 'Disponible', c: 'num' }, { h: 'Stock mínimo', c: 'num' }, { h: 'Lotes activos', c: 'num' }, { h: 'Estado' }, { c: 'act' }],
      rows.map(function (m) {
        var s = stockIns(m.id), st = m.anulado ? '' : s <= 0 ? pill('Sin existencias', 'bad') : (num(m.stockMin) > 0 && s < num(m.stockMin) ? pill('Bajo mínimo', 'warn') : pill('Disponible', 'ok'));
        return { cls: clsFila(m), c: [cod(m), '<b>' + esc(m.nombre) + '</b><div class="sub">' + esc(m.almacenamiento || '') + (m.alergenos ? ' · Alérgenos: ' + esc(m.alergenos) : '') + '</div>' + marcas(m, true), esc(m.tipo), fmtN(s) + ' ' + esc(m.unidad), num(m.stockMin) ? fmtN(m.stockMin) + ' ' + esc(m.unidad) : '—', lotesDisp(m.id).length, st,
          '<button class="btn sm" data-act="verIngresos" data-id="' + m.id + '">Ver ingresos</button>' + accionesCatalogo('insumos', m)] };
      }));
  }
};
FORMS.insumos = function (id) {
  var prev = id ? INS(id) : null;
  var m = prev || { nombre: '', tipo: 'Materia prima', unidad: 'kg', stockMin: '', almacenamiento: TP.ALMAC[0], alergenos: '', especificacion: '' };
  openModal(prev ? 'Corregir insumo' : 'Nueva materia prima o insumo', '<form id="fIns" onsubmit="return false">' +
    '<p class="hint">' + (prev ? 'Código: ' + cod(m) + '. No cambia aunque corrija el tipo.' : 'El código se asigna solo según el tipo: MP materia prima, AD aditivo, EP empaque primario, ES empaque secundario, OI otro insumo.') + '</p><div class="grid">' +
    fld('Nombre del insumo', '<input id="m_nombre" value="' + esc(m.nombre) + '" placeholder="Ej.: Harina de trigo panificable" autocomplete="off">', 'span2 req') +
    fld('Tipo', '<select id="m_tipo">' + TP.TIPOS.map(function (t) { return opt(t.k, t.k, m.tipo); }).join('') + '</select>', 'req') +
    fld('Unidad de medida', '<select id="m_unidad">' + TP.UNIDADES.map(function (u) { return opt(u, u, m.unidad); }).join('') + '</select>', 'req') +
    fld('Stock mínimo', '<input id="m_min" type="number" min="0" step="any" inputmode="decimal" value="' + esc(m.stockMin) + '" placeholder="0"><small>Alerta cuando la existencia baje de este valor.</small>') +
    fld('Condición de almacenamiento', '<select id="m_alm">' + TP.ALMAC.map(function (a) { return opt(a, a, m.almacenamiento); }).join('') + '</select>') +
    fld('Alérgenos que contiene', '<input id="m_alerg" value="' + esc(m.alergenos) + '" placeholder="Ej.: leche, gluten · vacío si no aplica">', 'span2') +
    fld('Especificación o ficha técnica', '<textarea id="m_esp" rows="2" placeholder="Ej.: humedad máx. 14 %, color blanco cremoso">' + esc(m.especificacion) + '</textarea>', 'span-all') +
    '</div>' + motivoHTML(prev) + '</form>',
    { footer: (prev ? '' : '<button class="btn" data-act="guardarIns" data-mas="1">Guardar y agregar otro</button>') + '<button class="btn pri" data-act="guardarIns" data-id="' + (id || '') + '">Guardar</button>' });
};
function guardarIns(b) {
  var prev = b.dataset.id ? INS(b.dataset.id) : null;
  var rec = { nombre: $('#m_nombre').value, tipo: $('#m_tipo').value, unidad: $('#m_unidad').value, stockMin: $('#m_min').value, almacenamiento: $('#m_alm').value, alergenos: $('#m_alerg').value, especificacion: $('#m_esp').value };
  if (!guardarRegistro('insumos', rec, prev)) return;
  if (b.dataset.mas) { FORMS.insumos(); $('#m_tipo').value = rec.tipo; $('#m_unidad').value = rec.unidad; $('#m_alm').value = rec.almacenamiento; toast('Guardado: ' + TP.txt(rec.nombre, 120) + '. Escriba el siguiente.', 'ok'); }
  else closeModal();
}

/* ---------------------------------------------------------------------
   PROVEEDORES
   --------------------------------------------------------------------- */
V.proveedores = {
  planta: true,
  shell: function () {
    var f = F();
    return head('Maestros', 'Proveedores', 'Proveedores y los insumos que suministran. Al registrar un ingreso, el sistema sugiere primero los proveedores de ese insumo.', '<button class="btn pri" data-act="nuevo" data-coll="proveedores">Nuevo proveedor</button>') +
      '<div class="toolbar"><input type="search" class="w-search" data-f="q" value="' + esc(f.q) + '" placeholder="Buscar por nombre, NIT o código" aria-label="Buscar proveedor">' + filtroAnulados(f, true) + '<span class="grow"></span>' + TBLBTN + '</div><div id="tbl"></div>';
  },
  table: function () {
    var f = F(), q = f.q.trim().toLowerCase();
    if (!S.D.proveedores.length) return empty('No hay proveedores registrados.', '<button class="btn pri" data-act="nuevo" data-coll="proveedores">Registrar proveedor</button>');
    var rows = S.D.proveedores.filter(function (p) { return (f.anul || !p.anulado) && (!q || [p.nombre, p.nit, p.codigo].join(' ').toLowerCase().indexOf(q) >= 0); }).sort(alfa);
    if (!rows.length) return empty('Ningún proveedor coincide.');
    return tabla([{ h: 'Código' }, { h: 'Proveedor' }, { h: 'Contacto' }, { h: 'Suministra' }, { h: 'Ingresos', c: 'num' }, { h: 'Estado' }, { c: 'act' }],
      rows.map(function (p) {
        var ms = (p.insumos || []).map(INS).filter(Boolean);
        return { cls: clsFila(p), c: [cod(p), '<b>' + esc(p.nombre) + '</b><div class="sub">NIT ' + esc(p.nit || '—') + (p.ciudad ? ' · ' + esc(p.ciudad) : '') + '</div>' + marcas(p, true), esc(p.contacto || '—') + '<div class="sub">' + esc(p.telefono || '') + (p.correo ? ' · ' + esc(p.correo) : '') + '</div>', ms.length ? ms.map(function (m) { return esc(m.nombre); }).join(', ') : '<span class="muted">—</span>', act(S.D.recepciones).filter(function (r) { return r.proveedorId === p.id; }).length, pill(p.estado || 'Aprobado', p.estado === 'Suspendido' ? 'bad' : p.estado === 'En evaluación' ? 'warn' : 'ok'),
          '<button class="btn sm" data-act="verPrvIng" data-id="' + p.id + '">Ver ingresos</button>' + accionesCatalogo('proveedores', p)] };
      }));
  }
};
function insChecklist(sel) {
  sel = sel || [];
  var html = TP.TIPOS.map(function (t) {
    var ms = S.D.insumos.filter(function (m) { return m.tipo === t.k && (!m.anulado || sel.indexOf(m.id) >= 0); }).sort(alfa);
    return ms.length ? '<div class="gh">' + esc(t.k) + '</div>' + ms.map(function (m) { return '<label><input type="checkbox" class="pm" value="' + m.id + '"' + (sel.indexOf(m.id) >= 0 ? ' checked' : '') + '> <span>' + esc(m.nombre) + ' <span class="muted">' + esc(m.codigo || '') + '</span></span></label>'; }).join('') : '';
  }).join('');
  return '<div class="chklist">' + (html || '<span class="muted">Primero registre insumos en el catálogo.</span>') + '</div>';
}
FORMS.proveedores = function (id) {
  var prev = id ? PRV(id) : null;
  var p = prev || { nombre: '', nit: '', contacto: '', telefono: '', correo: '', ciudad: '', estado: 'Aprobado', insumos: [], obs: '' };
  openModal(prev ? 'Corregir proveedor' : 'Nuevo proveedor', '<form id="fPrv" onsubmit="return false"><div class="grid">' +
    fld('Razón social', '<input id="p_nombre" value="' + esc(p.nombre) + '">', 'span2 req') + fld('NIT', '<input id="p_nit" value="' + esc(p.nit) + '">') +
    fld('Estado', '<select id="p_estado">' + TP.ESTADOS_PROV.map(function (e) { return opt(e, e, p.estado); }).join('') + '</select>') +
    fld('Persona de contacto', '<input id="p_contacto" value="' + esc(p.contacto) + '">') + fld('Teléfono', '<input id="p_tel" type="tel" value="' + esc(p.telefono) + '">') +
    fld('Correo', '<input id="p_correo" type="email" value="' + esc(p.correo) + '">') + fld('Ciudad', '<input id="p_ciudad" value="' + esc(p.ciudad) + '">') +
    fld('Observaciones', '<textarea id="p_obs" rows="2">' + esc(p.obs) + '</textarea>', 'span-all') +
    '</div><h3 class="sec">Insumos que suministra</h3>' + insChecklist(p.insumos) + motivoHTML(prev) + '</form>',
    { footer: '<button class="btn pri" data-act="guardarPrv" data-id="' + (id || '') + '">Guardar</button>' });
};
function guardarPrv(b) {
  var prev = b.dataset.id ? PRV(b.dataset.id) : null;
  var rec = { nombre: $('#p_nombre').value, nit: $('#p_nit').value, estado: $('#p_estado').value, contacto: $('#p_contacto').value, telefono: $('#p_tel').value, correo: $('#p_correo').value, ciudad: $('#p_ciudad').value, obs: $('#p_obs').value, insumos: $$('#fPrv .pm:checked').map(function (x) { return x.value; }) };
  if (guardarRegistro('proveedores', rec, prev)) closeModal();
}

/* ---------------------------------------------------------------------
   CLIENTES
   --------------------------------------------------------------------- */
V.clientes = {
  planta: true,
  shell: function () {
    var f = F();
    return head('Maestros', 'Clientes', 'Clientes de la planta y lo que suelen pedir. El pedido habitual se carga con un clic en pedidos y despachos.', '<button class="btn pri" data-act="nuevo" data-coll="clientes">Nuevo cliente</button>') +
      '<div class="toolbar"><input type="search" class="w-search" data-f="q" value="' + esc(f.q) + '" placeholder="Buscar por nombre, NIT o código" aria-label="Buscar cliente">' + filtroAnulados(f, true) + '<span class="grow"></span>' + TBLBTN + '</div><div id="tbl"></div>';
  },
  table: function () {
    var f = F(), q = f.q.trim().toLowerCase();
    if (!S.D.clientes.length) return empty('No hay clientes registrados.', '<button class="btn pri" data-act="nuevo" data-coll="clientes">Registrar cliente</button>');
    var rows = S.D.clientes.filter(function (c) { return (f.anul || !c.anulado) && (!q || [c.nombre, c.nit, c.codigo].join(' ').toLowerCase().indexOf(q) >= 0); }).sort(alfa);
    if (!rows.length) return empty('Ningún cliente coincide.');
    return tabla([{ h: 'Código' }, { h: 'Cliente' }, { h: 'Contacto' }, { h: 'Suele pedir' }, { h: 'Despachos', c: 'num' }, { h: 'Último despacho' }, { c: 'act' }],
      rows.map(function (c) {
        var ds = act(S.D.despachos).filter(function (d) { return d.clienteId === c.id; }).sort(porFechaDesc('fecha'));
        return { cls: clsFila(c), c: [cod(c), '<b>' + esc(c.nombre) + '</b><div class="sub">NIT ' + esc(c.nit || '—') + (c.direccion ? ' · ' + esc(c.direccion) : '') + '</div>' + marcas(c, true), esc(c.contacto || '—') + '<div class="sub">' + esc(c.telefono || '') + '</div>',
          (c.habituales || []).map(function (h) { var r = RCT(h.recetaId); return r ? esc(r.nombre) + ' × ' + fmtN(h.cantidad) : ''; }).filter(Boolean).join('<br>') || '<span class="muted">—</span>', ds.length, ds[0] ? fmtD(ds[0].fecha) : '—',
          '<button class="btn sm" data-act="cliHist" data-id="' + c.id + '">Historial</button>' + accionesCatalogo('clientes', c)] };
      }));
  }
};
FORMS.clientes = function (id) {
  var prev = id ? CLI(id) : null;
  var c = prev || { nombre: '', nit: '', contacto: '', telefono: '', correo: '', direccion: '', habituales: [], obs: '' };
  var hab = function (rid) { return (c.habituales || []).filter(function (h) { return h.recetaId === rid; })[0]; };
  var rs = act(S.D.recetas).sort(alfa);
  openModal(prev ? 'Corregir cliente' : 'Nuevo cliente', '<form id="fCli" onsubmit="return false"><div class="grid">' +
    fld('Nombre o razón social', '<input id="c_nombre" value="' + esc(c.nombre) + '">', 'span2 req') + fld('NIT o cédula', '<input id="c_nit" value="' + esc(c.nit) + '">') +
    fld('Persona de contacto', '<input id="c_contacto" value="' + esc(c.contacto) + '">') + fld('Teléfono', '<input id="c_tel" type="tel" value="' + esc(c.telefono) + '">') +
    fld('Correo', '<input id="c_correo" type="email" value="' + esc(c.correo) + '">') + fld('Dirección de entrega y ciudad', '<input id="c_dir" value="' + esc(c.direccion) + '">', 'span2') +
    fld('Observaciones', '<textarea id="c_obs" rows="2" placeholder="Horario de recibo, condiciones especiales…">' + esc(c.obs) + '</textarea>', 'span-all') +
    '</div><h3 class="sec">Pedido habitual</h3><p class="hint">Marque los productos que este cliente suele pedir y la cantidad usual en unidades.</p>' +
    (rs.length ? '<div class="tw"><table class="t"><thead><tr><th>Pide</th><th>Producto</th><th class="num">Cantidad habitual (und)</th></tr></thead><tbody>' + rs.map(function (r) { var h = hab(r.id); return '<tr><td><input type="checkbox" class="hb" value="' + r.id + '"' + (h ? ' checked' : '') + ' aria-label="' + esc(r.nombre) + '"></td><td><b>' + esc(r.nombre) + '</b> ' + cod(r) + '<div class="sub">' + esc(r.presentacion || '') + '</div></td><td class="num"><input type="number" min="0" step="1" inputmode="numeric" class="hq" data-r="' + r.id + '" value="' + (h ? h.cantidad : '') + '" style="max-width:140px"></td></tr>'; }).join('') + '</tbody></table></div>' : '<p class="muted">Cuando registre recetas podrá asignar el pedido habitual.</p>') +
    motivoHTML(prev) + '</form>', { footer: '<button class="btn pri" data-act="guardarCli" data-id="' + (id || '') + '">Guardar</button>' });
};
function guardarCli(b) {
  var prev = b.dataset.id ? CLI(b.dataset.id) : null;
  var habituales = $$('#fCli .hb:checked').map(function (x) { return { recetaId: x.value, cantidad: $('#fCli .hq[data-r="' + x.value + '"]').value }; });
  var sinCant = habituales.filter(function (h) { return !(num(h.cantidad) > 0); })[0];
  if (sinCant) return err('Escriba la cantidad habitual de ' + nomRct(sinCant.recetaId) + '.');
  var rec = { nombre: $('#c_nombre').value, nit: $('#c_nit').value, contacto: $('#c_contacto').value, telefono: $('#c_tel').value, correo: $('#c_correo').value, direccion: $('#c_dir').value, obs: $('#c_obs').value, habituales: habituales };
  if (guardarRegistro('clientes', rec, prev)) closeModal();
}
function cliHist(id) {
  var c = CLI(id), ds = act(S.D.despachos).filter(function (d) { return d.clienteId === id; }).sort(porFechaDesc('fecha')), tot = {};
  ds.forEach(function (d) { d.items.forEach(function (i) { var o = OPR(i.opId), k = o ? o.recetaId : '?'; tot[k] = (tot[k] || 0) + num(i.cantidad); }); });
  var peds = act(S.D.pedidos).filter(function (p) { return p.clienteId === id && p.estado === 'Pendiente'; });
  openModal('Historial de ' + c.nombre, '<div class="sumbar"><div><span>Código</span><b>' + esc(c.codigo || 'por asignar') + '</b></div><div><span>Despachos</span><b>' + ds.length + '</b></div><div><span>Unidades totales</span><b>' + fmtN(Object.keys(tot).reduce(function (s, k) { return s + tot[k]; }, 0)) + '</b></div><div><span>Pedidos pendientes</span><b>' + peds.length + '</b></div></div>' +
    '<h3 class="sec">Total despachado por producto</h3>' + (Object.keys(tot).length ? tabla([{ h: 'Producto' }, { h: 'Unidades', c: 'num' }], Object.keys(tot).map(function (k) { return { c: [esc(nomRct(k)), fmtN(tot[k])] }; })) : '<p class="muted">Sin despachos.</p>') +
    '<h3 class="sec">Despachos</h3>' + (ds.length ? tabla([{ h: 'Despacho' }, { h: 'Fecha' }, { h: 'Productos y lotes' }, { h: 'Remisión' }], ds.map(function (d) { return { c: [cod(d), fmtD(d.fecha), d.items.map(function (i) { var o = OPR(i.opId); return esc(o ? nomRct(o.recetaId) : '') + ' · <span class="mono">' + esc(o ? o.lote : '') + '</span> × ' + fmtN(i.cantidad); }).join('<br>'), esc(d.remision || '—')] }; })) : '<p class="muted">Sin despachos.</p>'), { wide: true });
}

/* ---------------------------------------------------------------------
   RECETAS
   --------------------------------------------------------------------- */
V.recetas = {
  planta: true,
  shell: function () {
    var f = F();
    return head('Maestros', 'Recetas y productos', 'Fórmula por tanda, pasos del proceso con sus puntos críticos de control y la configuración de empaque de cada producto terminado.', '<button class="btn pri" data-act="nuevo" data-coll="recetas">Nueva receta</button>') +
      '<div class="toolbar"><input type="search" class="w-search" data-f="q" value="' + esc(f.q) + '" placeholder="Buscar producto o código" aria-label="Buscar receta">' + filtroAnulados(f, true) + '<span class="grow"></span>' + TBLBTN + '</div><div id="tbl"></div>';
  },
  table: function () {
    var f = F(), q = f.q.trim().toLowerCase();
    if (!S.D.recetas.length) return empty('No hay recetas. Cree la primera con sus ingredientes, pasos y empaques.', '<button class="btn pri" data-act="nuevo" data-coll="recetas">Crear receta</button>');
    var rows = S.D.recetas.filter(function (r) { return (f.anul || !r.anulado) && (!q || (r.nombre + ' ' + (r.codigo || '')).toLowerCase().indexOf(q) >= 0); }).sort(alfa);
    if (!rows.length) return empty('Ninguna receta coincide.');
    return tabla([{ h: 'Código' }, { h: 'Producto' }, { h: 'Rinde por tanda', c: 'num' }, { h: 'Composición' }, { h: 'Empaque' }, { h: 'Vida útil', c: 'num' }, { h: 'Disponible', c: 'num' }, { c: 'act' }],
      rows.map(function (r) {
        return { cls: clsFila(r), c: [cod(r), '<b>' + esc(r.nombre) + '</b><div class="sub">' + esc(r.presentacion || '') + '</div>' + marcas(r, true), fmtN(r.rendimiento) + ' und', r.ingredientes.length + ' ingredientes · ' + r.pasos.length + ' pasos' + (r.pasos.some(function (p) { return p.pcc; }) ? ' ' + pill('PCC', 'bad') : ''),
          (r.empaques || []).map(function (e) { var m = INS(e.insumoId); return m ? esc(m.nombre) + ' <span class="muted">(' + fmtN(e.upe) + ' und c/u)</span>' : ''; }).join('<br>') || '—',
          r.vidaUtil ? fmtN(r.vidaUtil) + ' días' : '—', fmtN(stockPT(r.id)) + ' und',
          '<button class="btn sm" data-act="verRct" data-id="' + r.id + '">Ver ficha</button>' + (r._pend || r.anulado ? '' : '<button class="btn sm ghost" data-act="dupRct" data-id="' + r.id + '">Duplicar</button>') + accionesCatalogo('recetas', r)] };
      }));
  }
};
function ingRow(it) { it = it || {}; var m = INS(it.insumoId); return '<div class="dr ing"><select class="ri_m" data-chg="filaUnidad" aria-label="Ingrediente">' + insOptions(it.insumoId, function (x) { return !TP.esEmpaque(x); }, 'Seleccione ingrediente…') + '</select><input type="number" min="0" step="any" inputmode="decimal" class="ri_q" value="' + esc(it.cantidad == null ? '' : it.cantidad) + '" placeholder="Cantidad por tanda" aria-label="Cantidad"><span class="u">' + esc(m ? m.unidad : '') + '</span><button type="button" class="btn sm ghost danger" data-act="quitarFila">Quitar</button></div>'; }
function pasoRow(p) { p = p || {}; return '<div class="dr paso"><input class="rp_t" value="' + esc(p.texto || '') + '" placeholder="Descripción del paso" aria-label="Paso"><input class="rp_p" value="' + esc(p.parametro || '') + '" placeholder="Parámetro de control (ej.: 85 °C por 10 min)" aria-label="Parámetro"><label class="chk"><input type="checkbox" class="rp_c"' + (p.pcc ? ' checked' : '') + '> PCC</label><button type="button" class="btn sm ghost danger" data-act="quitarFila">Quitar</button></div>'; }
function empRow(e) { e = e || {}; return '<div class="dr emp"><select class="re_m" aria-label="Empaque">' + insOptions(e.insumoId, TP.esEmpaque, 'Seleccione empaque…') + '</select><input type="number" min="1" step="any" inputmode="decimal" class="re_u" value="' + esc(e.upe == null ? '' : e.upe) + '" placeholder="Und. por empaque" aria-label="Unidades de producto por empaque"><span class="u">unidades de producto en cada empaque</span><button type="button" class="btn sm ghost danger" data-act="quitarFila">Quitar</button></div>'; }
FORMS.recetas = function (id, base) {
  var prev = id ? RCT(id) : null;
  var r = prev || base || { nombre: '', presentacion: '', rendimiento: '', vidaUtil: '', almacenamiento: TP.ALMAC[0], ingredientes: [{}], pasos: [{}], empaques: [{}], obs: '' };
  openModal(prev ? 'Corregir receta' : 'Nueva receta', '<form id="fRct" onsubmit="return false">' + (prev ? '<p class="hint">Código del producto: ' + cod(r) + '. Los cambios aplican a las producciones futuras; las ya registradas conservan su fórmula.</p>' : '') + '<div class="grid">' +
    fld('Nombre del producto', '<input id="r_nombre" value="' + esc(r.nombre) + '" placeholder="Ej.: Arepa de maíz con queso">', 'span2 req') + fld('Presentación', '<input id="r_pres" value="' + esc(r.presentacion) + '" placeholder="Ej.: Paquete × 5 und de 90 g">', 'span2') +
    fld('Rinde por tanda (und)', '<input id="r_rend" type="number" min="1" step="any" inputmode="decimal" value="' + esc(r.rendimiento) + '"><small>Unidades que salen de una tanda con las cantidades de abajo.</small>', 'req') +
    fld('Vida útil (días)', '<input id="r_vida" type="number" min="0" step="1" inputmode="numeric" value="' + esc(r.vidaUtil) + '"><small>Calcula el vencimiento de cada lote.</small>') +
    fld('Almacenamiento del producto', '<select id="r_alm">' + TP.ALMAC.slice(0, 3).map(function (a) { return opt(a, a, r.almacenamiento); }).join('') + '</select>', 'span2') + '</div>' +
    '<h3 class="sec">Ingredientes por tanda</h3><div class="rows" id="r_ing">' + (r.ingredientes.length ? r.ingredientes : [{}]).map(ingRow).join('') + '</div><button type="button" class="btn sm addrow" data-act="agregarFila" data-k="ing">Agregar ingrediente</button>' +
    '<h3 class="sec">Paso a paso del proceso</h3><p class="hint">Marque PCC en los puntos críticos de control (cocción, horneado, enfriamiento, detector de metales…). En producción será obligatorio registrar el valor medido.</p><div class="rows pasos" id="r_pasos">' + (r.pasos.length ? r.pasos : [{}]).map(pasoRow).join('') + '</div><button type="button" class="btn sm addrow" data-act="agregarFila" data-k="paso">Agregar paso</button>' +
    '<h3 class="sec">Empaque del producto</h3><p class="hint">Cuántas unidades de producto van en cada empaque. Ej.: bolsa = 5 und; caja = 100 und (20 bolsas de 5).</p><div class="rows" id="r_emp">' + (r.empaques && r.empaques.length ? r.empaques : [{}]).map(empRow).join('') + '</div><button type="button" class="btn sm addrow" data-act="agregarFila" data-k="emp">Agregar empaque</button>' +
    '<h3 class="sec">Observaciones</h3><textarea id="r_obs" rows="2" placeholder="Alérgenos del producto final, notas de formulación…">' + esc(r.obs || '') + '</textarea>' + motivoHTML(prev) + '</form>',
    { wide: true, footer: '<button class="btn pri" data-act="guardarRct" data-id="' + (id || '') + '">Guardar receta</button>' });
};
function guardarRct(b) {
  var prev = b.dataset.id ? RCT(b.dataset.id) : null;
  var rec = { nombre: $('#r_nombre').value, presentacion: $('#r_pres').value, rendimiento: $('#r_rend').value, vidaUtil: $('#r_vida').value, almacenamiento: $('#r_alm').value, obs: $('#r_obs').value,
    ingredientes: $$('#r_ing .dr').map(function (d) { return { insumoId: $('.ri_m', d).value, cantidad: $('.ri_q', d).value }; }).filter(function (x) { return x.insumoId; }),
    pasos: $$('#r_pasos .dr').map(function (d) { return { texto: $('.rp_t', d).value, parametro: $('.rp_p', d).value, pcc: $('.rp_c', d).checked }; }).filter(function (p) { return p.texto.trim(); }),
    empaques: $$('#r_emp .dr').map(function (d) { return { insumoId: $('.re_m', d).value, upe: $('.re_u', d).value }; }).filter(function (e) { return e.insumoId; }) };
  var sinCant = rec.ingredientes.filter(function (i) { return !(num(i.cantidad) > 0); })[0];
  if (sinCant) return err('Escriba la cantidad por tanda de ' + nomIns(sinCant.insumoId) + '.');
  if (guardarRegistro('recetas', rec, prev)) closeModal();
}
function verRct(id) {
  var r = RCT(id);
  openModal('Ficha técnica · ' + r.nombre, '<div class="sumbar"><div><span>Código</span><b>' + esc(r.codigo || 'por asignar') + '</b></div><div><span>Rinde por tanda</span><b>' + fmtN(r.rendimiento) + ' und</b></div><div><span>Vida útil</span><b>' + (r.vidaUtil ? fmtN(r.vidaUtil) + ' días' : '—') + '</b></div><div><span>Disponible</span><b>' + fmtN(stockPT(r.id)) + ' und</b></div></div>' +
    '<p class="hint">' + esc(r.presentacion || '') + ' · ' + esc(r.almacenamiento || '') + '</p>' +
    '<h3 class="sec">Formulación</h3>' + tabla([{ h: 'Código' }, { h: 'Ingrediente' }, { h: 'Por tanda', c: 'num' }, { h: 'Por unidad de producto', c: 'num' }, { h: 'Alérgenos' }], r.ingredientes.map(function (i) { var m = INS(i.insumoId); return { c: [cod(m || {}), esc(m ? m.nombre : '(eliminado)'), fmtN(i.cantidad) + ' ' + esc(m ? m.unidad : ''), fmtN(i.cantidad / (num(r.rendimiento) || 1)) + ' ' + esc(m ? m.unidad : ''), esc(m && m.alergenos || '—')] }; })) +
    '<h3 class="sec">Proceso</h3><div class="steps">' + (r.pasos.map(function (p, i) { return '<div class="step" style="grid-template-columns:34px minmax(0,1fr) auto"><div class="sn">' + (i + 1) + '</div><div><div class="st">' + esc(p.texto) + '</div>' + (p.parametro ? '<div class="sub">Parámetro: ' + esc(p.parametro) + '</div>' : '') + '</div>' + (p.pcc ? pill('PCC', 'bad') : '<span></span>') + '</div>'; }).join('') || '<p class="muted" style="padding:12px;margin:0">Sin pasos registrados.</p>') + '</div>' +
    '<h3 class="sec">Empaque</h3>' + ((r.empaques || []).length ? tabla([{ h: 'Empaque' }, { h: 'Nivel' }, { h: 'Und. de producto por empaque', c: 'num' }], r.empaques.map(function (e) { var m = INS(e.insumoId); return { c: [esc(m ? m.nombre : '') + ' ' + cod(m || {}), esc(m ? m.tipo : ''), fmtN(e.upe)] }; })) : '<p class="muted">Sin empaques configurados.</p>') +
    (r.obs ? '<h3 class="sec">Observaciones</h3><p>' + esc(r.obs) + '</p>' : '') + infoRegistro(r), { wide: true });
}
