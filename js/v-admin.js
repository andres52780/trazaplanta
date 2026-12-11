/* =====================================================================
   TrazaPlanta · ADMINISTRACIÓN (solo administrador general)
   Panel maestro de plantas, actividad diaria y usuarios.
   ===================================================================== */
'use strict';
var ADM = { resumen: null, cargando: false, error: '', usuarios: null, cargandoU: false, errorU: '', actividad: null, cargandoA: false };

function plantasAdmin() { return ADM.resumen ? ADM.resumen.plantas : (S.ses.plantas || []); }
function cargarResumen() {
  if (ADM.cargando) return;
  ADM.cargando = true;
  adminApi('resumen').then(function (d) { ADM.resumen = d; ADM.t = Date.now(); ADM.error = ''; }, function (e) { ADM.error = e.message; })
    .then(function () { ADM.cargando = false; if (S.view === 'maestro' && !modalAbierto()) pintarMaestro(); });
}
function urlApp() { return CFG.APP_URL || (location.origin + location.pathname.replace(/index\.html$/, '')); }

/* ---------------------------------------------------------------------
   PANEL MAESTRO
   --------------------------------------------------------------------- */
V.maestro = {
  planta: false,
  shell: function () {
    return head('Administración', 'Panel maestro', 'Todas las plantas de sus clientes en un solo lugar: cuándo entraron por última vez, qué días registraron información y quién está atrasado.', '<button class="btn" data-act="admRecargar">Actualizar</button><button class="btn pri" data-act="formPlanta">Nueva planta</button>') + '<div id="adm"><div class="cargando">Cargando información de las plantas…</div></div>';
  },
  after: function () { if (ADM.resumen) pintarMaestro(); if (!ADM.resumen || Date.now() - (ADM.t || 0) > 60000) cargarResumen(); }
};
function calendario(p, hoy) {
  var h = '';
  for (var i = 29; i >= 0; i--) {
    var f = TP.sumarDias(hoy, -i), d = p.dias[f];
    var cls = d ? (d.registros > 0 ? 'r' : 'a') : '';
    var tit = fmtD(f) + ': ' + (d ? d.aperturas + ' aperturas, ' + d.registros + ' registros · ' + d.usuarios.join(', ') : 'sin actividad');
    h += '<i class="' + cls + (i === 0 ? ' h' : '') + '" title="' + esc(tit) + '"></i>';
  }
  return '<div class="cal" role="img" aria-label="Actividad de los últimos 30 días">' + h + '</div>';
}
function pillRegistro(p, umbral) {
  if (p.diasSinRegistro === null) return pill('Sin registros recientes', 'bad');
  if (p.diasSinRegistro === 0) return pill('Registró hoy', 'ok');
  return pill('Hace ' + p.diasSinRegistro + (p.diasSinRegistro === 1 ? ' día' : ' días'), p.diasSinRegistro > umbral ? 'bad' : p.diasSinRegistro > 1 ? 'warn' : 'ok');
}
function pintarMaestro() {
  var el = $('#adm'); if (!el) return;
  if (!ADM.resumen) { el.innerHTML = ADM.error ? empty('No se pudo cargar el panel: ' + esc(ADM.error), '<button class="btn" data-act="admRecargar">Intentar de nuevo</button>') : '<div class="cargando">Cargando información de las plantas…</div>'; return; }
  var R = ADM.resumen, ps = R.plantas, activas = ps.filter(function (p) { return p.activa; });
  var hoyReg = activas.filter(function (p) { return p.diasSinRegistro === 0; }).length;
  var atras = activas.filter(function (p) { return p.diasSinRegistro === null || p.diasSinRegistro > R.umbral; });
  var html = '<div class="kpis"><div class="kpi"><span>Plantas activas</span><b>' + activas.length + '</b><small>' + (ps.length - activas.length) + ' desactivadas</small></div>' +
    '<div class="kpi"><span>Usuarios de planta</span><b>' + activas.reduce(function (s, p) { return s + p.usuariosActivos; }, 0) + '</b><small>activos</small></div>' +
    '<div class="kpi"><span>Registraron hoy</span><b>' + hoyReg + '</b><small>de ' + activas.length + ' plantas</small></div>' +
    '<div class="kpi"><span>Atrasadas</span><b class="' + (atras.length ? 'bad' : '') + '">' + atras.length + '</b><small>más de ' + R.umbral + ' días sin registrar</small></div></div>';
  if (!ps.length) html += empty('Aún no hay plantas. Cree la primera planta de un cliente y luego sus usuarios.', '<button class="btn pri" data-act="formPlanta">Crear la primera planta</button>');
  else html += '<section class="card" style="margin-bottom:18px"><header><h2>Plantas</h2><div class="leyenda"><span><i></i>Sin actividad</span><span><i class="a"></i>Abrió el programa</span><span><i class="r"></i>Registró información</span></div></header>' +
    tabla([{ h: 'Planta' }, { h: 'Usuarios', c: 'num' }, { h: 'Última entrada' }, { h: 'Último registro' }, { h: 'Últimos 30 días' }, { h: 'Registros 30 d', c: 'num' }, { c: 'act col' }],
      ps.map(function (p) {
        return { cls: p.activa ? '' : 'anul', c: ['<b>' + esc(p.nombre) + '</b><div class="sub">' + esc([p.ciudad, p.nit ? 'NIT ' + p.nit : ''].filter(Boolean).join(' · ')) + '</div>' + (p.activa ? '' : pill('Desactivada', 'bad')),
          p.usuariosActivos + (p.usuarios > p.usuariosActivos ? ' <span class="sub">(' + p.usuarios + ')</span>' : ''),
          p.ultimaFecha ? fmtD(p.ultimaFecha) + (p.ultimaHora ? ' ' + esc(p.ultimaHora) : '') + '<div class="sub">' + esc(p.ultimoUsuario || '') + (p.ultimoUsuario ? ' · ' : '') + hace(p.ultimaFecha) + '</div>' : '<span class="muted">Nunca</span>',
          pillRegistro(p, R.umbral), calendario(p, R.hoy), fmtN(p.registros30),
          (p.activa ? '<button class="btn sm pri" data-act="abrirPlanta" data-id="' + p.id + '">Abrir planta</button>' : '') + '<button class="btn sm ghost" data-act="verActividad" data-id="' + p.id + '">Actividad</button><button class="btn sm ghost" data-act="formPlanta" data-id="' + p.id + '">Editar</button>' + (p.enlace ? '<a class="btn sm ghost" href="' + esc(p.enlace) + '" target="_blank" rel="noopener">Hoja en Drive</a>' : '')] };
      })) + '</section>';
  var f = F('maestro');
  html += '<section class="card" style="margin-bottom:18px" id="actividad"><header><h2>Actividad diaria por usuario</h2><span class="sub">Una fila por persona y por día</span></header><div class="bd">' +
    '<div class="toolbar"><select data-f="pl" aria-label="Planta"><option value="">Todas las plantas</option>' + ps.map(function (p) { return opt(p.id, p.nombre, f.pl); }).join('') + '</select><label class="dt">Desde <input type="date" data-f="desde" value="' + esc(f.desde) + '"></label><label class="dt">Hasta <input type="date" data-f="hasta" value="' + esc(f.hasta) + '"></label><button class="btn sm pri" data-act="admActividad">Consultar</button><span class="grow"></span>' + TBLBTN + '</div><div id="tbl">' + tablaActividad() + '</div></div></section>' +
    '<section class="card"><header><h2>Alerta de inactividad</h2></header><div class="bd"><form onsubmit="return false" style="display:flex;flex-wrap:wrap;gap:10px;align-items:flex-end">' + fld('Días sin registrar para marcar una planta como atrasada', '<input type="number" id="adm_umbral" min="1" max="60" value="' + R.umbral + '" style="max-width:140px">') + '<button class="btn" data-act="admUmbral">Guardar</button></form></div></section>' +
    '<section class="card" style="margin-top:18px"><header><h2>Correos de alertas sanitarias y calidad</h2></header><div class="bd"><p class="hint" style="margin-top:0">Reciben correo automático ante lotes rechazados, desviaciones de temperatura o humedad ambiental, vehículos rechazados, recalls y PQRS.</p><form onsubmit="return false" style="display:flex;flex-wrap:wrap;gap:10px;align-items:flex-end">' + fld('Correos electrónicos (separados por coma)', '<input id="adm_correos" value="' + esc(R.correos || '') + '" placeholder="calidad@planta.com, direccion@planta.com" style="min-width:290px">') + '<button class="btn" data-act="admCorreos">Guardar correos</button></form></div></section>';
  el.innerHTML = html;
  if (!ADM.actividad && !ADM.cargandoA) consultarActividad();
}
function tablaActividad() {
  if (ADM.cargandoA) return '<div class="cargando">Consultando…</div>';
  if (!ADM.actividad) return '<div class="cargando">Pulse «Consultar».</div>';
  if (!ADM.actividad.length) return empty('No hay actividad en esas fechas.');
  return '<p class="count">' + ADM.actividad.length + ' registros de actividad</p>' + tabla([{ h: 'Fecha' }, { h: 'Persona' }, { h: 'Horario' }, { h: 'Veces que abrió', c: 'num' }, { h: 'Registros', c: 'num' }, { h: 'Qué registró' }],
    ADM.actividad.map(function (a) { return { id: a.clave || (a.fecha + '|' + a.usuario), c: [fmtD(a.fecha), '<b>' + esc(a.nombre) + '</b> <span class="sub mono">' + esc(a.usuario) + '</span><div class="sub">' + esc(a.planta || (a.plantaId === '*' ? 'Administración' : '')) + ' · ' + esc(TP.ROLES[a.rol] || a.rol) + '</div>', '<span class="nowrap">' + esc(a.primera) + ' – ' + esc(a.ultima) + '</span>', a.aperturas, a.registros ? '<b>' + a.registros + '</b>' : '<span class="muted">0</span>', esc(TP.detalleTxt(a.detalle)) || '<span class="muted">Solo consultó</span>'] }; }), { sel: true });
}
function consultarActividad() {
  var f = F('maestro'); ADM.cargandoA = true; var t = $('#adm #tbl'); if (t) t.innerHTML = tablaActividad();
  adminApi('actividad', { desde: f.desde, hasta: f.hasta, plantaId: f.pl }).then(function (d) { ADM.actividad = d; }, function (e) { ADM.actividad = null; toast(e.message, 'bad'); })
    .then(function () { ADM.cargandoA = false; var t2 = $('#adm #tbl'); if (t2) t2.innerHTML = tablaActividad(); });
}
function formPlanta(id) {
  var p = id ? plantasAdmin().filter(function (x) { return x.id === id; })[0] : null;
  p = p || { nombre: '', nit: '', ciudad: '', direccion: '', contacto: '', telefono: '', activa: true };
  openModal(id ? 'Editar planta' : 'Nueva planta', '<form id="fPl" onsubmit="return false"><p class="hint">' + (id ? 'Los cambios se reflejan para todos los usuarios de la planta.' : 'Se creará una hoja de Google Sheets propia para esta planta dentro de su carpeta TrazaPlanta en Drive.') + '</p><div class="grid">' +
    fld('Nombre de la planta o del cliente', '<input id="pl_nombre" value="' + esc(p.nombre) + '" placeholder="Ej.: Lácteos San José · Planta Chía">', 'span2 req') + fld('NIT', '<input id="pl_nit" value="' + esc(p.nit) + '">') + fld('Ciudad', '<input id="pl_ciudad" value="' + esc(p.ciudad) + '">') +
    fld('Dirección', '<input id="pl_dir" value="' + esc(p.direccion || '') + '" placeholder="Calle / Carrera / Parque industrial">', 'span2') +
    fld('Persona de contacto', '<input id="pl_contacto" value="' + esc(p.contacto) + '">') + fld('Teléfono', '<input id="pl_tel" type="tel" value="' + esc(p.telefono) + '">') +
    (id ? fld('Estado', '<select id="pl_activa">' + opt('1', 'Activa', p.activa ? '1' : '0') + opt('0', 'Desactivada: sus usuarios no pueden entrar', p.activa ? '1' : '0') + '</select>', 'span2') : '') + '</div></form>',
    { footer: '<button class="btn pri" data-act="guardarPlanta" data-id="' + (id || '') + '">' + (id ? 'Guardar' : 'Crear planta') + '</button>' });
}
function guardarPlanta(b) {
  var id = b.dataset.id, datos = { id: id || undefined, nombre: $('#pl_nombre').value, nit: $('#pl_nit').value, ciudad: $('#pl_ciudad').value, direccion: $('#pl_dir').value, contacto: $('#pl_contacto').value, telefono: $('#pl_tel').value, activa: id ? $('#pl_activa').value === '1' : true };
  if (!datos.nombre.trim()) return err('Escriba el nombre de la planta.', '#pl_nombre');
  b.disabled = true; b.textContent = id ? 'Guardando…' : 'Creando la hoja en Drive…';
  adminApi('planta', { planta: datos }).then(function (p) {
    closeModal(); toast(id ? 'Planta actualizada.' : 'Planta creada: ' + p.nombre, 'ok');
    ADM.resumen = null; cargarResumen(); ping(false);
    if (!id) confirmBox('La planta <b>' + esc(p.nombre) + '</b> quedó creada. ¿Desea crear ahora el usuario de la persona que va a llenar los registros?', function () { formUsuario(null, p.id); }, 'Crear usuario');
  }, function (e) { b.disabled = false; b.textContent = id ? 'Guardar' : 'Crear planta'; err(e.message); });
}

