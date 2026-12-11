/* =====================================================================
   TrazaPlanta · INICIO DE SESIÓN, MI CUENTA, INSTALACIÓN Y GUÍA
   ===================================================================== */
'use strict';

// ---------- Instalación como programa
function esInstalada() { try { return window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true; } catch (e) { return false; } }
function plataforma() {
  var ua = navigator.userAgent || '';
  if (/iPhone|iPad|iPod/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)) return 'ios';
  if (/Android/i.test(ua)) return 'android';
  return 'pc';
}
function bloqueInstalar(compacto) {
  if (esInstalada()) return compacto ? '' : '<p class="muted" style="margin:0">TrazaPlanta ya está instalada en este equipo. Ábrala desde su icono.</p>';
  var pasos;
  if (S.installEvt) return '<div class="instalar"><b>Instale TrazaPlanta en este equipo</b><span class="muted" style="font-size:14px">Quedará con su propio icono, como cualquier programa, y abrirá más rápido.</span><button class="btn pri big wide" data-act="instalarApp">Instalar TrazaPlanta</button></div>';
  var p = plataforma();
  if (p === 'ios') pasos = ['En Safari, toque el botón Compartir (el cuadrado con una flecha hacia arriba).', 'Elija «Agregar a pantalla de inicio».', 'Toque «Agregar». El icono de TrazaPlanta aparecerá con sus aplicaciones.'];
  else if (p === 'android') pasos = ['Toque el menú ⋮ de Chrome, arriba a la derecha.', 'Elija «Instalar aplicación» o «Agregar a la pantalla principal».', 'Confirme. El icono de TrazaPlanta aparecerá con sus aplicaciones.'];
  else pasos = ['Abra esta página en Google Chrome o Microsoft Edge.', 'Al final de la barra de direcciones pulse el icono de instalar (una pantalla con una flecha).', 'Pulse «Instalar». TrazaPlanta quedará en su escritorio y en el menú de inicio.'];
  return '<div class="instalar"><b>Instale TrazaPlanta en este equipo</b><ol>' + pasos.map(function (x) { return '<li>' + x + '</li>'; }).join('') + '</ol></div>';
}
function instalarApp() {
  if (!S.installEvt) { openModal('Instalar TrazaPlanta', bloqueInstalar(false)); return; }
  var ev = S.installEvt; S.installEvt = null;
  ev.prompt();
  (ev.userChoice || Promise.resolve({})).then(function (c) { if (c && c.outcome === 'accepted') toast('TrazaPlanta se está instalando.', 'ok'); renderLoginInstalar(); if (S.ses) render(); });
}

