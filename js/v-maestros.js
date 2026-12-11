/* =====================================================================
   TrazaPlanta · VISTAS DE CATÁLOGO
   Insumos, proveedores, clientes y recetas + acciones comunes.
   ===================================================================== */
'use strict';
var V = {};
var TBLBTN = '<button class="btn sm ghost solo-movil" data-act="masFiltros">Más opciones</button><button class="btn sm opc" data-act="copiarTabla">Copiar para Excel</button>' + ((window.TRAZA_CONFIG || {}).DESCARGAS === false ? '' : '<button class="btn sm pri opc" data-act="xlsxTabla">Descargar Excel</button><button class="btn sm ghost opc" data-act="csvTabla">CSV</button>');

// ---------- Acciones comunes de registro
function motivoHTML(prev) {
  return prev ? '<div class="motivo">' + fld('Motivo de la corrección', '<textarea id="motivo" rows="2" placeholder="Ej.: error de digitación en la cantidad"></textarea><small>Queda registrado quién corrigió, cuándo y por qué.</small>', 'req') + '</div>' : '';
}
function guardarRegistro(coll, rec, prev) {
  var r = TP.limpiar(coll, rec); r.id = prev ? prev.id : (rec.id || TP.uid());
  if (TP.EXT && TP.EXT.privados && TP.EXT.privados[coll] && !puedeReg('costos')) {
    if (prev) TP.EXT.privados[coll].conservar(r, prev); else TP.EXT.privados[coll].quitar(r);
  }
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
    return head('Maestros', 'Materias primas e insumos', 'Todo lo que entra a la planta: ingredientes, aditivos, empaques y otros insumos. Cada uno recibe un código según su tipo y la lista se ordena alfabéticamente.', '<button class="btn" data-act="nuevaBaja" data-tipo="MP">Dar de baja</button><button class="btn pri" data-act="nuevo" data-coll="insumos">Nueva materia prima o insumo</button>') +
      '<div class="toolbar"><input type="search" class="w-search" data-f="q" value="' + esc(f.q) + '" placeholder="Buscar por nombre o código" aria-label="Buscar insumo"><select data-f="tipo" aria-label="Tipo"><option value="">Todos los tipos</option>' + TP.TIPOS.map(function (t) { return opt(t.k, t.k, f.tipo); }).join('') + '</select><select data-f="stock" class="opc" aria-label="Existencias">' + opt('', 'Todas las existencias', f.stock) + opt('con', 'Con existencias', f.stock) + opt('bajo', 'Bajo mínimo', f.stock) + opt('agot', 'Sin existencias', f.stock) + '</select><select data-f="orden" aria-label="Orden">' + opt('alfa', 'Orden alfabético', f.orden) + opt('cod', 'Orden por código', f.orden) + opt('stock', 'Menor existencia primero', f.orden) + '</select>' + filtroAnulados(f, true) + '<button class="btn sm ghost opc" data-act="limpiarFiltros">Limpiar filtros</button><span class="grow"></span>' + TBLBTN + '</div><div id="tbl"></div>';
  },
  table: function () {
    var f = F(), q = f.q.trim().toLowerCase();
    if (!S.D.insumos.length) return empty('Todavía no hay insumos registrados. Empiece por las materias primas que más usa.', '<button class="btn pri" data-act="nuevo" data-coll="insumos">Registrar el primer insumo</button>');
    var rows = S.D.insumos.filter(function (m) {
      if (!(f.anul || !m.anulado)) return false;
      if (f.tipo && m.tipo !== f.tipo) return false;
      if (q && (m.nombre + ' ' + (m.codigo || '')).toLowerCase().indexOf(q) < 0) return false;
      if (f.stock) {
        var s = stockIns(m.id);
        if (f.stock === 'con' && !(s > 0)) return false;
        if (f.stock === 'bajo' && !(num(m.stockMin) > 0 && s < num(m.stockMin))) return false;
        if (f.stock === 'agot' && !(s <= 0)) return false;
      }
      return true;
    });
    if (f.orden === 'cod') rows.sort(function (a, b) { return String(a.codigo).localeCompare(String(b.codigo), 'es', { numeric: true }); });
    else if (f.orden === 'stock') rows.sort(function (a, b) { return stockIns(a.id) - stockIns(b.id); });
    else rows.sort(alfa);
    if (!rows.length) return empty('Ningún insumo coincide con la búsqueda.');
    return '<p class="count">' + rows.length + ' insumos · marque las casillas de la izquierda si desea descargar solo algunos en Excel</p>' + tabla(
      [{ h: 'Código' }, { h: 'Nombre' }, { h: 'Tipo' }, { h: 'Disponible', c: 'num' }, { h: 'Stock mínimo', c: 'num' }, { h: 'Lotes activos', c: 'num' }, { h: 'Estado' }, { c: 'act' }],
      rows.map(function (m) {
        var s = stockIns(m.id), st = m.anulado ? '' : s <= 0 ? pill('Sin existencias', 'bad') : (num(m.stockMin) > 0 && s < num(m.stockMin) ? pill('Bajo mínimo', 'warn') : pill('Disponible', 'ok'));
        return { id: m.id, cls: clsFila(m), c: [cod(m), '<b>' + esc(m.nombre) + '</b><div class="sub">' + esc(m.almacenamiento || '') + (m.categoriaCalidad ? ' · ' + esc(m.categoriaCalidad) : '') + (m.tempMin || m.tempMax ? ' · ' + esc(m.tempMin || '—') + ' a ' + esc(m.tempMax || '—') + ' °C' : '') + (m.alergenos ? ' · Alérgenos: ' + esc(m.alergenos) : '') + '</div>' + marcas(m, true), esc(m.tipo), fmtN(s) + ' ' + esc(m.unidad), num(m.stockMin) ? fmtN(m.stockMin) + ' ' + esc(m.unidad) : '—', lotesDisp(m.id).length, st,
          (s > 0 && !m.anulado ? '<button class="btn sm ghost" data-act="bajaInsumo" data-id="' + m.id + '">Dar de baja</button>' : '') + '<button class="btn sm" data-act="verIngresos" data-id="' + m.id + '">Ver ingresos</button>' + accionesCatalogo('insumos', m)] };
      }), { sel: true });
  }
};
FORMS.insumos = function (id) {
  var prev = id ? INS(id) : null;
  var m = prev || { nombre: '', tipo: 'Materia prima', unidad: 'kg', stockMin: '', almacenamiento: TP.ALMAC[0], categoriaCalidad: '', tempMin: '', tempMax: '', criteriosExtra: [], alergenos: '', especificacion: '' };
  openModal(prev ? 'Corregir insumo' : 'Nueva materia prima o insumo', '<form id="fIns" onsubmit="return false">' +
    '<p class="hint">' + (prev ? 'Código: ' + cod(m) + '. No cambia aunque corrija el tipo.' : 'El código se asigna solo según el tipo: MP materia prima, AD aditivo, EP empaque primario, ES empaque secundario, OI otro insumo.') + '</p><div class="grid">' +
    fld('Nombre del insumo', '<input id="m_nombre" value="' + esc(m.nombre) + '" placeholder="Ej.: Harina de trigo panificable" autocomplete="off">', 'span2 req') +
    fld('Tipo', '<select id="m_tipo">' + TP.TIPOS.map(function (t) { return opt(t.k, t.k, m.tipo); }).join('') + '</select>', 'req') +
    fld('Unidad de medida', '<select id="m_unidad">' + TP.UNIDADES.map(function (u) { return opt(u, u, m.unidad); }).join('') + '</select>', 'req') +
    fld('Stock mínimo', '<input id="m_min" type="number" min="0" step="any" inputmode="decimal" value="' + esc(m.stockMin) + '" placeholder="0"><small>Alerta cuando la existencia baje de este valor.</small>') +
    fld('Condición de almacenamiento', '<select id="m_alm">' + TP.ALMAC.map(function (a) { return opt(a, a, m.almacenamiento); }).join('') + '</select>') +
    fld('Categoría de calidad en recepción', '<select id="m_catcal"><option value="">Automática según tipo/almacenamiento</option>' + (TP.CATS_CALIDAD || []).map(function (c) { return opt(c, c, m.categoriaCalidad); }).join('') + '</select><small>Define los requisitos específicos al recibir este insumo.</small>', 'span2') +
    fld('Temp. mín. recepción (°C)', '<input id="m_tmin" type="number" step="0.1" inputmode="decimal" value="' + esc(m.tempMin || '') + '" placeholder="Opcional">') +
    fld('Temp. máx. recepción (°C)', '<input id="m_tmax" type="number" step="0.1" inputmode="decimal" value="' + esc(m.tempMax || '') + '" placeholder="Opcional">') +
    fld('Alérgenos que contiene', '<input id="m_alerg" value="' + esc(m.alergenos) + '" placeholder="Ej.: leche, gluten · vacío si no aplica">', 'span2') +
    fld('Requisitos adicionales de aceptación (uno por línea)', '<textarea id="m_crit" rows="2" placeholder="Ej.: Certificado COA del lote&#10;Brix entre 12 y 15°">' + esc((m.criteriosExtra || []).join('\n')) + '</textarea>', 'span-all') +
    fld('Especificación o ficha técnica', '<textarea id="m_esp" rows="2" placeholder="Ej.: humedad máx. 14 %, color blanco cremoso">' + esc(m.especificacion) + '</textarea>', 'span-all') +
    '</div>' + motivoHTML(prev) + '</form>',
    { footer: (prev ? '' : '<button class="btn" data-act="guardarIns" data-mas="1">Guardar y agregar otro</button>') + '<button class="btn pri" data-act="guardarIns" data-id="' + (id || '') + '">Guardar</button>' });
};
function guardarIns(b) {
  var prev = b.dataset.id ? INS(b.dataset.id) : null;
  var crit = $('#m_crit').value.split(/[\r\n;]+/).map(function (s) { return s.trim(); }).filter(Boolean);
  var rec = { nombre: $('#m_nombre').value, tipo: $('#m_tipo').value, unidad: $('#m_unidad').value, stockMin: $('#m_min').value, almacenamiento: $('#m_alm').value, categoriaCalidad: $('#m_catcal').value, tempMin: $('#m_tmin').value, tempMax: $('#m_tmax').value, criteriosExtra: crit, alergenos: $('#m_alerg').value, especificacion: $('#m_esp').value };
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
      '<div class="toolbar"><input type="search" class="w-search" data-f="q" value="' + esc(f.q) + '" placeholder="Buscar por nombre, NIT o código" aria-label="Buscar proveedor"><select data-f="estado" class="opc" aria-label="Estado"><option value="">Todos los estados</option>' + TP.ESTADOS_PROV.map(function (e) { return opt(e, e, f.estado); }).join('') + '</select>' + filtroAnulados(f, true) + '<button class="btn sm ghost opc" data-act="limpiarFiltros">Limpiar filtros</button><span class="grow"></span>' + TBLBTN + '</div><div id="tbl"></div>';
  },
  table: function () {
    var f = F(), q = f.q.trim().toLowerCase();
    if (!S.D.proveedores.length) return empty('No hay proveedores registrados.', '<button class="btn pri" data-act="nuevo" data-coll="proveedores">Registrar proveedor</button>');
    var rows = S.D.proveedores.filter(function (p) { return (f.anul || !p.anulado) && (!f.estado || (p.estado || 'Aprobado') === f.estado) && (!q || [p.nombre, p.nit, p.codigo, p.ciudad].join(' ').toLowerCase().indexOf(q) >= 0); }).sort(alfa);
    if (!rows.length) return empty('Ningún proveedor coincide.');
    return '<p class="count">' + rows.length + ' proveedores</p>' + tabla([{ h: 'Código' }, { h: 'Proveedor' }, { h: 'Contacto' }, { h: 'Suministra' }, { h: 'Desempeño / Evaluación' }, { h: 'Estado' }, { c: 'act' }],
      rows.map(function (p) {
        var ms = (p.insumos || []).map(INS).filter(Boolean);
        var des = TP.CAL ? TP.CAL.desempenoProveedor(S.D, p.id) : { entregas: act(S.D.recepciones).filter(function (r) { return r.proveedorId === p.id; }).length };
        var desHtml = (des.entregas ? '<b>' + fmtN(des.pctAprobacion) + ' %</b> aprob. (' + des.entregas + ' ing.)' : '<span class="muted">Sin ingresos</span>') +
          (des.ultimaEval ? '<div class="sub">Eval: ' + pill(fmtN(des.ultimaEval.puntaje) + '/100', des.ultimaEval.puntaje >= 85 ? 'ok' : des.ultimaEval.puntaje >= 70 ? 'warn' : 'bad') + ' · ' + fmtD(des.ultimaEval.fecha) + '</div>' : '');
        return { id: p.id, cls: clsFila(p), c: [cod(p), '<b>' + esc(p.nombre) + '</b><div class="sub">NIT ' + esc(p.nit || '—') + (p.ciudad ? ' · ' + esc(p.ciudad) : '') + '</div>' + marcas(p, true), esc(p.contacto || '—') + '<div class="sub">' + esc(p.telefono || '') + (p.correo ? ' · ' + esc(p.correo) : '') + '</div>', ms.length ? ms.map(function (m) { return esc(m.nombre); }).join(', ') : '<span class="muted">—</span>', desHtml, pill(p.estado || 'Aprobado', p.estado === 'Suspendido' ? 'bad' : p.estado === 'En evaluación' ? 'warn' : 'ok'),
          (puedeReg('evaluaciones') && !p.anulado ? '<button class="btn sm pri" data-act="evaluarProv" data-id="' + p.id + '">Evaluar</button>' : '') + '<button class="btn sm" data-act="verPrvIng" data-id="' + p.id + '">Ver ingresos</button>' + accionesCatalogo('proveedores', p)] };
      }), { sel: true });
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
      '<div class="toolbar"><input type="search" class="w-search" data-f="q" value="' + esc(f.q) + '" placeholder="Buscar por nombre, NIT, código o dirección" aria-label="Buscar cliente"><select data-f="orden" class="opc" aria-label="Orden">' + opt('alfa', 'Orden alfabético', f.orden) + opt('cod', 'Orden por código', f.orden) + '</select>' + filtroAnulados(f, true) + '<button class="btn sm ghost opc" data-act="limpiarFiltros">Limpiar filtros</button><span class="grow"></span>' + TBLBTN + '</div><div id="tbl"></div>';
  },
  table: function () {
    var f = F(), q = f.q.trim().toLowerCase();
    if (!S.D.clientes.length) return empty('No hay clientes registrados.', '<button class="btn pri" data-act="nuevo" data-coll="clientes">Registrar cliente</button>');
    var rows = S.D.clientes.filter(function (c) { return (f.anul || !c.anulado) && (!q || [c.nombre, c.nit, c.codigo, c.direccion].join(' ').toLowerCase().indexOf(q) >= 0); });
    if (f.orden === 'cod') rows.sort(function (a, b) { return String(a.codigo).localeCompare(String(b.codigo), 'es', { numeric: true }); });
    else rows.sort(alfa);
    if (!rows.length) return empty('Ningún cliente coincide.');
    return '<p class="count">' + rows.length + ' clientes</p>' + tabla([{ h: 'Código' }, { h: 'Cliente' }, { h: 'Contacto' }, { h: 'Suele pedir' }, { h: 'Despachos', c: 'num' }, { h: 'Último despacho' }, { c: 'act' }],
      rows.map(function (c) {
        var ds = act(S.D.despachos).filter(function (d) { return d.clienteId === c.id; }).sort(porFechaDesc('fecha'));
        return { id: c.id, cls: clsFila(c), c: [cod(c), '<b>' + esc(c.nombre) + '</b><div class="sub">NIT ' + esc(c.nit || '—') + (c.direccion ? ' · ' + esc(c.direccion) : '') + '</div>' + marcas(c, true), esc(c.contacto || '—') + '<div class="sub">' + esc(c.telefono || '') + '</div>',
          (c.habituales || []).map(function (h) { var r = RCT(h.recetaId); return r ? esc(r.nombre) + ' × ' + fmtN(h.cantidad) : ''; }).filter(Boolean).join('<br>') || '<span class="muted">—</span>', ds.length, ds[0] ? fmtD(ds[0].fecha) : '—',
          '<button class="btn sm" data-act="cliHist" data-id="' + c.id + '">Historial</button>' + accionesCatalogo('clientes', c)] };
      }), { sel: true });
  }
};
FORMS.clientes = function (id) {
  var prev = id ? CLI(id) : null;
  var c = prev || { nombre: '', nit: '', contacto: '', telefono: '', correo: '', direccion: '', habituales: [], obs: '' };
  var hab = function (rid) { return (c.habituales || []).filter(function (h) { return h.recetaId === rid; })[0]; };
  var rs = act(S.D.recetas).filter(function (r) { return TP.esRecetaPT(r) || !!hab(r.id); }).sort(alfa);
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
function destinoPill(r) {
  var d = TP.destinoReceta(r);
  if (d === 'MP') return pill('Vuelve como MP', 'info');
  if (d === 'AMBOS') return pill('PT y Materia prima', 'warn');
  return pill('Producto terminado', 'ok');
}
V.recetas = {
  planta: true,
  shell: function () {
    var f = F();
    return head('Maestros', 'Recetas y productos', 'Fórmula por tanda, pasos del proceso con puntos críticos y destino: producto terminado o mezcla semielaborada que vuelve como materia prima.', '<button class="btn" data-act="nuevaBaja" data-tipo="PT">Dar de baja</button><button class="btn pri" data-act="nuevo" data-coll="recetas">Nueva receta</button>') +
      '<div class="toolbar"><input type="search" class="w-search" data-f="q" value="' + esc(f.q) + '" placeholder="Buscar producto, mezcla o código" aria-label="Buscar receta"><select data-f="destino" aria-label="Destino"><option value="">Todos los destinos</option>' + TP.DESTINOS_RCT.map(function (d) { return opt(d, TP.DESTINOS_LBL[d], f.destino); }).join('') + '</select>' + filtroAnulados(f, true) + '<button class="btn sm ghost opc" data-act="limpiarFiltros">Limpiar filtros</button><span class="grow"></span>' + TBLBTN + '</div><div id="tbl"></div>';
  },
  table: function () {
    var f = F(), q = f.q.trim().toLowerCase();
    if (!S.D.recetas.length) return empty('No hay recetas. Cree la primera con sus ingredientes, pasos y empaques.', '<button class="btn pri" data-act="nuevo" data-coll="recetas">Crear receta</button>');
    var rows = S.D.recetas.filter(function (r) { return (f.anul || !r.anulado) && (!f.destino || TP.destinoReceta(r) === f.destino) && (!q || (r.nombre + ' ' + (r.codigo || '') + ' ' + (r.presentacion || '')).toLowerCase().indexOf(q) >= 0); }).sort(alfa);
    if (!rows.length) return empty('Ninguna receta coincide.');
    return '<p class="count">' + rows.length + ' recetas</p>' + tabla([{ h: 'Código' }, { h: 'Producto / mezcla' }, { h: 'Destino' }, { h: 'Rinde por tanda', c: 'num' }, { h: 'Composición' }, { h: 'Empaque' }, { h: 'Vida útil', c: 'num' }, { h: 'Disponible', c: 'num' }, { c: 'act' }],
      rows.map(function (r) {
        var u = unidadRct(r), disp = stockPT(r.id);
        return { id: r.id, cls: clsFila(r), c: [cod(r), '<b>' + esc(r.nombre) + '</b><div class="sub">' + esc(r.presentacion || '') + '</div>' + marcas(r, true), destinoPill(r), fmtN(r.rendimiento) + ' ' + esc(u), r.ingredientes.length + ' ingredientes · ' + r.pasos.length + ' pasos' + (r.pasos.some(function (p) { return p.pcc; }) ? ' ' + pill('PCC', 'bad') : ''),
          (r.empaques || []).map(function (e) { var m = INS(e.insumoId); return m ? esc(m.nombre) + ' <span class="muted">(' + fmtN(e.upe) + ' ' + esc(u) + ' c/u)</span>' : ''; }).join('<br>') || '—',
          r.vidaUtil ? fmtN(r.vidaUtil) + ' días' : '—', fmtN(disp) + ' ' + esc(u),
          (disp > 0 && !r.anulado ? '<button class="btn sm ghost" data-act="bajaReceta" data-id="' + r.id + '">Dar de baja</button>' : '') + '<button class="btn sm" data-act="verRct" data-id="' + r.id + '">Ver ficha</button>' + (r._pend || r.anulado ? '' : '<button class="btn sm ghost" data-act="dupRct" data-id="' + r.id + '">Duplicar</button>') + accionesCatalogo('recetas', r)] };
      }), { sel: true });
  }
};
function ingRow(it, rctId) {
  it = it || {};
  var rid = rctId || ($('#fRct') && $('#fRct').dataset.id) || '';
  var selVal = it.recetaId ? 'R:' + it.recetaId : (it.insumoId ? 'I:' + it.insumoId : '');
  var u = it.recetaId ? unidadRct(RCT(it.recetaId)) : (it.insumoId && INS(it.insumoId) ? INS(it.insumoId).unidad : '');
  return '<div class="dr ing"><select class="ri_m" data-chg="filaUnidad" aria-label="Ingrediente">' + ingOptions(selVal, rid) + '</select><input type="number" min="0" step="any" inputmode="decimal" class="ri_q" value="' + esc(it.cantidad == null ? '' : it.cantidad) + '" placeholder="Cantidad por tanda" aria-label="Cantidad"><span class="u">' + esc(u) + '</span><button type="button" class="btn sm ghost danger" data-act="quitarFila">Quitar</button></div>';
}
function pasoRow(p) {
  p = p || {};
  return '<div class="dr paso"><input class="rp_t" value="' + esc(p.texto || '') + '" placeholder="Descripción del paso" aria-label="Paso">' +
    '<input class="rp_p" value="' + esc(p.parametro || '') + '" placeholder="Parámetro (ej.: 85 °C · 10 min)" aria-label="Parámetro">' +
    '<input class="rp_req" value="' + esc(p.requisito || '') + '" placeholder="Requisito de calidad (ej.: sin grumos)" aria-label="Requisito">' +
    '<select class="rp_tc" aria-label="Variable"><option value="">Tipo control</option>' + (TP.TIPOS_CONTROL || []).map(function (t) { return opt(t, t, p.tipoControl || ''); }).join('') + '</select>' +
    '<input class="rp_min" type="number" step="any" value="' + esc(p.valMin || '') + '" placeholder="Mín." aria-label="Valor mínimo">' +
    '<input class="rp_max" type="number" step="any" value="' + esc(p.valMax || '') + '" placeholder="Máx." aria-label="Valor máximo">' +
    '<label class="chk"><input type="checkbox" class="rp_c"' + (p.pcc ? ' checked' : '') + '> PCC</label><button type="button" class="btn sm ghost danger" data-act="quitarFila">Quitar</button></div>';
}
function empRow(e) { e = e || {}; return '<div class="dr emp"><select class="re_m" aria-label="Empaque">' + insOptions(e.insumoId, TP.esEmpaque, 'Seleccione empaque…') + '</select><input type="number" min="1" step="any" inputmode="decimal" class="re_u" value="' + esc(e.upe == null ? '' : e.upe) + '" placeholder="Und. por empaque" aria-label="Unidades de producto por empaque"><span class="u">unidades de producto en cada empaque</span><button type="button" class="btn sm ghost danger" data-act="quitarFila">Quitar</button></div>'; }
FORMS.recetas = function (id, base) {
  var prev = id ? RCT(id) : null;
  var r = prev || base || { nombre: '', presentacion: '', destino: 'PT', unidad: 'und', rendimiento: '', vidaUtil: '', almacenamiento: TP.ALMAC[0], ingredientes: [{}], pasos: [{}], empaques: [{}], obs: '' };
  var dest = TP.destinoReceta(r), uni = unidadRct(r);
  openModal(prev ? 'Corregir receta' : 'Nueva receta', '<form id="fRct" data-id="' + esc(id || '') + '" onsubmit="return false">' + (prev ? '<p class="hint">Código del producto: ' + cod(r) + '. Los cambios aplican a las producciones futuras; las ya registradas conservan su fórmula.</p>' : '') + '<div class="grid">' +
    fld('Nombre del producto o mezcla', '<input id="r_nombre" value="' + esc(r.nombre) + '" placeholder="Ej.: Salsa especial de la casa">', 'span2 req') + fld('Presentación', '<input id="r_pres" value="' + esc(r.presentacion) + '" placeholder="Ej.: Paquete × 5 und · o Bidón × 10 kg">', 'span2') +
    fld('Destino de la receta', '<select id="r_dest" data-chg="rctDestino">' + TP.DESTINOS_RCT.map(function (d) { return opt(d, TP.DESTINOS_LBL[d], dest); }).join('') + '</select><small>Si vuelve como materia prima, podrá usarla como ingrediente en otras recetas.</small>', 'span2 req') +
    fld('Rinde por tanda', '<input id="r_rend" type="number" min="0.001" step="any" inputmode="decimal" value="' + esc(r.rendimiento) + '"><small>Cantidad que sale de una tanda.</small>', 'req') +
    fld('Unidad de rendimiento', '<select id="r_uni">' + TP.UNIDADES.map(function (u) { return opt(u, u, uni); }).join('') + '</select><small>Use kg, L o g para mezclas/salsas; und para piezas.</small>', 'req') +
    fld('Vida útil (días)', '<input id="r_vida" type="number" min="0" step="1" inputmode="numeric" value="' + esc(r.vidaUtil) + '"><small>Calcula el vencimiento de cada lote.</small>') +
    fld('Almacenamiento', '<select id="r_alm">' + TP.ALMAC.slice(0, 3).map(function (a) { return opt(a, a, r.almacenamiento); }).join('') + '</select>') +
    fld('Peso por unidad (g)', '<input id="r_peso" type="number" min="0" step="any" inputmode="decimal" value="' + esc(r.pesoUnidad || '') + '" placeholder="Opcional (para costos por kg)">') +
    (puedeReg('costos') ? fld('Precio de venta unitario', '<input id="r_pv" type="number" min="0" step="any" inputmode="decimal" value="' + esc(r.precioVenta || '') + '" placeholder="0">') + fld('IVA venta (%)', '<input id="r_iva" type="number" min="0" max="100" step="any" value="' + esc(r.ivaVenta || '') + '" placeholder="0">') : '') + '</div>' +
    '<h3 class="sec">Ingredientes por tanda</h3><p class="hint">Puede seleccionar materias primas compradas o recetas marcadas como semielaborado (ej. salsas).</p><div class="rows" id="r_ing">' + (r.ingredientes.length ? r.ingredientes : [{}]).map(function (it) { return ingRow(it, id || ''); }).join('') + '</div><button type="button" class="btn sm addrow" data-act="agregarFila" data-k="ing">Agregar ingrediente</button>' +
    '<h3 class="sec">Paso a paso del proceso</h3><p class="hint">Marque PCC en los puntos críticos de control (cocción, horneado, enfriamiento, detector de metales…). En producción será obligatorio registrar el valor medido.</p><div class="rows pasos" id="r_pasos">' + (r.pasos.length ? r.pasos : [{}]).map(pasoRow).join('') + '</div><button type="button" class="btn sm addrow" data-act="agregarFila" data-k="paso">Agregar paso</button>' +
    '<div id="r_emp_box"><h3 class="sec">Empaque del producto <span class="muted" id="r_emp_opc" style="font-weight:400;text-transform:none">' + (dest === 'MP' ? '(opcional para mezclas internas)' : '') + '</span></h3><p class="hint">Cuántas unidades van en cada empaque. Ej.: bolsa = 5 und; caja = 100 und. Si es salsa interna sin empaque final, déjelo vacío.</p><div class="rows" id="r_emp">' + (r.empaques && r.empaques.length ? r.empaques : [{}]).map(empRow).join('') + '</div><button type="button" class="btn sm addrow" data-act="agregarFila" data-k="emp">Agregar empaque</button></div>' +
    '<h3 class="sec">Observaciones</h3><textarea id="r_obs" rows="2" placeholder="Alérgenos del producto final, notas de formulación…">' + esc(r.obs || '') + '</textarea>' + motivoHTML(prev) + '</form>',
    { wide: true, footer: '<button class="btn pri" data-act="guardarRct" data-id="' + (id || '') + '">Guardar receta</button>' });
};
function guardarRct(b) {
  var prev = b.dataset.id ? RCT(b.dataset.id) : null;
  var ingredientes = $$('#r_ing .dr').map(function (d) {
    var v = $('.ri_m', d).value, q = $('.ri_q', d).value;
    if (!v) return null;
    return v.indexOf('R:') === 0 ? { insumoId: '', recetaId: v.slice(2), cantidad: q } : { insumoId: v.indexOf('I:') === 0 ? v.slice(2) : v, recetaId: '', cantidad: q };
  }).filter(Boolean);
  var rec = { nombre: $('#r_nombre').value, presentacion: $('#r_pres').value, destino: $('#r_dest').value, unidad: $('#r_uni').value, rendimiento: $('#r_rend').value, vidaUtil: $('#r_vida').value, almacenamiento: $('#r_alm').value, pesoUnidad: $('#r_peso') ? $('#r_peso').value : (prev && prev.pesoUnidad || ''), obs: $('#r_obs').value,
    ingredientes: ingredientes,
    pasos: $$('#r_pasos .dr').map(function (d) { return { texto: $('.rp_t', d).value, parametro: $('.rp_p', d).value, requisito: $('.rp_req', d) ? $('.rp_req', d).value : '', tipoControl: $('.rp_tc', d) ? $('.rp_tc', d).value : '', valMin: $('.rp_min', d) ? $('.rp_min', d).value : '', valMax: $('.rp_max', d) ? $('.rp_max', d).value : '', pcc: $('.rp_c', d).checked }; }).filter(function (p) { return p.texto.trim(); }),
    empaques: $$('#r_emp .dr').map(function (d) { return { insumoId: $('.re_m', d).value, upe: $('.re_u', d).value }; }).filter(function (e) { return e.insumoId; }) };
  if ($('#r_pv')) { rec.precioVenta = $('#r_pv').value; rec.ivaVenta = $('#r_iva').value; }
  var sinCant = rec.ingredientes.filter(function (i) { return !(num(i.cantidad) > 0); })[0];
  if (sinCant) return err('Escriba la cantidad por tanda de ' + (sinCant.recetaId ? nomRct(sinCant.recetaId) : nomIns(sinCant.insumoId)) + '.');
  if (guardarRegistro('recetas', rec, prev)) closeModal();
}
function verRct(id) {
  var r = RCT(id), u = unidadRct(r), disp = stockPT(r.id);
  openModal('Ficha técnica · ' + r.nombre, '<div class="sumbar"><div><span>Código</span><b>' + esc(r.codigo || 'por asignar') + '</b></div><div><span>Destino</span><b>' + esc(TP.DESTINOS_LBL[TP.destinoReceta(r)]) + '</b></div><div><span>Rinde por tanda</span><b>' + fmtN(r.rendimiento) + ' ' + esc(u) + '</b></div><div><span>Vida útil</span><b>' + (r.vidaUtil ? fmtN(r.vidaUtil) + ' días' : '—') + '</b></div><div><span>Disponible</span><b>' + fmtN(disp) + ' ' + esc(u) + '</b></div></div>' +
    '<p class="hint">' + esc(r.presentacion || '') + ' · ' + esc(r.almacenamiento || '') + '</p>' +
    '<h3 class="sec">Formulación</h3>' + tabla([{ h: 'Código' }, { h: 'Ingrediente' }, { h: 'Por tanda', c: 'num' }, { h: 'Por 1 ' + esc(u) + ' de producto', c: 'num' }, { h: 'Alérgenos' }], r.ingredientes.map(function (i) {
      if (i.recetaId) {
        var sub = RCT(i.recetaId), su = unidadRct(sub);
        return { c: [cod(sub || {}), '<b>' + esc(sub ? sub.nombre : '(receta eliminada)') + '</b> ' + pill('Semielaborado', 'info'), fmtN(i.cantidad) + ' ' + esc(su), fmtN(i.cantidad / (num(r.rendimiento) || 1)) + ' ' + esc(su), esc(sub && sub.obs || 'Ver ficha')] };
      }
      var m = INS(i.insumoId);
      return { c: [cod(m || {}), esc(m ? m.nombre : '(eliminado)'), fmtN(i.cantidad) + ' ' + esc(m ? m.unidad : ''), fmtN(i.cantidad / (num(r.rendimiento) || 1)) + ' ' + esc(m ? m.unidad : ''), esc(m && m.alergenos || '—')] };
    })) +
    '<h3 class="sec">Proceso y control de calidad</h3><div class="steps">' + (r.pasos.map(function (p, i) {
      var rng = p.valMin || p.valMax ? (' · Rango: ' + (p.valMin || '—') + ' a ' + (p.valMax || '—')) : '';
      return '<div class="step" style="grid-template-columns:34px minmax(0,1fr) auto"><div class="sn">' + (i + 1) + '</div><div><div class="st">' + esc(p.texto) + (p.tipoControl ? ' ' + pill(p.tipoControl, '') : '') + '</div>' + (p.parametro ? '<div class="sub">Parámetro: ' + esc(p.parametro) + '</div>' : '') + (p.requisito || rng ? '<div class="sub">Calidad: ' + esc(p.requisito || '') + '<span class="mono">' + esc(rng) + '</span></div>' : '') + '</div>' + (p.pcc ? pill('PCC', 'bad') : '<span></span>') + '</div>';
    }).join('') || '<p class="muted" style="padding:12px;margin:0">Sin pasos registrados.</p>') + '</div>' +
    (verCostos() && TP.COST ? (function () { var cr = TP.COST.costoReceta(S.D, r); return '<h3 class="sec">Costo teórico estimado</h3><div class="sumbar"><div><span>Ingredientes + empaque / ' + esc(u) + '</span><b>' + copU(cr.unidad) + '</b></div><div><span>Costo por tanda</span><b>' + cop(cr.tanda) + '</b></div><div><span>Precio venta</span><b>' + (num(r.precioVenta) ? cop(r.precioVenta) : '—') + '</b></div></div>'; })() : '') +
    '<h3 class="sec">Empaque</h3>' + ((r.empaques || []).length ? tabla([{ h: 'Empaque' }, { h: 'Nivel' }, { h: 'Cantidad por empaque', c: 'num' }], r.empaques.map(function (e) { var m = INS(e.insumoId); return { c: [esc(m ? m.nombre : '') + ' ' + cod(m || {}), esc(m ? m.tipo : ''), fmtN(e.upe) + ' ' + esc(u)] }; })) : '<p class="muted">Sin empaques configurados.</p>') +
    (r.obs ? '<h3 class="sec">Observaciones</h3><p>' + esc(r.obs) + '</p>' : '') + infoRegistro(r), { wide: true, footer: disp > 0 ? '<button class="btn" data-act="bajaReceta" data-id="' + r.id + '">Dar de baja</button>' : '' });
}
