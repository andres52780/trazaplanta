/* =====================================================================
   TrazaPlanta · SERVIDOR (Google Apps Script)
   ---------------------------------------------------------------------
   Guarda toda la información en Google Sheets dentro de la carpeta
   «TrazaPlanta» del Drive de la cuenta que publica este script.

   Archivos de este proyecto de Apps Script:
     Code.gs          ← este archivo (conexión con Google Sheets)
     Core.gs          ← reglas de negocio (copia exacta de js/core.js)
     appsscript.json  ← configuración (zona horaria, permisos, app web)

   Funciones que usted puede ejecutar desde el editor (menú ▶ Ejecutar):
     instalar()                       Crea carpetas, hojas y su usuario.
     verEnlaces()                     Muestra los enlaces de las hojas.
     crearPlantaDemo()                Crea una planta de práctica con datos.
     restablecerClaveAdministrador()  Genera una clave temporal nueva.
     limpiarSesionesVencidas()        Mantenimiento opcional.
   ===================================================================== */

var CORREO_ADMIN = 'andres52780@gmail.com';
var USUARIO_ADMIN = 'andres';
var NOMBRE_ADMIN = 'Andrés';

// ---------------------------------------------------------------------
// Puntos de entrada de la aplicación web
// ---------------------------------------------------------------------
function doGet(e) {
  var instalado = !!PropertiesService.getScriptProperties().getProperty('MASTER_ID');
  var html = '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">' +
    '<title>TrazaPlanta · servidor</title></head><body style="font-family:system-ui,Arial,sans-serif;max-width:640px;margin:40px auto;padding:0 16px;color:#16252C">' +
    '<h2 style="color:#0D6A62">TrazaPlanta · servidor ' + (instalado ? 'activo' : 'sin instalar') + '</h2>' +
    '<p>Versión ' + TP.VERSION + '.</p>' +
    (instalado
      ? '<p>Todo está listo. Copie la dirección de esta página (termina en <b>/exec</b>) y péguela en el archivo <b>config.js</b> de la aplicación, en <code>API_URL</code>.</p>'
      : '<p>Abra el editor de Apps Script y ejecute la función <b>instalar</b>.</p>') +
    '</body></html>';
  return HtmlService.createHtmlOutput(html).setTitle('TrazaPlanta · servidor');
}

function doPost(e) {
  var req;
  try { req = JSON.parse(e && e.postData ? e.postData.contents : '{}'); }
  catch (x) { return responder({ ok: false, error: 'Solicitud con formato no válido.', code: 'FORMATO' }); }
  var motor = TP.Engine(new SheetStore(), { rnd: function () { return Utilities.getUuid().replace(/-/g, ''); } });
  return responder(motor.handle(req));
}