// ---------- Inicio de sesión
function mostrarLogin(msg) {
  $('#app').hidden = true; $('#login').hidden = false; document.title = 'TrazaPlanta';
  var demo = DEMO ? '<div class="demo" style="margin:0;flex-direction:column;align-items:stretch"><span><b>Modo demostración.</b> Los datos son ficticios y quedan solo en este equipo. Entre como:</span><div class="demo-us">' +
    [['andres', 'Administrador'], ['laura', 'Jefe de calidad'], ['carlos', 'Usuario de planta']].map(function (u) { return '<button class="btn sm" data-act="entrarDemo" data-u="' + u[0] + '">' + u[1] + '</button>'; }).join('') + '</div><span style="font-size:13px">Clave de todos: <span class="mono">' + esc(typeof DEMO_CLAVE !== 'undefined' ? DEMO_CLAVE : '') + '</span></span></div>' : '';
  $('#login').innerHTML = '<div class="login"><div class="login-w"><div class="login-a"><div class="brand">' + LOGO + '<div><b>TrazaPlanta</b><small>Trazabilidad de alimentos</small></div></div>' +
    '<h1>De la materia prima al cliente, lote por lote.</h1><p>El registro diario de su planta: lo que entra, lo que se produce, cómo se empaca y a quién se despacha.</p>' +
    '<ol><li>Registre cada ingreso con su lote y su inspección de calidad.</li><li>Produzca con los lotes correctos: el sistema propone el que vence primero.</li><li>Despache y rastree cualquier lote en segundos.</li></ol>' +
    '<div class="lote-ej">MP-001-261013-1 → OP-0042 → PT-001-261014-01 → DES-0108</div></div>' +
    '<div class="login-b"><h2>Ingresar</h2>' + (msg ? '<div class="banner" style="margin:0">' + esc(msg) + '</div>' : '') +
    '<form id="fLogin" data-submit="login"><div class="merr" id="lgErr" hidden></div>' +
    fld('Usuario', '<input id="lg_u" autocomplete="username" autocapitalize="none" spellcheck="false" required>') +
    fld('Clave', '<input id="lg_c" type="password" autocomplete="current-password" required>') +
    '<button class="btn pri big wide" type="submit" id="lg_b">Entrar</button></form>' +
    '<div id="lgInst">' + bloqueInstalar(true) + '</div>' + demo +
    '<p class="muted" style="font-size:13px;margin:0">¿Olvidó su clave? Pida al administrador que la restablezca' + (CFG.SOPORTE ? ': <span class="mono">' + esc(CFG.SOPORTE) + '</span>' : '.') + '</p></div></div></div>';
  setTimeout(function () { var x = $('#lg_u'); if (x && window.innerWidth > 640) x.focus(); }, 40);
}
function renderLoginInstalar() { var x = $('#lgInst'); if (x) x.innerHTML = bloqueInstalar(true); }
function hacerLogin() {
  var u = $('#lg_u').value.trim(), c = $('#lg_c').value, b = $('#lg_b'), e = $('#lgErr');
  if (!u || !c) { e.textContent = 'Escriba su usuario y su clave.'; e.hidden = false; return; }
  b.disabled = true; b.textContent = 'Entrando…'; e.hidden = true;
  iniciarSesion(u, c).then(function () {
    S.claveActual = c; mostrarApp();
    S.view = esSuper() ? 'maestro' : 'inicio';
    if (S.ses.usuario.cambiarClave) pedirCambioClave(true);
    return elegirPlantaInicial();
  }).catch(function (x) { b.disabled = false; b.textContent = 'Entrar'; e.textContent = x instanceof ErrorRed ? x.message + ' Revise su conexión a internet.' : x.message; e.hidden = false; });
}
function pedirCambioClave(obligatorio) {
  if ($('#fClave')) return;
  openModal(obligatorio ? 'Cree su propia clave' : 'Cambiar mi clave', '<form id="fClave" onsubmit="return false">' + (obligatorio ? '<p class="hint">Está usando una clave temporal. Cree una clave personal para continuar. Mínimo 6 caracteres.</p>' : '') + '<div class="grid">' +
    fld('Clave actual', '<input id="ck_a" type="password" autocomplete="current-password" value="' + esc(obligatorio && S.claveActual ? S.claveActual : '') + '">', 'span-all req') +
    fld('Nueva clave', '<input id="ck_n" type="password" autocomplete="new-password">', 'req') + fld('Repita la nueva clave', '<input id="ck_r" type="password" autocomplete="new-password">', 'req') + '</div></form>',
    { footer: '<button class="btn pri" data-act="guardarClave">Guardar clave</button>', fijo: obligatorio, narrow: true });
}
function guardarClave(b) {
  var a = $('#ck_a').value, n = $('#ck_n').value, r = $('#ck_r').value;
  if (n.length < 6) return err('La nueva clave debe tener al menos 6 caracteres.', '#ck_n');
  if (n !== r) return err('Las dos claves nuevas no coinciden.', '#ck_r');
  b.disabled = true;
  llamar({ accion: 'clave', actual: a, nueva: n }).then(function (x) {
    if (!x.ok) { b.disabled = false; if (x.code === 'SESION') return sesionExpirada(); return err(x.error); }
    S.ses.usuario = x.data.usuario; LS.set('tp.ses', S.ses); S.claveActual = null;
    closeModal(); toast('Su clave quedó guardada.', 'ok');
  }, function (e) { b.disabled = false; err(e.message + ' Necesita internet para cambiar la clave.'); });
}