/* ---------------------------------------------------------------------
   USUARIOS
   --------------------------------------------------------------------- */
V.usuarios = {
  planta: false,
  shell: function () {
    var f = F();
    return head('Administración', 'Usuarios', 'Cree el acceso de cada persona y elija su nivel. Al crear un usuario recibirá un mensaje listo para enviar por WhatsApp o correo con el enlace de instalación y la clave temporal.', '<button class="btn pri" data-act="formUsuario">Nuevo usuario</button>') +
      '<div class="toolbar"><select data-f="pl" aria-label="Planta"><option value="">Todas las plantas</option>' + plantasAdmin().map(function (p) { return opt(p.id, p.nombre, f.pl); }).join('') + '</select><input type="search" class="w-search" data-f="q" value="' + esc(f.q) + '" placeholder="Buscar por nombre o usuario" aria-label="Buscar">' + '<label class="dt"><input type="checkbox" data-f="inac"' + (f.inac ? ' checked' : '') + '> Mostrar desactivados</label><span class="grow"></span>' + TBLBTN + '</div><div id="tbl"></div>';
  },
  after: function () { if (!ADM.usuarios) cargarUsuarios(); if (!ADM.resumen) cargarResumen(); },
  table: function () {
    if (!ADM.usuarios) return ADM.errorU ? empty('No se pudo cargar: ' + esc(ADM.errorU), '<button class="btn" data-act="cargarUsuarios">Intentar de nuevo</button>') : '<div class="cargando">Cargando usuarios…</div>';
    var f = F(), q = f.q.trim().toLowerCase();
    var rows = ADM.usuarios.filter(function (u) { return (f.inac || u.activo) && (!f.pl || u.plantaId === f.pl) && (!q || (u.nombre + ' ' + u.usuario).toLowerCase().indexOf(q) >= 0); });
    if (!rows.length) return empty('No hay usuarios que coincidan.');
    return '<p class="count">' + rows.length + ' usuarios</p>' + tabla([{ h: 'Usuario' }, { h: 'Nombre' }, { h: 'Nivel' }, { h: 'Planta' }, { h: 'Estado' }, { h: 'Último ingreso' }, { c: 'act' }],
      rows.map(function (u) {
        var es = u.usuario === yo().usuario;
        return { id: u.usuario, cls: u.activo ? '' : 'anul', c: ['<span class="mono">' + esc(u.usuario) + '</span>', '<b>' + esc(u.nombre) + '</b><div class="sub">' + esc(u.correo || '') + '</div>', esc(TP.ROLES[u.rol] || u.rol) + '<div class="sub">' + esc(resumenPermisos(u)) + '</div>', esc(u.planta || '—'),
          (u.activo ? pill('Activo', 'ok') : pill('Desactivado', 'bad')) + (u.cambiarClave && u.activo ? '<div class="pills">' + pill('Clave temporal', 'warn') + '</div>' : ''),
          u.ultimoIngreso ? fmtDH(u.ultimoIngreso) + '<div class="sub">' + hace(u.ultimoIngreso) + '</div>' : '<span class="muted">Nunca ha entrado</span>',
          '<button class="btn sm ghost" data-act="formUsuario" data-u="' + esc(u.usuario) + '">Editar</button><button class="btn sm ghost" data-act="restablecer" data-u="' + esc(u.usuario) + '">Restablecer clave</button>' + (es ? '' : '<button class="btn sm ghost' + (u.activo ? ' danger' : '') + '" data-act="activarUsuario" data-u="' + esc(u.usuario) + '">' + (u.activo ? 'Desactivar' : 'Activar') + '</button>')] };
      }), { sel: true });
  }
};
function cargarUsuarios() {
  if (ADM.cargandoU) return; ADM.cargandoU = true;
  adminApi('usuarios').then(function (d) { ADM.usuarios = d; ADM.errorU = ''; }, function (e) { ADM.errorU = e.message; })
    .then(function () { ADM.cargandoU = false; if (S.view === 'usuarios') refresh(); });
}
function sugerirUsuario(nombre) {
  var s = String(nombre || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9 ]/g, '').trim().split(/\s+/);
  if (!s[0]) return '';
  return (s[0] + (s[1] ? '.' + s[1] : '')).slice(0, 30);
}
var PRESETS = {
  completo: { t: 'Acceso completo', p: function () { var o = {}; TP.MODULOS.forEach(function (m) { o[m.k] = m.soloVer ? 'v' : 'e'; }); return o; } },
  operacion: { t: 'Operación (sin costos)', p: function () { var o = {}; TP.MODULOS.forEach(function (m) { o[m.k] = m.k === 'costos' ? 'n' : (m.soloVer ? 'v' : 'e'); }); return o; } },
  calidad: { t: 'Calidad y sanitario', p: { insumos: 'v', proveedores: 'e', clientes: 'v', recetas: 'e', recepcion: 'e', produccion: 'e', empaque: 'e', despacho: 'v', pedidos: 'v', inventario: 'e', trazabilidad: 'v', condiciones: 'e', evaluaciones: 'e', temperaturas: 'e', vehiculos: 'e', recall: 'e', pqrs: 'e', costos: 'n' } },
  produccion: { t: 'Producción y empaque', p: { insumos: 'v', proveedores: 'v', clientes: 'n', recetas: 'v', recepcion: 'e', produccion: 'e', empaque: 'e', despacho: 'v', pedidos: 'v', inventario: 'e', trazabilidad: 'v', condiciones: 'e', evaluaciones: 'v', temperaturas: 'e', vehiculos: 'v', recall: 'n', pqrs: 'n', costos: 'n' } },
  comercial: { t: 'Comercial y despachos', p: { insumos: 'n', proveedores: 'n', clientes: 'e', recetas: 'v', recepcion: 'n', produccion: 'n', empaque: 'n', despacho: 'e', pedidos: 'e', inventario: 'v', trazabilidad: 'v', condiciones: 'n', evaluaciones: 'n', temperaturas: 'n', vehiculos: 'e', recall: 'n', pqrs: 'e', costos: 'n' } },
  costos: { t: 'Costos y finanzas', p: { insumos: 'v', proveedores: 'v', clientes: 'v', recetas: 'v', recepcion: 'v', produccion: 'v', empaque: 'v', despacho: 'v', pedidos: 'v', inventario: 'v', trazabilidad: 'v', condiciones: 'v', evaluaciones: 'v', temperaturas: 'v', vehiculos: 'v', recall: 'v', pqrs: 'v', costos: 'e' } },
  lectura: { t: 'Solo consulta', p: function () { var o = {}; TP.MODULOS.forEach(function (m) { o[m.k] = m.k === 'costos' ? 'n' : 'v'; }); return o; } }
};
function resumenPermisos(u) {
  if (u.rol === 'super') return 'Acceso total';
  var pm = TP.permisosDe(u), activos = TP.MODULOS.filter(function (m) { return pm[m.k] !== 'n'; });
  if (activos.length === TP.MODULOS.length) return 'Todos los módulos';
  var extra = pm.costos === 'n' ? ' · sin costos' : ' · con costos';
  return activos.length + ' de ' + TP.MODULOS.length + ' módulos' + extra;
}
function gridPermisos(u) {
  var pm = TP.permisosDe(u), gr = {};
  TP.MODULOS.forEach(function (m) { gr[m.g] = gr[m.g] || []; gr[m.g].push(m); });
  return '<div id="us_permw"' + (u.rol === 'super' ? ' hidden' : '') + ' style="grid-column:1/-1;margin-top:8px">' +
    '<div style="display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin-bottom:8px"><b style="font-size:13px">Permisos por módulo</b><span class="grow"></span>' +
    Object.keys(PRESETS).map(function (k) { return '<button type="button" class="btn sm ghost" data-act="presetPermisos" data-k="' + k + '">' + PRESETS[k].t + '</button>'; }).join('') + '</div>' +
    '<div class="perm-grid">' + Object.keys(gr).map(function (g) {
      return '<div class="perm-g"><div class="perm-gh">' + esc(g) + '</div>' + gr[g].map(function (m) {
        var v = pm[m.k];
        return '<div class="perm-r"><span>' + esc(m.t) + '</span><select class="perm-s" data-mod="' + m.k + '">' +
          (m.soloVer ? '' : opt('e', 'Registrar', v)) + opt('v', 'Solo ver', v) + opt('n', 'Sin acceso', v) + '</select></div>';
      }).join('') + '</div>';
    }).join('') + '</div></div>';
}
Object.assign(ACT_EXT, {
  presetPermisos: function (b) {
    var pr = PRESETS[b.dataset.k]; if (!pr) return;
    var p = typeof pr.p === 'function' ? pr.p() : pr.p;
    $$('#us_permw .perm-s').forEach(function (s) {
      var k = s.dataset.mod, v = p[k] || 'n';
      if (s.querySelector('option[value="' + v + '"]')) s.value = v;
      else if (v === 'e' && s.querySelector('option[value="v"]')) s.value = 'v';
    });
  }
});
Object.assign(CHG_EXT, {
  rolUsuario: function (el) {
    $('#us_plw').hidden = el.value === 'super';
    if ($('#us_permw')) $('#us_permw').hidden = el.value === 'super';
  }
});
function formUsuario(usuario, plantaId) {
  var u = usuario ? (ADM.usuarios || []).filter(function (x) { return x.usuario === usuario; })[0] : null;
  u = u || { usuario: '', nombre: '', rol: 'usuario', plantaId: plantaId || F('usuarios').pl || '', correo: '', activo: true, permisos: {} };
  var ps = plantasAdmin().filter(function (p) { return p.activa !== false || p.id === u.plantaId; });
  openModal(usuario ? 'Editar usuario' : 'Nuevo usuario', '<form id="fUs" onsubmit="return false"><div class="grid">' +
    fld('Nombre completo de la persona', '<input id="us_nombre" value="' + esc(u.nombre) + '"' + (usuario ? '' : ' data-inp="sugerirUsuario"') + '>', 'span2 req') +
    fld('Usuario para entrar', '<input id="us_usuario" class="mono" value="' + esc(u.usuario) + '" autocapitalize="none" autocomplete="off" spellcheck="false"' + (usuario ? ' readonly' : '') + '><small>' + (usuario ? 'El usuario no se puede cambiar.' : 'Minúsculas, sin espacios ni tildes. Ej.: juan.perez') + '</small>', 'req') +
    fld('Correo (opcional)', '<input id="us_correo" type="email" value="' + esc(u.correo) + '">') +
    fld('Nivel', '<select id="us_rol" data-chg="rolUsuario">' + opt('usuario', 'Usuario de planta: registra, no corrige', u.rol) + opt('jefe', 'Jefe de calidad: registra y corrige en su planta', u.rol) + opt('super', 'Administrador general: ve y corrige todo', u.rol) + '</select>', 'span2 req') +
    '<label class="fld span2 req" id="us_plw"' + (u.rol === 'super' ? ' hidden' : '') + '><span>Planta</span><select id="us_planta"><option value="">Seleccione la planta…</option>' + ps.map(function (p) { return opt(p.id, p.nombre, u.plantaId); }).join('') + '</select></label>' +
    gridPermisos(u) +
    '</div></form>', { footer: '<button class="btn pri" data-act="guardarUsuario" data-u="' + esc(usuario || '') + '">' + (usuario ? 'Guardar' : 'Crear usuario') + '</button>', wide: true });
}
function guardarUsuario(b) {
  var nuevo = !b.dataset.u, rol = $('#us_rol').value, perms = {};
  if (rol !== 'super') $$('#us_permw .perm-s').forEach(function (s) { perms[s.dataset.mod] = s.value; });
  var datos = { usuario: $('#us_usuario').value.trim().toLowerCase(), nombre: $('#us_nombre').value, rol: rol, plantaId: rol === 'super' ? '*' : $('#us_planta').value, correo: $('#us_correo').value, permisos: perms };
  if (!nuevo) { var prev = (ADM.usuarios || []).filter(function (x) { return x.usuario === b.dataset.u; })[0]; datos.activo = prev ? prev.activo : true; }
  if (!datos.nombre.trim()) return err('Escriba el nombre de la persona.', '#us_nombre');
  if (rol !== 'super' && !datos.plantaId) return err('Seleccione la planta.', '#us_planta');
  b.disabled = true;
  adminApi('usuario', { nuevo: nuevo, usuario: datos }).then(function (r) {
    ADM.usuarios = null; cargarUsuarios();
    if (nuevo) mensajeAcceso(r.usuario, r.clave, false); else { closeModal(); toast('Usuario actualizado.', 'ok'); }
  }, function (e) { b.disabled = false; err(e.message); });
}
function mensajeAcceso(u, clave, restablecida) {
  var planta = u.planta && u.planta !== 'Todas' ? u.planta : 'su empresa';
  var txt = 'Hola, ' + u.nombre + '.\n\n' + (restablecida ? 'Su clave de TrazaPlanta fue restablecida.\n\n' : 'Este es su acceso a TrazaPlanta, el sistema de trazabilidad de ' + planta + '.\n\n') +
    '1. Abra este enlace en su computador o celular:\n   ' + urlApp() + '\n' +
    (restablecida ? '' : '2. Pulse el botón «Instalar TrazaPlanta» para dejarlo como programa en su equipo.\n') +
    (restablecida ? '2' : '3') + '. Entre con estos datos:\n   Usuario: ' + u.usuario + '\n   Clave temporal: ' + clave + '\n   El programa le pedirá crear su propia clave al entrar.\n\n' +
    'Si necesita ayuda, escriba a ' + (CFG.SOPORTE || 'su administrador') + '.';
  openModal(restablecida ? 'Clave restablecida' : 'Usuario creado', '<p class="hint">Copie este mensaje y envíelo a la persona por WhatsApp o correo. La clave temporal no se vuelve a mostrar.</p><pre class="mensaje" id="msjAcceso">' + esc(txt) + '</pre>',
    { footer: '<button class="btn pri" data-act="copiarMensaje">Copiar mensaje</button>', nofocus: true });
  S.msjAcceso = txt;
}