function responder(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

// ---------------------------------------------------------------------
// Estructura de las hojas
// ---------------------------------------------------------------------
// [clave, encabezado visible, tipo] · tipo: t texto, n número, b sí/no, j datos
var MAESTRO = {
  Plantas: { clave: 'id', cols: [['id', 'ID', 't'], ['nombre', 'Planta', 't'], ['nit', 'NIT', 't'], ['ciudad', 'Ciudad', 't'], ['contacto', 'Contacto', 't'], ['telefono', 'Teléfono', 't'], ['activa', 'Activa', 'b'], ['creada', 'Creada', 't'], ['hojaId', 'ID de la hoja', 't'], ['enlace', 'Enlace a la hoja de datos', 't'], ['direccion', 'Dirección', 't']] },
  Usuarios: { clave: 'usuario', ocultas: ['salt', 'hash', 'plantaId', 'permisos'], cols: [['usuario', 'Usuario', 't'], ['nombre', 'Nombre', 't'], ['rol', 'Nivel (super, jefe, usuario)', 't'], ['planta', 'Planta', 't'], ['correo', 'Correo', 't'], ['activo', 'Activo', 'b'], ['cambiarClave', 'Debe cambiar la clave', 'b'], ['creado', 'Creado', 't'], ['ultimoIngreso', 'Último ingreso', 't'], ['plantaId', 'ID planta', 't'], ['salt', 'seguridad 1', 't'], ['hash', 'seguridad 2', 't'], ['permisosTxt', 'Permisos por apartado', 't'], ['permisos', 'permisos_json', 'j']] },
  Actividad: { clave: 'clave', ocultas: ['plantaId', 'clave', 'detalle'], cols: [['fecha', 'Fecha', 't'], ['planta', 'Planta', 't'], ['nombre', 'Persona', 't'], ['usuario', 'Usuario', 't'], ['rol', 'Nivel', 't'], ['primera', 'Primera entrada', 't'], ['ultima', 'Última actividad', 't'], ['aperturas', 'Veces que abrió', 'n'], ['registros', 'Registros hechos', 'n'], ['detalleTxt', 'Qué registró', 't'], ['plantaId', 'ID planta', 't'], ['clave', 'clave', 't'], ['detalle', 'datos', 'j']] },
  Sesiones: { clave: 'hash', oculta: true, cols: [['hash', 'Sesión', 't'], ['usuario', 'Usuario', 't'], ['creada', 'Creada', 't'], ['expira', 'Vence (ms)', 'n']] },
  Config: { clave: 'clave', cols: [['clave', 'Parámetro', 't'], ['valor', 'Valor', 't']] }
};

// Columnas legibles de cada hoja de planta. Las columnas A (id) y B (datos)
// van ocultas y son las que usa el programa: no las modifique a mano.
function COLUMNAS() {
  var nom = function (D, c, id) { var x = TP.porId(D[c] || [], id); return x ? (x.codigo ? x.codigo + ' · ' : '') + (x.nombre || x.lote || x.loteInterno || '') : ''; };
  var unidad = function (D, id) { var x = TP.porId(D.insumos, id); return x ? x.unidad : ''; };
  var unidadRct = function (D, id) { var x = TP.porId(D.recetas, id); return TP.unidadReceta(x); };
  var unidadOP = function (D, id) { var o = TP.porId(D.producciones, id); return o ? unidadRct(D, o.recetaId) : 'und'; };
  var lote = function (D, id) { var x = TP.porId(D.recepciones, id); return x ? x.loteInterno : ''; };
  var lotePT = function (D, id) { var x = TP.porId(D.producciones, id); return x ? x.lote : ''; };
  var prodDeOP = function (D, id) { var o = TP.porId(D.producciones, id); return o ? nom(D, 'recetas', o.recetaId) : ''; };
  var eqNom = function (D, id) { var e = TP.porId(D.equipos || [], id); return e ? e.nombre : ''; };
  var arNom = function (D, id) { var a = TP.porId(D.areas || [], id); return a ? a.nombre : ''; };
  var checks = function (r) { var nc = (r.checks || []).filter(function (c) { return c.v === 'NC'; }).map(function (c) { return c.t; }); return nc.length ? 'No conforme: ' + nc.join('; ') : ((r.checks || []).length ? 'Conforme' : ''); };
  var cop = function (v) { return Math.round(Number(v) || 0); };
  return {
    insumos: [['Código', function (r) { return r.codigo; }], ['Nombre', function (r) { return r.nombre; }], ['Tipo', function (r) { return r.tipo; }], ['Unidad', function (r) { return r.unidad; }], ['Stock mínimo', function (r) { return r.stockMin; }, 'n'], ['Almacenamiento', function (r) { return r.almacenamiento; }], ['Alérgenos', function (r) { return r.alergenos; }], ['Especificación', function (r) { return r.especificacion; }], ['Categoría calidad', function (r) { return r.categoriaCalidad || 'General'; }], ['Temp. esperada (°C)', function (r) { return (r.tempMin !== '' && r.tempMin != null ? r.tempMin : '—') + ' a ' + (r.tempMax !== '' && r.tempMax != null ? r.tempMax : '—'); }]],
    proveedores: [['Código', function (r) { return r.codigo; }], ['Proveedor', function (r) { return r.nombre; }], ['NIT', function (r) { return r.nit; }], ['Contacto', function (r) { return r.contacto; }], ['Teléfono', function (r) { return r.telefono; }], ['Correo', function (r) { return r.correo; }], ['Ciudad', function (r) { return r.ciudad; }], ['Estado', function (r) { return r.estado; }], ['Insumos que suministra', function (r, D) { return (r.insumos || []).map(function (id) { return nom(D, 'insumos', id); }).join('; '); }], ['Observaciones', function (r) { return r.obs; }]],
    clientes: [['Código', function (r) { return r.codigo; }], ['Cliente', function (r) { return r.nombre; }], ['NIT', function (r) { return r.nit; }], ['Contacto', function (r) { return r.contacto; }], ['Teléfono', function (r) { return r.telefono; }], ['Correo', function (r) { return r.correo; }], ['Dirección', function (r) { return r.direccion; }], ['Pedido habitual', function (r, D) { return (r.habituales || []).map(function (h) { return nom(D, 'recetas', h.recetaId) + ' × ' + TP.fmt(h.cantidad); }).join('; '); }], ['Observaciones', function (r) { return r.obs; }]],
    recetas: [['Código', function (r) { return r.codigo; }], ['Producto', function (r) { return r.nombre; }], ['Presentación', function (r) { return r.presentacion; }], ['Rinde por tanda', function (r) { return r.rendimiento; }, 'n'], ['Vida útil (días)', function (r) { return r.vidaUtil; }, 'n'], ['Almacenamiento', function (r) { return r.almacenamiento; }], ['Ingredientes por tanda', function (r, D) { return (r.ingredientes || []).map(function (i) { return i.recetaId ? nom(D, 'recetas', i.recetaId) + ' [semielaborado]: ' + TP.fmt(i.cantidad) + ' ' + unidadRct(D, i.recetaId) : nom(D, 'insumos', i.insumoId) + ': ' + TP.fmt(i.cantidad) + ' ' + unidad(D, i.insumoId); }).join('; '); }], ['Pasos del proceso', function (r) { return (r.pasos || []).map(function (p, i) { return (i + 1) + '. ' + p.texto + (p.parametro ? ' (' + p.parametro + ')' : '') + (p.requisito ? ' [Req: ' + p.requisito + ']' : '') + (p.pcc ? ' [PCC]' : ''); }).join('\n'); }], ['Empaques', function (r, D) { return (r.empaques || []).map(function (e) { return nom(D, 'insumos', e.insumoId) + ': ' + TP.fmt(e.upe) + ' und c/u'; }).join('; '); }], ['Observaciones', function (r) { return r.obs; }], ['Destino', function (r) { return TP.DESTINOS_LBL[TP.destinoReceta(r)] || 'Producto terminado'; }], ['Unidad', function (r) { return TP.unidadReceta(r); }], ['Peso unidad (g/mL)', function (r) { return r.pesoUnidad || 0; }, 'n'], ['Precio venta', function (r) { return r.precioVenta || 0; }, 'n'], ['IVA venta (%)', function (r) { return r.ivaVenta || 0; }, 'n']],
    recepciones: [['Código', function (r) { return r.codigo; }], ['Fecha', function (r) { return r.fecha; }], ['Insumo', function (r, D) { return nom(D, 'insumos', r.insumoId); }], ['Proveedor', function (r, D) { return r.esSaldoInicial ? 'Saldo inicial' : nom(D, 'proveedores', r.proveedorId); }], ['Lote proveedor', function (r) { return r.loteProveedor; }], ['Lote interno', function (r) { return r.loteInterno; }], ['Cantidad', function (r) { return r.cantidad; }, 'n'], ['Unidad', function (r, D) { return unidad(D, r.insumoId); }], ['Fabricación', function (r) { return r.fechaFab; }], ['Vencimiento', function (r) { return r.fechaVenc; }], ['Factura', function (r) { return r.factura; }], ['Temperatura (°C)', function (r) { return r.temperatura; }], ['Inspección', checks], ['Estado del lote', function (r) { return r.estado; }], ['Recibió', function (r) { return r.recibio; }], ['Observaciones', function (r) { return r.obs; }], ['Costo unitario', function (r) { return r.sinCosto ? 0 : (r.costoUnitario || 0); }, 'n'], ['IVA (%)', function (r) { return r.ivaPct || 0; }, 'n']],
    producciones: [['Código', function (r) { return r.codigo; }], ['Fecha', function (r) { return r.fecha; }], ['Producto', function (r, D) { return nom(D, 'recetas', r.recetaId); }], ['Lote', function (r) { return r.lote; }], ['Tandas', function (r) { return r.tandas; }, 'n'], ['Cantidad producida', function (r) { return r.cantidadProducida; }, 'n'], ['Merma', function (r) { return r.merma; }, 'n'], ['Vence', function (r) { return r.fechaVenc; }], ['Ingredientes y lotes', function (r, D) { return (r.consumos || []).map(function (c) { return c.recetaId ? nom(D, 'recetas', c.recetaId) + ' · lote ' + lotePT(D, c.opOrigenId) + ': ' + TP.fmt(c.cantidad) + ' ' + unidadRct(D, c.recetaId) : nom(D, 'insumos', c.insumoId) + ' · lote ' + lote(D, c.recepcionId) + ': ' + TP.fmt(c.cantidad) + ' ' + unidad(D, c.insumoId); }).join('\n'); }], ['Puntos críticos', function (r) { return (r.pasos || []).filter(function (p) { return p.pcc || p.valor; }).map(function (p) { return p.texto + ': ' + p.valor + (p.cumple ? ' (cumple)' : ' (NO cumple)'); }).join('\n'); }], ['Responsable', function (r) { return r.responsable; }], ['Observaciones', function (r) { return r.obs; }], ['Liberación calidad', function (r) { return r.liberado || 'Liberado'; }], ['Horas proceso', function (r) { return r.horas || 0; }, 'n'], ['Operarios', function (r) { return r.operarios || 0; }, 'n']],
    empaques: [['Código', function (r) { return r.codigo; }], ['Fecha', function (r) { return r.fecha; }], ['Lote producto', function (r, D) { return lotePT(D, r.opId); }], ['Producto', function (r, D) { return prodDeOP(D, r.opId); }], ['Unidades empacadas', function (r) { return r.unidades; }, 'n'], ['Empaques y lotes', function (r, D) { return (r.lineas || []).map(function (l) { return nom(D, 'insumos', l.insumoId) + ' · lote ' + lote(D, l.recepcionId) + ': ' + TP.fmt(l.cantidad) + (l.danados ? ' + ' + TP.fmt(l.danados) + ' dañados' : '') + ' (' + TP.fmt(l.upe) + ' und c/u)'; }).join('\n'); }], ['Verificación', function (r) { return r.estado; }], ['Peso verificado', function (r) { return r.peso; }], ['Responsable', function (r) { return r.responsable; }], ['Observaciones', function (r) { return r.obs; }]],
    despachos: [['Código', function (r) { return r.codigo; }], ['Fecha', function (r) { return r.fecha; }], ['Cliente', function (r, D) { return nom(D, 'clientes', r.clienteId); }], ['Pedido', function (r, D) { var p = TP.porId(D.pedidos, r.pedidoId); return p ? p.codigo : ''; }], ['Productos y lotes', function (r, D) { return (r.items || []).map(function (i) { return prodDeOP(D, i.opId) + ' · lote ' + lotePT(D, i.opId) + ': ' + TP.fmt(i.cantidad) + ' und'; }).join('\n'); }], ['Unidades', function (r) { return (r.items || []).reduce(function (s, i) { return s + TP.num(i.cantidad); }, 0); }, 'n'], ['Remisión', function (r) { return r.remision; }], ['Placa', function (r) { return r.placa; }], ['Conductor', function (r) { return r.conductor; }], ['Temperatura (°C)', function (r) { return r.temperatura; }], ['Condiciones', checks], ['Responsable', function (r) { return r.responsable; }], ['Observaciones', function (r) { return r.obs; }], ['Tipo salida', function (r) { return r.tipoSalida || 'Venta'; }], ['Factura venta', function (r) { return r.facturaVenta || ''; }]],
    pedidos: [['Código', function (r) { return r.codigo; }], ['Fecha del pedido', function (r) { return r.fechaPedido; }], ['Fecha de entrega', function (r) { return r.fechaEntrega; }], ['Cliente', function (r, D) { return nom(D, 'clientes', r.clienteId); }], ['Productos', function (r, D) { return (r.items || []).map(function (i) { return nom(D, 'recetas', i.recetaId) + ' × ' + TP.fmt(i.cantidad); }).join('; '); }], ['Estado', function (r) { return r.estado; }], ['Despacho', function (r, D) { var d = TP.porId(D.despachos, r.despachoId); return d ? d.codigo : ''; }], ['Nota', function (r) { return r.nota; }], ['Tomó el pedido', function (r) { return r.recibio; }]],
    bajas: [['Código', function (r) { return r.codigo; }], ['Fecha', function (r) { return r.fecha; }], ['Tipo', function (r) { if (r.tipo === 'MP') return 'Insumo'; var o = TP.porId(D.producciones, r.refId), rc = o ? TP.porId(D.recetas, o.recetaId) : null; return rc && TP.destinoReceta(rc) === 'MP' ? 'Semielaborado (MP)' : 'Producto terminado'; }], ['Lote', function (r, D) { return r.tipo === 'MP' ? lote(D, r.refId) : lotePT(D, r.refId); }], ['Ítem', function (r, D) { if (r.tipo === 'MP') { var x = TP.porId(D.recepciones, r.refId); return x ? nom(D, 'insumos', x.insumoId) : ''; } return prodDeOP(D, r.refId); }], ['Cantidad', function (r) { return r.cantidad; }, 'n'], ['Unidad', function (r, D) { if (r.tipo === 'MP') { var x = TP.porId(D.recepciones, r.refId); return x ? unidad(D, x.insumoId) : ''; } return unidadOP(D, r.refId); }], ['Motivo', function (r) { return r.motivo; }], ['Responsable', function (r) { return r.responsable; }], ['Observación', function (r) { return r.obs; }]],
    equipos: [['Código', function (r) { return r.codigo; }], ['Equipo', function (r) { return r.nombre; }], ['Tipo', function (r) { return r.tipo; }], ['Ubicación', function (r) { return r.ubicacion; }], ['Mín. °C', function (r) { return r.tMin; }, 'n'], ['Máx. °C', function (r) { return r.tMax; }, 'n'], ['Observaciones', function (r) { return r.obs; }]],
    temperaturas: [['Código', function (r) { return r.codigo; }], ['Fecha', function (r) { return r.fecha; }], ['Hora', function (r) { return r.hora; }], ['Equipo', function (r, D) { return eqNom(D, r.equipoId); }], ['Momento', function (r) { return r.momento; }], ['Temperatura (°C)', function (r) { return r.valor; }], ['Rango (°C)', function (r) { return r.tMin + ' a ' + r.tMax; }], ['Resultado', function (r) { return r.conforme ? 'Conforme' : 'Fuera de rango'; }], ['Acción correctiva', function (r) { return r.accion; }], ['Responsable', function (r) { return r.responsable; }]],
    vehiculos: [['Código', function (r) { return r.codigo; }], ['Fecha', function (r) { return r.fecha; }], ['Hora', function (r) { return r.hora; }], ['Placa', function (r) { return r.placa; }], ['Tipo vehículo', function (r) { return r.tipoVehiculo; }], ['Propiedad', function (r) { return r.propiedad; }], ['Transportadora', function (r) { return r.empresa; }], ['Conductor', function (r) { return r.conductor; }], ['Documento', function (r) { return r.documento; }], ['Temperatura (°C)', function (r) { return r.temperatura; }], ['No cumple', function (r) { return r.noConformes || 0; }, 'n'], ['Decisión', function (r) { return r.decision; }], ['Acción / obs.', function (r) { return r.accion; }], ['Inspector', function (r) { return r.inspector; }]],
    recalls: [['Código', function (r) { return r.codigo; }], ['Clase', function (r) { return r.clase + (r.simulacro ? ' (Simulacro)' : r.tipo ? ' Clase ' + r.tipo : ''); }], ['Inicio', function (r) { return r.fechaInicio + ' ' + r.horaInicio; }], ['Origen', function (r) { return r.origen || r.subtipo; }], ['Causa', function (r) { return r.causa; }], ['Estado', function (r) { return r.estado; }], ['Descripción', function (r) { return r.descripcion; }], ['Coordinador', function (r) { return r.coordinador; }], ['Cierre', function (r) { return r.fechaCierre || ''; }]],
    pqrs: [['Código', function (r) { return r.codigo; }], ['Recibido', function (r) { return r.fechaRecibido; }], ['Tipo', function (r) { return r.tipo; }], ['Canal', function (r) { return r.canal; }], ['Quien presenta', function (r, D) { return r.clienteId ? nom(D, 'clientes', r.clienteId) : r.nombre; }], ['Contacto', function (r) { return r.contacto; }], ['Asunto', function (r) { return r.asunto; }], ['Prioridad', function (r) { return r.prioridad; }], ['Fecha límite', function (r) { return r.fechaLimite; }], ['Estado', function (r) { return r.estado; }], ['Responsable', function (r) { return r.responsable; }]],
    areas: [['Código', function (r) { return r.codigo; }], ['Área', function (r) { return r.nombre; }], ['Zona sanitaria', function (r) { return r.tipoZona; }], ['Temp. (°C)', function (r) { return (r.tMin || '—') + ' a ' + (r.tMax || '—'); }], ['Humedad (% HR)', function (r) { return (r.hMin || '—') + ' a ' + (r.hMax || '—'); }], ['Frecuencia', function (r) { return r.frecuencia; }], ['Responsable', function (r) { return r.responsable; }], ['Observaciones', function (r) { return r.obs; }]],
    condiciones: [['Código', function (r) { return r.codigo; }], ['Fecha', function (r) { return r.fecha; }], ['Hora', function (r) { return r.hora; }], ['Área', function (r, D) { return arNom(D, r.areaId); }], ['Momento', function (r) { return r.momento; }], ['Temperatura (°C)', function (r) { return r.temperatura; }], ['Humedad (% HR)', function (r) { return r.humedad; }], ['Resultado', function (r) { return r.conforme ? 'Conforme' : 'Fuera de rango'; }], ['Acción correctiva', function (r) { return r.accion; }], ['Responsable', function (r) { return r.responsable; }]],
    evalprov: [['Código', function (r) { return r.codigo; }], ['Fecha', function (r) { return r.fecha; }], ['Proveedor', function (r, D) { return nom(D, 'proveedores', r.proveedorId); }], ['Periodo', function (r) { return r.periodo; }], ['Puntaje (/100)', function (r) { return r.puntaje || 0; }, 'n'], ['Clasificación', function (r) { return r.clasificacion; }], ['% Aprobación entregas', function (r) { return r.pctAprobacion === '' || r.pctAprobacion == null ? '' : r.pctAprobacion + '%'; }], ['Plan de mejora', function (r) { return r.planMejora; }], ['Evaluador', function (r) { return r.evaluador; }]],
    empleados: [['Código', function (r) { return r.codigo; }], ['Nombre', function (r) { return r.nombre; }], ['Documento', function (r) { return r.documento; }], ['Cargo', function (r) { return r.cargo; }], ['Área', function (r) { return r.area; }], ['Salario', function (r) { return cop(r.salario); }, 'n'], ['Auxilio transporte', function (r) { return cop(r.auxTransporte); }, 'n'], ['Factor (%)', function (r) { return r.factor; }, 'n'], ['Horas mes', function (r) { return r.horasMes; }, 'n'], ['Ingreso', function (r) { return r.fechaIngreso; }], ['Retiro', function (r) { return r.fechaRetiro; }]],
    gastos: [['Código', function (r) { return r.codigo; }], ['Periodo', function (r) { return r.periodo; }], ['Desde', function (r) { return r.desde; }], ['Hasta', function (r) { return r.hasta; }], ['Concepto', function (r) { return r.rubro; }], ['Clase', function (r) { return r.clase; }], ['Valor', function (r) { return cop(r.valor); }, 'n'], ['Consumo', function (r) { return r.consumo || 0; }, 'n'], ['Factura', function (r) { return r.factura; }], ['Proveedor', function (r) { return r.proveedor; }], ['Fecha', function (r) { return r.fecha; }]],
    cierres: [['Código', function (r) { return r.codigo; }], ['Periodo', function (r) { return r.periodo; }], ['Método', function (r) { return r.metodo; }], ['Utilidad bruta', function (r) { return cop(r.utilidadBruta); }, 'n'], ['Utilidad retirada', function (r) { return cop(r.utilidadRetirada); }, 'n'], ['Kárdex final', function (r) { return cop(r.kardexFinal); }, 'n'], ['Observación', function (r) { return r.obs; }]],
    ajustes: [['Código', function (r) { return r.codigo; }], ['Método', function (r) { return r.metodo; }], ['Capacidad normal', function (r) { return r.capacidad; }, 'n'], ['IVA al costo', function (r) { return r.ivaAlCosto ? 'Sí' : 'No'; }], ['Factor (%)', function (r) { return r.factor; }, 'n'], ['Horas mes', function (r) { return r.horasMes; }, 'n']]
  };
}
var META = ['Estado del registro', 'Registrado por', 'Fecha de registro', 'Corrección o anulación'];

// ---------------------------------------------------------------------
// SheetStore: implementa el «Contrato del almacén» sobre Google Sheets
// ---------------------------------------------------------------------
function SheetStore() {
  this.props = PropertiesService.getScriptProperties();
  this.cache = CacheService.getScriptCache();
  this.tz = Session.getScriptTimeZone() || 'America/Bogota';
  this._master = null; this._tablas = {}; this._libros = {}; this._colls = {}; this._cols = null;
}

SheetStore.prototype.now = function () { return Date.now(); };
SheetStore.prototype.lock = function (fn) {
  var l = LockService.getScriptLock();
  if (!l.tryLock(28000)) { var e = new Error('El servidor está ocupado. Su registro se enviará de nuevo en unos segundos.'); e.code = 'OCUPADO'; throw e; }
  try { return fn(); } finally { l.releaseLock(); }
};
SheetStore.prototype.cacheGet = function (k) { return this.cache.get(k); };
SheetStore.prototype.cachePut = function (k, v, ttl) { this.cache.put(k, String(v), ttl); };

SheetStore.prototype.master = function () {
  if (!this._master) {
    var id = this.props.getProperty('MASTER_ID');
    if (!id) throw new Error('El servidor no está instalado. Abra el editor de Apps Script y ejecute la función instalar().');
    this._master = SpreadsheetApp.openById(id);
  }
  return this._master;
};

// ----- Tablas del libro maestro
SheetStore.prototype.tabla = function (nombre) {
  if (this._tablas[nombre]) return this._tablas[nombre];
  var def = MAESTRO[nombre], sh = this.master().getSheetByName(nombre);
  if (!sh) sh = crearHojaMaestra(this.master(), nombre);
  var lc = sh.getLastColumn();
  if (lc < def.cols.length) {
    sh.getRange(1, lc + 1, 1, def.cols.length - lc).setValues([def.cols.slice(lc).map(function (c) { return c[1]; })]).setFontWeight('bold').setBackground('#E1F0EC').setFontColor('#0A544E');
    (def.ocultas || []).forEach(function (k) { var i = def.cols.map(function (c) { return c[0]; }).indexOf(k); if (i >= lc) sh.hideColumns(i + 1); });
  }
  var n = sh.getLastRow(), filas = [];
  if (n > 1) filas = sh.getRange(2, 1, n - 1, def.cols.length).getValues();
  var self = this;
  var t = { sh: sh, def: def, filas: filas.map(function (f) { return self.leerFila(def.cols, f); }) };
  this._tablas[nombre] = t;
  return t;
};
SheetStore.prototype.leerFila = function (cols, f) {
  var o = {}, tz = this.tz;
  cols.forEach(function (c, i) {
    var v = f[i];
    if (c[2] === 'n') o[c[0]] = Number(v) || 0;
    else if (c[2] === 'b') o[c[0]] = v === true || v === 'Sí' || v === 'TRUE' || v === 'true';
    else if (c[2] === 'j') { try { o[c[0]] = v ? JSON.parse(v) : null; } catch (e) { o[c[0]] = null; } }
    else o[c[0]] = v instanceof Date ? Utilities.formatDate(v, tz, 'yyyy-MM-dd HH:mm') : String(v == null ? '' : v);
  });
  return o;
};
function valoresFila(cols, o) {
  return cols.map(function (c) {
    var v = o[c[0]];
    if (c[2] === 'n') return Number(v) || 0;
    if (c[2] === 'b') return v === false ? 'No' : 'Sí';
    if (c[2] === 'j') return JSON.stringify(v == null ? null : v);
    return String(v == null ? '' : v);
  });
}
function formatosFila(cols) { return cols.map(function (c) { return c[2] === 'n' ? '0.###' : '@'; }); }
function escribirFila(sh, fila, vals, fmts) { sh.getRange(fila, 1, 1, vals.length).setNumberFormats([fmts]).setValues([vals]); }
function buscarFila(sh, col, valor) {
  var n = sh.getLastRow(); if (n < 2 || !valor) return 0;
  var c = sh.getRange(2, col, n - 1, 1).createTextFinder(String(valor)).matchEntireCell(true).matchCase(true).findNext();
  return c ? c.getRow() : 0;
}
SheetStore.prototype.upsert = function (nombre, obj) {
  var t = this.tabla(nombre), def = t.def, k = obj[def.clave];
  var col = def.cols.map(function (c) { return c[0]; }).indexOf(def.clave) + 1;
  var vals = valoresFila(def.cols, obj), fmts = formatosFila(def.cols);
  var fila = buscarFila(t.sh, col, k);
  if (fila) escribirFila(t.sh, fila, vals, fmts); else escribirFila(t.sh, t.sh.getLastRow() + 1, vals, fmts);
  var limpio = this.leerFila(def.cols, vals), i;
  for (i = 0; i < t.filas.length; i++) if (t.filas[i][def.clave] === k) { t.filas[i] = limpio; return; }
  t.filas.push(limpio);
};
SheetStore.prototype.borrar = function (nombre, filtro) {
  var t = this.tabla(nombre), n = t.sh.getLastRow(); if (n < 2) return;
  var vals = t.sh.getRange(2, 1, n - 1, t.def.cols.length).getValues(), self = this;
  for (var i = vals.length - 1; i >= 0; i--) if (filtro(self.leerFila(t.def.cols, vals[i]))) t.sh.deleteRow(i + 2);
  t.filas = t.filas.filter(function (o) { return !filtro(o); });
};

SheetStore.prototype.getUser = function (u) { return copiar(this.tabla('Usuarios').filas.filter(function (x) { return x.usuario === u; })[0] || null); };
SheetStore.prototype.getUsers = function () { return copiar(this.tabla('Usuarios').filas); };
SheetStore.prototype.putUser = function (u) {
  var o = copiar(u), p = o.plantaId && o.plantaId !== '*' ? this.getPlanta(o.plantaId) : null;
  o.planta = p ? p.nombre : (o.rol === 'super' ? 'Todas' : '');
  var pm = TP.permisosDe(o);
  o.permisosTxt = o.rol === 'super' ? 'Acceso total' : TP.MODULOS.map(function (m) { return m.t + ': ' + TP.NIVELES[pm[m.k]]; }).join('\n');
  this.upsert('Usuarios', o);
};
SheetStore.prototype.getPlanta = function (id) { return copiar(this.tabla('Plantas').filas.filter(function (x) { return x.id === id; })[0] || null); };
SheetStore.prototype.getPlantas = function () { return copiar(this.tabla('Plantas').filas); };
SheetStore.prototype.putPlanta = function (p) { this.upsert('Plantas', p); };
SheetStore.prototype.crearPlanta = function (p) {
  var carpeta = DriveApp.getFolderById(this.props.getProperty('PLANTAS_ID'));
  var ss = SpreadsheetApp.create('TrazaPlanta · ' + p.nombre);
  var cols = this.columnas(), primera = true;
  TP.COLECCIONES.forEach(function (c) {
    var sh;
    if (primera) { sh = ss.getSheets()[0]; sh.setName(TP.HOJA[c]); primera = false; } else sh = ss.insertSheet(TP.HOJA[c]);
    prepararHojaPlanta(sh, cols[c]);
  });
  DriveApp.getFileById(ss.getId()).moveTo(carpeta);
  p.hojaId = ss.getId(); p.enlace = ss.getUrl();
  this.putPlanta(p);
};

SheetStore.prototype.getSesion = function (h) {
  var c = this.cache.get('ses:' + h);
  if (c) { try { return JSON.parse(c); } catch (e) { /* sigue */ } }
  var t = this.tabla('Sesiones'), s = t.filas.filter(function (x) { return x.hash === h; })[0] || null;
  if (s) this.cache.put('ses:' + h, JSON.stringify(s), 21600);
  return copiar(s);
};
SheetStore.prototype.putSesion = function (s) {
  this.upsert('Sesiones', s);
  this.cache.put('ses:' + s.hash, JSON.stringify(s), 21600);
  if (Math.random() < 0.05) this.limpiarSesiones();
};
SheetStore.prototype.delSesion = function (h) { this.cache.remove('ses:' + h); this.borrar('Sesiones', function (s) { return s.hash === h; }); };
SheetStore.prototype.delSesionesDe = function (u) {
  var self = this;
  this.tabla('Sesiones').filas.forEach(function (s) { if (s.usuario === u) self.cache.remove('ses:' + s.hash); });
  this.borrar('Sesiones', function (s) { return s.usuario === u; });
};
SheetStore.prototype.limpiarSesiones = function () { var ahora = Date.now(), self = this; this.borrar('Sesiones', function (s) { if (s.expira < ahora) { self.cache.remove('ses:' + s.hash); return true; } return false; }); };

SheetStore.prototype.getActividad = function (clave) {
  var t = this.tabla('Actividad');
  for (var i = t.filas.length - 1; i >= 0; i--) if (t.filas[i].clave === clave) return copiar(t.filas[i]);
  return null;
};
SheetStore.prototype.putActividad = function (a) { var o = copiar(a); o.detalleTxt = TP.detalleTxt(o.detalle); this.upsert('Actividad', o); };
SheetStore.prototype.listActividad = function (f) {
  f = f || {};
  return copiar(this.tabla('Actividad').filas.filter(function (a) { return (!f.desde || a.fecha >= f.desde) && (!f.hasta || a.fecha <= f.hasta) && (!f.plantaId || a.plantaId === f.plantaId); }));
};
SheetStore.prototype.alertar = function (m, extra) {
  var para = [CORREO_ADMIN].concat(String(extra || '').split(/[\s,;]+/).filter(Boolean));
  try {
    if (MailApp.getRemainingDailyQuota() < 1) return;
    MailApp.sendEmail({ to: para.join(','), subject: 'TrazaPlanta · ' + m.asunto, body: m.cuerpo + '\n\n— Mensaje automático de TrazaPlanta. Ingrese a la aplicación para registrar el seguimiento.', name: 'TrazaPlanta · Control sanitario' });
  } catch (e) { console.error('No se pudo enviar la alerta: ' + e.message); }
};
SheetStore.prototype.getConfig = function (k) { var r = this.tabla('Config').filas.filter(function (x) { return x.clave === k; })[0]; return r ? r.valor : ''; };
SheetStore.prototype.setConfig = function (k, v) { this.upsert('Config', { clave: k, valor: String(v) }); };

// ----- Hojas de cada planta (columna A = id, B = datos JSON, luego columnas legibles)
SheetStore.prototype.columnas = function () { if (!this._cols) this._cols = COLUMNAS(); return this._cols; };
SheetStore.prototype.libro = function (p) {
  if (this._libros[p]) return this._libros[p];
  var pl = this.getPlanta(p);
  if (!pl || !pl.hojaId) throw new Error('La planta no tiene hoja de datos asociada.');
  this._libros[p] = SpreadsheetApp.openById(pl.hojaId);
  return this._libros[p];
};
SheetStore.prototype.hoja = function (p, c) {
  var ss = this.libro(p), sh = ss.getSheetByName(TP.HOJA[c]);
  if (!sh) {
    try { sh = ss.insertSheet(TP.HOJA[c]); prepararHojaPlanta(sh, this.columnas()[c]); }
    catch (e) { SpreadsheetApp.flush(); sh = ss.getSheetByName(TP.HOJA[c]); if (!sh) throw e; }
  }
  return sh;
};
SheetStore.prototype.getColl = function (p, c) {
  var k = p + '|' + c;
  if (!this._colls[k]) {
    var sh = this.hoja(p, c), n = sh.getLastRow(), out = [];
    if (n > 1) sh.getRange(2, 2, n - 1, 1).getValues().forEach(function (f) { if (f[0]) { try { out.push(JSON.parse(f[0])); } catch (e) { /* fila dañada: se ignora */ } } });
    this._colls[k] = out;
  }
  return copiar(this._colls[k]);
};
SheetStore.prototype.filaLegible = function (c, r, D) {
  var self = this, def = this.columnas()[c];
  var vals = [r.id, JSON.stringify(r)], fmts = ['@', '@'];
  def.forEach(function (col) {
    var v = '';
    try { v = col[1](r, D); } catch (e) { v = ''; }
    if (col[2] === 'n') { vals.push(Number(v) || 0); fmts.push('0.###'); } else { vals.push(String(v == null ? '' : v)); fmts.push('@'); }
  });
  var catalogo = TP.CATALOGOS.indexOf(c) >= 0;
  vals.push(r.anulado ? (catalogo ? 'Inactivo' : 'ANULADO') + (r.motivoAnul ? ': ' + r.motivoAnul : '') : (r.mod ? 'Corregido' : 'Activo'));
  vals.push(r.creadoPor || '');
  vals.push(r.creado ? self.fechaLocal(r.creado) : '');
  vals.push(r.anulado ? (r.anuladoPor || '') + ' · ' + (r.fechaAnul ? self.fechaLocal(r.fechaAnul) : '') : (r.mod ? (r.modPor || '') + ' · ' + self.fechaLocal(r.mod) + ' · ' + (r.motivoMod || '') : ''));
  fmts.push('@', '@', '@', '@');
  return { vals: vals, fmts: fmts };
};
SheetStore.prototype.fechaLocal = function (isoTxt) { try { return Utilities.formatDate(new Date(isoTxt), this.tz, 'yyyy-MM-dd HH:mm'); } catch (e) { return String(isoTxt); } };
SheetStore.prototype.insertar = function (p, c, r, D) {
  var sh = this.hoja(p, c), f = this.filaLegible(c, r, D);
  escribirFila(sh, sh.getLastRow() + 1, f.vals, f.fmts);
  var k = p + '|' + c; if (this._colls[k]) this._colls[k].push(copiar(r));
};
SheetStore.prototype.insertarLote = function (p, c, lista, D) {
  if (!lista || !lista.length) return;
  var self = this, sh = this.hoja(p, c), vals = [], fmts = [];
  lista.forEach(function (r) {
    var f = self.filaLegible(c, r, D);
    vals.push(f.vals); fmts.push(f.fmts);
  });
  var startRow = sh.getLastRow() + 1, endRow = startRow + vals.length - 1;
  if (typeof sh.getMaxRows === 'function' && typeof sh.insertRowsAfter === 'function' && endRow > sh.getMaxRows()) {
    sh.insertRowsAfter(sh.getMaxRows(), endRow - sh.getMaxRows() + 50);
  }
  sh.getRange(startRow, 1, vals.length, vals[0].length).setNumberFormats(fmts).setValues(vals);
  var k = p + '|' + c;
  if (this._colls[k]) lista.forEach(function (r) { self._colls[k].push(copiar(r)); });
};
SheetStore.prototype.reemplazar = function (p, c, r, D) {
  var sh = this.hoja(p, c), fila = buscarFila(sh, 1, r.id);
  if (!fila) return this.insertar(p, c, r, D);
  var f = this.filaLegible(c, r, D);
  escribirFila(sh, fila, f.vals, f.fmts);
  var k = p + '|' + c, a = this._colls[k];
  if (a) for (var i = 0; i < a.length; i++) if (a[i].id === r.id) { a[i] = copiar(r); break; }
};

// ---------------------------------------------------------------------
// Utilidades de formato de hojas
// ---------------------------------------------------------------------
function copiar(o) { return o == null ? null : JSON.parse(JSON.stringify(o)); }
function encabezar(sh, titulos) {
  var r = sh.getRange(1, 1, 1, titulos.length);
  r.setValues([titulos]).setFontWeight('bold').setBackground('#E1F0EC').setFontColor('#0A544E').setWrap(true).setVerticalAlignment('middle');
  sh.setFrozenRows(1);
  sh.setRowHeight(1, 36);
}
function crearHojaMaestra(ss, nombre) {
  var def = MAESTRO[nombre], sh = ss.getSheetByName(nombre) || ss.insertSheet(nombre);
  encabezar(sh, def.cols.map(function (c) { return c[1]; }));
  sh.setColumnWidths(1, def.cols.length, 150);
  (def.ocultas || []).forEach(function (k) { var i = def.cols.map(function (c) { return c[0]; }).indexOf(k); if (i >= 0) sh.hideColumns(i + 1); });
  if (def.oculta) sh.hideSheet();
  return sh;
}
function prepararHojaPlanta(sh, def) {
  var titulos = ['id', 'datos (no editar)'].concat(def.map(function (c) { return c[0]; })).concat(META);
  encabezar(sh, titulos);
  sh.hideColumns(1, 2);
  sh.setColumnWidths(3, titulos.length - 2, 160);
}

// ---------------------------------------------------------------------
// Funciones para ejecutar desde el editor
// ---------------------------------------------------------------------
function instalar() {
  var props = PropertiesService.getScriptProperties();
  if (props.getProperty('MASTER_ID')) {
    console.log('TrazaPlanta ya estaba instalado. No se cambió nada.');
    verEnlaces();
    return;
  }
  var raiz = DriveApp.createFolder('TrazaPlanta');
  var plantas = raiz.createFolder('Plantas');
  var ss = SpreadsheetApp.create('TrazaPlanta · Maestro');
  var nombres = Object.keys(MAESTRO);
  ss.getSheets()[0].setName(nombres[0]);
  nombres.forEach(function (n) { crearHojaMaestra(ss, n); });
  DriveApp.getFileById(ss.getId()).moveTo(raiz);
  props.setProperties({ MASTER_ID: ss.getId(), ROOT_ID: raiz.getId(), PLANTAS_ID: plantas.getId() });

  var st = new SheetStore();
  st.setConfig('umbralInactividad', '3');
  st.setConfig('instalado', TP.marcaLocal());
  var clave = TP.claveTemporal();
  st.putUser(TP.crearUsuarioObj({ usuario: USUARIO_ADMIN, nombre: NOMBRE_ADMIN, rol: 'super', plantaId: '*', correo: CORREO_ADMIN }, clave, Utilities.getUuid()));
  console.log('====================================================');
  console.log(' TrazaPlanta quedó instalado.');
  console.log(' Carpeta en Drive: ' + raiz.getUrl());
  console.log(' Libro maestro:    ' + ss.getUrl());
  console.log(' SU USUARIO:       ' + USUARIO_ADMIN);
  console.log(' CLAVE TEMPORAL:   ' + clave);
  console.log(' Al entrar la primera vez, la aplicación le pedirá crear su propia clave.');
  console.log(' Siguiente paso: Implementar > Nueva implementación > Aplicación web.');
  console.log('====================================================');
}

function verEnlaces() {
  var props = PropertiesService.getScriptProperties();
  var id = props.getProperty('MASTER_ID');
  if (!id) { console.log('Todavía no está instalado. Ejecute instalar().'); return; }
  console.log('Carpeta TrazaPlanta: ' + DriveApp.getFolderById(props.getProperty('ROOT_ID')).getUrl());
  console.log('Libro maestro: ' + SpreadsheetApp.openById(id).getUrl());
  new SheetStore().getPlantas().forEach(function (p) { console.log('Planta «' + p.nombre + '»: ' + p.enlace); });
  try { console.log('Dirección del servidor (para config.js): ' + ScriptApp.getService().getUrl()); } catch (e) { /* aún sin implementar */ }
}

function crearPlantaDemo() {
  var st = new SheetStore();
  return st.lock(function () {
    var nombre = 'Planta de práctica';
    if (st.getPlantas().some(function (p) { return p.nombre === nombre; })) { console.log('La planta de práctica ya existe.'); return; }
    var p = { id: 'pl' + Utilities.getUuid().replace(/-/g, '').slice(0, 14), nombre: nombre, nit: '', ciudad: '', contacto: '', telefono: '', activa: true, creada: TP.marcaLocal(), hojaId: '', enlace: '' };
    st.crearPlanta(p);
    TP.sembrarPlanta(st, p.id, TP.datosDemo(TP.hoy()));
    var usuario = 'practica';
    var n = 1; while (st.getUser(usuario)) usuario = 'practica' + (++n);
    var clave = TP.claveTemporal();
    st.putUser(TP.crearUsuarioObj({ usuario: usuario, nombre: 'Usuario de práctica', rol: 'usuario', plantaId: p.id }, clave, Utilities.getUuid()));
    console.log('Planta de práctica creada: ' + st.getPlanta(p.id).enlace);
    console.log('Usuario: ' + usuario + '   Clave temporal: ' + clave);
  });
}

function restablecerClaveAdministrador() {
  var st = new SheetStore();
  st.lock(function () {
    var u = st.getUser(USUARIO_ADMIN);
    var clave = TP.claveTemporal();
    if (!u) { u = TP.crearUsuarioObj({ usuario: USUARIO_ADMIN, nombre: NOMBRE_ADMIN, rol: 'super', plantaId: '*', correo: CORREO_ADMIN }, clave, Utilities.getUuid()); }
    else { u.salt = Utilities.getUuid(); u.hash = TP.hashClave(u.salt, clave); u.cambiarClave = true; u.activo = true; u.rol = 'super'; u.plantaId = '*'; }
    st.putUser(u); st.delSesionesDe(USUARIO_ADMIN);
    console.log('Usuario: ' + USUARIO_ADMIN + '   Nueva clave temporal: ' + clave);
  });
}

function probarAlertaCorreo() {
  MailApp.sendEmail(CORREO_ADMIN, 'TrazaPlanta · Prueba de alertas', 'Las alertas sanitarias y ambientales de TrazaPlanta llegarán a este correo.');
  console.log('Correo de prueba enviado a ' + CORREO_ADMIN + '. Cuota restante hoy: ' + MailApp.getRemainingDailyQuota());
}

function limpiarSesionesVencidas() { var st = new SheetStore(); st.lock(function () { st.limpiarSesiones(); }); console.log('Listo.'); }