/* ---------------------------------------------------------------------
   MI CUENTA
   --------------------------------------------------------------------- */
function descOp(op) {
  var esp = {
    bajaMasiva: 'Baja en lote desde alertas',
    conteo: 'Ajuste por conteo físico',
    saldoInicial: 'Saldo inicial de inventario',
    retirarUtilidad: 'Retiro o entrega de utilidades',
    seguir: 'Seguimiento de recall / devolución',
    costear: 'Costeo o venta de producción',
    precio: 'Precio de venta de receta',
    ajustar: 'Parámetros de costos',
    horasOP: 'Horas y operarios de producción'
  };
  if (esp[op.op]) return esp[op.op] + (op.plantaId !== S.plantaId ? ' · ' + nombrePlanta(op.plantaId) : '');
  var n = TP.NOMBRES[op.coll] ? TP.NOMBRES[op.coll][0] : op.coll, verbo = { crear: 'Nuevo registro', editar: 'Corrección', anular: 'Anulación', reactivar: 'Reactivación', estado: 'Cambio de estado' }[op.op] || op.op;
  var r = op.rec || {}, det = r.nombre || r.loteProveedor || (r.lote ? 'lote ' + r.lote : '') || (op.estado ? op.estado : '');
  return verbo + ' de ' + n + (det ? ' · ' + det : '') + (op.plantaId !== S.plantaId ? ' · ' + nombrePlanta(op.plantaId) : '');
}
V.cuenta = {
  planta: false,
  shell: function () {
    var u = yo(), err0 = S.outbox.filter(function (o) { return o._err; }), pend = S.outbox.filter(function (o) { return !o._err; });
    var estado = !S.online ? pill('Sin conexión', 'warn') : S.enviando || S.cargando ? pill('Sincronizando…', 'info') : pill('En línea', 'ok');
    return head('Ayuda', 'Mi cuenta', 'Sus datos, la instalación en este equipo, su clave y el estado de los registros enviados al servidor.') +
      '<div class="cols2"><div class="stack">' +
      '<section class="card"><header><h2>Mis datos</h2></header><div class="bd"><div class="kvs"><div><span>Nombre</span><b>' + esc(u.nombre) + '</b></div><div><span>Usuario</span><span class="mono">' + esc(u.usuario) + '</span></div><div><span>Nivel</span>' + esc(TP.ROLES[u.rol]) + '</div><div><span>Planta</span>' + esc(u.rol === 'super' ? 'Todas (' + (S.ses.plantas || []).length + ')' : nombrePlanta(u.plantaId)) + '</div></div>' +
      '<p class="hint" style="margin:14px 0 0">' + (u.rol === 'usuario' ? 'Su nivel le permite registrar información. Si se equivoca en un registro, pida la corrección al jefe de calidad o al administrador.' : u.rol === 'jefe' ? 'Su nivel le permite registrar y también corregir o anular registros de su planta, siempre con un motivo.' : 'Usted ve todas las plantas, administra usuarios y puede corregir cualquier registro.') + '</p></div></section>' +
      '<section class="card"><header><h2>Sincronización</h2>' + estado + '</header><div class="bd">' +
      '<p class="hint">' + (DEMO ? 'Modo demostración: los datos se guardan solo en este equipo.' : 'Última sincronización: ' + (S.ultimaSync ? horaCorta(S.ultimaSync) : 'todavía no') + '.') + ' Los registros que haga sin internet quedan guardados en este equipo y se envían solos al volver la conexión.</p>' +
      (S.outbox.length ? tabla([{ h: 'Registro' }, { h: 'Hecho' }, { h: 'Estado' }, { c: 'act' }], S.outbox.map(function (o) { return { c: [esc(descOp(o)), fmtDH(new Date(o.t).toISOString()), o._err ? pill('Error', 'bad') + '<div class="sub">' + esc(o._err) + '</div>' : pill('Pendiente de envío', 'info'), (o._err ? '<button class="btn sm" data-act="reintentar" data-cid="' + o.cid + '">Reintentar</button>' : '') + '<button class="btn sm ghost danger" data-act="descartar" data-cid="' + o.cid + '">Descartar</button>'] }; })) : '<p style="margin:0">' + pill('Todo enviado', 'ok') + '</p>') +
      '<div class="vh-a" style="margin-top:14px"><button class="btn" data-act="sincronizar">Sincronizar ahora</button>' + (S.plantaId ? '<button class="btn ghost" data-act="recargarTodo">Volver a descargar los datos de la planta</button>' : '') + '</div>' +
      (err0.length ? '<p class="hint" style="margin-top:12px">Un registro con error no se guardó en el servidor. Revise el motivo: puede reintentar o descartarlo y registrarlo de nuevo.</p>' : '') + (pend.length && !S.online ? '<p class="hint" style="margin-top:12px">Hay ' + pend.length + ' registros esperando conexión.</p>' : '') + '</div></section></div>' +
      '<div class="stack"><section class="card"><header><h2>Instalar en este equipo</h2></header><div class="bd">' + bloqueInstalar(false) + '</div></section>' +
      '<section class="card"><header><h2>Clave y sesión</h2></header><div class="bd" style="display:flex;flex-wrap:wrap;gap:8px"><button class="btn" data-act="cambiarClave">Cambiar mi clave</button><button class="btn dz" data-act="salir">Salir</button>' + (DEMO ? '<button class="btn ghost" data-act="reiniciarDemo">Reiniciar datos de demostración</button>' : '') + '</div></section>' +
      '<section class="card"><header><h2>Soporte</h2></header><div class="bd"><p style="margin:0">Para crear usuarios, restablecer claves o corregir registros escriba a <span class="mono">' + esc(CFG.SOPORTE || '—') + '</span>.</p><p class="hint" style="margin:10px 0 0">TrazaPlanta versión ' + TP.VERSION + (DEMO ? ' · demostración' : '') + '</p></div></section></div></div>';
  }
};

/* ---------------------------------------------------------------------
   GUÍA TÉCNICA
   --------------------------------------------------------------------- */
var GUIA_EXTRA = window.GUIA_EXTRA || [];
V.guia = {
  planta: false,
  shell: function () {
    var S2 = [['g-que', 'Qué resuelve'], ['g-inst', 'Instalación'], ['g-niv', 'Niveles de usuario'], ['g-orden', 'Puesta en marcha'], ['g-cod', 'Codificación'], ['g-mod', 'Módulo por módulo'], ['g-ped', 'Pedidos'], ['g-cal', 'Criterios de calidad'], ['g-traz', 'Trazabilidad y simulacro'], ['g-inv', 'Inventario y bajas'], ['g-corr', 'Correcciones'], ['g-sin', 'Trabajo sin internet'], ['g-rut', 'Rutina diaria'], ['g-glos', 'Glosario']]
      .concat(GUIA_EXTRA.filter(function (x) { return !x.mod || puedeVer(x.mod); }).map(function (x) { return [x.id, x.t]; }));
    var extrasHtml = GUIA_EXTRA.filter(function (x) { return !x.mod || puedeVer(x.mod); }).map(function (x) { return x.html(); }).join('');
    return head('Ayuda', 'Guía técnica', 'Manual de uso para quien llena los registros y para quien lo va a enseñar.') + '<div class="guide"><nav class="toc" aria-label="Contenido">' + S2.map(function (x) { return '<a href="#' + x[0] + '" data-act="toc" data-k="' + x[0] + '">' + x[1] + '</a>'; }).join('') + '</nav><article class="gdoc">' +
      '<section id="g-que"><h2>Qué resuelve TrazaPlanta</h2><p>Conecta en una sola cadena cada insumo que entra a la planta con el producto que se fabricó y con el cliente que lo recibió. Con un lote en la mano usted responde en minutos tres preguntas: de qué proveedor vino, en qué lotes de producto se usó y a quién se despachó.</p><p>Las Buenas Prácticas de Manufactura (Resolución 2674 de 2013) piden registros documentados de recepción, proceso, control de calidad y distribución. TrazaPlanta organiza esos registros para que estén completos, enlazados entre sí y listos para una visita de inspección o un retiro de producto.</p><div class="note">El principio es <b>un paso atrás y un paso adelante</b>: saber quién le entregó cada insumo y a quién le entregó cada producto.</div></section>' +
      '<section id="g-inst"><h2>Instalación</h2><p>TrazaPlanta se instala desde un enlace, sin descargar archivos. Funciona igual en computador, celular y tableta.</p><ul><li><b>Computador:</b> abra el enlace en Chrome o Edge y pulse «Instalar TrazaPlanta» (o el icono de instalar en la barra de direcciones).</li><li><b>Celular Android:</b> abra el enlace en Chrome y pulse «Instalar TrazaPlanta» o, en el menú ⋮, «Instalar aplicación».</li><li><b>iPhone o iPad:</b> abra el enlace en Safari, toque Compartir y elija «Agregar a pantalla de inicio».</li></ul><p>Las actualizaciones llegan solas. Cuando haya una versión nueva verá un aviso con el botón «Actualizar».</p></section>' +
      '<section id="g-niv"><h2>Niveles de usuario</h2>' + tabla([{ h: 'Nivel' }, { h: 'Qué puede hacer' }, { h: 'Qué no puede hacer' }], [{ c: ['<b>Usuario de planta</b>', 'Registrar insumos, proveedores, clientes, recetas, recepciones, producción, empaque, despachos, pedidos y bajas. Consultar inventario y trazabilidad.', 'Corregir ni anular lo que ya guardó.'] }, { c: ['<b>Jefe de calidad</b>', 'Todo lo anterior, más corregir y anular registros de su planta con un motivo.', 'Ver otras plantas ni crear usuarios.'] }, { c: ['<b>Administrador general</b>', 'Ver todas las plantas, la actividad diaria de cada usuario, crear plantas y usuarios, restablecer claves y corregir cualquier registro.', '—'] }]) + '</section>' +
      '<section id="g-orden"><h2>Puesta en marcha de una planta</h2><ol><li><b>Materias primas e insumos:</b> registre todo lo que compra la planta, incluidos empaques. Use «Guardar y agregar otro» para cargar la lista seguida.</li><li><b>Proveedores:</b> registre cada proveedor y marque los insumos que suministra.</li><li><b>Recetas y productos:</b> cree cada producto con su fórmula por tanda, los pasos del proceso y los empaques.</li><li><b>Clientes:</b> registre los clientes y su pedido habitual.</li></ol><p>Después, la operación diaria usa Recepción, Producción, Empaque, Despacho y Pedidos.</p></section>' +
      '<section id="g-cod"><h2>Sistema de codificación</h2><p>Los códigos los asigna el servidor y no se repiten, aunque varias personas registren al mismo tiempo.</p>' + tabla([{ h: 'Prefijo' }, { h: 'Qué identifica' }, { h: 'Ejemplo' }], [['MP', 'Materia prima', 'MP-001'], ['AD', 'Aditivo o ingrediente menor', 'AD-001'], ['EP', 'Empaque primario (toca el alimento)', 'EP-001'], ['ES', 'Empaque secundario (cajas, embalaje)', 'ES-001'], ['OI', 'Otro insumo', 'OI-001'], ['PRV · CLI', 'Proveedor · Cliente', 'PRV-001'], ['PT', 'Producto terminado (receta)', 'PT-001'], ['REC · OP · EMQ · DES · PED · BJ', 'Recepción, orden de producción, empaque, despacho, pedido y baja', 'REC-0001']].map(function (x) { return { c: ['<span class="code">' + x[0] + '</span>', x[1], '<span class="mono">' + x[2] + '</span>'] }; })) +
      '<h4>Lote interno de insumo</h4><p><span class="mono">MP-001-261013-1</span> = código del insumo, fecha de recepción (AAMMDD) y consecutivo del día. Se escribe en la etiqueta de bodega.</p><h4>Lote de producto terminado</h4><p><span class="mono">PT-001-261013-01</span> = código del producto, fecha de producción y consecutivo. Es el lote que va impreso en el rótulo.</p><p>Si registra sin internet, el código aparece como «por asignar» y el lote como «provisional» hasta que el registro llega al servidor.</p></section>' +
      '<section id="g-mod"><h2>Módulo por módulo</h2><h4>Recepción de insumos</h4><p>Cada vez que llega un pedido. Registre el lote del proveedor tal como aparece en el empaque, la cantidad, el vencimiento y la inspección. Los criterios cambian solos según sea alimento o empaque. Para ver los ingresos de una sola materia prima, elíjala en el filtro: verá solo sus lotes, el total recibido y el disponible.</p><h4>Producción</h4><p>Elija la receta y el número de tandas. El sistema calcula cada ingrediente y propone el lote que vence primero; si un lote no alcanza, completa con el siguiente. Confirme, registre los valores de los puntos críticos (obligatorios) y las unidades producidas. El rendimiento compara lo real contra lo teórico.</p><h4>Empaque</h4><p>Elija el lote de producto pendiente. El sistema calcula los empaques requeridos según las unidades por empaque de la receta y propone los lotes de empaque. Registre los dañados y la verificación de sellado, rotulado y peso.</p><h4>Despacho</h4><p>Elija el cliente y pulse «Cargar pedido habitual», o despache un pedido anotado. Por cada producto escriba la cantidad: el sistema reparte entre los lotes que vencen primero. Complete las condiciones del vehículo.</p></section>' +
      '<section id="g-ped"><h2>Pedidos</h2><p>Es una libreta para que ningún pedido se olvide. Anote el cliente, los productos, la fecha en que pidió y la fecha de entrega (puede ser el mismo día). El panel muestra los pedidos para hoy y los atrasados.</p><p>Un pedido no mueve el inventario. Cuando lo entregue, pulse «Despachar»: se abre el despacho con todo cargado, usted confirma los lotes y el pedido pasa a «Despachado». Si el cliente cancela, use «Cancelar».</p></section>' +
      '<section id="g-cal"><h2>Criterios de decisión en recepción</h2>' + tabla([{ h: 'Estado' }, { h: 'Cuándo usarlo' }, { h: 'Efecto' }], [{ c: [pill('Aprobado', 'ok'), 'Cumple todos los criterios.', 'Disponible para producción.'] }, { c: [pill('Condicionado', 'warn'), 'Desviación menor que no afecta la inocuidad. Registre la acción.', 'Disponible, con alerta en el panel.'] }, { c: [pill('Rechazado', 'bad'), 'Riesgo para la inocuidad: vencido, temperatura fuera de rango, plagas, olor anormal, empaque roto.', 'No entra al inventario; queda como evidencia de la devolución.'] }]) + '<p>Refrigerados: 0 a 4 °C. Congelados: −18 °C o menos. Ajuste según la ficha técnica de cada proveedor.</p></section>' +
      '<section id="g-traz"><h2>Trazabilidad y simulacro de retiro</h2><p>En Trazabilidad escriba cualquier lote: interno, del proveedor o de producto terminado.</p><ul><li><b>Lote de insumo:</b> proveedor y recepción, órdenes donde se usó y clientes que recibieron esos productos.</li><li><b>Lote de producto:</b> cada insumo y empaque con su lote y proveedor, los registros de proceso con sus PCC y los despachos con el contacto del cliente.</li></ul><h4>Cómo hacer un simulacro</h4><ol><li>Escoja un lote de producto ya despachado y anote la hora de inicio.</li><li>Rastréelo y pulse «Copiar informe» para guardar la evidencia.</li><li>Verifique el balance: producido = despachado + bajas + en planta. La conciliación debe dar 100 %.</li><li>Repita hacia atrás con uno de sus insumos y confirme que el proveedor se puede contactar.</li><li>Anote la hora de cierre, las fallas y las acciones de mejora.</li></ol><div class="note">Una conciliación distinta de 100 % indica movimientos sin registrar: revise bajas, mermas y despachos pendientes.</div></section>' +
      '<section id="g-inv"><h2>Inventario y bajas</h2><p>El inventario no se digita: se calcula. Disponible = recibido − usado en producción y empaque − bajas. Por eso todo movimiento físico debe quedar registrado. Use «Registrar baja o pérdida» para vencimientos, derrames, roturas, muestras o diferencias de conteo. Haga un conteo físico al menos una vez al mes.</p></section>' +
      '<section id="g-corr"><h2>Correcciones y anulaciones</h2><p>Nada se borra. El jefe de calidad o el administrador pueden <b>corregir</b> catálogos, recepciones y pedidos, o <b>anular</b> producción, empaque, despachos y bajas para registrarlos de nuevo. Siempre se pide un motivo, y queda quién lo hizo y cuándo. Un registro con consumos no se puede anular hasta anular primero lo que depende de él.</p></section>' +
      '<section id="g-sin"><h2>Trabajo sin internet</h2><p>Si se cae la conexión, siga registrando. Cada registro queda guardado en el equipo, se ve en las listas como «Enviando…» y se envía solo cuando vuelve internet. En «Mi cuenta» verá los pendientes. Si el servidor rechaza alguno (por ejemplo, porque otra persona ya usó ese lote), aparecerá el motivo para reintentarlo o descartarlo.</p></section>' +
      '<section id="g-rut"><h2>Rutina diaria</h2><ol><li>Al llegar un pedido de insumos: Recepción → registrar ingreso → rotular con el lote interno.</li><li>Antes de producir: Producción → nueva orden → confirmar lotes → registrar los PCC → unidades producidas.</li><li>Al empacar: Empaque → lote de producto → lotes de bolsa y caja → verificación.</li><li>Cuando un cliente pide: Pedidos → anotar pedido con fecha de entrega.</li><li>Al despachar: Despacho (o «Despachar» en el pedido) → lotes → condiciones del vehículo.</li><li>Al cerrar el día: revisar alertas del panel y registrar bajas.</li></ol></section>' +
      '<section id="g-glos"><h2>Glosario</h2>' + tabla([{ h: 'Término' }, { h: 'Significado' }], [['Lote', 'Cantidad elaborada o recibida bajo condiciones iguales, identificada con un mismo código.'], ['FEFO', 'Primero en vencer, primero en salir. El sistema siempre propone el lote con vencimiento más cercano.'], ['PCC', 'Punto crítico de control: etapa donde un control evita o elimina un peligro para la inocuidad.'], ['Tanda', 'Una preparación completa de la receta con las cantidades base.'], ['Rendimiento', 'Unidades reales frente a las teóricas, en porcentaje.'], ['Merma', 'Producto perdido en el proceso o en el almacenamiento.'], ['Conciliación', 'Balance de un lote: todo lo que entró debe estar usado, dado de baja o en bodega.'], ['Empaque primario / secundario', 'El primario toca el alimento (bolsa, bandeja). El secundario agrupa y protege (caja).']].map(function (x) { return { c: ['<b>' + x[0] + '</b>', x[1]] }; })) + '</section>' +
      extrasHtml +
      '</article></div>';
  }
};
