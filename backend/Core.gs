/* ARCHIVO GENERADO por tools/build.js a partir de js/core*.js.
   No lo edite aquí: edite los módulos en js/ y vuelva a ejecutar el script. */

/* ===== core.js ===== */
/* =====================================================================
   TrazaPlanta · NÚCLEO COMPARTIDO
   ---------------------------------------------------------------------
   Este archivo lo usan la aplicación (navegador) y el servidor (Google
   Apps Script). tools/build.py lo copia tal cual a backend/Core.gs.

   Reglas para editarlo:
   - Nada de APIs del navegador (window, document, fetch, localStorage)
     ni de Google (SpreadsheetApp, DriveApp...). Solo JavaScript puro.
   - Todo es síncrono.
   - Si cambia una regla de negocio, cámbiela AQUÍ: aplica a la app y
     al servidor a la vez. Luego ejecute: python3 tools/build.py
   ===================================================================== */
var TP = (function () {
  'use strict';

  var VERSION = '3.2.1';

  // Puntos de extensión: los usan js/core-sanitario.js, js/core-costos.js y js/core-calidad.js.
  var EXT = { prep: {}, ops: {}, deps: {}, prefijo: {}, alertas: [], privados: {}, opMod: {}, alCrear: {} };

  // Orden topológico para importación masiva desde Excel
  var IMPORT_COLLS = ['insumos', 'proveedores', 'clientes', 'recetas', 'recepciones', 'producciones', 'despachos', 'pedidos'];
  function normTexto(s) {
    return String(s == null ? '' : s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').trim();
  }
  function normFecha(v) {
    var s = String(v == null ? '' : v).trim();
    if (!s) return '';
    if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
    var m = /^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{4})$/.exec(s);
    if (m) return m[3] + '-' + z2(Number(m[2])) + '-' + z2(Number(m[1]));
    var m2 = /^(\d{4})[\/.](\d{1,2})[\/.](\d{1,2})$/.exec(s);
    if (m2) return m2[1] + '-' + z2(Number(m2[2])) + '-' + z2(Number(m2[3]));
    return s.slice(0, 10);
  }
  function esSi(v) {
    if (v === true || v === 1) return true;
    var s = normTexto(v);
    return s === 'si' || s === 's' || s === 'true' || s === '1' || s === 'x' || s === 'yes';
  }

  // ------------------------------------------------------------------
  // Catálogos fijos
  // ------------------------------------------------------------------
  var COLECCIONES = ['insumos', 'proveedores', 'clientes', 'recetas', 'recepciones', 'producciones', 'empaques', 'despachos', 'pedidos', 'bajas'];
  var CATALOGOS = ['insumos', 'proveedores', 'clientes', 'recetas'];
  // Colecciones que el jefe de calidad y el administrador pueden corregir.
  // Las demás (producción, empaque, despacho, bajas) solo se anulan y se registran de nuevo.
  var EDITABLES = ['insumos', 'proveedores', 'clientes', 'recetas', 'recepciones', 'pedidos'];
  var HOJA = { insumos: 'Insumos', proveedores: 'Proveedores', clientes: 'Clientes', recetas: 'Recetas', recepciones: 'Recepciones', producciones: 'Producción', empaques: 'Empaque', despachos: 'Despachos', pedidos: 'Pedidos', bajas: 'Bajas' };
  var NOMBRES = {
    insumos: ['insumo', 'insumos'], proveedores: ['proveedor', 'proveedores'], clientes: ['cliente', 'clientes'],
    recetas: ['receta', 'recetas'], recepciones: ['recepción', 'recepciones'], producciones: ['producción', 'producciones'],
    empaques: ['empaque', 'empaques'], despachos: ['despacho', 'despachos'], pedidos: ['pedido', 'pedidos'], bajas: ['baja', 'bajas']
  };
  var TIPOS = [
    { k: 'Materia prima', p: 'MP' }, { k: 'Aditivo o ingrediente menor', p: 'AD' },
    { k: 'Empaque primario', p: 'EP' }, { k: 'Empaque secundario', p: 'ES' }, { k: 'Otro insumo', p: 'OI' }
  ];
  var UNIDADES = ['und', 'paquete', 'docena', 'caja', 'rollo', 'kg', 'g', 'mg', 'lb', 'bulto', 'L', 'mL', 'gal', 'm', 'cm'];
  var FAMILIAS_U = {
    masa: { kg: 1000, g: 1, mg: 0.001, lb: 500, bulto: 50000 },
    vol: { L: 1000, mL: 1, gal: 3785.41 },
    cnt: { und: 1, paquete: 1, docena: 12, caja: 1, rollo: 1 },
    lon: { m: 100, cm: 1 }
  };
  function familiaU(u) {
    for (var k in FAMILIAS_U) if (Object.prototype.hasOwnProperty.call(FAMILIAS_U[k], u)) return k;
    return '';
  }
  function factorU(u) { var f = familiaU(u); return f ? FAMILIAS_U[f][u] : 0; }
  function sonCompatiblesU(u1, u2) {
    if (!u1 || !u2 || u1 === u2) return true;
    var f1 = familiaU(u1), f2 = familiaU(u2);
    return !!f1 && !!f2 && (f1 === f2 || ((f1 === 'masa' || f1 === 'vol') && (f2 === 'masa' || f2 === 'vol')));
  }
  function convertirU(cant, desdeU, haciaU) {
    var q = num(cant);
    if (!desdeU || !haciaU || desdeU === haciaU) return Math.round(q * 1000000) / 1000000;
    var f1 = familiaU(desdeU), f2 = familiaU(haciaU);
    if (!f1 || !f2) return Math.round(q * 1000000) / 1000000;
    if (f1 === f2 || ((f1 === 'masa' || f1 === 'vol') && (f2 === 'masa' || f2 === 'vol'))) {
      return Math.round((q * factorU(desdeU) / factorU(haciaU)) * 1000000) / 1000000;
    }
    return Math.round(q * 1000000) / 1000000;
  }
  function opcionesUnidad(uActual, uBase) {
    var vistas = [], ord = [];
    if (uBase && UNIDADES.indexOf(uBase) >= 0) { ord.push(uBase); vistas.push(uBase); }
    UNIDADES.forEach(function (u) { if (vistas.indexOf(u) < 0 && sonCompatiblesU(u, uBase)) { ord.push(u); vistas.push(u); } });
    UNIDADES.forEach(function (u) { if (vistas.indexOf(u) < 0) { ord.push(u); vistas.push(u); } });
    var sel = uActual || uBase || UNIDADES[0];
    if (UNIDADES.indexOf(sel) < 0) ord.unshift(sel);
    return ord.map(function (u) { return '<option value="' + u + '"' + (u === sel ? ' selected' : '') + '>' + u + '</option>'; }).join('');
  }
  var ALMAC = ['Ambiente, lugar seco y fresco', 'Refrigeración (0 a 4 °C)', 'Congelación (−18 °C o menos)', 'Bodega de empaques', 'Bodega de químicos (separada)'];
  var MOTIVOS = ['Vencimiento', 'Daño o rotura', 'Derrame', 'Contaminación o no conformidad', 'Merma de almacenamiento', 'Pérdida por descuido / operación (empresa)', 'Pérdida en proceso (empresa)', 'Devolución a proveedor', 'Ajuste por conteo físico', 'Estandarización de inventario', 'Muestra de laboratorio', 'Otro'];
  var DESTINOS_RCT = ['PT', 'MP', 'AMBOS'];
  var DESTINOS_LBL = { PT: 'Producto terminado', MP: 'Materia prima (semielaborado)', AMBOS: 'Producto terminado y materia prima' };
  var ESTADOS_PROV = ['Aprobado', 'En evaluación', 'Suspendido'];
  var ESTADOS_REC = ['Aprobado', 'Condicionado', 'Rechazado'];
  var ESTADOS_PED = ['Pendiente', 'Despachado', 'Cancelado'];
  var ESTADOS_LIB = ['Liberado', 'Retenido', 'Rechazado'];
  var CATS_CALIDAD = ['General', 'Cárnicos y derivados', 'Lácteos y derivados', 'Fruver (frutas y hortalizas)', 'Granos, harinas y secos', 'Salsas, aceites y líquidos', 'Aditivos y condimentos', 'Empaque primario', 'Empaque secundario', 'Químicos de limpieza'];
  var TIPOS_CONTROL = ['Visual / sensorial', 'Temperatura (°C)', 'pH', '°Brix', 'Peso / dosificación', 'Tiempo (min)', 'Humedad (%)', 'Sellado / vacío', 'Otro parámetro'];
  var ROLES = { super: 'Administrador general', jefe: 'Jefe de calidad', usuario: 'Usuario de planta' };

  var CK_ALIM = ['Temperatura de recepción conforme (si aplica)', 'Características organolépticas conformes (color, olor, textura)', 'Empaque del proveedor íntegro y limpio', 'Rotulado completo: nombre, lote, vencimiento y registro sanitario', 'Fecha de vencimiento vigente al recibir', 'Ausencia de plagas, humedad o materia extraña', 'Vehículo de transporte limpio y en condiciones higiénicas', 'Certificado de calidad o ficha técnica entregados'];
  var CK_EMP = ['Dimensiones conformes a la ficha técnica', 'Calibre o gramaje conforme', 'Impresión legible y textos correctos', 'Material apto para contacto con alimentos (certificado)', 'Embalaje limpio, sin daños ni humedad', 'Sin olores extraños', 'Lote del proveedor identificado en el embalaje'];
  var CK_OTRO = ['Embalaje íntegro y limpio', 'Rotulado y lote identificados', 'Ficha técnica u hoja de seguridad entregada', 'Fecha de vencimiento vigente (si aplica)'];
  var CK_EMQ = ['Sellado hermético y uniforme', 'Rotulado con lote y fecha de vencimiento legibles', 'Empaque limpio, íntegro y sin deformaciones', 'Contenido neto o peso verificado', 'Producto sin materia extraña (inspección visual)'];
  var CK_DES = ['Vehículo limpio y sin olores', 'Vehículo exclusivo para alimentos (sin químicos ni animales)', 'Producto estibado y protegido', 'Temperatura de transporte conforme', 'Empaques íntegros y rotulados'];
  var CHECKS_CAT = {
    'Cárnicos y derivados': ['Cadena de frío continua (refrigerado 0–4 °C / congelado ≤ −18 °C)', 'Color rojo característico y olor fresco (sin rancidez ni amoniaco)', 'Textura firme sin exudado ni limosidad superficial', 'Certificado sanitario / guía de sacrificio o planta autorizada'],
    'Lácteos y derivados': ['Temperatura refrigerada conforme (0 a 4 °C)', 'Sin suero excesivo, abombamiento del empaque ni acidez anómala', 'Pasteurización / registro sanitario INVIMA declarado'],
    'Fruver (frutas y hortalizas)': ['Madurez, firmeza y color uniformes', 'Sin pudrición, moho, magulladuras severas ni tierra excesiva', 'Sin presencia de insectos, larvas o plagas'],
    'Granos, harinas y secos': ['Sacos/bolsas secos, sin humedad ni apelmazamiento', 'Libre de gorgojos, insectos, telarañas o excretas', 'Sin olor a moho o rancidez'],
    'Salsas, aceites y líquidos': ['Envase y tapa con sello de seguridad intacto, sin fugas ni abombamiento', 'Sin separación anormal de fases, turbidez ni fermentación', 'Ficha técnica / lote y parámetros físico-químicos (pH/Brix) conformes'],
    'Aditivos y condimentos': ['Envase hermético, protegido de humedad y luz', 'Dosificación/concentración y ficha de seguridad disponibles', 'Sin grumos ni decoloración'],
    'Empaque primario': ['Certificado de migración / apto para contacto directo con alimentos', 'Resistencia al sellado y barrera conforme a muestra aprobada'],
    'Empaque secundario': ['Resistencia mecánica (cajas sin aplastamiento ni humedad)', 'Etiqueta de identificación y código de barras legibles'],
    'Químicos de limpieza': ['Hoja de seguridad (MSDS) y ficha técnica vigentes', 'Envase original rotulado con concentración y fecha de vencimiento', 'Concentración de ingrediente activo verificada']
  };

  // Apartados del menú y permisos por usuario (e = Registrar · v = Solo consultar · n = Sin acceso)
  var NIVELES = { e: 'Registrar', v: 'Solo consultar', n: 'Sin acceso' };
  var MODULOS = [
    { k: 'insumos', t: 'Materias primas e insumos', g: 'Maestros' },
    { k: 'proveedores', t: 'Proveedores', g: 'Maestros' },
    { k: 'clientes', t: 'Clientes', g: 'Maestros' },
    { k: 'recetas', t: 'Recetas y productos', g: 'Maestros' },
    { k: 'recepcion', t: 'Recepción de insumos', g: 'Operación' },
    { k: 'produccion', t: 'Producción', g: 'Operación' },
    { k: 'empaque', t: 'Empaque', g: 'Operación' },
    { k: 'despacho', t: 'Despacho', g: 'Operación' },
    { k: 'pedidos', t: 'Pedidos', g: 'Operación' },
    { k: 'inventario', t: 'Inventario y bajas', g: 'Control' },
    { k: 'trazabilidad', t: 'Trazabilidad', g: 'Control', soloVer: true }
  ];
  var MOD_COLL = { insumos: 'insumos', proveedores: 'proveedores', clientes: 'clientes', recetas: 'recetas', recepciones: 'recepcion', producciones: 'produccion', empaques: 'empaque', despachos: 'despacho', pedidos: 'pedidos', bajas: 'inventario' };
  var OCULTABLES = [];
  function moduloDe(k) { for (var i = 0; i < MODULOS.length; i++) if (MODULOS[i].k === k) return MODULOS[i]; return null; }
  function nivelPorDefecto(m, rol) { var d = m.def && m.def[rol]; return NIVELES[d] ? d : 'e'; }
  function permisosDe(u) {
    var o = {}, p = (u && u.permisos && typeof u.permisos === 'object') ? u.permisos : {};
    MODULOS.forEach(function (m) {
      var v = u && u.rol === 'super' ? 'e' : (NIVELES[p[m.k]] ? p[m.k] : nivelPorDefecto(m, u && u.rol));
      if (m.soloVer && v === 'e') v = 'v';
      o[m.k] = v;
    });
    return o;
  }
  function nivel(u, mod) { if (!u) return 'n'; if (!mod || !moduloDe(mod)) return 'e'; return permisosDe(u)[mod]; }
  function limpiarPermisos(src) {
    var o = {}; src = src && typeof src === 'object' ? src : {};
    MODULOS.forEach(function (m) { var v = src[m.k]; if (NIVELES[v]) o[m.k] = m.soloVer && v === 'e' ? 'v' : v; });
    return o;
  }
  function filtrarPrivados(u, coll, r) {
    if (!r || !EXT.privados[coll] || nivel(u, 'costos') !== 'n') return r;
    var c = copia(r); EXT.privados[coll].quitar(c); return c;
  }

  var PREF = { proveedores: ['PRV', 3], clientes: ['CLI', 3], recetas: ['PT', 3], recepciones: ['REC', 4], producciones: ['OP', 4], empaques: ['EMQ', 4], despachos: ['DES', 4], pedidos: ['PED', 4], bajas: ['BJ', 4] };

  // ------------------------------------------------------------------
  // Utilidades
  // ------------------------------------------------------------------
  function z2(n) { n = Number(n) || 0; return (n < 10 ? '0' : '') + n; }
  function hoy(d) { d = d || new Date(); return d.getFullYear() + '-' + z2(d.getMonth() + 1) + '-' + z2(d.getDate()); }
  function hora(d) { d = d || new Date(); return z2(d.getHours()) + ':' + z2(d.getMinutes()); }
  function ahora() { return new Date().toISOString(); }
  function marcaLocal(ms) { var d = ms ? new Date(ms) : new Date(); return hoy(d) + ' ' + hora(d); }
  function parseF(s) { var p = String(s || '').split('-'); return new Date(+p[0], (+p[1] || 1) - 1, +p[2] || 1); }
  function sumarDias(s, n) { var d = parseF(s); d.setDate(d.getDate() + Number(n || 0)); return hoy(d); }
  function difDias(a, b) { return Math.round((parseF(b) - parseF(a)) / 864e5); }
  function yymmdd(s) { return String(s || '').slice(2).replace(/-/g, ''); }
  function n2(x) { return Math.round((+x || 0) * 100) / 100; }
  function n3(x) { return Math.round((+x || 0) * 1000) / 1000; }
  function num(v) { var x = parseFloat(String(v == null ? '' : v).replace(',', '.')); return isFinite(x) ? x : 0; }
  function txt(v, max) { return String(v == null ? '' : v).replace(/\s+$/, '').replace(/^\s+/, '').slice(0, max || 300); }
  function fmt(x) { return String(n3(x)).replace('.', ','); }
  function esFecha(s) { return /^\d{4}-\d{2}-\d{2}$/.test(String(s || '')); }
  function act(a) { return (a || []).filter(function (x) { return x && !x.anulado; }); }
  function porId(a, id) { if (!a || !id) return null; for (var i = 0; i < a.length; i++) if (a[i] && a[i].id === id) return a[i]; return null; }
  function uniq(a) { var o = []; (a || []).forEach(function (x) { if (o.indexOf(x) < 0) o.push(x); }); return o; }
  function copia(o) { return o == null ? o : JSON.parse(JSON.stringify(o)); }
  function uid() { var s = Date.now().toString(36); while (s.length < 22) s += Math.random().toString(36).slice(2, 8); return s.slice(0, 22); }
  function tipoPorNombre(k) { for (var i = 0; i < TIPOS.length; i++) if (TIPOS[i].k === k) return TIPOS[i]; return null; }
  function esEmpaque(ins) { return !!ins && String(ins.tipo || '').indexOf('Empaque') === 0; }
  function checksPara(ins) {
    if (!ins) return [];
    var base = esEmpaque(ins) ? CK_EMP : (ins.tipo === 'Otro insumo' ? CK_OTRO : CK_ALIM);
    var cat = ins.categoriaCalidad && ins.categoriaCalidad !== 'General' ? CHECKS_CAT[ins.categoriaCalidad] : null;
    var extras = String(ins.criteriosExtra || '').split(/\r?\n/).map(function (x) { return txt(x, 200); }).filter(Boolean);
    return (!cat && !extras.length) ? base : uniq(base.concat(cat || []).concat(extras));
  }
  function destinoReceta(r) { var d = r && r.destino; return DESTINOS_RCT.indexOf(d) >= 0 ? d : 'PT'; }
  function unidadReceta(r) { return (r && r.unidad) || 'und'; }
  function esRecetaPT(r) { var d = destinoReceta(r); return d === 'PT' || d === 'AMBOS'; }
  function esRecetaMP(r) { var d = destinoReceta(r); return d === 'MP' || d === 'AMBOS'; }
  function loteLiberado(o) { return !o || (o.liberado !== 'Retenido' && o.liberado !== 'Rechazado'); }
  function plural(coll, n) { var p = NOMBRES[coll] || [coll, coll]; return n === 1 ? p[0] : p[1]; }
  function detalleTxt(det) {
    if (!det) return '';
    if (typeof det === 'string') { try { det = JSON.parse(det); } catch (e) { return det; } }
    return Object.keys(det).filter(function (k) { return det[k] > 0; }).map(function (k) { return det[k] + ' ' + plural(k, det[k]); }).join(', ');
  }

  // ------------------------------------------------------------------
  // SHA-256 en JavaScript puro (mismo resultado en navegador y servidor)
  // ------------------------------------------------------------------
  var K256 = null, H256 = null;
  function rotr(v, n) { return (v >>> n) | (v << (32 - n)); }
  function frac32(x) { return ((x - Math.floor(x)) * 4294967296) | 0; }
  function utf8(s) {
    s = String(s); var o = '';
    for (var i = 0; i < s.length; i++) {
      var c = s.charCodeAt(i);
      if (c < 0x80) o += String.fromCharCode(c);
      else if (c < 0x800) o += String.fromCharCode(0xc0 | (c >> 6), 0x80 | (c & 63));
      else if (c >= 0xd800 && c < 0xdc00 && i + 1 < s.length) {
        var c2 = s.charCodeAt(++i), cp = 0x10000 + ((c - 0xd800) << 10) + (c2 - 0xdc00);
        o += String.fromCharCode(0xf0 | (cp >> 18), 0x80 | ((cp >> 12) & 63), 0x80 | ((cp >> 6) & 63), 0x80 | (cp & 63));
      } else o += String.fromCharCode(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
    }
    return o;
  }
  function sha256(str) {
    var i, j;
    if (!K256) {
      K256 = []; H256 = [];
      for (var n = 2, cnt = 0; cnt < 64; n++) {
        var primo = true;
        for (var d = 2; d * d <= n; d++) if (n % d === 0) { primo = false; break; }
        if (primo) { if (cnt < 8) H256[cnt] = frac32(Math.pow(n, 1 / 2)); K256[cnt] = frac32(Math.pow(n, 1 / 3)); cnt++; }
      }
    }
    var s = utf8(str), L = s.length, words = [];
    for (i = 0; i < L; i++) words[i >> 2] |= (s.charCodeAt(i) & 255) << (24 - (i % 4) * 8);
    words[L >> 2] |= 0x80 << (24 - (L % 4) * 8);
    var nW = (((L + 8) >> 6) + 1) * 16;
    for (i = 0; i < nW; i++) if (words[i] === undefined) words[i] = 0;
    words[nW - 1] = (L * 8) | 0;
    words[nW - 2] = Math.floor(L * 8 / 4294967296);
    var H = H256.slice(), W = new Array(64);
    for (j = 0; j < nW; j += 16) {
      for (i = 0; i < 16; i++) W[i] = words[j + i] | 0;
      for (i = 16; i < 64; i++) {
        var x = W[i - 15], y = W[i - 2];
        W[i] = (W[i - 16] + (rotr(x, 7) ^ rotr(x, 18) ^ (x >>> 3)) + W[i - 7] + (rotr(y, 17) ^ rotr(y, 19) ^ (y >>> 10))) | 0;
      }
      var a = H[0], b = H[1], c = H[2], dd = H[3], e = H[4], f = H[5], g = H[6], h = H[7];
      for (i = 0; i < 64; i++) {
        var t1 = (h + (rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25)) + ((e & f) ^ (~e & g)) + K256[i] + W[i]) | 0;
        var t2 = ((rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22)) + ((a & b) ^ (a & c) ^ (b & c))) | 0;
        h = g; g = f; f = e; e = (dd + t1) | 0; dd = c; c = b; b = a; a = (t1 + t2) | 0;
      }
      H[0] = (H[0] + a) | 0; H[1] = (H[1] + b) | 0; H[2] = (H[2] + c) | 0; H[3] = (H[3] + dd) | 0;
      H[4] = (H[4] + e) | 0; H[5] = (H[5] + f) | 0; H[6] = (H[6] + g) | 0; H[7] = (H[7] + h) | 0;
    }
    var out = '';
    for (i = 0; i < 8; i++) { var hx = (H[i] >>> 0).toString(16); while (hx.length < 8) hx = '0' + hx; out += hx; }
    return out;
  }
  function hashClave(salt, clave) { var h = salt + '|' + clave; for (var i = 0; i < 300; i++) h = sha256(h + '|' + salt); return h; }
  function claveTemporal() {
    var L = 'abcdefghjkmnpqrstuvwxyz', N = '23456789', s = '';
    for (var i = 0; i < 4; i++) s += L.charAt(Math.floor(Math.random() * L.length));
    s += '-';
    for (i = 0; i < 4; i++) s += N.charAt(Math.floor(Math.random() * N.length));
    return s;
  }
  function crearUsuarioObj(d, clave, salt) {
    return {
      usuario: d.usuario, nombre: d.nombre, rol: d.rol, plantaId: d.rol === 'super' ? '*' : d.plantaId, correo: d.correo || '',
      permisos: d.rol === 'super' ? {} : limpiarPermisos(d.permisos), activo: true, cambiarClave: d.cambiarClave !== false, creado: marcaLocal(), ultimoIngreso: '', salt: salt, hash: hashClave(salt, clave)
    };
  }

  // ------------------------------------------------------------------
  // Índice de movimientos (para calcular inventario rápido)
  // Cada vez que cambien los datos llame TP.tocar(D).
  // ------------------------------------------------------------------
  var VERS = typeof WeakMap !== 'undefined' ? new WeakMap() : null;
  var IDXC = typeof WeakMap !== 'undefined' ? new WeakMap() : null;
  function tocar(D) { if (VERS && D) VERS.set(D, (VERS.get(D) || 0) + 1); }
  function idx(D) {
    var v = VERS ? (VERS.get(D) || 0) : -1;
    var c = IDXC ? IDXC.get(D) : null;
    if (c && c.v === v && v !== -1) return c;
    var I = { v: v, uso: {}, bjL: {}, desp: {}, bjO: {}, emp: {}, usoOP: {} };
    act(D.producciones).forEach(function (o) {
      (o.consumos || []).forEach(function (x) {
        if (x.opOrigenId) I.usoOP[x.opOrigenId] = (I.usoOP[x.opOrigenId] || 0) + num(x.cantidad);
        else if (x.recepcionId) I.uso[x.recepcionId] = (I.uso[x.recepcionId] || 0) + num(x.cantidad);
      });
    });
    act(D.empaques).forEach(function (e) {
      I.emp[e.opId] = (I.emp[e.opId] || 0) + num(e.unidades);
      (e.lineas || []).forEach(function (l) { I.uso[l.recepcionId] = (I.uso[l.recepcionId] || 0) + num(l.cantidad) + num(l.danados); });
    });
    act(D.bajas).forEach(function (b) { var k = b.tipo === 'MP' ? 'bjL' : 'bjO'; I[k][b.refId] = (I[k][b.refId] || 0) + num(b.cantidad); });
    act(D.despachos).forEach(function (d) { (d.items || []).forEach(function (i) { I.desp[i.opId] = (I.desp[i.opId] || 0) + num(i.cantidad); }); });
    if (IDXC) IDXC.set(D, I);
    return I;
  }

  // ------------------------------------------------------------------
  // Cálculos de inventario (excluyen registros anulados)
  // ------------------------------------------------------------------
  function usoLote(D, id) { return n3(idx(D).uso[id] || 0); }
  function bajasLote(D, id) { return n3(idx(D).bjL[id] || 0); }
  function dispLote(D, r) { if (!r || r.anulado || r.estado === 'Rechazado') return 0; return n3(num(r.cantidad) - usoLote(D, r.id) - bajasLote(D, r.id)); }
  function stockInsumo(D, iid) { return n3(act(D.recepciones).filter(function (r) { return r.insumoId === iid; }).reduce(function (s, r) { return s + dispLote(D, r); }, 0)); }
  function fefo(a, b) { return String(a.fechaVenc || '9999').localeCompare(String(b.fechaVenc || '9999')) || String(a.fecha || '').localeCompare(String(b.fecha || '')); }
  function lotesDisp(D, iid) { return act(D.recepciones).filter(function (r) { return r.insumoId === iid && r.estado !== 'Rechazado' && dispLote(D, r) > 0; }).sort(fefo); }
  function despOP(D, id) { return n3(idx(D).desp[id] || 0); }
  function bajasOP(D, id) { return n3(idx(D).bjO[id] || 0); }
  function empOP(D, id) { return n3(idx(D).emp[id] || 0); }
  function usoOP(D, id) { return n3(idx(D).usoOP[id] || 0); }
  function dispOP(D, o) { if (!o || o.anulado) return 0; return n3(num(o.cantidadProducida) - despOP(D, o.id) - bajasOP(D, o.id) - usoOP(D, o.id)); }
  function pendEmp(D, o) {
    if (!o || o.anulado) return 0;
    var rc = porId(D.recetas, o.recetaId);
    if (rc && destinoReceta(rc) === 'MP' && !(rc.empaques && rc.empaques.length)) return 0;
    return Math.max(0, n3(num(o.cantidadProducida) - empOP(D, o.id) - usoOP(D, o.id)));
  }
  function lotesPT(D, rid) { return act(D.producciones).filter(function (o) { return o.recetaId === rid && loteLiberado(o) && dispOP(D, o) > 0; }).sort(function (a, b) { return String(a.fechaVenc || '9999').localeCompare(String(b.fechaVenc || '9999')) || String(a.fecha).localeCompare(String(b.fecha)); }); }
  function stockPT(D, rid) { return n3(act(D.producciones).filter(function (o) { return o.recetaId === rid; }).reduce(function (s, o) { return s + dispOP(D, o); }, 0)); }
  // Reparte una cantidad entre lotes en orden FEFO. Devuelve {lineas:[{id,cantidad}], faltante}
  function asignarFEFO(lotes, dispFn, cantidad) {
    var out = [], rest = n3(cantidad);
    for (var i = 0; i < lotes.length && rest > 0; i++) {
      var d = n3(dispFn(lotes[i])); if (d <= 0) continue;
      var t = Math.min(d, rest); out.push({ id: lotes[i].id, cantidad: n3(t) }); rest = n3(rest - t);
    }
    return { lineas: out, faltante: rest > 0 ? rest : 0 };
  }

  // ------------------------------------------------------------------
  // Códigos y lotes
  // ------------------------------------------------------------------
  function maxNum(list, prefix) {
    var m = 0, p = prefix + '-';
    (list || []).forEach(function (x) { var c = String(x.codigo || ''); if (c.indexOf(p) === 0) { var n = parseInt(c.slice(p.length), 10); if (n > m) m = n; } });
    return m;
  }
  function siguienteCodigo(list, prefix, pad) { var s = String(maxNum(list, prefix) + 1); while (s.length < pad) s = '0' + s; return prefix + '-' + s; }
  function prefijo(coll, rec) { if (EXT.prefijo[coll]) return EXT.prefijo[coll](rec); if (coll === 'insumos') { var t = tipoPorNombre(rec.tipo); return [t ? t.p : 'OI', 3]; } return PREF[coll]; }
  function genLoteMP(D, ins, fecha, excepto) {
    var base = (ins && ins.codigo ? ins.codigo : 'INS') + '-' + yymmdd(fecha), n = 1;
    var usados = {}; (D.recepciones || []).forEach(function (r) { if (r.id !== excepto) usados[String(r.loteInterno).toLowerCase()] = 1; });
    while (usados[(base + '-' + n).toLowerCase()]) n++;
    return base + '-' + n;
  }
  function genLotePT(D, rc, fecha) {
    var base = (rc && rc.codigo ? rc.codigo : 'PT') + '-' + yymmdd(fecha), n = 1;
    var usados = {}; (D.producciones || []).forEach(function (o) { usados[String(o.lote).toLowerCase()] = 1; });
    while (usados[(base + '-' + z2(n)).toLowerCase()]) n++;
    return base + '-' + z2(n);
  }

  // ------------------------------------------------------------------
  // Esquemas: solo estos campos se aceptan de la app
  // t = texto (con largo máximo), n = número, b = sí/no, [..] = lista
  // ------------------------------------------------------------------
  var CHK = [{ t: 't200', v: 't3' }];
  var ESQ = {
    insumos: { nombre: 't120', tipo: 't60', unidad: 't20', stockMin: 'n', almacenamiento: 't80', alergenos: 't200', categoriaCalidad: 't60', tempMin: 't20', tempMax: 't20', criteriosExtra: 't500', especificacion: 't1000' },
    proveedores: { nombre: 't120', nit: 't40', contacto: 't80', telefono: 't60', correo: 't120', ciudad: 't80', estado: 't30', insumos: ['t60'], obs: 't1000' },
    clientes: { nombre: 't120', nit: 't40', contacto: 't80', telefono: 't60', correo: 't120', direccion: 't200', habituales: [{ recetaId: 't60', cantidad: 'n' }], obs: 't1000' },
    recetas: { nombre: 't120', presentacion: 't120', destino: 't10', unidad: 't20', rendimiento: 'n', vidaUtil: 'n', almacenamiento: 't80', ingredientes: [{ insumoId: 't60', recetaId: 't60', cantidad: 'n', unidad: 't20', cantidadReg: 'n' }], pasos: [{ texto: 't300', parametro: 't200', requisito: 't300', tipoControl: 't40', valMin: 't20', valMax: 't20', pcc: 'b' }], empaques: [{ insumoId: 't60', upe: 'n', unidad: 't20' }], obs: 't1000' },
    recepciones: { fecha: 't10', insumoId: 't60', proveedorId: 't60', loteProveedor: 't60', loteInterno: 't60', cantidad: 'n', unidadReg: 't20', cantidadReg: 'n', esSaldoInicial: 'b', factura: 't60', fechaFab: 't10', fechaVenc: 't10', temperatura: 't20', checks: CHK, estado: 't20', recibio: 't80', obs: 't1000' },
    producciones: { fecha: 't10', recetaId: 't60', tandas: 'n', lote: 't60', fechaVenc: 't10', responsable: 't80', esSaldoInicial: 'b', costoInicialUnit: 'n', liberado: 't20', obsCalidad: 't500', checksCalidad: CHK, consumos: [{ insumoId: 't60', recetaId: 't60', recepcionId: 't60', opOrigenId: 't60', cantidad: 'n', unidadReg: 't20', cantidadReg: 'n' }], pasos: [{ texto: 't300', parametro: 't200', requisito: 't300', tipoControl: 't40', valMin: 't20', valMax: 't20', pcc: 'b', valor: 't200', cumple: 'b' }], cantidadProducida: 'n', merma: 'n', obs: 't1000' },
    empaques: { fecha: 't10', opId: 't60', unidades: 'n', lineas: [{ insumoId: 't60', upe: 'n', requeridos: 'n', recepcionId: 't60', cantidad: 'n', danados: 'n', unidadReg: 't20', cantidadReg: 'n', danadosReg: 'n' }], checks: CHK, peso: 't120', responsable: 't80', obs: 't1000' },
    despachos: { fecha: 't10', clienteId: 't60', pedidoId: 't60', remision: 't60', items: [{ opId: 't60', cantidad: 'n' }], placa: 't20', conductor: 't80', temperatura: 't20', responsable: 't80', checks: CHK, obs: 't1000' },
    pedidos: { clienteId: 't60', fechaPedido: 't10', fechaEntrega: 't10', items: [{ recetaId: 't60', cantidad: 'n' }], nota: 't500', recibio: 't80' },
    bajas: { fecha: 't10', tipo: 't2', refId: 't60', cantidad: 'n', unidadReg: 't20', cantidadReg: 'n', motivo: 't60', responsable: 't80', obs: 't1000' }
  };
  function valorCon(t, v) { if (t === 'n') return n3(num(v)); if (t === 'b') return v === true || v === 'true' || v === 1; return txt(v, parseInt(t.slice(1), 10) || 300); }
  function limpiarCon(esq, src) {
    src = src && typeof src === 'object' ? src : {};
    var o = {};
    for (var k in esq) {
      if (!Object.prototype.hasOwnProperty.call(esq, k)) continue;
      var t = esq[k], v = src[k];
      if (Array.isArray(t)) {
        var it = t[0];
        o[k] = Array.isArray(v) ? v.slice(0, 300).map(function (x) { return typeof it === 'string' ? valorCon(it, x) : limpiarCon(it, x); }) : [];
      } else o[k] = valorCon(t, v);
    }
    return o;
  }
  function limpiar(coll, src) { return limpiarCon(ESQ[coll] || {}, src); }

  // Campos calculados y depuración de listas (igual en app y servidor)
  function preparar(D, coll, r, prev) {
    if (r.checks) r.checks = r.checks.filter(function (c) { return c.t; }).map(function (c) { return { t: c.t, v: ['C', 'NC', 'NA'].indexOf(c.v) >= 0 ? c.v : 'NA' }; });
    if (r.checksCalidad) r.checksCalidad = r.checksCalidad.filter(function (c) { return c.t; }).map(function (c) { return { t: c.t, v: ['C', 'NC', 'NA'].indexOf(c.v) >= 0 ? c.v : 'NA' }; });
    switch (coll) {
      case 'insumos':
        if (esEmpaque(r) && !r.unidad) r.unidad = 'und';
        if (CATS_CALIDAD.indexOf(r.categoriaCalidad) < 0) r.categoriaCalidad = 'General';
        break;
      case 'proveedores':
        if (ESTADOS_PROV.indexOf(r.estado) < 0) r.estado = 'Aprobado';
        r.insumos = uniq(r.insumos.filter(function (id) { return porId(D.insumos, id); }));
        break;
      case 'clientes': r.habituales = r.habituales.filter(function (h) { return h.recetaId && h.cantidad > 0; }); break;
      case 'recetas':
        if (DESTINOS_RCT.indexOf(r.destino) < 0) r.destino = 'PT';
        if (!r.unidad || UNIDADES.indexOf(r.unidad) < 0) r.unidad = 'und';
        r.ingredientes = r.ingredientes.map(function (i) {
          if (i.recetaId) {
            var sub = porId(D.recetas, i.recetaId);
            if (sub && i.unidad && num(i.cantidadReg) > 0) i.cantidad = convertirU(i.cantidadReg, i.unidad, unidadReceta(sub));
            else if (sub && !i.unidad) i.unidad = unidadReceta(sub);
            return { insumoId: '', recetaId: i.recetaId, cantidad: i.cantidad, unidad: i.unidad || '', cantidadReg: num(i.cantidadReg) };
          }
          var ins = porId(D.insumos, i.insumoId);
          if (ins && i.unidad && num(i.cantidadReg) > 0) i.cantidad = convertirU(i.cantidadReg, i.unidad, ins.unidad);
          else if (ins && !i.unidad) i.unidad = ins.unidad;
          return { insumoId: i.insumoId, recetaId: '', cantidad: i.cantidad, unidad: i.unidad || '', cantidadReg: num(i.cantidadReg) };
        }).filter(function (i) { return (i.insumoId || i.recetaId) && i.cantidad > 0; });
        r.pasos = r.pasos.filter(function (p) { return p.texto; });
        r.empaques = r.empaques.map(function (e) {
          var insE = porId(D.insumos, e.insumoId);
          if (insE && !e.unidad) e.unidad = insE.unidad || 'und';
          return e;
        }).filter(function (e) { return e.insumoId; });
        break;
      case 'recepciones':
        if (!r.estado) r.estado = 'Aprobado';
        if (r.unidadReg && num(r.cantidadReg) > 0) {
          var insRec = porId(D.insumos, r.insumoId);
          if (insRec) r.cantidad = convertirU(r.cantidadReg, r.unidadReg, insRec.unidad);
        }
        break;
      case 'producciones':
        if (ESTADOS_LIB.indexOf(r.liberado) < 0) r.liberado = 'Liberado';
        r.consumos = r.consumos.map(function (c) {
          if (c.recetaId) {
            var subC = porId(D.recetas, c.recetaId);
            if (subC && c.unidadReg && num(c.cantidadReg) > 0) c.cantidad = convertirU(c.cantidadReg, c.unidadReg, unidadReceta(subC));
            return { insumoId: '', recetaId: c.recetaId, recepcionId: '', opOrigenId: c.opOrigenId || '', cantidad: c.cantidad, unidadReg: c.unidadReg || '', cantidadReg: num(c.cantidadReg) };
          }
          var insC = porId(D.insumos, c.insumoId);
          if (insC && c.unidadReg && num(c.cantidadReg) > 0) c.cantidad = convertirU(c.cantidadReg, c.unidadReg, insC.unidad);
          return { insumoId: c.insumoId || '', recetaId: '', recepcionId: c.recepcionId || '', opOrigenId: '', cantidad: c.cantidad, unidadReg: c.unidadReg || '', cantidadReg: num(c.cantidadReg) };
        }).filter(function (c) { return c.cantidad > 0; });
        if (!r.fechaVenc) { var rc = porId(D.recetas, r.recetaId); if (rc && num(rc.vidaUtil) > 0 && esFecha(r.fecha)) r.fechaVenc = sumarDias(r.fecha, rc.vidaUtil); }
        break;
      case 'empaques':
        r.lineas = r.lineas.map(function (l) {
          var insM = porId(D.insumos, l.insumoId);
          if (insM && l.unidadReg) {
            if (num(l.cantidadReg) > 0) l.cantidad = convertirU(l.cantidadReg, l.unidadReg, insM.unidad);
            if (num(l.danadosReg) > 0) l.danados = convertirU(l.danadosReg, l.unidadReg, insM.unidad);
          }
          return l;
        }).filter(function (l) { return l.insumoId && (l.cantidad + l.danados) > 0; });
        r.estado = (r.checks || []).some(function (c) { return c.v === 'NC'; }) ? 'No conforme' : 'Conforme';
        break;
      case 'bajas':
        if (r.tipo === 'MP' && r.unidadReg && num(r.cantidadReg) > 0) {
          var rcB = porId(D.recepciones, r.refId), insB = rcB ? porId(D.insumos, rcB.insumoId) : null;
          if (insB) r.cantidad = convertirU(r.cantidadReg, r.unidadReg, insB.unidad);
        }
        break;
      case 'despachos': r.items = r.items.filter(function (i) { return i.opId && i.cantidad > 0; }); break;
      case 'pedidos':
        r.items = r.items.filter(function (i) { return i.recetaId && i.cantidad > 0; });
        if (prev) { r.estado = prev.estado; r.despachoId = prev.despachoId || ''; } else { r.estado = 'Pendiente'; r.despachoId = ''; }
        break;
    }
    if (EXT.prep[coll]) EXT.prep[coll](D, r, prev);
    return r;
  }

  // ------------------------------------------------------------------
  // Validaciones (devuelven '' si todo está bien, o el mensaje de error)
  // ------------------------------------------------------------------
  function unico(lista, campo, valor, id) {
    var v = String(valor || '').trim().toLowerCase();
    return !(lista || []).some(function (x) { return x.id !== id && String(x[campo] || '').trim().toLowerCase() === v; });
  }
  function hayCicloReceta(D, id, ingredientes) {
    if (!id) return false;
    var vis = {}, cola = (ingredientes || []).map(function (i) { return i.recetaId; }).filter(Boolean);
    while (cola.length) {
      var cur = cola.shift();
      if (cur === id) return true;
      if (vis[cur]) continue;
      vis[cur] = 1;
      var sub = porId(D.recetas, cur);
      if (sub) (sub.ingredientes || []).forEach(function (i) { if (i.recetaId && !vis[i.recetaId]) cola.push(i.recetaId); });
    }
    return false;
  }
  function checkLotesMP(D, lineas, permitirEmpaque) {
    var totMP = {}, totOP = {};
    for (var i = 0; i < lineas.length; i++) {
      var c = lineas[i], uso = num(c.cantidad) + num(c.danados);
      if (c.recetaId) {
        if (permitirEmpaque === true) return 'Una receta semielaborada no puede usarse como empaque.';
        var sub = porId(D.recetas, c.recetaId), op = porId(D.producciones, c.opOrigenId);
        if (!sub) return 'Una de las recetas semielaboradas ya no existe en el catálogo.';
        if (!op || op.anulado) return 'Falta seleccionar el lote de ' + sub.nombre + ', o el lote fue anulado.';
        if (!loteLiberado(op)) return 'El lote ' + op.lote + ' de ' + sub.nombre + ' está ' + String(op.liberado).toLowerCase() + ' y no puede usarse.';
        if (op.recetaId !== c.recetaId) return 'El lote ' + op.lote + ' no corresponde a ' + sub.nombre + '.';
        if (uso < 0) return 'Cantidad no válida para ' + sub.nombre + '.';
        totOP[op.id] = (totOP[op.id] || 0) + uso;
        continue;
      }
      var rec = porId(D.recepciones, c.recepcionId), ins = porId(D.insumos, c.insumoId);
      if (!ins) return 'Uno de los insumos ya no existe en el catálogo.';
      if (!rec || rec.anulado) return 'Falta seleccionar el lote de ' + ins.nombre + ', o el lote fue anulado.';
      if (rec.estado === 'Rechazado') return 'El lote ' + rec.loteInterno + ' fue rechazado en recepción y no puede usarse.';
      if (rec.insumoId !== c.insumoId) return 'El lote ' + rec.loteInterno + ' no corresponde a ' + ins.nombre + '.';
      if (permitirEmpaque === true && !esEmpaque(ins)) return ins.nombre + ' no es un empaque.';
      if (uso < 0) return 'Cantidad no válida para ' + ins.nombre + '.';
      totMP[rec.id] = (totMP[rec.id] || 0) + uso;
    }
    for (var k in totMP) {
      var rr = porId(D.recepciones, k), d = dispLote(D, rr), iz = porId(D.insumos, rr.insumoId);
      if (totMP[k] > d + 1e-9) return 'El lote ' + rr.loteInterno + ' de ' + (iz ? iz.nombre : '') + ' solo tiene ' + fmt(d) + ' ' + (iz ? iz.unidad : '') + ' disponibles.';
    }
    for (var k2 in totOP) {
      var op2 = porId(D.producciones, k2), d2 = dispOP(D, op2), rc2 = porId(D.recetas, op2.recetaId);
      if (totOP[k2] > d2 + 1e-9) return 'El lote ' + op2.lote + ' de ' + (rc2 ? rc2.nombre : '') + ' solo tiene ' + fmt(d2) + ' ' + unidadReceta(rc2) + ' disponibles.';
    }
    return '';
  }
  var VAL = {
    insumos: function (D, r) {
      if (!r.nombre) return 'Escriba el nombre del insumo.';
      if (!unico(D.insumos, 'nombre', r.nombre, r.id)) return 'Ya existe un insumo llamado «' + r.nombre + '».';
      if (!tipoPorNombre(r.tipo)) return 'Seleccione el tipo de insumo.';
      if (UNIDADES.indexOf(r.unidad) < 0) return 'Seleccione la unidad de medida.';
      if (r.stockMin < 0) return 'El stock mínimo no puede ser negativo.';
      if (r.tempMin !== '' && r.tempMax !== '' && num(r.tempMin) > num(r.tempMax)) return 'La temperatura mínima esperada del insumo no puede ser mayor que la máxima.';
      return '';
    },
    proveedores: function (D, r) {
      if (!r.nombre) return 'Escriba la razón social del proveedor.';
      if (!unico(D.proveedores, 'nombre', r.nombre, r.id)) return 'Ya existe un proveedor con ese nombre.';
      return '';
    },
    clientes: function (D, r) {
      if (!r.nombre) return 'Escriba el nombre del cliente.';
      if (!unico(D.clientes, 'nombre', r.nombre, r.id)) return 'Ya existe un cliente con ese nombre.';
      for (var i = 0; i < r.habituales.length; i++) if (!porId(D.recetas, r.habituales[i].recetaId)) return 'Uno de los productos del pedido habitual ya no existe.';
      return '';
    },
    recetas: function (D, r, prev) {
      if (!r.nombre) return 'Escriba el nombre del producto.';
      if (!unico(D.recetas, 'nombre', r.nombre, r.id)) return 'Ya existe una receta con ese nombre.';
      if (DESTINOS_RCT.indexOf(r.destino) < 0) return 'Seleccione el destino de la receta.';
      if (UNIDADES.indexOf(r.unidad) < 0) return 'Seleccione la unidad de rendimiento.';
      if (!(r.rendimiento > 0)) return 'Indique cuánto rinde una tanda.';
      if (r.vidaUtil < 0) return 'La vida útil no puede ser negativa.';
      if (!r.ingredientes.length) return 'Agregue al menos un ingrediente con su cantidad.';
      var vistos = {};
      for (var i = 0; i < r.ingredientes.length; i++) {
        var it = r.ingredientes[i];
        if (it.recetaId) {
          var sub = porId(D.recetas, it.recetaId);
          if (!sub) return 'Una de las recetas usadas como materia prima ya no existe.';
          if (sub.id === r.id) return 'Una receta no puede usarse a sí misma como ingrediente.';
          if (!esRecetaMP(sub)) return '«' + sub.nombre + '» no está marcada como materia prima (semielaborado).';
          if (vistos['R:' + sub.id]) return 'El ingrediente «' + sub.nombre + '» está repetido. Sume las cantidades en una sola fila.';
          vistos['R:' + sub.id] = 1;
        } else {
          var ins = porId(D.insumos, it.insumoId);
          if (!ins) return 'Uno de los ingredientes ya no existe en el catálogo.';
          if (vistos['I:' + ins.id]) return 'El ingrediente «' + ins.nombre + '» está repetido. Sume las cantidades en una sola fila.';
          vistos['I:' + ins.id] = 1;
        }
      }
      if (hayCicloReceta(D, r.id, r.ingredientes)) return 'Referencia circular: una receta semielaborada no puede depender de sí misma.';
      if (prev && esRecetaMP(prev) && !esRecetaMP(r)) {
        var usadaPor = act(D.recetas).filter(function (x) { return x.id !== r.id && (x.ingredientes || []).some(function (it) { return it.recetaId === r.id; }); })[0];
        if (usadaPor) return 'No puede quitar el uso como materia prima: la receta «' + usadaPor.nombre + '» la utiliza como ingrediente.';
      }
      for (var j = 0; j < r.empaques.length; j++) {
        var em = porId(D.insumos, r.empaques[j].insumoId);
        if (!em) return 'Uno de los empaques ya no existe en el catálogo.';
        if (!esEmpaque(em)) return em.nombre + ' no está registrado como empaque.';
        if (!(r.empaques[j].upe > 0)) return 'Indique cuántas unidades de producto van en cada ' + em.nombre + '.';
      }
      return '';
    },
    recepciones: function (D, r, prev) {
      if (!esFecha(r.fecha)) return 'Indique la fecha de recepción.';
      var ins = porId(D.insumos, r.insumoId);
      if (!ins) return 'Seleccione la materia prima o insumo.';
      if (ins.anulado && (!prev || prev.insumoId !== r.insumoId)) return 'El insumo «' + ins.nombre + '» está inactivo.';
      if (!r.esSaldoInicial) {
        var pv = porId(D.proveedores, r.proveedorId);
        if (!pv) return 'Seleccione el proveedor.';
        if (pv.anulado && (!prev || prev.proveedorId !== r.proveedorId)) return 'El proveedor «' + pv.nombre + '» está inactivo.';
        if (!r.loteProveedor) return 'Escriba el lote del proveedor (o S/L si no tiene).';
      }
      if (!(r.cantidad > 0)) return 'Indique la cantidad recibida.';
      if (ESTADOS_REC.indexOf(r.estado) < 0) return 'Seleccione el estado del lote.';
      if (r.fechaFab && !esFecha(r.fechaFab)) return 'La fecha de fabricación no es válida.';
      if (r.fechaVenc && !esFecha(r.fechaVenc)) return 'La fecha de vencimiento no es válida.';
      if (r.fechaVenc && r.fechaVenc < r.fecha && r.estado !== 'Rechazado') return 'La fecha de vencimiento es anterior a la recepción. Rechace el lote o corrija la fecha.';
      if (r.loteInterno && !unico(D.recepciones, 'loteInterno', r.loteInterno, r.id)) return 'El lote interno ' + r.loteInterno + ' ya existe. Déjelo vacío para generarlo automáticamente.';
      if (prev) {
        var usado = n3(usoLote(D, prev.id) + bajasLote(D, prev.id));
        if (usado > 0) {
          if (r.insumoId !== prev.insumoId) return 'No se puede cambiar el insumo: el lote ya tiene consumos.';
          if (r.cantidad < usado) return 'La cantidad no puede ser menor a lo ya consumido (' + fmt(usado) + ' ' + ins.unidad + ').';
          if (r.estado === 'Rechazado') return 'No se puede rechazar un lote que ya tiene consumos.';
        }
      }
      return '';
    },
    producciones: function (D, r) {
      if (!esFecha(r.fecha)) return 'Indique la fecha de producción.';
      var rc = porId(D.recetas, r.recetaId);
      if (!rc || rc.anulado) return 'Seleccione la receta.';
      if (!r.esSaldoInicial) {
        if (!(r.tandas > 0)) return 'Indique el número de tandas.';
        if (!r.consumos.length) return 'Registre al menos un ingrediente con su lote y cantidad.';
        var e = checkLotesMP(D, r.consumos); if (e) return e;
        for (var i = 0; i < r.pasos.length; i++) if (r.pasos[i].pcc && !r.pasos[i].valor) return 'Registre el valor medido del punto crítico «' + r.pasos[i].texto + '».';
      }
      if (!(r.cantidadProducida > 0)) return 'Indique las unidades producidas.';
      if (r.merma < 0) return 'La merma no puede ser negativa.';
      if (r.lote && !unico(D.producciones, 'lote', r.lote, r.id)) return 'El lote de producto ' + r.lote + ' ya existe.';
      if (r.fechaVenc && !esFecha(r.fechaVenc)) return 'La fecha de vencimiento no es válida.';
      return '';
    },
    empaques: function (D, r) {
      if (!esFecha(r.fecha)) return 'Indique la fecha de empaque.';
      var o = porId(D.producciones, r.opId);
      if (!o || o.anulado) return 'Seleccione el lote de producto a empacar.';
      if (!(r.unidades > 0)) return 'Indique las unidades de producto empacadas.';
      var pe = pendEmp(D, o);
      if (r.unidades > pe + 1e-9) return 'El lote ' + o.lote + ' solo tiene ' + fmt(pe) + ' und pendientes por empacar.';
      if (!r.lineas.length) return 'Registre al menos un empaque con su lote.';
      for (var i = 0; i < r.lineas.length; i++) if (!(r.lineas[i].upe > 0)) return 'Indique cuántas unidades de producto van en cada empaque.';
      return checkLotesMP(D, r.lineas, true);
    },
    despachos: function (D, r) {
      if (!esFecha(r.fecha)) return 'Indique la fecha del despacho.';
      var cl = porId(D.clientes, r.clienteId);
      if (!cl || cl.anulado) return 'Seleccione el cliente.';
      if (!r.items.length) return 'Agregue al menos un producto con su lote y cantidad.';
      var tot = {};
      for (var i = 0; i < r.items.length; i++) {
        var o = porId(D.producciones, r.items[i].opId);
        if (!o || o.anulado) return 'Falta seleccionar el lote de un producto, o el lote fue anulado.';
        if (!loteLiberado(o)) return 'El lote ' + (o.lote || o.codigo) + ' está ' + String(o.liberado).toLowerCase() + ' por calidad y no puede despacharse.';
        var rc = porId(D.recetas, o.recetaId);
        if (rc && !esRecetaPT(rc)) return '«' + rc.nombre + '» es materia prima interna y no se despacha a clientes.';
        tot[o.id] = (tot[o.id] || 0) + r.items[i].cantidad;
      }
      for (var k in tot) { var op = porId(D.producciones, k), d = dispOP(D, op), rc2 = porId(D.recetas, op.recetaId); if (tot[k] > d + 1e-9) return 'El lote ' + op.lote + ' solo tiene ' + fmt(d) + ' ' + unidadReceta(rc2) + ' disponibles.'; }
      if (r.pedidoId) {
        var pd = porId(D.pedidos, r.pedidoId);
        if (!pd || pd.anulado) return 'El pedido asociado ya no existe.';
        if (pd.estado !== 'Pendiente') return 'El pedido ' + (pd.codigo || '') + ' ya está ' + String(pd.estado).toLowerCase() + '.';
        if (pd.clienteId !== r.clienteId) return 'El pedido pertenece a otro cliente.';
      }
      return '';
    },
    pedidos: function (D, r) {
      var cl = porId(D.clientes, r.clienteId);
      if (!cl || cl.anulado) return 'Seleccione el cliente.';
      if (!esFecha(r.fechaPedido)) return 'Indique la fecha en que se hizo el pedido.';
      if (!esFecha(r.fechaEntrega)) return 'Indique la fecha de entrega.';
      if (r.fechaEntrega < r.fechaPedido) return 'La fecha de entrega no puede ser anterior a la del pedido.';
      if (!r.items.length) return 'Agregue al menos un producto con su cantidad.';
      for (var i = 0; i < r.items.length; i++) {
        var rc = porId(D.recetas, r.items[i].recetaId);
        if (!rc) return 'Uno de los productos ya no existe.';
        if (!esRecetaPT(rc)) return '«' + rc.nombre + '» es materia prima interna y no se vende en pedidos.';
      }
      return '';
    },
    bajas: function (D, r) {
      if (!esFecha(r.fecha)) return 'Indique la fecha.';
      if (r.tipo !== 'MP' && r.tipo !== 'PT') return 'Seleccione el tipo de baja.';
      if (!(r.cantidad > 0)) return 'Indique la cantidad.';
      if (MOTIVOS.indexOf(r.motivo) < 0) return 'Seleccione el motivo.';
      var d;
      if (r.tipo === 'MP') { var rc = porId(D.recepciones, r.refId); if (!rc || rc.anulado) return 'Seleccione el lote.'; d = dispLote(D, rc); }
      else { var o = porId(D.producciones, r.refId); if (!o || o.anulado) return 'Seleccione el lote.'; d = dispOP(D, o); }
      if (r.cantidad > d + 1e-9) return 'El lote solo tiene ' + fmt(d) + ' disponibles.';
      return '';
    }
  };
  function validar(D, coll, r, prev) { var f = VAL[coll]; return f ? (f(D, r, prev || null) || '') : 'Tipo de registro desconocido.'; }

  function asignar(D, coll, r) {
    var pf = prefijo(coll, r);
    r.codigo = siguienteCodigo(D[coll], pf[0], pf[1]);
    if (coll === 'recepciones' && !r.loteInterno) r.loteInterno = genLoteMP(D, porId(D.insumos, r.insumoId), r.fecha, r.id);
    if (coll === 'producciones' && !r.lote) r.lote = genLotePT(D, porId(D.recetas, r.recetaId), r.fecha);
    return r;
  }
  function dependencias(D, coll, r) {
    if (coll === 'recepciones' && (usoLote(D, r.id) > 0 || bajasLote(D, r.id) > 0)) return 'No se puede anular: el lote ' + r.loteInterno + ' ya tiene consumos o bajas. Anule primero esos registros.';
    if (coll === 'producciones' && (act(D.empaques).some(function (e) { return e.opId === r.id; }) || despOP(D, r.id) > 0 || bajasOP(D, r.id) > 0 || usoOP(D, r.id) > 0)) return 'No se puede anular: el lote ' + r.lote + ' ya fue usado en otra producción, empacado, despachado o tiene bajas. Anule primero esos registros.';
    if (coll === 'pedidos' && r.estado === 'Despachado') return 'Este pedido ya fue despachado. Anule primero el despacho.';
    if (EXT.deps[coll]) return EXT.deps[coll](D, r) || '';
    return '';
  }

  // Baja masiva desde alertas o inventario (varios lotes en una sola operación atómica)
  EXT.opMod.bajaMasiva = 'inventario';
  EXT.ops.bajaMasiva = function (x) {
    if (x.coll !== 'bajas') return x.fail('Operación no válida.', 'FORMATO');
    var base = txt(x.req.id, 40);
    if (!/^[A-Za-z0-9_-]{6,40}$/.test(base)) return x.fail('Identificador de registro no válido.', 'FORMATO');
    var e = limpiarCon({ fecha: 't10', motivo: 't60', responsable: 't80', obs: 't1000', items: [{ tipo: 't2', refId: 't60', cantidad: 'n', motivo: 't60', modo: 't10' }] }, x.req.entrada || {});
    if (!esFecha(e.fecha)) return x.fail('Indique la fecha de la baja.');
    if (typeof TP !== 'undefined' && TP.COST && TP.COST.mesCerrado && TP.COST.mesCerrado(x.D, e.fecha.slice(0, 7))) return x.fail('El mes ya tiene cierre de costos: no se pueden registrar bajas con esa fecha.');
    if (!e.items.length) return x.fail('Seleccione al menos un lote para dar de baja.');
    var nuevos = [], ya = [], vistos = {};
    for (var k = 0; k < e.items.length; k++) {
      var it = e.items[k], id = base + '-' + k;
      var existe = porId(x.D.bajas, id); if (existe) { ya.push(existe); continue; }
      if (it.tipo !== 'MP' && it.tipo !== 'PT') return x.fail('Tipo de lote no válido.', 'FORMATO');
      var clave = it.tipo + ':' + it.refId;
      if (vistos[clave]) continue;
      vistos[clave] = 1;
      var disp, nom;
      if (it.tipo === 'MP') {
        var rc = porId(x.D.recepciones, it.refId);
        if (!rc || rc.anulado || rc.estado === 'Rechazado') return x.fail('Uno de los lotes de insumo ya no existe o fue rechazado.');
        disp = dispLote(x.D, rc); nom = rc.loteInterno || rc.codigo || 'lote';
      } else {
        var o = porId(x.D.producciones, it.refId);
        if (!o || o.anulado) return x.fail('Uno de los lotes de producto ya no existe.');
        disp = dispOP(x.D, o); nom = o.lote || o.codigo || 'lote';
      }
      if (!(disp > 0)) continue;
      var q = it.modo === 'todo' || !(it.cantidad > 0) ? disp : n3(it.cantidad);
      if (q > disp + 1e-9) return x.fail('El lote ' + nom + ' solo tiene ' + fmt(disp) + ' disponibles.');
      var mot = it.motivo && MOTIVOS.indexOf(it.motivo) >= 0 ? it.motivo : (e.motivo || '');
      if (MOTIVOS.indexOf(mot) < 0) return x.fail('Seleccione el motivo de la baja.');
      nuevos.push({ id: id, fecha: e.fecha, tipo: it.tipo, refId: it.refId, cantidad: q, motivo: mot, responsable: e.responsable || x.u.nombre, obs: e.obs || 'Baja masiva desde alertas de inventario.' });
    }
    if (!nuevos.length && !ya.length) return x.fail('Los lotes seleccionados ya no tienen existencias disponibles.');
    if (nuevos.length) {
      if (x.insertarLote) {
        nuevos.forEach(function (r) {
          asignar(x.D, 'bajas', r);
          r.creado = x.iso(); r.creadoPor = x.u.usuario; r.anulado = false; r.upd = x.marca();
          x.D.bajas.push(r);
        });
        tocar(x.D);
        x.insertarLote(x.p, 'bajas', nuevos, x.D);
      } else {
        nuevos.forEach(function (r) {
          asignar(x.D, 'bajas', r);
          r.creado = x.iso(); r.creadoPor = x.u.usuario; r.anulado = false; r.upd = x.marca();
          x.guardarCambio(x.p, x.D, 'bajas', r);
        });
      }
    }
    var todos = ya.concat(nuevos);
    if (nuevos.length) x.registrarActividad(x.u, x.p, { coll: 'bajas', n: nuevos.length });
    return x.ok({ rec: todos[0], extra: todos.slice(1).map(function (r) { return { coll: 'bajas', rec: r }; }) });
  };

  // ------------------------------------------------------------------
  // Permisos
  // ------------------------------------------------------------------
  function puede(u, accion) {
    if (!u) return false;
    if (u.rol === 'super') return true;
    if (accion === 'editar') return u.rol === 'jefe';
    return false;
  }
  function accesoPlanta(u, plantaId) { return !!u && !!plantaId && (u.rol === 'super' || u.plantaId === plantaId); }

  // ------------------------------------------------------------------
  // Datos de demostración (los usa el modo demo y crearPlantaDemo del servidor)
  // ------------------------------------------------------------------
  function datosDemo(f) {
    var D = {}; COLECCIONES.forEach(function (c) { D[c] = []; });
    var n = 0, T = f || hoy();
    function d(k) { return sumarDias(T, k); }
    function add(coll, o, codigo, dia) {
      o.id = 'dm' + (++n) + 'x' + Date.now().toString(36);
      o.codigo = codigo; o.creado = (dia || T) + 'T13:00:00.000Z'; o.creadoPor = 'demo'; o.anulado = false; o.upd = 1;
      D[coll].push(o); return o;
    }
    var M = {};
    function mk(k, cod, nombre, tipo, unidad, min, alm, al, esp) { M[k] = add('insumos', { nombre: nombre, tipo: tipo, unidad: unidad, stockMin: min, almacenamiento: alm, alergenos: al || '', especificacion: esp || '' }, cod); }
    mk('har', 'MP-001', 'Harina de maíz precocida blanca', 'Materia prima', 'kg', 50, ALMAC[0], '', 'Humedad máx. 13 %, sin grumos ni olor rancio');
    mk('qca', 'MP-002', 'Queso campesino', 'Materia prima', 'kg', 20, ALMAC[1], 'Leche', 'Pasteurizado, 0 a 4 °C');
    mk('man', 'MP-003', 'Mantequilla sin sal', 'Materia prima', 'kg', 5, ALMAC[1], 'Leche');
    mk('sal', 'AD-001', 'Sal refinada yodada', 'Aditivo o ingrediente menor', 'kg', 5, ALMAC[0]);
    mk('alm', 'MP-004', 'Almidón de yuca agrio', 'Materia prima', 'kg', 30, ALMAC[0]);
    mk('qco', 'MP-005', 'Queso costeño', 'Materia prima', 'kg', 20, ALMAC[1], 'Leche');
    mk('hue', 'MP-006', 'Huevo AA', 'Materia prima', 'und', 180, ALMAC[1], 'Huevo');
    mk('lec', 'MP-007', 'Leche entera pasteurizada', 'Materia prima', 'L', 10, ALMAC[1], 'Leche');
    mk('azu', 'AD-002', 'Azúcar blanca', 'Aditivo o ingrediente menor', 'kg', 5, ALMAC[0]);
    mk('b5', 'EP-001', 'Bolsa polipropileno 20 × 30 cm', 'Empaque primario', 'und', 500, ALMAC[3], '', 'Calibre 2, impresa, apta para alimentos');
    mk('b6', 'EP-002', 'Bolsa polipropileno 25 × 35 cm', 'Empaque primario', 'und', 300, ALMAC[3]);
    mk('caj', 'ES-001', 'Caja corrugada 40 × 30 × 20 cm', 'Empaque secundario', 'und', 50, ALMAC[3]);
    var P = [['Molinos del Valle S.A.S.', '900.123.456-7', 'Andrés Rojas', '310 555 0101', ['har', 'alm']], ['Lácteos La Pradera', '901.234.567-1', 'Marta Gil', '311 555 0202', ['qca', 'qco', 'man', 'lec']], ['Distribuidora Andina de Insumos', '800.345.678-2', 'Jorge Pérez', '312 555 0303', ['sal', 'azu', 'hue']], ['Empaques Flexibles de Colombia', '900.456.789-3', 'Diana Ruiz', '313 555 0404', ['b5', 'b6']], ['Cartones del Centro', '900.567.890-4', 'Luis Cárdenas', '314 555 0505', ['caj']]]
      .map(function (p, i) { return add('proveedores', { nombre: p[0], nit: p[1], contacto: p[2], telefono: p[3], correo: '', ciudad: 'Bogotá', estado: 'Aprobado', insumos: p[4].map(function (k) { return M[k].id; }), obs: '' }, 'PRV-00' + (i + 1)); });
    var nr = 0;
    function rec(k, dd, pi, lp, cant, vd, estado, temp, obs, nc) {
      var m = M[k], fecha = d(dd); estado = estado || 'Aprobado'; nc = nc || [];
      var checks = checksPara(m).map(function (t) { return { t: t, v: nc.indexOf(t) >= 0 ? 'NC' : (t.indexOf('Temperatura') === 0 && !temp ? 'NA' : 'C') }; });
      nr++;
      return add('recepciones', { fecha: fecha, insumoId: m.id, proveedorId: P[pi].id, loteProveedor: lp, loteInterno: m.codigo + '-' + yymmdd(fecha) + '-1', cantidad: cant, factura: 'FV-' + (4000 + nr * 7), fechaFab: vd == null ? '' : d(dd - 3), fechaVenc: vd == null ? '' : d(vd), temperatura: temp || '', checks: checks, estado: estado, recibio: 'Laura Méndez', obs: obs || '' }, 'REC-' + ('000' + nr).slice(-4), fecha);
    }
    var r1 = rec('har', -20, 0, 'MV-2409-118', 100, 160), r2 = rec('har', -6, 0, 'MV-2410-031', 150, 175), r3 = rec('qca', -9, 1, 'LP-0925', 25, 6, 'Aprobado', '3.8'), r4 = rec('man', -9, 1, 'LP-M-221', 10, 50, 'Aprobado', '4.1'), r5 = rec('sal', -30, 2, 'SAL-7781', 25, 700),
      r6 = rec('alm', -15, 0, 'MV-AY-077', 60, 120), r7 = rec('qco', -8, 1, 'LP-C-130', 30, 10, 'Condicionado', '6.2', 'Temperatura 6,2 °C. Se usa con prioridad en la producción siguiente.', [CK_ALIM[0]]), r8 = rec('hue', -8, 2, 'HV-1008', 360, 14), r9 = rec('lec', -8, 1, 'LP-L-552', 20, 4, 'Aprobado', '3.5'), r10 = rec('azu', -30, 2, 'AZ-5520', 50, 400),
      r11 = rec('b5', -25, 3, 'EFC-3341', 2000, null), r12 = rec('b6', -25, 3, 'EFC-3356', 1000, null), r13 = rec('caj', -25, 4, 'CC-0912', 100, null);
    rec('qca', -3, 1, 'LP-0931', 10, 20, 'Rechazado', '9.5', 'Olor ácido y temperatura fuera de rango. Devuelto al proveedor.', [CK_ALIM[0], CK_ALIM[1]]);
    void r2;
    var rc1 = add('recetas', { nombre: 'Arepa de maíz con queso', presentacion: 'Paquete × 5 und de 90 g', rendimiento: 100, vidaUtil: 12, almacenamiento: ALMAC[1], ingredientes: [{ insumoId: M.har.id, cantidad: 5 }, { insumoId: M.qca.id, cantidad: 2 }, { insumoId: M.man.id, cantidad: 0.5 }, { insumoId: M.sal.id, cantidad: 0.08 }], pasos: [{ texto: 'Pesaje de ingredientes según formulación', parametro: 'Balanza verificada', pcc: false }, { texto: 'Mezcla de harina, sal y agua potable', parametro: '6 L de agua a 40 °C · 8 min', pcc: false }, { texto: 'Incorporación de queso rallado y mantequilla', parametro: '', pcc: false }, { texto: 'Formado de arepas', parametro: 'Peso unitario 90 g ± 3 g', pcc: false }, { texto: 'Asado en plancha', parametro: 'Temperatura interna ≥ 75 °C', pcc: true }, { texto: 'Enfriamiento', parametro: '≤ 25 °C en máximo 60 min', pcc: true }, { texto: 'Empaque y rotulado', parametro: 'Lote y vencimiento legibles', pcc: false }], empaques: [{ insumoId: M.b5.id, upe: 5 }, { insumoId: M.caj.id, upe: 100 }], obs: 'Contiene leche.' }, 'PT-001');
    var rc2 = add('recetas', { nombre: 'Pan de bono', presentacion: 'Bolsa × 6 und de 40 g', rendimiento: 120, vidaUtil: 7, almacenamiento: ALMAC[0], ingredientes: [{ insumoId: M.alm.id, cantidad: 3 }, { insumoId: M.qco.id, cantidad: 3 }, { insumoId: M.hue.id, cantidad: 24 }, { insumoId: M.lec.id, cantidad: 0.6 }, { insumoId: M.azu.id, cantidad: 0.15 }], pasos: [{ texto: 'Pesaje de ingredientes', parametro: '', pcc: false }, { texto: 'Rallado y mezcla de quesos con almidón', parametro: '', pcc: false }, { texto: 'Adición de huevos, leche y azúcar; amasado', parametro: 'Masa homogénea · 6 min', pcc: false }, { texto: 'Formado de unidades', parametro: '40 g ± 2 g', pcc: false }, { texto: 'Horneado', parametro: '200 °C por 18 min · interno ≥ 80 °C', pcc: true }, { texto: 'Enfriamiento y empaque', parametro: '≤ 30 °C antes de empacar', pcc: false }], empaques: [{ insumoId: M.b6.id, upe: 6 }, { insumoId: M.caj.id, upe: 120 }], obs: 'Contiene leche y huevo.' }, 'PT-002');
    var nop = 0;
    function op(rc, dd, tandas, cons, cant, merma) {
      var fecha = d(dd); nop++;
      return add('producciones', { fecha: fecha, recetaId: rc.id, tandas: tandas, lote: rc.codigo + '-' + yymmdd(fecha) + '-01', fechaVenc: sumarDias(fecha, rc.vidaUtil), responsable: 'Carlos Ortiz', consumos: cons.map(function (x) { return { insumoId: x[0].insumoId, recepcionId: x[0].id, cantidad: x[1] }; }), pasos: rc.pasos.map(function (p) { return { texto: p.texto, parametro: p.parametro, pcc: p.pcc, valor: p.pcc ? (p.texto.indexOf('Asado') === 0 ? '82 °C' : p.texto.indexOf('Enfr') === 0 ? '24 °C a los 50 min' : '86 °C') : '', cumple: true }; }), cantidadProducida: cant, merma: merma, obs: '' }, 'OP-' + ('000' + nop).slice(-4), fecha);
    }
    var o1 = op(rc1, -5, 2, [[r1, 10], [r3, 4], [r4, 1], [r5, 0.16]], 196, 4);
    var o2 = op(rc2, -4, 1, [[r6, 3], [r7, 3], [r8, 24], [r9, 0.6], [r10, 0.15]], 118, 2);
    op(rc1, -1, 3, [[r1, 15], [r3, 6], [r4, 1.5], [r5, 0.24]], 295, 5);
    var ck = CK_EMQ.map(function (t) { return { t: t, v: 'C' }; });
    add('empaques', { fecha: d(-5), opId: o1.id, unidades: 196, lineas: [{ insumoId: M.b5.id, upe: 5, requeridos: 40, recepcionId: r11.id, cantidad: 40, danados: 1 }, { insumoId: M.caj.id, upe: 100, requeridos: 2, recepcionId: r13.id, cantidad: 2, danados: 0 }], checks: ck, estado: 'Conforme', peso: '451 g por paquete', responsable: 'Carlos Ortiz', obs: '' }, 'EMQ-0001', d(-5));
    add('empaques', { fecha: d(-4), opId: o2.id, unidades: 118, lineas: [{ insumoId: M.b6.id, upe: 6, requeridos: 20, recepcionId: r12.id, cantidad: 20, danados: 0 }, { insumoId: M.caj.id, upe: 120, requeridos: 1, recepcionId: r13.id, cantidad: 1, danados: 0 }], checks: ck, estado: 'Conforme', peso: '241 g por bolsa', responsable: 'Carlos Ortiz', obs: '' }, 'EMQ-0002', d(-4));
    var c1 = add('clientes', { nombre: 'Supermercado El Trébol', nit: '900.777.111-2', contacto: 'Sandra López', telefono: '315 555 1111', correo: '', direccion: 'Cra. 50 # 12-30, Bogotá', habituales: [{ recetaId: rc1.id, cantidad: 100 }, { recetaId: rc2.id, cantidad: 60 }], obs: 'Recibe de 6:00 a 10:00 a. m.' }, 'CLI-001');
    var c2 = add('clientes', { nombre: 'Tienda Doña Rosa', nit: '52.444.333', contacto: 'Rosa Martínez', telefono: '316 555 2222', correo: '', direccion: 'Calle 3 # 8-15, Bogotá', habituales: [{ recetaId: rc1.id, cantidad: 50 }, { recetaId: rc2.id, cantidad: 36 }], obs: '' }, 'CLI-002');
    var c3 = add('clientes', { nombre: 'Cafetería Universidad Central', nit: '860.111.222-3', contacto: 'Felipe Navarro', telefono: '317 555 3333', correo: '', direccion: 'Cra. 5 # 21-38, Bogotá', habituales: [{ recetaId: rc2.id, cantidad: 30 }], obs: '' }, 'CLI-003');
    var dk = CK_DES.map(function (t) { return { t: t, v: 'C' }; });
    var p1 = add('pedidos', { clienteId: c1.id, fechaPedido: d(-4), fechaEntrega: d(-3), items: [{ recetaId: rc1.id, cantidad: 100 }, { recetaId: rc2.id, cantidad: 60 }], nota: 'Pedido por WhatsApp', recibio: 'Laura Méndez', estado: 'Despachado', despachoId: '' }, 'PED-0001', d(-4));
    var de1 = add('despachos', { fecha: d(-3), clienteId: c1.id, pedidoId: p1.id, remision: 'RM-1021', items: [{ opId: o1.id, cantidad: 100 }, { opId: o2.id, cantidad: 60 }], placa: 'WMK 482', conductor: 'Pedro Silva', temperatura: '4', responsable: 'Laura Méndez', checks: dk, obs: '' }, 'DES-0001', d(-3));
    p1.despachoId = de1.id;
    add('despachos', { fecha: d(-2), clienteId: c2.id, pedidoId: '', remision: 'RM-1022', items: [{ opId: o1.id, cantidad: 50 }, { opId: o2.id, cantidad: 36 }], placa: 'WMK 482', conductor: 'Pedro Silva', temperatura: '5', responsable: 'Laura Méndez', checks: dk, obs: '' }, 'DES-0002', d(-2));
    add('pedidos', { clienteId: c2.id, fechaPedido: d(0), fechaEntrega: d(0), items: [{ recetaId: rc1.id, cantidad: 50 }], nota: 'Llamó en la mañana, entregar antes de las 11 a. m.', recibio: 'Laura Méndez', estado: 'Pendiente', despachoId: '' }, 'PED-0002');
    add('pedidos', { clienteId: c3.id, fechaPedido: d(-1), fechaEntrega: d(2), items: [{ recetaId: rc2.id, cantidad: 30 }], nota: '', recibio: 'Laura Méndez', estado: 'Pendiente', despachoId: '' }, 'PED-0003', d(-1));
    add('bajas', { fecha: d(-2), tipo: 'PT', refId: o2.id, cantidad: 6, motivo: 'Daño o rotura', responsable: 'Laura Méndez', obs: 'Bolsas aplastadas en bodega.' }, 'BJ-0001', d(-2));
    add('bajas', { fecha: d(-6), tipo: 'MP', refId: r9.id, cantidad: 2, motivo: 'Derrame', responsable: 'Carlos Ortiz', obs: 'Caída de bolsa en cuarto frío.' }, 'BJ-0002', d(-6));
    return D;
  }
  // Inserta un conjunto de datos en una planta a través del almacén.
  function sembrarPlanta(store, plantaId, datos) {
    var D = datosDe(store, plantaId);
    COLECCIONES.forEach(function (c) { (datos[c] || []).forEach(function (r) { store.insertar(plantaId, c, r, D); D[c].push(r); tocar(D); }); });
  }
  function datosDe(store, p) {
    var D = {};
    COLECCIONES.forEach(function (c) {
      var memo = null;
      Object.defineProperty(D, c, { enumerable: true, configurable: true, get: function () { if (!memo) memo = store.getColl(p, c); return memo; } });
    });
    return D;
  }

  // ------------------------------------------------------------------
  // MOTOR DEL SERVIDOR
  // Atiende las solicitudes de la app. El "store" decide dónde se guarda:
  // Google Sheets (servidor real) o memoria/localStorage (modo demo).
  // Interfaz del store: ver README.md, sección «Contrato del almacén».
  // ------------------------------------------------------------------
  function Engine(store, opt) {
    opt = opt || {};
    var rnd = opt.rnd || function () { return Math.random().toString(36).slice(2, 12) + Math.random().toString(36).slice(2, 12); };
    var ultima = 0;
    function marca() { var t = store.now(); ultima = t > ultima ? t : ultima + 1; return ultima; }
    function iso() { return new Date(store.now()).toISOString(); }
    function ok(d) { return { ok: true, data: d }; }
    function fail(m, c) { return { ok: false, error: m, code: c || 'VALIDACION' }; }
    function hashSesion(t) { return sha256('ses|' + t); }
    function umbral() { return Math.max(1, num(store.getConfig('umbralInactividad')) || 3); }
    function nombrePlanta(id) { var p = id && id !== '*' ? store.getPlanta(id) : null; return p ? p.nombre : (id === '*' ? 'Todas' : ''); }
    function usuarioPublico(u) { return { usuario: u.usuario, nombre: u.nombre, rol: u.rol, plantaId: u.plantaId, correo: u.correo || '', cambiarClave: !!u.cambiarClave, permisos: permisosDe(u) }; }
    function usuarioAdmin(u) { var o = usuarioPublico(u); o.activo = u.activo !== false; o.creado = u.creado || ''; o.ultimoIngreso = u.ultimoIngreso || ''; o.planta = nombrePlanta(u.plantaId); return o; }
    function plantasDe(u) {
      var ps = store.getPlantas().filter(function (p) { return p.activa !== false; });
      if (u.rol !== 'super') ps = ps.filter(function (p) { return p.id === u.plantaId; });
      return ps.map(function (p) { return { id: p.id, nombre: p.nombre, ciudad: p.ciudad || '', enlace: u.rol === 'super' ? (p.enlace || '') : '' }; })
        .sort(function (a, b) { return a.nombre.localeCompare(b.nombre, 'es'); });
    }
    function sesion(req) {
      if (!req.token) return null;
      var s = store.getSesion(hashSesion(String(req.token)));
      if (!s || num(s.expira) < store.now()) return null;
      var u = store.getUser(s.usuario);
      if (!u || u.activo === false) return null;
      return u;
    }
    function registrarActividad(u, plantaId, cambios) {
      var d = new Date(store.now()), f = hoy(d), h = hora(d), clave = f + '|' + u.usuario;
      var a = store.getActividad(clave);
      if (!a) {
        var pid = u.rol === 'super' ? '*' : u.plantaId;
        a = { clave: clave, fecha: f, plantaId: pid, planta: nombrePlanta(pid), usuario: u.usuario, nombre: u.nombre, rol: u.rol, primera: h, ultima: h, aperturas: 0, registros: 0, detalle: {} };
      }
      if (typeof a.detalle === 'string') { try { a.detalle = JSON.parse(a.detalle || '{}'); } catch (e) { a.detalle = {}; } }
      a.detalle = a.detalle || {};
      a.ultima = h;
      if (cambios.apertura) a.aperturas = num(a.aperturas) + 1;
      if (cambios.coll) { var inc = Math.max(1, Math.round(num(cambios.n) || 1)); a.registros = num(a.registros) + inc; a.detalle[cambios.coll] = (a.detalle[cambios.coll] || 0) + inc; }
      store.putActividad(a);
    }

    function handle(req) {
      try {
        req = req && typeof req === 'object' ? req : {};
        var a = String(req.accion || '');
        if (a === 'info') return ok({ version: VERSION, nombre: 'TrazaPlanta', unaEmpresa: !!opt.unaEmpresa });
        if (a === 'login') return store.lock(function () { return login(req); });
        var u = sesion(req);
        if (!u) return fail('Su sesión terminó. Ingrese de nuevo.', 'SESION');
        switch (a) {
          case 'ping': return store.lock(function () {
            registrarActividad(u, req.plantaId, { apertura: !!req.apertura });
            return ok({ usuario: usuarioPublico(u), plantas: plantasDe(u), serverTime: store.now(), version: VERSION });
          });
          case 'salir': return store.lock(function () { store.delSesion(hashSesion(String(req.token))); return ok({}); });
          case 'clave': return store.lock(function () { return cambiarClave(u, req); });
          case 'pull': return pull(u, req);
          case 'escribir': return store.lock(function () { return escribir(u, req); });
          case 'importar': return store.lock(function () { return importar(u, req); });
        }
        if (a.indexOf('admin.') === 0) {
          if (u.rol !== 'super') return fail('Solo el administrador general puede hacer esto.', 'PERMISO');
          return store.lock(function () { return admin(u, a.slice(6), req); });
        }
        return fail('Acción desconocida.', 'FORMATO');
      } catch (e) {
        if (e && e.code) return fail(e.message, e.code);
        return fail('Error del servidor: ' + (e && e.message ? e.message : String(e)), 'INTERNO');
      }
    }

    function login(req) {
      var usuario = txt(req.usuario, 60).toLowerCase(), clave = String(req.clave || '');
      var kf = 'fallos:' + usuario, fallos = num(store.cacheGet(kf));
      if (fallos >= 5) return fail('Demasiados intentos fallidos. Espere 10 minutos e intente de nuevo.', 'BLOQUEO');
      var u = usuario ? store.getUser(usuario) : null;
      if (!u || u.activo === false || hashClave(u.salt, clave) !== u.hash) { store.cachePut(kf, fallos + 1, 600); return fail('Usuario o clave incorrectos.', 'CREDENCIALES'); }
      if (u.rol !== 'super' && !plantasDe(u).length) return fail('Su planta está desactivada. Comuníquese con el administrador.', 'PERMISO');
      var t = rnd() + rnd() + rnd();
      store.putSesion({ hash: hashSesion(t), usuario: u.usuario, creada: marcaLocal(store.now()), expira: store.now() + 30 * 864e5 });
      u.ultimoIngreso = marcaLocal(store.now()); store.putUser(u);
      registrarActividad(u, null, { apertura: true });
      return ok({ token: t, usuario: usuarioPublico(u), plantas: plantasDe(u), serverTime: store.now(), version: VERSION });
    }

    function cambiarClave(u, req) {
      var actual = String(req.actual || ''), nueva = String(req.nueva || '');
      if (hashClave(u.salt, actual) !== u.hash) return fail('La clave actual no es correcta.');
      if (nueva.length < 6) return fail('La nueva clave debe tener al menos 6 caracteres.');
      if (nueva.length > 60) return fail('La nueva clave es demasiado larga.');
      if (nueva === actual) return fail('La nueva clave debe ser diferente a la actual.');
      if (nueva.toLowerCase() === u.usuario) return fail('La clave no puede ser igual al usuario.');
      u.salt = rnd(); u.hash = hashClave(u.salt, nueva); u.cambiarClave = false; store.putUser(u);
      return ok({ usuario: usuarioPublico(u) });
    }

    function pull(u, req) {
      var p = String(req.plantaId || '');
      if (!accesoPlanta(u, p) || !store.getPlanta(p)) return fail('No tiene acceso a esa planta.', 'PERMISO');
      var desde = num(req.desde), t = store.now(), out = {};
      COLECCIONES.forEach(function (c) {
        if (OCULTABLES.indexOf(c) >= 0 && nivel(u, MOD_COLL[c]) === 'n') { out[c] = []; return; }
        out[c] = store.getColl(p, c).filter(function (r) { return !desde || num(r.upd) > desde; }).map(function (r) { return filtrarPrivados(u, c, r); });
      });
      return ok({ serverTime: t, completo: !desde, colecciones: out });
    }

    function escribir(u, req) {
      var p = String(req.plantaId || ''), coll = String(req.coll || ''), op = String(req.op || '');
      var planta = store.getPlanta(p);
      if (!planta || !accesoPlanta(u, p)) return fail('No tiene acceso a esa planta.', 'PERMISO');
      if (planta.activa === false && u.rol !== 'super') return fail('Esta planta está desactivada.', 'PERMISO');
      if (COLECCIONES.indexOf(coll) < 0) return fail('Tipo de registro desconocido.', 'FORMATO');
      var mod = EXT.opMod[op] || MOD_COLL[coll];
      if (nivel(u, mod) !== 'e') { var mm = moduloDe(mod); return fail('Su usuario no tiene permiso para registrar en «' + (mm ? mm.t : mod) + '». Pídale el acceso al administrador.', 'PERMISO'); }
      var D = datosDe(store, p), res;
      if (op === 'crear') res = crear(u, p, D, coll, req.rec || {});
      else if (op === 'editar') res = editar(u, p, D, coll, req.rec || {}, req.motivo);
      else if (op === 'anular') res = anular(u, p, D, coll, String(req.id || ''), req.motivo);
      else if (op === 'reactivar') res = reactivar(u, p, D, coll, String(req.id || ''));
      else if (op === 'estado') res = cambiarEstado(u, p, D, coll, String(req.id || ''), String(req.estado || ''), req.motivo);
      else if (EXT.ops[op]) res = EXT.ops[op]({ u: u, p: p, D: D, coll: coll, req: req, planta: planta, ok: ok, fail: fail, iso: iso, marca: marca, guardarCambio: guardarCambio, insertarLote: insertarLoteStore, registrarActividad: registrarActividad, alertar: alertar, nivel: function (m) { return nivel(u, m); } });
      else return fail('Operación desconocida.', 'FORMATO');
      if (res && res.ok && res.data) {
        if (res.data.rec) res.data.rec = filtrarPrivados(u, coll, res.data.rec);
        (res.data.extra || []).forEach(function (x) { x.rec = filtrarPrivados(u, x.coll, x.rec); });
      }
      return res;
    }
    function insertarLoteStore(p, coll, lista, D) {
      if (!lista || !lista.length) return;
      if (store.insertarLote) store.insertarLote(p, coll, lista, D);
      else lista.forEach(function (r) { store.insertar(p, coll, r, D); });
    }
    function reemplazarEn(D, coll, r) { var a = D[coll]; for (var i = 0; i < a.length; i++) if (a[i].id === r.id) { a[i] = r; tocar(D); return; } a.push(r); tocar(D); }
    function guardarCambio(p, D, coll, r) { reemplazarEn(D, coll, r); store.reemplazar(p, coll, r, D); }

    // ----- Importación masiva desde Excel (lote rápido directo al servidor)
    function buscarPorRef(lista, ref) {
      var k = normTexto(ref);
      if (!k) return null;
      var i, r;
      for (i = 0; i < lista.length; i++) {
        r = lista[i];
        if (r.anulado) continue;
        if (normTexto(r.codigo) === k || normTexto(r.nombre) === k) return r;
      }
      return null;
    }
    function resolverTipoInsumo(v) {
      var k = normTexto(v);
      if (!k) return '';
      for (var i = 0; i < TIPOS.length; i++) {
        if (normTexto(TIPOS[i].k) === k || normTexto(TIPOS[i].p) === k) return TIPOS[i].k;
      }
      if (k.indexOf('prim') >= 0) return 'Materia prima';
      if (k.indexOf('adit') >= 0 || k.indexOf('condim') >= 0) return 'Aditivo o ingrediente menor';
      if (k.indexOf('empaque prim') >= 0 || k === 'bolsa') return 'Empaque primario';
      if (k.indexOf('empaque sec') >= 0 || k === 'caja') return 'Empaque secundario';
      if (k.indexOf('otro') >= 0) return 'Otro insumo';
      return '';
    }
    function resolverUnidad(v, def) {
      var k = normTexto(v);
      if (!k) return def || '';
      var map = { kg: 'kg', kilo: 'kg', kilos: 'kg', kilogramo: 'kg', kilogramos: 'kg', g: 'g', gr: 'g', gramo: 'g', gramos: 'g', l: 'L', lt: 'L', lts: 'L', litro: 'L', litros: 'L', ml: 'mL', mililitro: 'mL', mililitros: 'mL', cc: 'mL', und: 'und', u: 'und', un: 'und', unidad: 'und', unidades: 'und', pza: 'und', pieza: 'und' };
      return map[k] || (UNIDADES.indexOf(String(v).trim()) >= 0 ? String(v).trim() : (def || ''));
    }
    function resolverAlmac(v) {
      var k = normTexto(v);
      if (!k) return ALMAC[0];
      for (var i = 0; i < ALMAC.length; i++) if (normTexto(ALMAC[i]) === k) return ALMAC[i];
      if (k.indexOf('congel') >= 0) return ALMAC[2];
      if (k.indexOf('refrig') >= 0 || k.indexOf('frio') >= 0) return ALMAC[1];
      if (k.indexOf('empaq') >= 0) return ALMAC[3];
      return ALMAC[0];
    }
    function resolverDestino(v) {
      var k = normTexto(v);
      if (!k || k === 'pt' || k.indexOf('terminado') >= 0) return 'PT';
      if (k === 'mp' || k.indexOf('semi') >= 0 || k.indexOf('interna') >= 0) return 'MP';
      if (k === 'ambos') return 'AMBOS';
      return 'PT';
    }
    function parseParesTexto(texto) {
      if (Array.isArray(texto)) return texto;
      var s = String(texto || '').trim();
      if (!s) return [];
      return s.split(/[;\n]+/).map(function (parte) {
        var p = parte.trim();
        if (!p) return null;
        var m = /^(.+?)\s*[:=×x]\s*([0-9]+(?:[.,][0-9]+)?)\s*$/i.exec(p);
        if (!m) m = /^(.+?)\s+([0-9]+(?:[.,][0-9]+)?)\s*$/i.exec(p);
        if (!m) return { ref: p, cant: 0 };
        return { ref: m[1].trim(), cant: num(m[2]) };
      }).filter(Boolean);
    }
    function importar(u, req) {
      var p = String(req.plantaId || ''), coll = String(req.coll || '');
      var planta = store.getPlanta(p);
      if (!planta || !accesoPlanta(u, p)) return fail('No tiene acceso a esa planta.', 'PERMISO');
      if (planta.activa === false && u.rol !== 'super') return fail('Esta planta está desactivada.', 'PERMISO');
      if (IMPORT_COLLS.indexOf(coll) < 0) return fail('Tipo de hoja no soportado para importación: ' + coll, 'FORMATO');
      var mod = MOD_COLL[coll];
      if (nivel(u, mod) !== 'e') { var mm = moduloDe(mod); return fail('Su usuario no tiene permiso para importar en «' + (mm ? mm.t : mod) + '».', 'PERMISO'); }
      var filas = Array.isArray(req.filas) ? req.filas : [];
      if (!filas.length) return ok({ coll: coll, creados: 0, omitidos: 0, errores: [] });
      if (filas.length > 250) return fail('Envíe máximo 250 filas por lote.', 'FORMATO');

      var omitirExist = req.omitirExistentes !== false;
      var puedeCostos = nivel(u, 'costos') === 'e';
      var D = datosDe(store, p);
      var nuevos = [], omitidos = [], errores = [], provTocados = {};

      for (var idx = 0; idx < filas.length; idx++) {
        var raw = filas[idx] || {}, numFila = raw._fila || (idx + 2);
        var r = null, errMsg = '';
        try {
          if (coll === 'insumos') {
            var nomI = txt(raw.nombre, 120);
            if (!nomI) { errMsg = 'Falta el nombre del insumo.'; }
            else if (omitirExist && buscarPorRef(D.insumos, nomI)) { omitidos.push({ fila: numFila, nombre: nomI }); continue; }
            else {
              var tipoI = resolverTipoInsumo(raw.tipo || 'Materia prima');
              var uniI = resolverUnidad(raw.unidad, '');
              if (!tipoI) errMsg = 'Tipo de insumo no reconocido («' + raw.tipo + '»). Use MP, AD, EP, ES u OI.';
              else if (!uniI) errMsg = 'Unidad no reconocida («' + raw.unidad + '»). Use kg, g, L, mL o und.';
              else r = { nombre: nomI, tipo: tipoI, unidad: uniI, stockMin: num(raw.stockMin), almacenamiento: resolverAlmac(raw.almacenamiento), alergenos: txt(raw.alergenos, 200), especificacion: txt(raw.especificacion, 500), categoriaCalidad: txt(raw.categoriaCalidad, 60) };
            }
          } else if (coll === 'proveedores') {
            var nomP = txt(raw.nombre, 120);
            if (!nomP) { errMsg = 'Falta el nombre del proveedor.'; }
            else if (omitirExist && buscarPorRef(D.proveedores, nomP)) { omitidos.push({ fila: numFila, nombre: nomP }); continue; }
            else {
              var estP = ESTADOS_PROV.indexOf(txt(raw.estado, 30)) >= 0 ? txt(raw.estado, 30) : 'Aprobado';
              r = { nombre: nomP, nit: txt(raw.nit, 40), contacto: txt(raw.contacto, 80), telefono: txt(raw.telefono, 60), correo: txt(raw.correo, 120), ciudad: txt(raw.ciudad, 80), estado: estP, insumos: [], obs: txt(raw.obs, 500) };
            }
          } else if (coll === 'clientes') {
            var nomC = txt(raw.nombre, 120);
            if (!nomC) { errMsg = 'Falta el nombre del cliente.'; }
            else if (omitirExist && buscarPorRef(D.clientes, nomC)) { omitidos.push({ fila: numFila, nombre: nomC }); continue; }
            else {
              r = { nombre: nomC, nit: txt(raw.nit, 40), contacto: txt(raw.contacto, 80), telefono: txt(raw.telefono, 60), correo: txt(raw.correo, 120), direccion: txt(raw.direccion, 200), habituales: [], obs: txt(raw.obs, 500) };
            }
          } else if (coll === 'recetas') {
            var nomR = txt(raw.nombre, 120);
            if (!nomR) { errMsg = 'Falta el nombre del producto / receta.'; }
            else if (omitirExist && buscarPorRef(D.recetas, nomR)) { omitidos.push({ fila: numFila, nombre: nomR }); continue; }
            else {
              var ings = [], emps = [], fIng = '', fEmp = '';
              parseParesTexto(raw.ingredientes).forEach(function (it) {
                if (fIng) return;
                var m = buscarPorRef(D.insumos, it.ref);
                if (m) { ings.push({ insumoId: m.id, cantidad: it.cant }); return; }
                var sr = buscarPorRef(D.recetas, it.ref);
                if (sr && esRecetaMP(sr)) { ings.push({ recetaId: sr.id, cantidad: it.cant }); return; }
                fIng = 'Ingrediente «' + it.ref + '» no encontrado en Insumos ni en Semielaborados.';
              });
              parseParesTexto(raw.empaques).forEach(function (it) {
                if (fEmp) return;
                var m = buscarPorRef(D.insumos, it.ref);
                if (m) emps.push({ insumoId: m.id, upe: it.cant || 1 });
                else fEmp = 'Empaque «' + it.ref + '» no encontrado en Insumos.';
              });
              if (fIng) errMsg = fIng;
              else if (fEmp) errMsg = fEmp;
              else {
                r = {
                  nombre: nomR, presentacion: txt(raw.presentacion, 120), destino: resolverDestino(raw.destino),
                  unidad: resolverUnidad(raw.unidad, 'und'), rendimiento: num(raw.rendimiento) || 1,
                  vidaUtil: num(raw.vidaUtil), almacenamiento: resolverAlmac(raw.almacenamiento),
                  ingredientes: ings, pasos: [], empaques: emps, obs: txt(raw.obs, 500)
                };
                if (puedeCostos) { r.precioVenta = num(raw.precioVenta); r.ivaVenta = num(raw.ivaVenta); }
              }
            }
          } else if (coll === 'recepciones') {
            var insR = buscarPorRef(D.insumos, raw.insumo);
            var saldoIni = esSi(raw.esSaldoInicial) || normTexto(raw.proveedor) === 'saldo inicial';
            var prvR = saldoIni ? null : buscarPorRef(D.proveedores, raw.proveedor);
            if (!insR) errMsg = 'Insumo «' + (raw.insumo || '') + '» no encontrado (cárguelo primero en la hoja Insumos).';
            else if (!saldoIni && !prvR) errMsg = 'Proveedor «' + (raw.proveedor || '') + '» no encontrado (cárguelo en Proveedores o marque Saldo inicial = Sí).';
            else {
              var estRec = ESTADOS_REC.indexOf(txt(raw.estado, 20)) >= 0 ? txt(raw.estado, 20) : 'Aprobado';
              var fRec = normFecha(raw.fecha) || hoy();
              r = {
                fecha: fRec, insumoId: insR.id, proveedorId: saldoIni ? '' : prvR.id,
                esSaldoInicial: saldoIni, loteProveedor: txt(raw.loteProveedor, 60) || (saldoIni ? 'SALDO-INI' : 'MIG-' + fRec.replace(/-/g, '')),
                loteInterno: txt(raw.loteInterno, 60), cantidad: num(raw.cantidad),
                fechaFab: normFecha(raw.fechaFab), fechaVenc: normFecha(raw.fechaVenc),
                factura: txt(raw.factura, 60), temperatura: txt(raw.temperatura, 20),
                checks: checksPara(insR).map(function (t) { return { t: t, v: 'C' }; }),
                estado: estRec, recibio: txt(raw.recibio, 80) || u.nombre, obs: txt(raw.obs, 1000) || 'Migrado desde Excel'
              };
              if (puedeCostos) {
                var cuR = num(raw.costoUnitario);
                r.costoUnitario = cuR; r.ivaPct = num(raw.ivaPct); r.sinCosto = !(cuR > 0);
              }
            }
          } else if (coll === 'producciones') {
            var rctP = buscarPorRef(D.recetas, raw.producto);
            if (!rctP) errMsg = 'Producto / receta «' + (raw.producto || '') + '» no encontrado (cárguelo primero en la hoja Recetas).';
            else {
              var fOp = normFecha(raw.fecha) || hoy();
              var tandasP = num(raw.tandas) || 1;
              var cantP = num(raw.cantidadProducida) || n3(num(rctP.rendimiento) * tandasP);
              var saldoP = esSi(raw.esSaldoInicial);
              var consumosP = [], faltaStock = '';
              if (!saldoP && (rctP.ingredientes || []).length) {
                for (var g = 0; g < rctP.ingredientes.length; g++) {
                  var ing = rctP.ingredientes[g], reqCant = n3(num(ing.cantidad) * tandasP);
                  if (!(reqCant > 0)) continue;
                  if (ing.recetaId) {
                    var subR = porId(D.recetas, ing.recetaId);
                    var asgS = asignarFEFO(lotesPT(D, ing.recetaId), function (x) { return dispOP(D, x); }, reqCant);
                    if (asgS.faltante > 1e-6) { faltaStock = 'Stock insuficiente de semielaborado «' + (subR ? subR.nombre : '') + '» (faltan ' + fmt(asgS.faltante) + '). Cárguelo antes o marque Saldo inicial = Sí.'; break; }
                    asgS.lineas.forEach(function (l) { consumosP.push({ recetaId: ing.recetaId, opOrigenId: l.id, cantidad: l.cantidad }); });
                  } else {
                    var subI = porId(D.insumos, ing.insumoId);
                    var asgI = asignarFEFO(lotesDisp(D, ing.insumoId), function (x) { return dispLote(D, x); }, reqCant);
                    if (asgI.faltante > 1e-6) { faltaStock = 'Stock insuficiente de «' + (subI ? subI.nombre : '') + '» (faltan ' + fmt(asgI.faltante) + ' ' + (subI ? subI.unidad : '') + '). Cárguelo en Recepciones o marque Saldo inicial = Sí.'; break; }
                    asgI.lineas.forEach(function (l) { consumosP.push({ insumoId: ing.insumoId, recepcionId: l.id, cantidad: l.cantidad }); });
                  }
                }
              }
              if (faltaStock) errMsg = faltaStock;
              else {
                var fvOp = normFecha(raw.fechaVenc) || (num(rctP.vidaUtil) > 0 ? sumarDias(fOp, rctP.vidaUtil) : '');
                r = {
                  fecha: fOp, recetaId: rctP.id, tandas: tandasP, lote: txt(raw.lote, 60),
                  fechaVenc: fvOp, responsable: txt(raw.responsable, 80) || u.nombre,
                  esSaldoInicial: saldoP, costoInicialUnit: saldoP && puedeCostos ? num(raw.costoInicialUnit) : 0,
                  liberado: 'Liberado', consumos: consumosP,
                  pasos: (rctP.pasos || []).map(function (ps) { return { texto: ps.texto, parametro: ps.parametro || '', pcc: !!ps.pcc, valor: ps.pcc ? 'OK (migración)' : '', cumple: true }; }),
                  cantidadProducida: cantP, merma: num(raw.merma), obs: txt(raw.obs, 1000) || 'Migrado desde Excel'
                };
              }
            }
          } else if (coll === 'despachos') {
            var cliD = buscarPorRef(D.clientes, raw.cliente);
            var rctD = buscarPorRef(D.recetas, raw.producto);
            var cantD = num(raw.cantidad);
            if (!cliD) errMsg = 'Cliente «' + (raw.cliente || '') + '» no encontrado (cárguelo primero en la hoja Clientes).';
            else if (!rctD) errMsg = 'Producto «' + (raw.producto || '') + '» no encontrado (cárguelo en Recetas).';
            else if (!(cantD > 0)) errMsg = 'Indique una cantidad mayor a 0.';
            else {
              var itemsD = [], loteTxt = txt(raw.lote, 60);
              if (loteTxt) {
                var opEsp = act(D.producciones).filter(function (o) { return o.recetaId === rctD.id && normTexto(o.lote) === normTexto(loteTxt) && loteLiberado(o); })[0];
                if (!opEsp) errMsg = 'No se encontró el lote «' + loteTxt + '» disponible para «' + rctD.nombre + '».';
                else if (dispOP(D, opEsp) + 1e-9 < cantD) errMsg = 'El lote «' + loteTxt + '» solo tiene ' + fmt(dispOP(D, opEsp)) + ' disponibles.';
                else itemsD.push({ opId: opEsp.id, cantidad: cantD });
              } else {
                var asgD = asignarFEFO(lotesPT(D, rctD.id), function (x) { return dispOP(D, x); }, cantD);
                if (asgD.faltante > 1e-6) errMsg = 'Inventario insuficiente de «' + rctD.nombre + '» para despachar ' + fmt(cantD) + ' (faltan ' + fmt(asgD.faltante) + '). Cargue primero la Producción o saldo inicial.';
                else asgD.lineas.forEach(function (l) { itemsD.push({ opId: l.id, cantidad: l.cantidad }); });
              }
              if (!errMsg) {
                r = {
                  fecha: normFecha(raw.fecha) || hoy(), clienteId: cliD.id, pedidoId: '',
                  remision: txt(raw.remision, 60), items: itemsD,
                  placa: txt(raw.placa, 20), conductor: txt(raw.conductor, 80), temperatura: txt(raw.temperatura, 20),
                  responsable: txt(raw.responsable, 80) || u.nombre,
                  checks: CK_DES.map(function (t) { return { t: t, v: 'C' }; }),
                  obs: txt(raw.obs, 1000) || 'Migrado desde Excel'
                };
                if (puedeCostos) { r.tipoSalida = txt(raw.tipoSalida, 25) || 'Venta'; r.facturaVenta = txt(raw.facturaVenta, 60); }
              }
            }
          } else if (coll === 'pedidos') {
            var cliPd = buscarPorRef(D.clientes, raw.cliente);
            var rctPd = buscarPorRef(D.recetas, raw.producto);
            var cantPd = num(raw.cantidad);
            if (!cliPd) errMsg = 'Cliente «' + (raw.cliente || '') + '» no encontrado.';
            else if (!rctPd) errMsg = 'Producto «' + (raw.producto || '') + '» no encontrado.';
            else if (!(cantPd > 0)) errMsg = 'Indique una cantidad mayor a 0.';
            else {
              r = {
                clienteId: cliPd.id, fechaPedido: normFecha(raw.fechaPedido) || hoy(),
                fechaEntrega: normFecha(raw.fechaEntrega) || hoy(),
                items: [{ recetaId: rctPd.id, cantidad: cantPd }],
                nota: txt(raw.nota, 500), recibio: txt(raw.recibio, 80) || u.nombre
              };
            }
          }
          if (!errMsg && r) {
            r = limpiar(coll, r); r.id = uid();
            if (EXT.privados[coll] && !puedeCostos) EXT.privados[coll].quitar(r);
            preparar(D, coll, r, null);
            var ev = validar(D, coll, r, null);
            if (ev) errMsg = ev;
            else if (EXT.alCrear[coll]) { var ev2 = EXT.alCrear[coll](D, r, nivel(u, 'costos')); if (ev2) errMsg = ev2; }
            if (!errMsg) {
              asignar(D, coll, r);
              r.creado = iso(); r.creadoPor = u.usuario; r.anulado = false; r.upd = marca();
              D[coll].push(r); nuevos.push(r); tocar(D);
              if (coll === 'recepciones' && r.proveedorId) {
                var pvM = porId(D.proveedores, r.proveedorId);
                if (pvM && (pvM.insumos || []).indexOf(r.insumoId) < 0) {
                  pvM.insumos = (pvM.insumos || []).concat([r.insumoId]); pvM.upd = marca();
                  provTocados[pvM.id] = pvM;
                }
              }
            }
          }
        } catch (ex) {
          errMsg = ex && ex.message ? ex.message : String(ex);
        }
        if (errMsg) errores.push({ fila: numFila, error: errMsg });
      }

      if (nuevos.length) {
        insertarLoteStore(p, coll, nuevos, D);
        Object.keys(provTocados).forEach(function (pid) { store.reemplazar(p, 'proveedores', provTocados[pid], D); });
        registrarActividad(u, p, { coll: coll, n: nuevos.length });
      }
      return ok({
        coll: coll, creados: nuevos.length, omitidos: omitidos.length,
        errores: errores, registros: nuevos.map(function (x) { return filtrarPrivados(u, coll, x); })
      });
    }

    function crear(u, p, D, coll, src) {
      var id = txt(src.id, 60);
      if (!/^[A-Za-z0-9_-]{6,60}$/.test(id)) return fail('Identificador de registro no válido.', 'FORMATO');
      var ya = porId(D[coll], id);
      if (ya) return ok({ rec: ya, extra: [], repetido: true });
      var r = limpiar(coll, src); r.id = id;
      if (EXT.privados[coll] && nivel(u, 'costos') !== 'e') EXT.privados[coll].quitar(r);
      preparar(D, coll, r, null);
      var e = validar(D, coll, r, null); if (e) return fail(e);
      if (EXT.alCrear[coll]) { var e2 = EXT.alCrear[coll](D, r, nivel(u, 'costos')); if (e2) return fail(e2); }
      asignar(D, coll, r);
      r.creado = iso(); r.creadoPor = u.usuario; r.anulado = false; r.upd = marca();
      store.insertar(p, coll, r, D); D[coll].push(r); tocar(D);
      var extra = [];
      if (coll === 'despachos' && r.pedidoId) {
        var pd = copia(porId(D.pedidos, r.pedidoId));
        pd.estado = 'Despachado'; pd.despachoId = r.id; pd.upd = marca();
        guardarCambio(p, D, 'pedidos', pd); extra.push({ coll: 'pedidos', rec: pd });
      }
      if (coll === 'recepciones') {
        var pv = porId(D.proveedores, r.proveedorId);
        if (pv && (pv.insumos || []).indexOf(r.insumoId) < 0) {
          var pv2 = copia(pv); pv2.insumos = (pv2.insumos || []).concat([r.insumoId]); pv2.upd = marca();
          guardarCambio(p, D, 'proveedores', pv2); extra.push({ coll: 'proveedores', rec: pv2 });
        }
      }
      if (EXT.despuesCrear && EXT.despuesCrear[coll]) EXT.despuesCrear[coll]({ u: u, p: p, D: D, r: r, extra: extra, iso: iso, marca: marca, guardarCambio: guardarCambio });
      registrarActividad(u, p, { coll: coll });
      alertar(p, coll, r, D);
      return ok({ rec: r, extra: extra });
    }
    function alertar(p, coll, r, D) {
      if (!store.alertar || !EXT.alertas.length) return;
      try {
        var pl = store.getPlanta(p) || {};
        EXT.alertas.forEach(function (fn) { var m = fn(D, coll, r, pl); if (m) store.alertar(m, store.getConfig('correosAlertas') || ''); });
      } catch (e) { /* una alerta fallida nunca bloquea el registro */ }
    }

    function exigirEdicion(u) { return puede(u, 'editar') ? '' : 'Su usuario puede registrar información, pero no modificarla. Solicite la corrección al administrador.'; }

    function editar(u, p, D, coll, src, motivo) {
      var e0 = exigirEdicion(u); if (e0) return fail(e0, 'PERMISO');
      if (EDITABLES.indexOf(coll) < 0) return fail('Este tipo de registro no se corrige: anúlelo y regístrelo de nuevo.', 'PERMISO');
      var prev = porId(D[coll], txt(src.id, 60));
      if (!prev) return fail('El registro no existe.');
      if (prev.anulado) return fail('El registro está anulado o inactivo.');
      if (coll === 'pedidos' && prev.estado !== 'Pendiente') return fail('Solo se pueden corregir pedidos pendientes.');
      motivo = txt(motivo, 300); if (motivo.length < 3) return fail('Escriba el motivo de la corrección.');
      var r = limpiar(coll, src); r.id = prev.id;
      if (EXT.privados[coll] && nivel(u, 'costos') !== 'e') EXT.privados[coll].conservar(r, prev);
      preparar(D, coll, r, prev);
      if (coll === 'recepciones' && !r.loteInterno) r.loteInterno = prev.loteInterno;
      var e = validar(D, coll, r, prev); if (e) return fail(e);
      var nuevo = Object.assign({}, prev, r, { id: prev.id, codigo: prev.codigo, creado: prev.creado, creadoPor: prev.creadoPor, anulado: false, mod: iso(), modPor: u.usuario, motivoMod: motivo, upd: marca() });
      guardarCambio(p, D, coll, nuevo);
      registrarActividad(u, p, {});
      return ok({ rec: nuevo, extra: [] });
    }

    function anular(u, p, D, coll, id, motivo) {
      var e0 = exigirEdicion(u); if (e0) return fail(e0, 'PERMISO');
      var prev = porId(D[coll], id);
      if (!prev) return fail('El registro no existe.');
      if (prev.anulado) return ok({ rec: prev, extra: [] });
      motivo = txt(motivo, 300); if (motivo.length < 3) return fail('Escriba el motivo.');
      var dep = dependencias(D, coll, prev); if (dep) return fail(dep);
      var nuevo = Object.assign({}, prev, { anulado: true, anuladoPor: u.usuario, fechaAnul: iso(), motivoAnul: motivo, upd: marca() });
      guardarCambio(p, D, coll, nuevo);
      var extra = [];
      if (coll === 'despachos' && prev.pedidoId) {
        var pd = porId(D.pedidos, prev.pedidoId);
        if (pd && pd.despachoId === prev.id) {
          var pd2 = Object.assign({}, pd, { estado: 'Pendiente', despachoId: '', upd: marca() });
          guardarCambio(p, D, 'pedidos', pd2); extra.push({ coll: 'pedidos', rec: pd2 });
        }
      }
      registrarActividad(u, p, {});
      return ok({ rec: nuevo, extra: extra });
    }

    function reactivar(u, p, D, coll, id) {
      var e0 = exigirEdicion(u); if (e0) return fail(e0, 'PERMISO');
      if (CATALOGOS.indexOf(coll) < 0) return fail('Solo se reactivan elementos del catálogo.');
      var prev = porId(D[coll], id); if (!prev) return fail('El registro no existe.');
      var nuevo = Object.assign({}, prev, { anulado: false, reactivadoPor: u.usuario, upd: marca() });
      guardarCambio(p, D, coll, nuevo);
      return ok({ rec: nuevo, extra: [] });
    }

    function cambiarEstado(u, p, D, coll, id, estado, motivo) {
      if (coll !== 'pedidos') return fail('Operación no permitida.', 'FORMATO');
      var pd = porId(D.pedidos, id);
      if (!pd || pd.anulado) return fail('El pedido no existe.');
      if (estado !== 'Pendiente' && estado !== 'Cancelado') return fail('Estado no válido.');
      if (pd.estado === 'Despachado') return fail('El pedido ya fue despachado. Para revertirlo anule el despacho.');
      var nuevo = Object.assign({}, pd, { estado: estado, motivoEstado: txt(motivo, 300), estadoPor: u.usuario, fechaEstado: iso(), upd: marca() });
      guardarCambio(p, D, 'pedidos', nuevo);
      registrarActividad(u, p, {});
      return ok({ rec: nuevo, extra: [] });
    }

    // ----- Administración (solo administrador general)
    function admin(u, sub, req) {
      switch (sub) {
        case 'resumen': return ok(resumen());
        case 'planta': return guardarPlanta(req.planta || {});
        case 'usuarios': return ok(store.getUsers().map(usuarioAdmin).sort(function (a, b) { return (a.planta + a.nombre).localeCompare(b.planta + b.nombre, 'es'); }));
        case 'usuario': return guardarUsuario(u, req.usuario || {}, !!req.nuevo);
        case 'restablecer': return restablecer(txt(req.usuario, 60).toLowerCase());
        case 'actividad': return ok(store.listActividad({ desde: txt(req.desde, 10), hasta: txt(req.hasta, 10), plantaId: txt(req.plantaId, 60) }).map(normAct).sort(function (a, b) { return (b.fecha + b.ultima).localeCompare(a.fecha + a.ultima); }).slice(0, 3000));
        case 'config':
          if (req.umbral != null && req.umbral !== '') store.setConfig('umbralInactividad', String(Math.max(1, Math.min(60, Math.round(num(req.umbral))))));
          if (req.correos != null) {
            var cs = String(req.correos).split(/[\s,;]+/).filter(Boolean);
            if (cs.some(function (c) { return !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(c); })) return fail('Revise los correos: hay uno con formato no válido.');
            store.setConfig('correosAlertas', cs.slice(0, 10).join(', '));
          }
          return ok({ umbral: umbral(), correos: store.getConfig('correosAlertas') || '' });
      }
      return fail('Acción de administración desconocida.', 'FORMATO');
    }
    function normAct(a) {
      var o = Object.assign({}, a);
      if (typeof o.detalle === 'string') { try { o.detalle = JSON.parse(o.detalle || '{}'); } catch (e) { o.detalle = {}; } }
      o.aperturas = num(o.aperturas); o.registros = num(o.registros);
      return o;
    }
    function resumen() {
      var f = hoy(new Date(store.now())), desde = sumarDias(f, -34);
      var acts = store.listActividad({ desde: desde }).map(normAct), users = store.getUsers();
      return {
        hoy: f, umbral: umbral(), correos: store.getConfig('correosAlertas') || '',
        plantas: store.getPlantas().map(function (p) {
          var us = users.filter(function (x) { return x.plantaId === p.id && x.rol !== 'super'; });
          var ac = acts.filter(function (a) { return a.plantaId === p.id && a.rol !== 'super'; });
          var dias = {};
          ac.forEach(function (a) { var dd = dias[a.fecha] || (dias[a.fecha] = { aperturas: 0, registros: 0, usuarios: [] }); dd.aperturas += a.aperturas; dd.registros += a.registros; if (dd.usuarios.indexOf(a.nombre) < 0) dd.usuarios.push(a.nombre); });
          var orden = function (a, b) { return (b.fecha + b.ultima).localeCompare(a.fecha + a.ultima); };
          var ult = ac.slice().sort(orden)[0], ultReg = ac.filter(function (a) { return a.registros > 0; }).sort(orden)[0];
          var ultFecha = ult ? ult.fecha : '';
          if (!ultFecha) us.forEach(function (x) { var fx = String(x.ultimoIngreso || '').slice(0, 10); if (fx > ultFecha) ultFecha = fx; });
          return {
            id: p.id, nombre: p.nombre, ciudad: p.ciudad || '', nit: p.nit || '', direccion: p.direccion || '', contacto: p.contacto || '', telefono: p.telefono || '', activa: p.activa !== false, enlace: p.enlace || '', creada: p.creada || '',
            usuarios: us.length, usuariosActivos: us.filter(function (x) { return x.activo !== false; }).length,
            ultimaFecha: ultFecha, ultimaHora: ult ? ult.ultima : '', ultimoUsuario: ult ? ult.nombre : '',
            ultimoRegistro: ultReg ? ultReg.fecha : '', diasSinRegistro: ultReg ? difDias(ultReg.fecha, f) : null,
            registros30: ac.filter(function (a) { return a.fecha >= sumarDias(f, -29); }).reduce(function (s, a) { return s + a.registros; }, 0),
            dias: dias
          };
        }).sort(function (a, b) { return a.nombre.localeCompare(b.nombre, 'es'); })
      };
    }
    function guardarPlanta(src) {
      var nombre = txt(src.nombre, 120);
      if (!nombre) return fail('Escriba el nombre de la planta.');
      var lista = store.getPlantas();
      if (lista.some(function (x) { return x.id !== src.id && String(x.nombre).toLowerCase() === nombre.toLowerCase(); })) return fail('Ya existe una planta con ese nombre.');
      var datos = { nombre: nombre, nit: txt(src.nit, 40), ciudad: txt(src.ciudad, 80), direccion: txt(src.direccion, 200), contacto: txt(src.contacto, 80), telefono: txt(src.telefono, 60), activa: src.activa !== false };
      if (src.id) {
        var p = store.getPlanta(src.id); if (!p) return fail('La planta no existe.');
        Object.assign(p, datos); store.putPlanta(p); return ok(p);
      }
      if (opt.unaEmpresa && lista.length) return fail('Esta instalación es para una sola empresa. Edite los datos de la empresa en lugar de crear otra.');
      var np = Object.assign({ id: 'pl' + String(rnd()).replace(/[^a-z0-9]/gi, '').slice(0, 14), creada: marcaLocal(store.now()), hojaId: '', enlace: '' }, datos);
      store.crearPlanta(np);
      return ok(store.getPlanta(np.id) || np);
    }
    function guardarUsuario(yo, src, nuevo) {
      var usuario = txt(src.usuario, 30).toLowerCase();
      var nombre = txt(src.nombre, 80), rol = String(src.rol || ''), correo = txt(src.correo, 120);
      if (!ROLES[rol]) return fail('Seleccione el nivel del usuario.');
      var plantaId = rol === 'super' ? '*' : txt(src.plantaId, 60);
      if (opt.unaEmpresa && rol !== 'super' && !store.getPlanta(plantaId)) { var unica = store.getPlantas()[0]; if (unica) plantaId = unica.id; }
      var permisos = rol === 'super' ? {} : limpiarPermisos(src.permisos);
      if (rol !== 'super' && !store.getPlanta(plantaId)) return fail('Seleccione la planta del usuario.');
      if (!nombre) return fail('Escriba el nombre de la persona.');
      if (nuevo) {
        if (!/^[a-z0-9._-]{3,30}$/.test(usuario)) return fail('El usuario debe tener de 3 a 30 caracteres: letras sin tildes, números, punto o guion. Sin espacios.');
        if (store.getUser(usuario)) return fail('El usuario «' + usuario + '» ya existe. Escoja otro.');
        var clave = claveTemporal();
        var nu = crearUsuarioObj({ usuario: usuario, nombre: nombre, rol: rol, plantaId: plantaId, correo: correo, permisos: permisos }, clave, rnd());
        store.putUser(nu);
        return ok({ usuario: usuarioAdmin(nu), clave: clave });
      }
      var u0 = store.getUser(usuario); if (!u0) return fail('El usuario no existe.');
      var activo = src.activo !== false;
      if (usuario === yo.usuario && (!activo || rol !== 'super')) return fail('No puede quitarse a sí mismo el nivel de administrador ni desactivar su propio usuario.');
      Object.assign(u0, { nombre: nombre, rol: rol, plantaId: plantaId, correo: correo, activo: activo, permisos: permisos });
      store.putUser(u0);
      if (!activo) store.delSesionesDe(u0.usuario);
      return ok({ usuario: usuarioAdmin(u0) });
    }
    function restablecer(usuario) {
      var u0 = store.getUser(usuario); if (!u0) return fail('El usuario no existe.');
      var clave = claveTemporal();
      u0.salt = rnd(); u0.hash = hashClave(u0.salt, clave); u0.cambiarClave = true;
      store.putUser(u0); store.delSesionesDe(u0.usuario);
      return ok({ usuario: usuarioAdmin(u0), clave: clave });
    }

    return { handle: handle };
  }

  return {
    VERSION: VERSION, COLECCIONES: COLECCIONES, CATALOGOS: CATALOGOS, EDITABLES: EDITABLES, HOJA: HOJA, NOMBRES: NOMBRES,
    TIPOS: TIPOS, UNIDADES: UNIDADES, FAMILIAS_U: FAMILIAS_U, convertirU: convertirU, sonCompatiblesU: sonCompatiblesU, opcionesUnidad: opcionesUnidad,
    ALMAC: ALMAC, MOTIVOS: MOTIVOS, ESTADOS_PROV: ESTADOS_PROV, ESTADOS_REC: ESTADOS_REC, ESTADOS_PED: ESTADOS_PED, ESTADOS_LIB: ESTADOS_LIB,
    DESTINOS_RCT: DESTINOS_RCT, DESTINOS_LBL: DESTINOS_LBL, CATS_CALIDAD: CATS_CALIDAD, TIPOS_CONTROL: TIPOS_CONTROL, CHECKS_CAT: CHECKS_CAT, ROLES: ROLES,
    CK_ALIM: CK_ALIM, CK_EMP: CK_EMP, CK_OTRO: CK_OTRO, CK_EMQ: CK_EMQ, CK_DES: CK_DES,
    z2: z2, hoy: hoy, hora: hora, ahora: ahora, marcaLocal: marcaLocal, parseF: parseF, sumarDias: sumarDias, difDias: difDias, yymmdd: yymmdd,
    n2: n2, n3: n3, num: num, txt: txt, fmt: fmt, esFecha: esFecha, act: act, porId: porId, copia: copia, uid: uid, plural: plural, detalleTxt: detalleTxt,
    normTexto: normTexto, normFecha: normFecha, esSi: esSi, IMPORT_COLLS: IMPORT_COLLS,
    tipoPorNombre: tipoPorNombre, esEmpaque: esEmpaque, checksPara: checksPara, destinoReceta: destinoReceta, unidadReceta: unidadReceta, esRecetaPT: esRecetaPT, esRecetaMP: esRecetaMP, loteLiberado: loteLiberado,
    sha256: sha256, hashClave: hashClave, claveTemporal: claveTemporal, crearUsuarioObj: crearUsuarioObj,
    tocar: tocar, usoLote: usoLote, bajasLote: bajasLote, dispLote: dispLote, stockInsumo: stockInsumo, fefo: fefo, lotesDisp: lotesDisp,
    despOP: despOP, bajasOP: bajasOP, empOP: empOP, usoOP: usoOP, dispOP: dispOP, pendEmp: pendEmp, lotesPT: lotesPT, stockPT: stockPT, asignarFEFO: asignarFEFO,
    siguienteCodigo: siguienteCodigo, prefijo: prefijo, genLoteMP: genLoteMP, genLotePT: genLotePT,
    limpiar: limpiar, preparar: preparar, validar: validar, asignar: asignar, dependencias: dependencias,
    puede: puede, accesoPlanta: accesoPlanta,
    datosDemo: datosDemo, sembrarPlanta: sembrarPlanta, datosDe: datosDe, Engine: Engine,
    EXT: EXT, ESQ: ESQ, VAL: VAL, PREF: PREF, limpiarCon: limpiarCon, unico: unico,
    NIVELES: NIVELES, MODULOS: MODULOS, MOD_COLL: MOD_COLL, OCULTABLES: OCULTABLES, moduloDe: moduloDe, permisosDe: permisosDe, nivel: nivel, limpiarPermisos: limpiarPermisos, filtrarPrivados: filtrarPrivados,
    version: function (D) { return VERS && D ? (VERS.get(D) || 0) : -1; }
  };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = TP;


/* ===== core-sanitario.js ===== */
/* =====================================================================
   TrazaPlanta · CONTROL SANITARIO — REGLAS
   ---------------------------------------------------------------------
   Recall y devoluciones · PQRS · Temperaturas de equipos de frío ·
   Inspección de vehículos de despacho.

   Se conecta al núcleo (core.js) solo por TP.EXT y las tablas que el
   núcleo exporta (COLECCIONES, ESQ, VAL, PREF, HOJA, NOMBRES...).
   JavaScript puro: corre igual en la app y en Apps Script (Core.gs).
   ===================================================================== */
(function (TP) {
  'use strict';
  var num = TP.num, txt = TP.txt, act = TP.act, porId = TP.porId, esFecha = TP.esFecha, fmt = TP.fmt;

  // ------------------------------------------------------------------
  // Catálogos
  // ------------------------------------------------------------------
  var S = {};
  S.COLECCIONES = ['equipos', 'temperaturas', 'vehiculos', 'recalls', 'pqrs'];
  S.SEGUIBLES = ['recalls', 'pqrs'];

  S.TIPOS_EQ = [
    { k: 'Cuarto frío de refrigeración', min: 0, max: 4 },
    { k: 'Cuarto de congelación', min: -25, max: -18 },
    { k: 'Nevera o refrigerador', min: 0, max: 4 },
    { k: 'Congelador', min: -25, max: -18 },
    { k: 'Vitrina refrigerada', min: 0, max: 4 },
    { k: 'Abatidor de temperatura', min: -40, max: 3 },
    { k: 'Furgón refrigerado', min: 0, max: 4 },
    { k: 'Otro equipo de frío', min: 0, max: 4 }
  ];
  S.MOMENTOS = ['Inicial', 'Intermedia', 'Final'];

  // Recall: clasificación por riesgo para la salud (criterio INVIMA)
  S.CLASES = [
    { k: 'I', t: 'Clase I', d: 'Probabilidad razonable de que el consumo cause consecuencias graves para la salud o la muerte. Ej.: patógeno, alérgeno no declarado, cuerpo extraño peligroso.' },
    { k: 'II', t: 'Clase II', d: 'Puede causar efectos adversos temporales o médicamente reversibles, o la probabilidad de un daño grave es remota.' },
    { k: 'III', t: 'Clase III', d: 'No es probable que cause efectos adversos para la salud. Ej.: defecto de rotulado o de calidad sin riesgo sanitario.' }
  ];
  S.ORIGENES = ['Cliente o consumidor', 'Autoridad sanitaria (INVIMA o Secretaría de Salud)', 'Control interno de la planta', 'Proveedor', 'PQRS recibida', 'Simulacro programado'];
  S.CAUSAS = ['Peligro microbiológico', 'Peligro físico (cuerpo extraño)', 'Peligro químico', 'Alérgeno no declarado', 'Error de rotulado o etiquetado', 'Temperatura fuera de rango', 'Empaque defectuoso o roto', 'Defecto de calidad (sabor, olor, textura, color)', 'Producto vencido', 'Insumo con alerta del proveedor', 'Otra causa'];
  S.SUBTIPOS_DEV = ['Devolución de cliente', 'Devolución interna'];
  S.DISPOSICIONES = ['Cuarentena pendiente de evaluación', 'Destrucción', 'Reproceso autorizado', 'Devolución al proveedor', 'Otra disposición'];
  S.MEDIOS = ['Llamada telefónica', 'WhatsApp', 'Correo electrónico', 'Visita presencial', 'Carta o comunicado', 'Plataforma de la autoridad'];

  S.PASOS = {
    Recall: ['Lote localizado en planta', 'Cliente notificado', 'Notificación a la autoridad sanitaria', 'Producto recuperado', 'Disposición final', 'Acción correctiva', 'Acción preventiva', 'Nota de seguimiento', 'Cierre'],
    'Devolución': ['Evaluación del producto', 'Disposición final', 'Acción correctiva', 'Nota de seguimiento', 'Cierre'],
    PQRS: ['Gestión interna', 'Respuesta al cliente', 'Acción correctiva', 'Nota de seguimiento', 'Cierre']
  };

  S.TIPOS_PQRS = ['Petición', 'Queja', 'Reclamo', 'Sugerencia', 'Felicitación'];
  S.CANALES = ['Correo electrónico', 'WhatsApp o llamada', 'Presencial', 'Redes sociales', 'Formato escrito', 'Visita del asesor'];
  S.PRIORIDADES = ['Alta', 'Media', 'Baja'];
  S.SATISFACCION = ['Satisfecho', 'Parcialmente satisfecho', 'No satisfecho', 'Sin respuesta del cliente'];
  S.PLAZO_PQRS = 15; // días hábiles

  S.TIPOS_VEH = ['Furgón refrigerado', 'Furgón isotérmico', 'Furgón de carga seca', 'Camioneta', 'Vehículo con termoking', 'Motocarro o moto con caja térmica', 'Otro'];
  S.PROPIEDAD = ['Propio', 'Tercero o transportadora'];
  S.DECISIONES = ['Aceptado', 'Aceptado con observaciones', 'Rechazado'];
  // c: criterio crítico. Si un crítico no cumple, el vehículo debe rechazarse.
  S.CK_VEH = [
    { g: 'Documentación', t: 'Licencia de conducción vigente', c: true },
    { g: 'Documentación', t: 'SOAT y revisión técnico-mecánica vigentes', c: false },
    { g: 'Documentación', t: 'Concepto o certificado sanitario del vehículo para transporte de alimentos vigente', c: true },
    { g: 'Documentación', t: 'Certificado de manipulación de alimentos del conductor y auxiliares vigente', c: true },
    { g: 'Documentación', t: 'Registro de limpieza, desinfección y control de plagas del vehículo', c: false },
    { g: 'Cabina y furgón', t: 'Cabina limpia, ordenada y sin objetos ajenos a la operación', c: false },
    { g: 'Cabina y furgón', t: 'Furgón limpio, seco y sin olores extraños', c: true },
    { g: 'Cabina y furgón', t: 'Paredes, piso y techo del furgón íntegros, lisos y sin óxido', c: false },
    { g: 'Cabina y furgón', t: 'Puertas y empaques cierran herméticamente', c: false },
    { g: 'Cabina y furgón', t: 'Ausencia de plagas o de evidencia de ellas', c: true },
    { g: 'Cadena de frío', t: 'Equipo de frío funcionando', c: true },
    { g: 'Cadena de frío', t: 'Furgón preenfriado a la temperatura requerida antes del cargue', c: true },
    { g: 'Cadena de frío', t: 'Termómetro o registrador de temperatura funcionando', c: false },
    { g: 'Estibas y carga', t: 'Estibas, canastillas o ganchos limpios y en buen estado', c: false },
    { g: 'Estibas y carga', t: 'El producto no tiene contacto directo con el piso', c: true },
    { g: 'Estibas y carga', t: 'Alimentos separados por tipo para evitar contaminación cruzada', c: true },
    { g: 'Estibas y carga', t: 'Vehículo exclusivo para alimentos: no lleva químicos, animales ni personas en el furgón', c: true },
    { g: 'Estibas y carga', t: 'Carga acomodada sin aplastar ni deformar los empaques', c: false },
    { g: 'Conductor', t: 'Dotación o uniforme limpio y completo', c: false },
    { g: 'Conductor', t: 'Buen estado de salud aparente y sin heridas expuestas', c: true },
    { g: 'Conductor', t: 'No fuma, no come y manipula correctamente durante el cargue', c: false }
  ];
  function esCritico(t) { for (var i = 0; i < S.CK_VEH.length; i++) if (S.CK_VEH[i].t === t) return S.CK_VEH[i].c; return false; }
  S.esCritico = esCritico;

  // ------------------------------------------------------------------
  // Utilidades
  // ------------------------------------------------------------------
  function esHora(h) { return /^([01]\d|2[0-3]):[0-5]\d$/.test(String(h || '')); }
  function esTemp(v) { return /^-?\d{1,3}([.,]\d{1,2})?$/.test(String(v || '').trim()); }
  function tNum(v) { return parseFloat(String(v).replace(',', '.')); }
  function sumarHabiles(f, n) {
    var d = TP.parseF(f), k = 0;
    while (k < n) { d.setDate(d.getDate() + 1); var w = d.getDay(); if (w !== 0 && w !== 6) k++; }
    return TP.hoy(d);
  }
  function minutos(f1, h1, f2, h2) {
    if (!esFecha(f1) || !esFecha(f2)) return null;
    var a = TP.parseF(f1), b = TP.parseF(f2), pa = String(h1 || '00:00').split(':'), pb = String(h2 || '00:00').split(':');
    a.setHours(+pa[0] || 0, +pa[1] || 0); b.setHours(+pb[0] || 0, +pb[1] || 0);
    return Math.round((b - a) / 60000);
  }
  function duracion(m) {
    if (m == null) return '—';
    if (m < 0) return '—';
    var d = Math.floor(m / 1440), h = Math.floor((m % 1440) / 60), mi = m % 60;
    return (d ? d + ' d ' : '') + (d || h ? h + ' h ' : '') + mi + ' min';
  }
  S.esHora = esHora; S.esTemp = esTemp; S.tNum = tNum; S.sumarHabiles = sumarHabiles; S.minutos = minutos; S.duracion = duracion;
  S.claseDe = function (r) { return r.clase === 'Devolución' ? 'Devolución' : 'Recall'; };

  // ------------------------------------------------------------------
  // Registro en el núcleo
  // ------------------------------------------------------------------
  S.COLECCIONES.forEach(function (c) { if (TP.COLECCIONES.indexOf(c) < 0) TP.COLECCIONES.push(c); });
  if (TP.CATALOGOS.indexOf('equipos') < 0) TP.CATALOGOS.push('equipos');
  if (TP.EDITABLES.indexOf('equipos') < 0) TP.EDITABLES.push('equipos');
  Object.assign(TP.HOJA, { equipos: 'Equipos de frío', temperaturas: 'Temperaturas', vehiculos: 'Inspección vehículos', recalls: 'Recall y devoluciones', pqrs: 'PQRS' });
  Object.assign(TP.NOMBRES, {
    equipos: ['equipo de frío', 'equipos de frío'], temperaturas: ['registro de temperatura', 'registros de temperatura'],
    vehiculos: ['inspección de vehículo', 'inspecciones de vehículo'], recalls: ['evento de recall o devolución', 'eventos de recall o devolución'], pqrs: ['caso PQRS', 'casos PQRS']
  });
  Object.assign(TP.PREF, { equipos: ['EQ', 3], temperaturas: ['TMP', 5], vehiculos: ['VEH', 4], pqrs: ['PQR', 4] });
  TP.MODULOS.push({ k: 'recall', t: 'Recall y devoluciones', g: 'Control sanitario' }, { k: 'pqrs', t: 'PQRS', g: 'Control sanitario' },
    { k: 'vehiculos', t: 'Inspección de vehículos', g: 'Control sanitario' }, { k: 'temperaturas', t: 'Temperaturas de equipos de frío', g: 'Control sanitario' });
  Object.assign(TP.MOD_COLL, { equipos: 'temperaturas', temperaturas: 'temperaturas', vehiculos: 'vehiculos', recalls: 'recall', pqrs: 'pqrs' });
  S.COLECCIONES.forEach(function (c) { if (TP.OCULTABLES.indexOf(c) < 0) TP.OCULTABLES.push(c); });
  TP.EXT.prefijo.recalls = function (r) { return r.clase === 'Devolución' ? ['DEV', 4] : ['RCL', 3]; };

  var CHK = [{ t: 't200', v: 't3' }];
  Object.assign(TP.ESQ, {
    equipos: { nombre: 't120', tipo: 't60', ubicacion: 't120', tMin: 'n', tMax: 'n', obs: 't500' },
    temperaturas: { fecha: 't10', equipoId: 't60', momento: 't15', hora: 't5', valor: 't12', accion: 't500', responsable: 't80', obs: 't500' },
    vehiculos: { fecha: 't10', hora: 't5', despachoId: 't60', placa: 't12', tipoVehiculo: 't60', propiedad: 't30', empresa: 't120', conductor: 't80', documento: 't20', temperatura: 't12', checks: CHK, decision: 't40', accion: 't1000', inspector: 't80', obs: 't1000' },
    recalls: { clase: 't20', tipo: 't5', simulacro: 'b', subtipo: 't40', fechaInicio: 't10', horaInicio: 't5', origen: 't80', pqrsId: 't60', causa: 't80', descripcion: 't2000', insumoLote: 't60', lotes: [{ opId: 't60' }], clienteId: 't60', refTipo: 't2', refId: 't60', cantidad: 'n', estadoProducto: 't500', disposicion: 't60', coordinador: 't80', equipo: 't300' },
    pqrs: { tipo: 't20', canal: 't40', fechaRecibido: 't10', horaRecibido: 't5', clienteId: 't60', nombre: 't120', contacto: 't120', opId: 't60', asunto: 't150', descripcion: 't2000', prioridad: 't10', responsable: 't80', plazoDias: 'n' }
  });
  var SEG = { tipo: 't40', fecha: 't10', hora: 't5', detalle: 't2000', clienteId: 't60', opId: 't60', cantidad: 'n', medio: 't40', radicado: 't60', disposicion: 't60', satisfaccion: 't40' };

  // ------------------------------------------------------------------
  // Campos calculados
  // ------------------------------------------------------------------
  TP.EXT.prep.equipos = function (D, r) { r.tMin = TP.n3(r.tMin); r.tMax = TP.n3(r.tMax); };
  TP.EXT.prep.temperaturas = function (D, r) {
    r.valor = String(r.valor || '').trim().replace(',', '.');
    var eq = porId(D.equipos, r.equipoId);
    r.tMin = eq ? eq.tMin : ''; r.tMax = eq ? eq.tMax : '';
    r.conforme = eq && esTemp(r.valor) ? (tNum(r.valor) >= num(eq.tMin) && tNum(r.valor) <= num(eq.tMax)) : true;
  };
  TP.EXT.prep.vehiculos = function (D, r) {
    r.placa = String(r.placa || '').toUpperCase().replace(/[\s-]/g, '');
    r.temperatura = String(r.temperatura || '').trim().replace(',', '.');
    var nc = (r.checks || []).filter(function (c) { return c.v === 'NC'; });
    r.noConformes = nc.length;
    r.criticos = nc.filter(function (c) { return esCritico(c.t); }).length;
  };
  TP.EXT.prep.recalls = function (D, r, prev) {
    r.clase = r.clase === 'Devolución' ? 'Devolución' : 'Recall';
    r.lotes = (r.lotes || []).filter(function (l, i, a) { return l.opId && a.map(function (x) { return x.opId; }).indexOf(l.opId) === i; });
    if (r.clase === 'Recall') { r.subtipo = ''; r.clienteId = ''; r.refTipo = ''; r.refId = ''; r.cantidad = 0; }
    else { r.tipo = ''; r.simulacro = false; r.lotes = []; r.insumoLote = ''; }
    if (r.simulacro) r.origen = 'Simulacro programado';
    r.estado = prev ? prev.estado : 'Abierto';
    r.seguimiento = prev ? prev.seguimiento || [] : [];
  };
  TP.EXT.prep.pqrs = function (D, r, prev) {
    if (!(r.plazoDias > 0)) r.plazoDias = S.PLAZO_PQRS;
    r.plazoDias = Math.min(90, Math.round(r.plazoDias));
    r.fechaLimite = esFecha(r.fechaRecibido) ? sumarHabiles(r.fechaRecibido, r.plazoDias) : '';
    if (S.PRIORIDADES.indexOf(r.prioridad) < 0) r.prioridad = r.tipo === 'Reclamo' || r.tipo === 'Queja' ? 'Alta' : 'Media';
    if (r.clienteId) { var c = porId(D.clientes, r.clienteId); if (c && !r.nombre) r.nombre = c.nombre; }
    r.estado = prev ? prev.estado : 'Recibida';
    r.seguimiento = prev ? prev.seguimiento || [] : [];
  };

  // ------------------------------------------------------------------
  // Validaciones
  // ------------------------------------------------------------------
  TP.VAL.equipos = function (D, r) {
    if (!r.nombre) return 'Escriba el nombre del equipo, por ejemplo «Cuarto frío 1».';
    if (!TP.unico(D.equipos, 'nombre', r.nombre, r.id)) return 'Ya existe un equipo llamado «' + r.nombre + '».';
    if (!S.TIPOS_EQ.some(function (t) { return t.k === r.tipo; })) return 'Seleccione el tipo de equipo.';
    if (!(r.tMin < r.tMax)) return 'La temperatura mínima debe ser menor que la máxima.';
    if (r.tMin < -80 || r.tMax > 30) return 'Revise el rango de temperatura: debe estar entre −80 °C y 30 °C.';
    return '';
  };
  TP.VAL.temperaturas = function (D, r) {
    if (!esFecha(r.fecha)) return 'Indique la fecha.';
    var eq = porId(D.equipos, r.equipoId);
    if (!eq) return 'Seleccione el equipo de frío.';
    if (eq.anulado) return 'El equipo «' + eq.nombre + '» está inactivo.';
    if (S.MOMENTOS.indexOf(r.momento) < 0) return 'Indique si la lectura es inicial, intermedia o final.';
    if (!esHora(r.hora)) return 'Indique la hora de la lectura (HH:MM) de ' + eq.nombre + '.';
    if (!esTemp(r.valor)) return 'Escriba la temperatura de ' + eq.nombre + ' en °C, por ejemplo 3,5 o -18.';
    if (tNum(r.valor) < -80 || tNum(r.valor) > 60) return 'La temperatura de ' + eq.nombre + ' no parece real. Revísela.';
    if (!r.conforme && txt(r.accion).length < 5) return eq.nombre + ': ' + fmt(tNum(r.valor)) + ' °C está fuera del rango (' + fmt(eq.tMin) + ' a ' + fmt(eq.tMax) + ' °C). Escriba la acción correctiva tomada.';
    if (r.momento !== 'Intermedia' && act(D.temperaturas).some(function (x) { return x.id !== r.id && x.fecha === r.fecha && x.equipoId === r.equipoId && x.momento === r.momento; }))
      return 'Ya hay una lectura ' + r.momento.toLowerCase() + ' de ' + eq.nombre + ' el ' + r.fecha.split('-').reverse().join('/') + '.';
    return '';
  };
  TP.VAL.vehiculos = function (D, r) {
    if (!esFecha(r.fecha)) return 'Indique la fecha de la inspección.';
    if (!esHora(r.hora)) return 'Indique la hora de la inspección.';
    if (!/^[A-Z0-9]{4,8}$/.test(r.placa)) return 'Escriba la placa del vehículo (solo letras y números).';
    if (!r.conductor) return 'Escriba el nombre del conductor.';
    if ((r.checks || []).length < S.CK_VEH.length) return 'Complete todos los criterios de inspección.';
    if (S.DECISIONES.indexOf(r.decision) < 0) return 'Indique la decisión: aceptado, aceptado con observaciones o rechazado.';
    if (r.criticos > 0 && r.decision !== 'Rechazado') return 'Hay ' + r.criticos + ' criterio' + (r.criticos > 1 ? 's críticos' : ' crítico') + ' sin cumplir: el vehículo debe rechazarse.';
    if (r.noConformes > 0 && r.decision === 'Aceptado') return 'Hay criterios sin cumplir. Marque «Aceptado con observaciones» o «Rechazado».';
    if ((r.noConformes > 0 || r.decision !== 'Aceptado') && txt(r.accion).length < 5) return 'Escriba la observación o la acción tomada frente a los criterios no cumplidos.';
    if (r.temperatura && !esTemp(r.temperatura)) return 'La temperatura del furgón debe ser un número en °C.';
    if (r.despachoId) {
      var d = porId(D.despachos, r.despachoId);
      if (!d || d.anulado) return 'El despacho seleccionado no existe o fue anulado.';
      if (act(D.vehiculos).some(function (v) { return v.id !== r.id && v.despachoId === r.despachoId; })) return 'Ese despacho ya tiene una inspección de vehículo.';
    }
    return '';
  };
  TP.VAL.recalls = function (D, r) {
    if (!esFecha(r.fechaInicio)) return 'Indique la fecha en que se activó el ' + (r.clase === 'Recall' ? 'recall' : 'registro de la devolución') + '.';
    if (!esHora(r.horaInicio)) return 'Indique la hora de activación (HH:MM).';
    if (r.fechaInicio > TP.sumarDias(TP.hoy(), 1)) return 'La fecha de activación no puede estar en el futuro.';
    if (S.CAUSAS.indexOf(r.causa) < 0) return 'Seleccione la causa.';
    if (txt(r.descripcion).length < 10) return 'Describa qué pasó (al menos una frase completa).';
    if (r.pqrsId && !porId(D.pqrs, r.pqrsId)) return 'La PQRS asociada no existe.';
    if (r.clase === 'Recall') {
      if (['I', 'II', 'III'].indexOf(r.tipo) < 0) return 'Seleccione la clase de recall: I, II o III.';
      if (S.ORIGENES.indexOf(r.origen) < 0) return 'Indique de dónde vino la alerta.';
      if (!r.lotes.length) return 'Agregue al menos un lote de producto afectado.';
      for (var i = 0; i < r.lotes.length; i++) { var o = porId(D.producciones, r.lotes[i].opId); if (!o || o.anulado) return 'Uno de los lotes afectados no existe o fue anulado.'; }
      if (r.insumoLote && !porId(D.recepciones, r.insumoLote)) return 'El lote de insumo de origen no existe.';
    } else {
      if (S.SUBTIPOS_DEV.indexOf(r.subtipo) < 0) return 'Indique si es devolución de cliente o interna.';
      if (r.subtipo === 'Devolución de cliente' && !porId(D.clientes, r.clienteId)) return 'Seleccione el cliente que devuelve.';
      if (r.refTipo !== 'PT' && r.refTipo !== 'MP') return 'Indique si se devuelve producto terminado o un insumo.';
      if (r.refTipo === 'PT' && !porId(D.producciones, r.refId)) return 'Seleccione el lote de producto devuelto.';
      if (r.refTipo === 'MP' && !porId(D.recepciones, r.refId)) return 'Seleccione el lote de insumo devuelto.';
      if (r.subtipo === 'Devolución de cliente' && r.refTipo !== 'PT') return 'Un cliente solo puede devolver producto terminado.';
      if (!(r.cantidad > 0)) return 'Indique la cantidad devuelta.';
      if (S.DISPOSICIONES.indexOf(r.disposicion) < 0) return 'Seleccione la disposición inicial del producto.';
    }
    return '';
  };
  TP.VAL.pqrs = function (D, r) {
    if (S.TIPOS_PQRS.indexOf(r.tipo) < 0) return 'Seleccione el tipo: petición, queja, reclamo, sugerencia o felicitación.';
    if (S.CANALES.indexOf(r.canal) < 0) return 'Indique por qué medio llegó.';
    if (!esFecha(r.fechaRecibido)) return 'Indique la fecha en que se recibió.';
    if (r.fechaRecibido > TP.sumarDias(TP.hoy(), 1)) return 'La fecha de recibido no puede estar en el futuro.';
    if (r.horaRecibido && !esHora(r.horaRecibido)) return 'La hora debe tener formato HH:MM.';
    if (!r.clienteId && !r.nombre) return 'Seleccione el cliente o escriba el nombre de quien la presenta.';
    if (r.clienteId && !porId(D.clientes, r.clienteId)) return 'El cliente no existe.';
    if (!r.asunto) return 'Escriba un asunto corto.';
    if (txt(r.descripcion).length < 10) return 'Describa la PQRS (al menos una frase completa).';
    if (r.opId && !porId(D.producciones, r.opId)) return 'El lote relacionado no existe.';
    return '';
  };

  // ------------------------------------------------------------------
  // Indicadores calculados
  // ------------------------------------------------------------------
  S.afectados = function (D, r) {
    var ids = (r.lotes || []).map(function (l) { return l.opId; }), cl = {};
    act(D.despachos).forEach(function (d) {
      d.items.forEach(function (i) {
        if (ids.indexOf(i.opId) < 0) return;
        var k = d.clienteId; cl[k] = cl[k] || { clienteId: k, unidades: 0, despachos: [] };
        cl[k].unidades += num(i.cantidad); if (cl[k].despachos.indexOf(d.codigo) < 0) cl[k].despachos.push(d.codigo);
      });
    });
    return Object.keys(cl).map(function (k) { return cl[k]; });
  };
  S.resumenRecall = function (D, r) {
    var seg = r.seguimiento || [], ini = [r.fechaInicio, r.horaInicio];
    var prod = (r.lotes || []).reduce(function (s, l) { var o = porId(D.producciones, l.opId); return s + (o ? num(o.cantidadProducida) : 0); }, 0);
    var afect = S.afectados(D, r), desp = afect.reduce(function (s, a) { return s + a.unidades; }, 0);
    var de = function (t) { return seg.filter(function (x) { return x.tipo === t; }); };
    var loc = de('Lote localizado en planta'), notif = de('Cliente notificado'), recu = de('Producto recuperado');
    var notificados = {}; notif.forEach(function (x) { if (!notificados[x.clienteId]) notificados[x.clienteId] = x; });
    var enPlanta = loc.reduce(function (s, x) { return s + num(x.cantidad); }, 0), recuperado = recu.reduce(function (s, x) { return s + num(x.cantidad); }, 0);
    var mins = function (x) { return x ? minutos(ini[0], ini[1], x.fecha, x.hora) : null; };
    var primeraLoc = loc.slice().sort(function (a, b) { return (a.fecha + a.hora).localeCompare(b.fecha + b.hora); })[0];
    var faltan = afect.filter(function (a) { return !notificados[a.clienteId]; });
    var ultNotif = null;
    if (afect.length && !faltan.length) afect.forEach(function (a) { var x = notificados[a.clienteId]; if (!ultNotif || (x.fecha + x.hora) > (ultNotif.fecha + ultNotif.hora)) ultNotif = x; });
    var cierre = de('Cierre').slice(-1)[0];
    return {
      producido: prod, despachado: desp, afectados: afect, notificados: notificados, faltanNotificar: faltan,
      enPlanta: enPlanta, recuperado: recuperado, eficacia: prod ? Math.round((enPlanta + recuperado) / prod * 1000) / 10 : 0,
      tLocalizacion: mins(primeraLoc), tNotificacion: mins(ultNotif), tTotal: mins(cierre),
      autoridad: de('Notificación a la autoridad sanitaria').length > 0, disposicion: de('Disposición final').length > 0,
      correctivas: de('Acción correctiva').length, preventivas: de('Acción preventiva').length, cierre: cierre || null
    };
  };
  S.pqrsVencida = function (r, hoy) { return r.estado !== 'Cerrada' && r.estado !== 'Respondida' && !r.anulado && r.fechaLimite && r.fechaLimite < hoy; };

  // ------------------------------------------------------------------
  // Seguimiento
  // ------------------------------------------------------------------
  function requisitosCierre(D, r) {
    var seg = r.seguimiento || [], tiene = function (t) { return seg.some(function (x) { return x.tipo === t; }); };
    if (r.clase === 'Recall') {
      var R = S.resumenRecall(D, r);
      if (!tiene('Lote localizado en planta')) return 'Antes de cerrar registre la localización del lote en planta.';
      if (R.faltanNotificar.length) return 'Antes de cerrar notifique a todos los clientes afectados (faltan ' + R.faltanNotificar.length + ').';
      if (!r.simulacro && !tiene('Disposición final')) return 'Antes de cerrar registre la disposición final del producto.';
      if (!r.simulacro && !tiene('Acción correctiva')) return 'Antes de cerrar registre al menos una acción correctiva.';
      return '';
    }
    if (r.clase === 'Devolución') return tiene('Disposición final') || r.disposicion !== 'Cuarentena pendiente de evaluación' ? '' : 'Antes de cerrar registre la disposición final del producto en cuarentena.';
    if ((r.tipo === 'Queja' || r.tipo === 'Reclamo' || r.tipo === 'Petición') && !tiene('Respuesta al cliente')) return 'Antes de cerrar registre la respuesta dada al cliente.';
    return '';
  }
  TP.EXT.ops.seguir = function (x) {
    var coll = x.coll, D = x.D, u = x.u;
    if (S.SEGUIBLES.indexOf(coll) < 0) return x.fail('Este registro no admite seguimiento.', 'FORMATO');
    var prev = porId(D[coll], txt(x.req.id, 60));
    if (!prev) return x.fail('El registro no existe.');
    if (prev.anulado) return x.fail('El registro está anulado.');
    var e = TP.limpiarCon(SEG, x.req.entrada || {});
    var grupo = coll === 'pqrs' ? 'PQRS' : S.claseDe(prev);
    var cerrado = prev.estado === 'Cerrado' || prev.estado === 'Cerrada';
    if (e.tipo === 'Reapertura') {
      if (!TP.puede(u, 'editar')) return x.fail('Solo el jefe de calidad o el administrador pueden reabrir.', 'PERMISO');
      if (!cerrado) return x.fail('El registro no está cerrado.');
    } else {
      if (cerrado) return x.fail('Este registro está cerrado. Pida al jefe de calidad que lo reabra.');
      if (S.PASOS[grupo].indexOf(e.tipo) < 0) return x.fail('Tipo de avance no válido.');
    }
    if (!esFecha(e.fecha) || !esHora(e.hora)) return x.fail('Indique la fecha y la hora del avance.');
    var ini = coll === 'pqrs' ? prev.fechaRecibido : prev.fechaInicio;
    if (e.fecha < ini) return x.fail('La fecha del avance no puede ser anterior al inicio (' + ini.split('-').reverse().join('/') + ').');
    if (e.fecha > TP.sumarDias(TP.hoy(), 1)) return x.fail('La fecha del avance no puede estar en el futuro.');
    var lotes = (prev.lotes || []).map(function (l) { return l.opId; });
    switch (e.tipo) {
      case 'Lote localizado en planta':
        if (lotes.indexOf(e.opId) < 0) return x.fail('Seleccione cuál de los lotes afectados localizó.');
        if (e.cantidad < 0) return x.fail('La cantidad no puede ser negativa.');
        break;
      case 'Cliente notificado':
        if (!porId(D.clientes, e.clienteId)) return x.fail('Seleccione el cliente notificado.');
        if (S.MEDIOS.indexOf(e.medio) < 0) return x.fail('Indique el medio de notificación.');
        break;
      case 'Notificación a la autoridad sanitaria':
        if (S.MEDIOS.indexOf(e.medio) < 0) return x.fail('Indique el medio de notificación.');
        break;
      case 'Producto recuperado':
        if (lotes.indexOf(e.opId) < 0) return x.fail('Seleccione el lote recuperado.');
        if (!(e.cantidad > 0)) return x.fail('Indique cuántas unidades se recuperaron.');
        break;
      case 'Disposición final':
        if (S.DISPOSICIONES.indexOf(e.disposicion) < 0 || e.disposicion === 'Cuarentena pendiente de evaluación') return x.fail('Seleccione la disposición final.');
        if (!(e.cantidad > 0)) return x.fail('Indique la cantidad.');
        break;
      case 'Respuesta al cliente':
        if (S.MEDIOS.indexOf(e.medio) < 0) return x.fail('Indique el medio por el que respondió.');
        if (txt(e.detalle).length < 10) return x.fail('Escriba la respuesta dada al cliente.');
        break;
      case 'Cierre':
        if (txt(e.detalle).length < 10) return x.fail('Escriba las conclusiones del cierre.');
        var falta = requisitosCierre(D, prev); if (falta) return x.fail(falta);
        if (coll === 'pqrs' && e.satisfaccion && S.SATISFACCION.indexOf(e.satisfaccion) < 0) return x.fail('Satisfacción no válida.');
        break;
      default:
        if (txt(e.detalle).length < 5) return x.fail('Describa el avance.');
    }
    e.id = TP.uid(); e.usuario = u.usuario; e.nombreUsuario = u.nombre; e.registrado = x.iso();
    var n = TP.copia(prev);
    n.seguimiento = (n.seguimiento || []).concat([e]);
    if (coll === 'pqrs') {
      n.estado = e.tipo === 'Cierre' ? 'Cerrada' : e.tipo === 'Respuesta al cliente' ? 'Respondida' : e.tipo === 'Reapertura' ? 'En trámite' : (n.estado === 'Recibida' ? 'En trámite' : n.estado);
      if (e.tipo === 'Respuesta al cliente' && !n.fechaRespuesta) n.fechaRespuesta = e.fecha;
    } else {
      n.estado = e.tipo === 'Cierre' ? 'Cerrado' : 'En curso';
    }
    if (e.tipo === 'Cierre') n.fechaCierre = e.fecha;
    if (e.tipo === 'Reapertura') n.fechaCierre = '';
    n.upd = x.marca();
    x.guardarCambio(x.p, D, coll, n);
    x.registrarActividad(u, x.p, { coll: coll });
    return x.ok({ rec: n, extra: [] });
  };

  // ------------------------------------------------------------------
  // Alertas por correo
  // ------------------------------------------------------------------
  TP.EXT.alertas.push(function (D, coll, r, pl) {
    var planta = pl.nombre || 'Planta', c;
    if (coll === 'recalls' && r.clase === 'Recall') {
      var R = S.resumenRecall(D, r);
      return {
        asunto: (r.simulacro ? 'Simulacro de recall' : (r.tipo === 'I' ? 'URGENTE · Recall Clase I' : 'Recall Clase ' + r.tipo)) + ' · ' + planta + ' · ' + r.codigo,
        cuerpo: 'Se activó ' + (r.simulacro ? 'un SIMULACRO de recall' : 'un recall Clase ' + r.tipo) + ' en ' + planta + '.\n\nFecha y hora: ' + r.fechaInicio + ' ' + r.horaInicio + '\nCausa: ' + r.causa + '\nOrigen: ' + r.origen +
          '\nLotes afectados: ' + r.lotes.map(function (l) { var o = porId(D.producciones, l.opId); return o ? o.lote : ''; }).join(', ') +
          '\nUnidades producidas: ' + fmt(R.producido) + ' · despachadas: ' + fmt(R.despachado) + ' a ' + R.afectados.length + ' clientes' +
          '\n\nDescripción:\n' + r.descripcion + '\n\nCoordinador: ' + (r.coordinador || r.creadoPor)
      };
    }
    if (coll === 'recalls') return { asunto: r.subtipo + ' · ' + planta + ' · ' + r.codigo, cuerpo: r.subtipo + ' registrada en ' + planta + '.\nCausa: ' + r.causa + '\nCantidad: ' + fmt(r.cantidad) + '\nDisposición: ' + r.disposicion + '\n\n' + r.descripcion };
    if (coll === 'pqrs') {
      c = porId(D.clientes, r.clienteId);
      return { asunto: 'Nueva PQRS (' + r.tipo + ') · ' + planta + ' · ' + r.codigo, cuerpo: r.tipo + ' recibida por ' + r.canal + ' el ' + r.fechaRecibido + '.\nDe: ' + (c ? c.nombre : r.nombre) + (r.contacto ? ' (' + r.contacto + ')' : '') + '\nAsunto: ' + r.asunto + '\nPrioridad: ' + r.prioridad + '\nResponder antes de: ' + r.fechaLimite + '\n\n' + r.descripcion };
    }
    if (coll === 'vehiculos' && r.decision === 'Rechazado') return { asunto: 'Vehículo rechazado · ' + planta + ' · ' + r.placa, cuerpo: 'Se rechazó el vehículo ' + r.placa + ' (' + r.conductor + ') el ' + r.fecha + ' ' + r.hora + '.\nCriterios no cumplidos: ' + (r.checks || []).filter(function (k) { return k.v === 'NC'; }).map(function (k) { return k.t; }).join('; ') + '\n\nAcción: ' + r.accion };
    if (coll === 'temperaturas' && !r.conforme) {
      var eq = porId(D.equipos, r.equipoId);
      return { asunto: 'Temperatura fuera de rango · ' + planta + ' · ' + (eq ? eq.nombre : ''), cuerpo: (eq ? eq.nombre : 'Equipo') + ': ' + fmt(tNum(r.valor)) + ' °C (rango ' + fmt(r.tMin) + ' a ' + fmt(r.tMax) + ' °C), lectura ' + r.momento.toLowerCase() + ' del ' + r.fecha + ' a las ' + r.hora + '.\n\nAcción correctiva: ' + r.accion };
    }
    return null;
  });

  // ------------------------------------------------------------------
  // Datos de demostración
  // ------------------------------------------------------------------
  var demoBase = TP.datosDemo;
  TP.datosDemo = function (f) {
    var D = demoBase(f), T = f || TP.hoy(), n = 0;
    S.COLECCIONES.forEach(function (c) { D[c] = D[c] || []; });
    function d(k) { return TP.sumarDias(T, k); }
    function add(coll, o, codigo, dia) { o.id = 'ds' + (++n) + 'x' + Date.now().toString(36); o.codigo = codigo; o.creado = (dia || T) + 'T14:00:00.000Z'; o.creadoPor = 'demo'; o.anulado = false; o.upd = 1; D[coll].push(o); return o; }
    var byCod = function (coll, cod) { return D[coll].filter(function (x) { return x.codigo === cod; })[0]; };
    var E = [add('equipos', { nombre: 'Cuarto frío 1 · materias primas', tipo: 'Cuarto frío de refrigeración', ubicacion: 'Bodega de recibo', tMin: 0, tMax: 4, obs: '' }, 'EQ-001'),
      add('equipos', { nombre: 'Congelador horizontal', tipo: 'Congelador', ubicacion: 'Bodega de recibo', tMin: -25, tMax: -18, obs: '' }, 'EQ-002'),
      add('equipos', { nombre: 'Cuarto frío 2 · producto terminado', tipo: 'Cuarto frío de refrigeración', ubicacion: 'Despachos', tMin: 0, tMax: 4, obs: '' }, 'EQ-003')];
    var k = 0, sem = 3;
    function az(m) { sem = (sem * 9301 + 49297) % 233280; return sem / 233280 * m; }
    for (var i = 10; i >= 0; i--) {
      var fe = d(-i);
      E.forEach(function (eq) {
        ['Inicial', 'Final'].forEach(function (mo) {
          if (i === 0 && (mo === 'Final' || eq.codigo === 'EQ-003')) return;
          var v = eq.tMax < 0 ? -20 + az(2.5) : 1.5 + az(2.3), acc = '';
          if (i === 4 && eq.codigo === 'EQ-001' && mo === 'Final') { v = 6.3; acc = 'Puerta mal cerrada tras el recibo. Se cerró, se verificó a los 30 min (3,8 °C) y se reforzó la instrucción al personal.'; }
          var r = { fecha: fe, equipoId: eq.id, momento: mo, hora: mo === 'Inicial' ? '06:' + TP.z2(5 + Math.floor(az(20))) : '17:' + TP.z2(Math.floor(az(40))), valor: String(Math.round(v * 10) / 10), accion: acc, responsable: i % 2 ? 'Carlos Ortiz' : 'Laura Méndez', obs: '' };
          TP.EXT.prep.temperaturas(D, r);
          add('temperaturas', r, 'TMP-' + ('0000' + (++k)).slice(-5), fe);
        });
      });
    }
    var des1 = byCod('despachos', 'DES-0001'), des2 = byCod('despachos', 'DES-0002');
    var ckAll = function (nc) { return S.CK_VEH.map(function (c) { return { t: c.t, v: (nc || []).indexOf(c.t) >= 0 ? 'NC' : 'C' }; }); };
    var v = [{ fecha: des1.fecha, hora: '05:40', despachoId: des1.id, placa: 'WMK482', tipoVehiculo: 'Furgón refrigerado', propiedad: 'Propio', empresa: '', conductor: 'Pedro Silva', documento: '79.555.123', temperatura: '3.2', checks: ckAll(), decision: 'Aceptado', accion: '', inspector: 'Laura Méndez', obs: '' },
      { fecha: des2.fecha, hora: '05:50', despachoId: '', placa: 'TSX915', tipoVehiculo: 'Furgón de carga seca', propiedad: 'Tercero o transportadora', empresa: 'Transportes La Ruta', conductor: 'Jairo Gómez', documento: '10.222.333', temperatura: '', checks: ckAll(['Furgón preenfriado a la temperatura requerida antes del cargue', 'Equipo de frío funcionando', 'Furgón limpio, seco y sin olores extraños']), decision: 'Rechazado', accion: 'Vehículo sin frío y con olor a combustible. Se rechazó y se despachó en el vehículo propio WMK482.', inspector: 'Laura Méndez', obs: '' },
      { fecha: des2.fecha, hora: '06:20', despachoId: des2.id, placa: 'WMK482', tipoVehiculo: 'Furgón refrigerado', propiedad: 'Propio', empresa: '', conductor: 'Pedro Silva', documento: '79.555.123', temperatura: '3.6', checks: ckAll(['Dotación o uniforme limpio y completo']), decision: 'Aceptado con observaciones', accion: 'Conductor sin delantal. Se le entregó dotación limpia antes del cargue.', inspector: 'Laura Méndez', obs: '' }];
    v.forEach(function (x, j) { TP.EXT.prep.vehiculos(D, x); add('vehiculos', x, 'VEH-000' + (j + 1), x.fecha); });
    var o1 = byCod('producciones', 'OP-0001'), cTrebol = D.clientes[0], cRosa = D.clientes[1], o2 = byCod('producciones', 'OP-0002');
    var ini = d(-1);
    var seg = function (tipo, h, extra) { return Object.assign({ id: 'sg' + (++n), tipo: tipo, fecha: ini, hora: h, detalle: '', clienteId: '', opId: '', cantidad: 0, medio: '', radicado: '', disposicion: '', satisfaccion: '', usuario: 'laura', nombreUsuario: 'Laura Méndez', registrado: ini + 'T15:00:00.000Z' }, extra || {}); };
    add('recalls', { clase: 'Recall', tipo: 'II', simulacro: true, subtipo: '', fechaInicio: ini, horaInicio: '08:00', origen: 'Simulacro programado', pqrsId: '', causa: 'Peligro físico (cuerpo extraño)', descripcion: 'Simulacro semestral: se supone la presencia de fragmentos plásticos en el lote de arepa ' + o1.lote + ' por rotura de una cuchara del área de formado.', insumoLote: '', lotes: [{ opId: o1.id }], clienteId: '', refTipo: '', refId: '', cantidad: 0, estadoProducto: '', disposicion: '', coordinador: 'Laura Méndez', equipo: 'Laura Méndez (calidad), Carlos Ortiz (producción), Pedro Silva (despachos)', estado: 'Cerrado', fechaCierre: ini,
      seguimiento: [seg('Lote localizado en planta', '08:25', { opId: o1.id, cantidad: 46, detalle: '46 und en cuarto frío 2, separadas e identificadas con aviso de retención.' }),
        seg('Cliente notificado', '08:52', { clienteId: cTrebol.id, medio: 'Llamada telefónica', detalle: 'Sandra López, jefe de compras. Confirmó 100 und recibidas el ' + des1.fecha + '.' }),
        seg('Cliente notificado', '09:05', { clienteId: cRosa.id, medio: 'WhatsApp', detalle: 'Rosa Martínez. Confirmó 50 und.' }),
        seg('Producto recuperado', '10:30', { clienteId: cTrebol.id, opId: o1.id, cantidad: 100, detalle: 'Recuperación simulada: inventario confirmado por el cliente.' }),
        seg('Producto recuperado', '10:35', { clienteId: cRosa.id, opId: o1.id, cantidad: 50 }),
        seg('Acción preventiva', '10:40', { detalle: 'Reemplazar utensilios plásticos del área de formado por acero inoxidable.' }),
        seg('Cierre', '10:45', { detalle: 'Simulacro eficaz: lote localizado en 25 min, todos los clientes notificados en 1 h 05 min y 100 % del producto ubicado. Se cumple la meta interna.' })] }, 'RCL-001', ini);
    add('recalls', { clase: 'Devolución', tipo: '', simulacro: false, subtipo: 'Devolución de cliente', fechaInicio: d(-1), horaInicio: '11:20', origen: '', pqrsId: '', causa: 'Empaque defectuoso o roto', descripcion: 'La tienda devolvió bolsas de pan de bono con el sello abierto, detectadas al recibir.', insumoLote: '', lotes: [], clienteId: cRosa.id, refTipo: 'PT', refId: o2.id, cantidad: 6, estadoProducto: 'Sellado abierto en 6 bolsas; producto a temperatura ambiente.', disposicion: 'Cuarentena pendiente de evaluación', coordinador: 'Laura Méndez', equipo: '', estado: 'Abierto', seguimiento: [] }, 'DEV-0001', d(-1));
    var pq = function (o, cod, dia) { TP.EXT.prep.pqrs(D, o, null); return add('pqrs', o, cod, dia); };
    var q1 = pq({ tipo: 'Queja', canal: 'Correo electrónico', fechaRecibido: d(-2), horaRecibido: '09:15', clienteId: cTrebol.id, nombre: '', contacto: 'Sandra López · 315 555 1111', opId: o1.id, asunto: 'Arepas con bordes quemados', descripcion: 'El cliente reporta que varias arepas del último despacho llegaron con bordes muy tostados y algunas pegadas entre sí.', prioridad: 'Alta', responsable: 'Laura Méndez', plazoDias: 15 }, 'PQR-0001', d(-2));
    q1.estado = 'En trámite'; q1.seguimiento = [{ id: 'sgq1', tipo: 'Gestión interna', fecha: d(-2), hora: '10:00', detalle: 'Se revisó el registro de asado del lote: plancha a mayor temperatura por falla del termostato. Se programó mantenimiento.', clienteId: '', opId: '', cantidad: 0, medio: '', radicado: '', disposicion: '', satisfaccion: '', usuario: 'laura', nombreUsuario: 'Laura Méndez', registrado: d(-2) + 'T15:00:00.000Z' }];
    var q2 = pq({ tipo: 'Felicitación', canal: 'WhatsApp o llamada', fechaRecibido: d(-6), horaRecibido: '16:40', clienteId: D.clientes[2].id, nombre: '', contacto: 'Felipe Navarro', opId: '', asunto: 'Buena aceptación del pan de bono', descripcion: 'La cafetería felicita por la calidad y la puntualidad de las entregas.', prioridad: 'Baja', responsable: 'Laura Méndez', plazoDias: 15 }, 'PQR-0002', d(-6));
    q2.estado = 'Cerrada'; q2.fechaCierre = d(-5); q2.seguimiento = [{ id: 'sgq2', tipo: 'Cierre', fecha: d(-5), hora: '08:30', detalle: 'Se compartió la felicitación con el equipo de producción en la reunión semanal.', clienteId: '', opId: '', cantidad: 0, medio: '', radicado: '', disposicion: '', satisfaccion: 'Satisfecho', usuario: 'laura', nombreUsuario: 'Laura Méndez', registrado: d(-5) + 'T15:00:00.000Z' }];
    pq({ tipo: 'Petición', canal: 'Correo electrónico', fechaRecibido: d(-8), horaRecibido: '11:00', clienteId: cTrebol.id, nombre: '', contacto: 'compras@eltrebol.example', opId: '', asunto: 'Solicitud de fichas técnicas', descripcion: 'El supermercado solicita las fichas técnicas y el registro sanitario actualizados de los dos productos.', prioridad: 'Media', responsable: 'Laura Méndez', plazoDias: 5 }, 'PQR-0003', d(-8));
    return D;
  };

  TP.SAN = S;
})(typeof TP !== 'undefined' ? TP : (typeof global !== 'undefined' ? global.TP : this.TP));


/* ===== core-calidad.js ===== */
/* =====================================================================
   TrazaPlanta · CALIDAD, ÁREAS Y EVALUACIÓN DE PROVEEDORES — REGLAS
   ---------------------------------------------------------------------
   - Áreas físicas y zonas sanitarias de la planta (rangos °C y % HR).
   - Condiciones ambientales diarias por área (temperatura, humedad relativa,
     limpieza/ventilación y acciones correctivas cuando salen de rango).
   - Evaluación cuantitativa ponderada de proveedores (0–100 pts) +
     desempeño objetivo en recepciones.

   Se conecta al núcleo solo por TP.EXT. JavaScript puro.
   ===================================================================== */
(function (TP) {
  'use strict';
  var num = TP.num, txt = TP.txt, act = TP.act, porId = TP.porId, esFecha = TP.esFecha, fmt = TP.fmt;

  var Q = {};
  Q.COLECCIONES = ['areas', 'condiciones', 'evalprov'];
  Q.MOMENTOS = ['Inicial', 'Intermedia', 'Final'];
  Q.ZONAS = [
    { k: 'Almacenamiento seco', tMin: 15, tMax: 25, hMin: 35, hMax: 65 },
    { k: 'Almacenamiento refrigerado', tMin: 0, tMax: 4, hMin: 70, hMax: 90 },
    { k: 'Almacenamiento congelación', tMin: -25, tMax: -18, hMin: '', hMax: '' },
    { k: 'Zona de recepción', tMin: 10, tMax: 24, hMin: 40, hMax: 75 },
    { k: 'Zona sucia / preparación', tMin: 10, tMax: 22, hMin: 40, hMax: 75 },
    { k: 'Zona intermedia / proceso térmico', tMin: 15, tMax: 30, hMin: 35, hMax: 75 },
    { k: 'Zona limpia / empaque', tMin: 12, tMax: 20, hMin: 40, hMax: 65 },
    { k: 'Despacho y muelle', tMin: 10, tMax: 22, hMin: 40, hMax: 75 },
    { k: 'Bodega de empaques', tMin: 15, tMax: 26, hMin: 35, hMax: 65 },
    { k: 'Laboratorio / calidad', tMin: 18, tMax: 24, hMin: 40, hMax: 65 },
    { k: 'Otra área', tMin: 15, tMax: 25, hMin: 40, hMax: 70 }
  ];
  Q.FRECUENCIAS = ['Diaria (inicial y final)', 'Por turno', 'Cada 4 horas', 'Semanal'];
  Q.CK_AREA = [
    'Orden, limpieza y desinfección del área conformes',
    'Ausencia de condensación, goteras o humedad anormal en pisos/techos',
    'Ventilación e iluminación funcionando y protegidas',
    'Ausencia de plagas, insectos o evidencia de presencia'
  ];

  // Evaluación cuantitativa de proveedores (ponderación suma 100%)
  Q.CRITERIOS_PROV = [
    { k: 'calidad', t: 'Calidad e inocuidad del material entregado (organoléptico / ficha técnica)', peso: 30 },
    { k: 'transporte', t: 'Cadena de frío, higiene y condiciones del transporte', peso: 20 },
    { k: 'puntualidad', t: 'Puntualidad en entrega y cumplimiento de cantidades solicitadas', peso: 15 },
    { k: 'docs', t: 'Documentación sanitaria vigente (INVIMA, fichas técnicas, certificados de lote)', peso: 20 },
    { k: 'empaque', t: 'Integridad de empaques, rotulado y respuesta ante no conformidades', peso: 15 }
  ];
  Q.ESCALA_PROV = [
    { v: 5, t: '5 · Excelente (100 %)' },
    { v: 4, t: '4 · Bueno (80 %)' },
    { v: 3, t: '3 · Aceptable con mejoras (60 %)' },
    { v: 2, t: '2 · Deficiente (40 %)' },
    { v: 1, t: '1 · Crítico / no cumple (20 %)' }
  ];

  function esNumOpt(v) { return v === '' || v == null || /^-?\d{1,3}([.,]\d{1,2})?$/.test(String(v).trim()); }
  function esTemp(v) { return /^-?\d{1,3}([.,]\d{1,2})?$/.test(String(v || '').trim()); }
  function fNum(v) { return parseFloat(String(v).replace(',', '.')); }
  function esHora(h) { return /^([01]\d|2[0-3]):[0-5]\d$/.test(String(h || '')); }
  function normNumTxt(v) {
    var s = String(v == null ? '' : v).trim().replace(',', '.');
    return s === '' ? '' : (esTemp(s) ? String(fNum(s)) : s);
  }
  function enRango(valTxt, minTxt, maxTxt) {
    var v = String(valTxt || '').trim().replace(',', '.');
    if (!v || !esTemp(v)) return true;
    var n = fNum(v);
    if (String(minTxt || '').trim() !== '' && n < fNum(minTxt)) return false;
    if (String(maxTxt || '').trim() !== '' && n > fNum(maxTxt)) return false;
    return true;
  }
  Q.esTemp = esTemp;
  Q.fNum = fNum;
  Q.enRango = enRango;

  Q.clasificarPuntaje = function (pts) {
    if (pts >= 85) return { clasif: 'Aprobado · Confiable', estadoSug: 'Aprobado', k: 'ok' };
    if (pts >= 70) return { clasif: 'En evaluación · Plan de mejora', estadoSug: 'En evaluación', k: 'warn' };
    return { clasif: 'Crítico · No aprobado', estadoSug: 'Suspendido', k: 'bad' };
  };

  Q.calcPuntaje = function (puntajes) {
    puntajes = puntajes || {};
    var tot = 0, detalles = [];
    Q.CRITERIOS_PROV.forEach(function (c) {
      var val = Math.max(1, Math.min(5, Math.round(num(puntajes[c.k]) || 0)));
      var aporte = val ? (val / 5) * c.peso : 0;
      tot += aporte;
      detalles.push({ k: c.k, t: c.t, peso: c.peso, valor: val, aporte: Math.round(aporte * 10) / 10 });
    });
    var pts = Math.round(tot * 10) / 10;
    return Object.assign({ puntaje: pts, detalles: detalles }, Q.clasificarPuntaje(pts));
  };

  Q.desempenoProveedor = function (D, prvId) {
    var recs = act(D.recepciones || []).filter(function (r) { return r.proveedorId === prvId; });
    var n = recs.length, apr = 0, cond = 0, rech = 0;
    recs.forEach(function (r) { if (r.estado === 'Rechazado') rech++; else if (r.estado === 'Condicionado') cond++; else apr++; });
    var pct = n ? Math.round((apr / n) * 1000) / 10 : null;
    var ult = act(D.evalprov || []).filter(function (e) { return e.proveedorId === prvId; })
      .sort(function (a, b) { return String(b.fecha).localeCompare(String(a.fecha)) || String(b.creado || '').localeCompare(String(a.creado || '')); })[0] || null;
    return { entregas: n, aprobadas: apr, condicionadas: cond, rechazadas: rech, pctAprobacion: pct, ultimaEval: ult };
  };

  // Registro en el núcleo
  Q.COLECCIONES.forEach(function (c) { if (TP.COLECCIONES.indexOf(c) < 0) TP.COLECCIONES.push(c); });
  if (TP.CATALOGOS.indexOf('areas') < 0) TP.CATALOGOS.push('areas');
  if (TP.EDITABLES.indexOf('areas') < 0) TP.EDITABLES.push('areas');
  Object.assign(TP.HOJA, { areas: 'Áreas de planta', condiciones: 'Condiciones ambientales', evalprov: 'Eval. proveedores' });
  Object.assign(TP.NOMBRES, {
    areas: ['área de planta', 'áreas de planta'],
    condiciones: ['condición ambiental', 'condiciones ambientales'],
    evalprov: ['evaluación de proveedor', 'evaluaciones de proveedores']
  });
  Object.assign(TP.PREF, { areas: ['ARE', 3], condiciones: ['AMB', 5], evalprov: ['EV', 4] });
  TP.MODULOS.push(
    { k: 'condiciones', t: 'Áreas y condiciones ambientales', g: 'Control sanitario' },
    { k: 'evaluaciones', t: 'Evaluación cuantitativa de proveedores', g: 'Control sanitario' }
  );
  Object.assign(TP.MOD_COLL, { areas: 'condiciones', condiciones: 'condiciones', evalprov: 'evaluaciones' });
  Q.COLECCIONES.forEach(function (c) { if (TP.OCULTABLES.indexOf(c) < 0) TP.OCULTABLES.push(c); });

  var CHK = [{ t: 't200', v: 't3' }];
  Object.assign(TP.ESQ, {
    areas: { nombre: 't120', tipoZona: 't60', responsable: 't80', tMin: 't12', tMax: 't12', hMin: 't12', hMax: 't12', frecuencia: 't40', obs: 't500' },
    condiciones: { fecha: 't10', areaId: 't60', momento: 't15', hora: 't5', temperatura: 't12', humedad: 't12', equipoMedicion: 't80', checks: CHK, accion: 't500', responsable: 't80', obs: 't500' },
    evalprov: { fecha: 't10', proveedorId: 't60', periodo: 't60', calidad: 'n', transporte: 'n', puntualidad: 'n', docs: 'n', empaque: 'n', aplicarEstado: 'b', evaluador: 't80', planMejora: 't1000', obs: 't500' }
  });

  // Campos calculados
  TP.EXT.prep.areas = function (D, r) {
    r.tMin = normNumTxt(r.tMin); r.tMax = normNumTxt(r.tMax);
    r.hMin = normNumTxt(r.hMin); r.hMax = normNumTxt(r.hMax);
    if (Q.FRECUENCIAS.indexOf(r.frecuencia) < 0) r.frecuencia = Q.FRECUENCIAS[0];
  };
  TP.EXT.prep.condiciones = function (D, r) {
    r.temperatura = normNumTxt(r.temperatura);
    r.humedad = normNumTxt(r.humedad);
    var ar = porId(D.areas, r.areaId);
    r.tMin = ar ? ar.tMin : ''; r.tMax = ar ? ar.tMax : '';
    r.hMin = ar ? ar.hMin : ''; r.hMax = ar ? ar.hMax : '';
    r.conformeTemp = ar && r.temperatura !== '' && esTemp(r.temperatura) ? enRango(r.temperatura, ar.tMin, ar.tMax) : true;
    r.conformeHum = ar && r.humedad !== '' && esTemp(r.humedad) ? enRango(r.humedad, ar.hMin, ar.hMax) : true;
    var hayNC = (r.checks || []).some(function (c) { return c.v === 'NC'; });
    r.conforme = r.conformeTemp && r.conformeHum && !hayNC;
  };
  TP.EXT.prep.evalprov = function (D, r) {
    Q.CRITERIOS_PROV.forEach(function (c) { r[c.k] = Math.round(num(r[c.k])); });
    var res = Q.calcPuntaje(r);
    r.puntaje = res.puntaje;
    r.clasificacion = res.clasif;
    r.estadoSugerido = res.estadoSug;
    if (r.proveedorId) {
      var des = Q.desempenoProveedor(D, r.proveedorId);
      r.entregasEval = des.entregas;
      r.pctAprobacion = des.pctAprobacion == null ? '' : des.pctAprobacion;
    }
  };

  // Validaciones
  TP.VAL.areas = function (D, r) {
    if (!r.nombre) return 'Escriba el nombre del área, por ejemplo «Zona limpia · Empaque».';
    if (!TP.unico(D.areas, 'nombre', r.nombre, r.id)) return 'Ya existe un área llamada «' + r.nombre + '».';
    if (!Q.ZONAS.some(function (z) { return z.k === r.tipoZona; })) return 'Seleccione el tipo de zona sanitaria.';
    if (!esNumOpt(r.tMin) || !esNumOpt(r.tMax)) return 'Revise los límites de temperatura (°C).';
    if (r.tMin !== '' && r.tMax !== '' && fNum(r.tMin) >= fNum(r.tMax)) return 'La temperatura mínima del área debe ser menor que la máxima.';
    if (!esNumOpt(r.hMin) || !esNumOpt(r.hMax)) return 'Revise los límites de humedad relativa (% HR).';
    if (r.hMin !== '' && (fNum(r.hMin) < 0 || fNum(r.hMin) > 100)) return 'La humedad mínima debe estar entre 0 % y 100 %.';
    if (r.hMax !== '' && (fNum(r.hMax) < 0 || fNum(r.hMax) > 100)) return 'La humedad máxima debe estar entre 0 % y 100 %.';
    if (r.hMin !== '' && r.hMax !== '' && fNum(r.hMin) >= fNum(r.hMax)) return 'La humedad mínima debe ser menor que la máxima.';
    if (r.tMin === '' && r.tMax === '' && r.hMin === '' && r.hMax === '') return 'Defina al menos un rango de temperatura (°C) o humedad relativa (% HR) para controlar el área.';
    return '';
  };
  TP.VAL.condiciones = function (D, r) {
    if (!esFecha(r.fecha)) return 'Indique la fecha del registro.';
    var ar = porId(D.areas, r.areaId);
    if (!ar) return 'Seleccione el área de la planta.';
    if (ar.anulado) return 'El área «' + ar.nombre + '» está inactiva.';
    if (Q.MOMENTOS.indexOf(r.momento) < 0) return 'Indique si la lectura es inicial, intermedia o final.';
    if (!esHora(r.hora)) return 'Indique la hora de la lectura (HH:MM) de ' + ar.nombre + '.';
    var tieneT = r.temperatura !== '', tieneH = r.humedad !== '';
    if (!tieneT && !tieneH) return 'Escriba la temperatura o la humedad relativa de ' + ar.nombre + '.';
    if (tieneT && (!esTemp(r.temperatura) || fNum(r.temperatura) < -50 || fNum(r.temperatura) > 60)) return 'Temperatura de ' + ar.nombre + ' no válida.';
    if (tieneH && (!esTemp(r.humedad) || fNum(r.humedad) < 0 || fNum(r.humedad) > 100)) return 'La humedad relativa de ' + ar.nombre + ' debe estar entre 0 y 100 %.';
    if ((ar.tMin !== '' || ar.tMax !== '') && !tieneT) return 'El área «' + ar.nombre + '» exige registrar la temperatura (°C).';
    if ((ar.hMin !== '' || ar.hMax !== '') && !tieneH) return 'El área «' + ar.nombre + '» exige registrar la humedad relativa (% HR).';
    if (!r.conforme && txt(r.accion).length < 5) return ar.nombre + ': hay variables o criterios fuera de conformidad. Escriba la acción correctiva tomada.';
    if (r.momento !== 'Intermedia' && act(D.condiciones).some(function (x) { return x.id !== r.id && x.fecha === r.fecha && x.areaId === r.areaId && x.momento === r.momento; }))
      return 'Ya hay una lectura ' + r.momento.toLowerCase() + ' de ' + ar.nombre + ' el ' + r.fecha.split('-').reverse().join('/') + '.';
    return '';
  };
  TP.VAL.evalprov = function (D, r) {
    if (!esFecha(r.fecha)) return 'Indique la fecha de evaluación.';
    var pv = porId(D.proveedores, r.proveedorId);
    if (!pv || pv.anulado) return 'Seleccione un proveedor activo.';
    for (var i = 0; i < Q.CRITERIOS_PROV.length; i++) {
      var c = Q.CRITERIOS_PROV[i], v = num(r[c.k]);
      if (!(v >= 1 && v <= 5)) return 'Califique del 1 al 5 el criterio: ' + c.t + '.';
    }
    if (r.puntaje < 85 && txt(r.planMejora).length < 5) return 'Como el puntaje es menor a 85 %, describa el plan de mejora o seguimiento requerido.';
    return '';
  };

  // Si en evaluación se marca actualizar el estado del proveedor, se aplica automáticamente
  TP.EXT.despuesCrear = TP.EXT.despuesCrear || {};
  TP.EXT.despuesCrear.evalprov = function (x) {
    var r = x.r;
    if (!r.aplicarEstado) return;
    var pv = porId(x.D.proveedores, r.proveedorId);
    if (pv && pv.estado !== r.estadoSugerido) {
      var pv2 = TP.copia(pv);
      pv2.estado = r.estadoSugerido;
      pv2.upd = x.marca();
      x.guardarCambio(x.p, x.D, 'proveedores', pv2);
      x.extra.push({ coll: 'proveedores', rec: pv2 });
    }
  };

  // Alertas por correo cuando un área sale de rango de temperatura o humedad
  TP.EXT.alertas.push(function (D, coll, r, pl) {
    if (coll !== 'condiciones' || r.conforme) return null;
    var ar = porId(D.areas, r.areaId), planta = pl.nombre || 'Planta';
    return {
      asunto: 'Condición ambiental fuera de rango · ' + planta + ' · ' + (ar ? ar.nombre : ''),
      cuerpo: 'Área: ' + (ar ? ar.nombre : '—') + ' (' + r.fecha + ' ' + r.hora + ' · ' + r.momento + ')\n' +
        (r.temperatura !== '' ? 'Temperatura: ' + r.temperatura + ' °C (rango ' + (r.tMin || '—') + ' a ' + (r.tMax || '—') + ' °C)\n' : '') +
        (r.humedad !== '' ? 'Humedad relativa: ' + r.humedad + ' % HR (rango ' + (r.hMin || '—') + ' a ' + (r.hMax || '—') + ' % HR)\n' : '') +
        '\nAcción correctiva: ' + r.accion
    };
  });

  // Datos de demostración para áreas, condiciones ambientales y evaluaciones
  var demoBase = TP.datosDemo;
  TP.datosDemo = function (f) {
    var D = demoBase(f), T = f || TP.hoy(), n = 0;
    Q.COLECCIONES.forEach(function (c) { D[c] = D[c] || []; });
    function d(k) { return TP.sumarDias(T, k); }
    function add(coll, o, codigo, dia) { o.id = 'dq' + (++n) + 'x' + Date.now().toString(36); o.codigo = codigo; o.creado = (dia || T) + 'T14:30:00.000Z'; o.creadoPor = 'demo'; o.anulado = false; o.upd = 1; D[coll].push(o); return o; }

    var A = [
      add('areas', { nombre: 'Zona limpia · Empaque y rotulado', tipoZona: 'Zona limpia / empaque', responsable: 'Carlos Ortiz', tMin: '12', tMax: '20', hMin: '40', hMax: '65', frecuencia: 'Diaria (inicial y final)', obs: 'Control estricto de humedad para evitar condensación.' }, 'ARE-001'),
      add('areas', { nombre: 'Bodega de materias primas secas', tipoZona: 'Almacenamiento seco', responsable: 'Laura Méndez', tMin: '15', tMax: '25', hMin: '35', hMax: '65', frecuencia: 'Diaria (inicial y final)', obs: 'Estibas a 15 cm del piso y 60 cm de pared.' }, 'ARE-002'),
      add('areas', { nombre: 'Sala de proceso y cocción', tipoZona: 'Zona intermedia / proceso térmico', responsable: 'Carlos Ortiz', tMin: '15', tMax: '30', hMin: '35', hMax: '75', frecuencia: 'Diaria (inicial y final)', obs: 'Extractores activos durante horneado y asado.' }, 'ARE-003')
    ];

    var ckOk = Q.CK_AREA.map(function (t) { return { t: t, v: 'C' }; });
    var k = 0, sem = 9;
    function az(m) { sem = (sem * 9301 + 49297) % 233280; return sem / 233280 * m; }
    for (var i = 7; i >= 0; i--) {
      var fe = d(-i);
      A.forEach(function (ar, idxA) {
        ['Inicial', 'Final'].forEach(function (mo) {
          if (i === 0 && mo === 'Final') return;
          var t = (fNum(ar.tMin) + fNum(ar.tMax)) / 2 + (az(2) - 1);
          var h = (fNum(ar.hMin) + fNum(ar.hMax)) / 2 + (az(6) - 3), acc = '';
          if (i === 2 && idxA === 0 && mo === 'Final') { h = 71; acc = 'Se encendió el deshumidificador auxiliar y se verificó cierre de puertas (bajó a 61 % HR en 25 min).'; }
          var r = { fecha: fe, areaId: ar.id, momento: mo, hora: mo === 'Inicial' ? '06:' + TP.z2(10 + idxA * 5) : '16:' + TP.z2(20 + idxA * 5), temperatura: String(Math.round(t * 10) / 10), humedad: String(Math.round(h)), equipoMedicion: 'TH-0' + (idxA + 1), checks: ckOk, accion: acc, responsable: i % 2 ? 'Laura Méndez' : 'Carlos Ortiz', obs: '' };
          TP.EXT.prep.condiciones(D, r);
          add('condiciones', r, 'AMB-' + ('0000' + (++k)).slice(-5), fe);
        });
      });
    }

    // Evaluaciones cuantitativas iniciales para proveedores clave
    (D.proveedores || []).slice(0, 3).forEach(function (p, idxP) {
      var ev = {
        fecha: d(-5 + idxP), proveedorId: p.id, periodo: 'Evaluación semestral',
        calidad: idxP === 1 ? 4 : 5, transporte: idxP === 1 ? 3 : 5, puntualidad: 5, docs: 5, empaque: 4,
        aplicarEstado: false, evaluador: 'Laura Méndez',
        planMejora: idxP === 1 ? 'Reforzar control de temperatura en transporte refrigerado de queso costeño.' : '',
        obs: 'Evaluación documentada bajo criterios BPM.'
      };
      TP.EXT.prep.evalprov(D, ev);
      add('evalprov', ev, 'EV-' + ('000' + (idxP + 1)).slice(-4), ev.fecha);
    });
    return D;
  };

  TP.CAL = Q;
})(typeof TP !== 'undefined' ? TP : (typeof global !== 'undefined' ? global.TP : this.TP));


/* ===== core-costos.js ===== */
/* =====================================================================
   TrazaPlanta · COSTOS Y CONTABILIDAD DE GESTIÓN — REGLAS
   ---------------------------------------------------------------------
   - Costo de cada lote de insumo (valor unitario de la factura e IVA).
   - Personal y nómina (salario, carga prestacional, auxilio, horas).
   - Gastos por mes o por semana: agua, energía, gas, arriendo...
   - Costo de cada orden de producción (incluidos semielaborados):
     materiales + empaques + mano de obra directa + indirectos de planta.
   - Inventario valorizado, kárdex, mermas, ventas y cierre mensual.

   JavaScript puro (corre igual en la app y en Apps Script Core.gs).
   ===================================================================== */
(function (TP) {
  'use strict';
  var num = TP.num, txt = TP.txt, act = TP.act, porId = TP.porId, esFecha = TP.esFecha, n3 = TP.n3;

  var C = {};
  C.COLECCIONES = ['empleados', 'gastos', 'cierres', 'ajustes'];
  C.AREAS = [
    { k: 'MOD', t: 'Producción · mano de obra directa', d: 'Operarios que transforman el producto. Su costo se asigna a cada orden según las horas-hombre trabajadas.' },
    { k: 'MOI', t: 'Producción · personal de apoyo', d: 'Jefe de producción o de calidad, bodega, aseo y mantenimiento de planta. Es un costo indirecto fijo.' },
    { k: 'ADM', t: 'Administración y ventas', d: 'Gerencia, contabilidad, vendedores y reparto. Es gasto del mes: no entra al costo del producto.' }
  ];
  C.RUBROS = [
    { k: 'Energía eléctrica', c: 'CIFV', u: 'kWh' },
    { k: 'Agua y alcantarillado', c: 'CIFV', u: 'm³' },
    { k: 'Gas', c: 'CIFV', u: 'm³' },
    { k: 'Combustible para calderas o equipos', c: 'CIFV', u: 'gal' },
    { k: 'Material indirecto (etiquetas, cinta, guantes, gorros)', c: 'CIFV' },
    { k: 'Arriendo de la planta', c: 'CIFF' },
    { k: 'Aseo, desinfección y control de plagas', c: 'CIFF' },
    { k: 'Mantenimiento y repuestos', c: 'CIFF' },
    { k: 'Depreciación de maquinaria y equipos', c: 'CIFF' },
    { k: 'Análisis de laboratorio', c: 'CIFF' },
    { k: 'Dotación y elementos de protección', c: 'CIFF' },
    { k: 'Seguros de la planta', c: 'CIFF' },
    { k: 'Otros costos indirectos de producción', c: 'CIFF' },
    { k: 'Horas extra y recargos de producción', c: 'MO' },
    { k: 'Mano de obra temporal o por servicios', c: 'MO' },
    { k: 'Gastos de administración (oficina, contador, papelería)', c: 'ADM' },
    { k: 'Fletes y transporte de despachos', c: 'VEN' },
    { k: 'Publicidad, comisiones y otros gastos de venta', c: 'VEN' }
  ];
  C.CLASES = { MO: 'Mano de obra adicional', CIFV: 'Indirecto variable', CIFF: 'Indirecto fijo', ADM: 'Gasto de administración', VEN: 'Gasto de ventas' };
  C.ESPERADOS = ['Energía eléctrica', 'Agua y alcantarillado', 'Gas', 'Arriendo de la planta'];
  C.TIPOS_SALIDA = ['Venta', 'Muestra o degustación', 'Donación', 'Reposición o garantía', 'Consumo interno'];
  C.METODOS = [
    { k: 'kg', u: 'kg', t: 'Por kilos producidos (recomendado)', d: 'La mano de obra y los costos de planta de cada periodo se reparten entre las órdenes según los kilos que produjo cada una. Los kilos salen del peso por unidad de la receta (o, si no lo tiene, de los kilos de materia prima usados).' },
    { k: 'horas', u: 'h', t: 'Por horas de proceso', d: 'La mano de obra directa se reparte por horas-hombre de cada orden y los indirectos por horas de planta. Exige registrar la hora de inicio, la hora de fin y los operarios de cada orden.' },
    { k: 'materiales', u: '', t: 'Proporcional al costo de materiales', d: 'Método simple: la mano de obra y los indirectos se reparten según el costo de materiales de cada orden. No exige kilos ni horas.' }
  ];
  C.metodo = function (k) { for (var i = 0; i < C.METODOS.length; i++) if (C.METODOS[i].k === k) return C.METODOS[i]; return C.METODOS[0]; };
  C.DEF = { metodo: 'kg', capacidad: 0, ivaAlCosto: false, factor: 40, horasMes: 182 };
  C.FACTOR_KG = { kg: 1, g: 0.001, L: 1, mL: 0.001 };
  C.MOTIVO_CONTEO = 'Ajuste por conteo físico';

  function z2(n) { return TP.z2(n); }
  function r2(x) { return Math.round((+x || 0) * 100) / 100; }
  function mesDe(f) { return String(f || '').slice(0, 7); }
  function esMes(m) { return /^\d{4}-(0[1-9]|1[0-2])$/.test(String(m || '')); }
  function finMes(m) { var y = +m.slice(0, 4), mm = +m.slice(5, 7); return m + '-' + z2(new Date(y, mm, 0).getDate()); }
  function diasMes(m) { return new Date(+m.slice(0, 4), +m.slice(5, 7), 0).getDate(); }
  function mesAnterior(m) { var y = +m.slice(0, 4), mm = +m.slice(5, 7) - 1; if (mm < 1) { mm = 12; y--; } return y + '-' + z2(mm); }
  function esHora(h) { return /^([01]\d|2[0-3]):[0-5]\d$/.test(String(h || '')); }
  C.mesDe = mesDe; C.esMes = esMes; C.finMes = finMes; C.mesAnterior = mesAnterior; C.r2 = r2;
  C.rubro = function (k) { for (var i = 0; i < C.RUBROS.length; i++) if (C.RUBROS[i].k === k) return C.RUBROS[i]; return null; };
  C.area = function (k) { for (var i = 0; i < C.AREAS.length; i++) if (C.AREAS[i].k === k) return C.AREAS[i]; return null; };

  // Registro en el núcleo
  C.COLECCIONES.forEach(function (c) { if (TP.COLECCIONES.indexOf(c) < 0) TP.COLECCIONES.push(c); });
  if (TP.CATALOGOS.indexOf('empleados') < 0) TP.CATALOGOS.push('empleados');
  ['empleados', 'gastos'].forEach(function (c) { if (TP.EDITABLES.indexOf(c) < 0) TP.EDITABLES.push(c); });
  Object.assign(TP.HOJA, { empleados: 'Personal', gastos: 'Gastos del mes', cierres: 'Cierres de costos', ajustes: 'Parámetros de costos' });
  Object.assign(TP.NOMBRES, { empleados: ['empleado', 'empleados'], gastos: ['gasto', 'gastos'], cierres: ['cierre de mes', 'cierres de mes'], ajustes: ['parámetro de costos', 'parámetros de costos'] });
  Object.assign(TP.PREF, { empleados: ['EMP', 3], gastos: ['GTO', 4], cierres: ['CIE', 3], ajustes: ['PAR', 2] });
  TP.MODULOS.push({ k: 'costos', t: 'Costos y contabilidad', g: 'Costos', def: { jefe: 'n', usuario: 'n' } });
  Object.assign(TP.MOD_COLL, { empleados: 'costos', gastos: 'costos', cierres: 'costos', ajustes: 'costos' });
  ['empleados', 'gastos', 'ajustes'].forEach(function (c) { if (TP.OCULTABLES.indexOf(c) < 0) TP.OCULTABLES.push(c); });
  TP.EXT.opMod.costear = 'costos';
  TP.EXT.opMod.precio = 'costos';
  TP.EXT.opMod.conteo = 'inventario';
  TP.EXT.opMod.saldoInicial = 'costos';
  TP.EXT.opMod.retirarUtilidad = 'costos';

  Object.assign(TP.ESQ.recepciones, { costoUnitario: 'n', ivaPct: 'n', sinCosto: 'b' });
  Object.assign(TP.ESQ.recetas, { precioVenta: 'n', ivaVenta: 'n', pesoUnidad: 'n' });
  Object.assign(TP.ESQ.producciones, { horaInicio: 't5', horaFin: 't5', horas: 'n', operarios: 'n' });
  Object.assign(TP.ESQ.despachos, { tipoSalida: 't40', facturaVenta: 't60' });
  Object.assign(TP.ESQ.despachos.items[0], { precio: 'n', iva: 'n' });
  Object.assign(TP.ESQ, {
    empleados: { nombre: 't120', documento: 't30', cargo: 't80', area: 't10', salario: 'n', auxTransporte: 'n', factor: 'n', horasMes: 'n', fechaIngreso: 't10', fechaRetiro: 't10', obs: 't500' },
    gastos: { periodo: 't7', desde: 't10', hasta: 't10', rubro: 't80', valor: 'n', fecha: 't10', factura: 't60', proveedor: 't120', consumo: 'n', obs: 't500' },
    cierres: { periodo: 't7', utilidadRetirada: 'n', porcentajeRetiro: 'n', obs: 't1000' },
    ajustes: { metodo: 't20', capacidad: 'n', ivaAlCosto: 'b', factor: 'n', horasMes: 'n', retirosMes: 't2000' }
  });

  TP.EXT.privados.recepciones = {
    quitar: function (r) { r.costoUnitario = 0; r.ivaPct = 0; r.sinCosto = false; delete r.costeadoPor; delete r.costeado; },
    conservar: function (r, p) { r.costoUnitario = num(p.costoUnitario); r.ivaPct = num(p.ivaPct); r.sinCosto = !!p.sinCosto; }
  };
  TP.EXT.privados.recetas = {
    quitar: function (r) { r.precioVenta = 0; r.ivaVenta = 0; },
    conservar: function (r, p) { r.precioVenta = num(p.precioVenta); r.ivaVenta = num(p.ivaVenta); }
  };
  TP.EXT.privados.despachos = {
    quitar: function (r) { r.facturaVenta = ''; (r.items || []).forEach(function (i) { i.precio = 0; i.iva = 0; }); },
    conservar: function (r, p) { r.facturaVenta = p.facturaVenta || ''; (r.items || []).forEach(function (i, k) { var x = (p.items || [])[k] || {}; i.precio = num(x.precio); i.iva = num(x.iva); }); }
  };
  TP.EXT.privados.cierres = {
    quitar: function (r) { ['metodo', 'capacidad', 'pools', 'ops', 'tasas', 'resumen', 'absMO', 'absCIF', 'noMO', 'noCIF', 'horas', 'hh', 'kg', 'utilidadRetirada', 'porcentajeRetiro', 'kardexInicial', 'kardexFinal', 'utilidadBruta', 'saldoUtilidadProximoMes', 'saldoTotalProximoMes'].forEach(function (k) { delete r[k]; }); r.obs = ''; },
    conservar: function () { }
  };

  C.params = function (D) {
    var a = act(D.ajustes || [])[0], o = Object.assign({}, C.DEF);
    if (a) {
      if (C.METODOS.some(function (m) { return m.k === a.metodo; })) o.metodo = a.metodo;
      o.capacidad = o.metodo === 'materiales' ? 0 : Math.max(0, num(a.capacidad));
      o.ivaAlCosto = !!a.ivaAlCosto;
      if (num(a.factor) >= 0 && a.factor !== '') o.factor = num(a.factor);
      if (num(a.horasMes) > 0) o.horasMes = num(a.horasMes);
    }
    return o;
  };
  C.cierre = function (D, mes) { var l = act(D.cierres || []); for (var i = 0; i < l.length; i++) if (l[i].periodo === mes) return l[i]; return null; };
  C.mesCerrado = function (D, mes) { return !!C.cierre(D, mes); };
  C.retirosMap = function (D) {
    var a = act(D.ajustes || [])[0];
    if (!a || !a.retirosMes) return {};
    try { var o = JSON.parse(a.retirosMes); return o && typeof o === 'object' ? o : {}; } catch (e) { return {}; }
  };
  C.retiroMes = function (D, mes) {
    var ci = C.cierre(D, mes);
    if (ci && ci.utilidadRetirada != null) return Math.max(0, num(ci.utilidadRetirada));
    return Math.max(0, num(C.retirosMap(D)[mes]));
  };
  C.bloqueoLote = function (D, rid) {
    var meses = {};
    act(D.producciones).forEach(function (o) { if ((o.consumos || []).some(function (c) { return c.recepcionId === rid; })) meses[mesDe(o.fecha)] = 1; });
    act(D.empaques).forEach(function (e) { if ((e.lineas || []).some(function (l) { return l.recepcionId === rid; })) { var o = porId(D.producciones, e.opId); if (o) meses[mesDe(o.fecha)] = 1; } });
    return Object.keys(meses).sort().filter(function (m) { return C.mesCerrado(D, m); })[0] || '';
  };

  C.costoUnit = function (D, rec, P) {
    if (!rec || rec.anulado) return null;
    if (rec.sinCosto) return 0;
    var c = num(rec.costoUnitario); if (!(c > 0)) return null;
    P = P || C.params(D);
    return P.ivaAlCosto ? c * (1 + num(rec.ivaPct) / 100) : c;
  };
  C.pendienteCosto = function (rec) { return !!rec && !rec.anulado && rec.estado !== 'Rechazado' && !rec.sinCosto && !(num(rec.costoUnitario) > 0); };
  C.pendientePrecio = function (d) { return !!d && !d.anulado && (d.tipoSalida || 'Venta') === 'Venta' && (d.items || []).some(function (i) { return !(num(i.precio) > 0); }); };

  C.costoMensual = function (e) { return num(e.salario) * (1 + num(e.factor) / 100) + num(e.auxTransporte); };
  C.costoEmpleadoMes = function (e, mes, P) {
    var ini = mes + '-01', fin = finMes(mes), dim = diasMes(mes), cero = { frac: 0, costo: 0, horas: 0, mensual: C.costoMensual(e) };
    if (!esFecha(e.fechaIngreso) || e.fechaIngreso > fin) return cero;
    var retiro = esFecha(e.fechaRetiro) ? e.fechaRetiro : (e.anulado && e.fechaAnul ? String(e.fechaAnul).slice(0, 10) : '');
    var desde = e.fechaIngreso > ini ? e.fechaIngreso : ini, hasta = retiro && retiro < fin ? retiro : fin;
    if (hasta < desde) return cero;
    var frac = Math.min(1, (TP.difDias(desde, hasta) + 1) / dim);
    return { frac: frac, costo: cero.mensual * frac, horas: (num(e.horasMes) || (P || C.DEF).horasMes) * frac, mensual: cero.mensual };
  };

  C.semanasMes = function (mes) {
    var out = [], ini = mes + '-01', fin = finMes(mes), d = ini;
    while (d <= fin) {
      var dow = (TP.parseF(d).getDay() + 6) % 7, h = TP.sumarDias(d, 6 - dow);
      if (h > fin) h = fin;
      out.push({ desde: d, hasta: h, n: out.length + 1 });
      d = TP.sumarDias(h, 1);
    }
    return out;
  };
  C.rangoTxt = function (desde, hasta) {
    var m = mesDe(desde);
    if (desde === m + '-01' && hasta === finMes(m)) return 'Mes completo';
    var d1 = +desde.slice(8), d2 = +hasta.slice(8);
    return d1 === d2 ? 'Día ' + d1 : 'Del ' + d1 + ' al ' + d2;
  };
  C.periodoGasto = function (g) {
    var m = esMes(g.periodo) ? g.periodo : mesDe(g.desde);
    var de = esFecha(g.desde) && mesDe(g.desde) === m ? g.desde : m + '-01', ha = esFecha(g.hasta) && mesDe(g.hasta) === m ? g.hasta : finMes(m);
    return { mes: m, desde: de, hasta: ha < de ? de : ha };
  };

  C.pools = function (D, mes, P) {
    P = P || C.params(D);
    var ini = mes + '-01', fin = finMes(mes);
    var R = { mes: mes, modEmp: 0, capMOD: 0, moExtra: 0, cifVar: 0, cifFijo: 0, moi: 0, adm: 0, admEmp: 0, ven: 0, rubros: {}, consumos: {}, empleados: [], gastos: 0, items: [] };
    (D.empleados || []).forEach(function (e) {
      var c = C.costoEmpleadoMes(e, mes, P); if (!(c.frac > 0)) return;
      R.empleados.push({ id: e.id, nombre: e.nombre, area: e.area, costo: c.costo, horas: c.horas, frac: c.frac });
      if (e.area === 'MOD') { R.modEmp += c.costo; R.capMOD += c.horas; }
      else if (e.area === 'MOI') { R.moi += c.costo; R.cifFijo += c.costo; }
      else { R.admEmp += c.costo; R.adm += c.costo; }
    });
    if (R.moi > 0) R.items.push({ k: 'Personal de apoyo de producción', v: R.moi, clase: 'CIFF', desde: ini, hasta: fin });
    act(D.gastos).forEach(function (g) {
      var pg = C.periodoGasto(g); if (pg.mes !== mes) return;
      var rb = C.rubro(g.rubro), cl = rb ? rb.c : 'CIFF', v = num(g.valor);
      R.rubros[g.rubro] = (R.rubros[g.rubro] || 0) + v; R.gastos++;
      if (num(g.consumo) > 0) R.consumos[g.rubro] = (R.consumos[g.rubro] || 0) + num(g.consumo);
      if (cl === 'MO') R.moExtra += v; else if (cl === 'CIFV') R.cifVar += v; else if (cl === 'CIFF') R.cifFijo += v; else if (cl === 'ADM') R.adm += v; else R.ven += v;
      if (cl === 'MO' || cl === 'CIFV' || cl === 'CIFF') R.items.push({ id: g.id, k: g.rubro, v: v, clase: cl, desde: pg.desde, hasta: pg.hasta });
    });
    R.produccion = R.modEmp + R.moExtra + R.cifVar + R.cifFijo;
    return R;
  };

  function asignar(P, R, lista) {
    var out = {}, det = {}, mes = R.mes, dim = diasMes(mes), ini = mes + '-01', fin = finMes(mes);
    var tot = { h: 0, hh: 0, kg: 0, mat: 0 };
    lista.forEach(function (a) { out[a.id] = [0, 0]; det[a.id] = {}; tot.h += a.h; tot.hh += a.hh; tot.kg += a.kg; tot.mat += a.mat; });
    function base(a, mo) { return P.metodo === 'kg' ? a.kg : P.metodo === 'horas' ? (mo ? a.hh : a.h) : a.mat; }
    var abs = [0, 0], no = [0, 0];
    function poner(a, i, k, v) { out[a.id][i] += v; det[a.id][k] = (det[a.id][k] || 0) + v; abs[i] += v; }
    function repartir(it) {
      var i = it.clase === 'MO' ? 0 : 1, en = lista.filter(function (a) { return a.fecha >= it.desde && a.fecha <= it.hasta; });
      var s = en.reduce(function (x, a) { return x + base(a, i === 0); }, 0), dado = 0;
      if (s > 0 && it.v > 0) {
        var tasa = it.v / s;
        if (it.clase === 'CIFF' && P.metodo !== 'materiales' && P.capacidad > 0) {
          var cap = P.capacidad * (TP.difDias(it.desde, it.hasta) + 1) / dim, t2 = cap > 0 ? it.v / cap : tasa;
          if (t2 < tasa) tasa = t2;
        }
        en.forEach(function (a) { var v = base(a, i === 0) * tasa; if (v) { poner(a, i, it.k, v); dado += v; } });
      }
      it.abs = dado; it.no = Math.max(0, it.v - dado); no[i] += it.no;
      return it;
    }
    var items = [];
    if (R.modEmp > 0) {
      if (P.metodo === 'horas') {
        var tMOD = R.capMOD > 0 ? R.modEmp / R.capMOD : 0; if (tot.hh * tMOD > R.modEmp) tMOD = tot.hh > 0 ? R.modEmp / tot.hh : 0;
        var dado = 0; lista.forEach(function (a) { var v = a.hh * tMOD; if (v) { poner(a, 0, 'Mano de obra directa (nómina)', v); dado += v; } });
        items.push({ k: 'Mano de obra directa (nómina)', v: R.modEmp, clase: 'MO', desde: ini, hasta: fin, abs: dado, no: Math.max(0, R.modEmp - dado) }); no[0] += Math.max(0, R.modEmp - dado);
      } else items.push(repartir({ k: 'Mano de obra directa (nómina)', v: R.modEmp, clase: 'MO', desde: ini, hasta: fin }));
    }
    (R.items || []).forEach(function (it) { items.push(repartir(Object.assign({}, it))); });
    var bMO = P.metodo === 'kg' ? tot.kg : P.metodo === 'horas' ? tot.hh : tot.mat, bCIF = P.metodo === 'kg' ? tot.kg : P.metodo === 'horas' ? tot.h : tot.mat;
    var t = { unidad: C.metodo(P.metodo).u, mo: bMO > 0 ? abs[0] / bMO : 0, cif: bCIF > 0 ? abs[1] / bCIF : 0 };
    if (P.metodo === 'materiales') t.porMaterial = tot.mat > 0 ? (abs[0] + abs[1]) / tot.mat : 0;
    return { ops: out, det: det, items: items, absMO: abs[0], absCIF: abs[1], noMO: r2(no[0]), noCIF: r2(no[1]), horas: tot.h, hh: tot.hh, kg: tot.kg, mat: tot.mat, tasas: t };
  }
  function horasOP(o) { return Math.max(0, num(o.horas)); }
  function hhOP(o) { return horasOP(o) * Math.max(1, Math.round(num(o.operarios)) || 1); }
  C.kgOP = function (D, o) {
    var rc = porId(D.recetas, o.recetaId), pu = rc ? num(rc.pesoUnidad) : 0;
    if (pu > 0) return num(o.cantidadProducida) * pu / 1000;
    var kg = 0;
    (o.consumos || []).forEach(function (c) { var m = porId(D.insumos, c.insumoId), f = m ? C.FACTOR_KG[m.unidad] : 0; if (f) kg += num(c.cantidad) * f; });
    return kg;
  };
  C.kgFuente = function (D, o) { var rc = porId(D.recetas, o.recetaId); return rc && num(rc.pesoUnidad) > 0 ? 'peso' : 'materias'; };

  var MEMO = typeof WeakMap !== 'undefined' ? new WeakMap() : null;
  function calc(D) {
    var v = TP.version(D), m = MEMO ? MEMO.get(D) : null;
    if (m && m.v === v && v !== -1) return m;
    m = { v: v, P: C.params(D), op: {}, mes: {} };
    var P = m.P, opsList = act(D.producciones);
    opsList.forEach(function (o) {
      var x = { id: o.id, fecha: o.fecha, mes: mesDe(o.fecha), esSaldoInicial: !!o.esSaldoInicial, costoInicialUnit: Math.max(0, num(o.costoInicialUnit)), mpBase: 0, mp: 0, ep: 0, mo: 0, cif: 0, det: {}, pend: [], unidades: num(o.cantidadProducida), h: horasOP(o), hh: hhOP(o), kg: C.kgOP(D, o) };
      if (!x.esSaldoInicial) {
        (o.consumos || []).forEach(function (c) {
          if (c.opOrigenId) return;
          var rc = porId(D.recepciones, c.recepcionId), u = C.costoUnit(D, rc, P);
          if (u == null) x.pend.push(c.recepcionId); else x.mpBase += num(c.cantidad) * u;
        });
      }
      x.mp = x.mpBase;
      m.op[o.id] = x;
    });
    act(D.empaques).forEach(function (e) {
      var x = m.op[e.opId]; if (!x || x.esSaldoInicial) return;
      (e.lineas || []).forEach(function (l) { var rc = porId(D.recepciones, l.recepcionId), u = C.costoUnit(D, rc, P); if (u == null) x.pend.push(l.recepcionId); else x.ep += (num(l.cantidad) + num(l.danados)) * u; });
    });
    var porMes = {};
    Object.keys(m.op).forEach(function (k) { var x = m.op[k]; if (!x.esSaldoInicial) (porMes[x.mes] = porMes[x.mes] || []).push(x); });
    Object.keys(porMes).forEach(function (mes) {
      var ci = C.cierre(D, mes), lista = porMes[mes];
      var A = asignar(P, C.pools(D, mes, P), lista.map(entradaAsig));
      lista.forEach(function (x) { x.mo = A.ops[x.id][0]; x.cif = A.ops[x.id][1]; x.det = A.det[x.id]; });
      if (ci && ci.ops) {
        var mapa = {}; ci.ops.forEach(function (a) { mapa[a[0]] = a; });
        lista.forEach(function (x) { var a = mapa[x.id]; x.mo = a ? num(a[1]) : 0; x.cif = a ? num(a[2]) : 0; x.cerrado = true; });
      }
    });
    function actualizarTotales() {
      Object.keys(m.op).forEach(function (k) {
        var x = m.op[k];
        if (x.esSaldoInicial) {
          x.mp = 0; x.ep = 0; x.mo = 0; x.cif = 0; x.pend = [];
          x.total = x.unidades * x.costoInicialUnit;
          x.unit = x.costoInicialUnit;
          x.porKg = x.kg > 0 ? x.total / x.kg : 0;
          x.sinHoras = false; x.sinKg = false;
          return;
        }
        x.pend = x.pend.filter(function (id, i, a) { return a.indexOf(id) === i; });
        x.total = x.mp + x.ep + x.mo + x.cif;
        x.unit = x.unidades > 0 ? x.total / x.unidades : 0;
        x.porKg = x.kg > 0 ? x.total / x.kg : 0;
        x.sinHoras = P.metodo === 'horas' && !(x.h > 0);
        x.sinKg = P.metodo === 'kg' && !(x.kg > 0);
      });
    }
    actualizarTotales();
    // Propagar el costo de lotes semielaborados usados como ingrediente
    var haySemi = opsList.some(function (o) { return (o.consumos || []).some(function (c) { return !!c.opOrigenId; }); });
    if (haySemi) {
      for (var pass = 0; pass < 4; pass++) {
        opsList.forEach(function (o) {
          var x = m.op[o.id]; if (!x || x.esSaldoInicial) return;
          var extra = 0;
          (o.consumos || []).forEach(function (c) {
            if (!c.opOrigenId) return;
            var xo = m.op[c.opOrigenId];
            if (xo) extra += num(c.cantidad) * xo.unit;
          });
          x.mp = x.mpBase + extra;
        });
        actualizarTotales();
      }
    }
    if (MEMO) MEMO.set(D, m);
    return m;
  }
  function entradaAsig(x) { return { id: x.id, fecha: x.fecha, h: x.h, hh: x.hh, kg: x.kg, mat: x.mp + x.ep }; }
  C.op = function (D, id) { var x = calc(D).op[id]; return x || null; };
  C.unitOP = function (D, id) { var x = C.op(D, id); return x ? x.unit : 0; };

  C.mes = function (D, mes) {
    var m = calc(D); if (m.mes[mes]) return m.mes[mes];
    var P = m.P, ci = C.cierre(D, mes), R, A, lista = Object.keys(m.op).map(function (k) { return m.op[k]; }).filter(function (x) { return x.mes === mes && !x.esSaldoInicial; });
    if (ci && ci.ops) {
      R = Object.assign({ rubros: {}, consumos: {}, empleados: [] }, ci.pools || {});
      A = { absMO: num(ci.absMO), absCIF: num(ci.absCIF), noMO: num(ci.noMO), noCIF: num(ci.noCIF), horas: num(ci.horas), hh: num(ci.hh), tasas: ci.tasas || {} };
      var vivo = C.pools(D, mes, P); R.rubros = vivo.rubros; R.consumos = vivo.consumos; R.empleados = vivo.empleados; R.items = vivo.items;
      P = Object.assign({}, P, { metodo: ci.metodo || P.metodo, capacidad: ci.capacidad != null && ci.capacidad !== '' ? num(ci.capacidad) : P.capacidad });
      var vivoA = asignar(P, vivo, lista.map(entradaAsig)); A.items = vivoA.items; A.kg = vivoA.kg; A.mat = vivoA.mat;
    } else {
      R = C.pools(D, mes, P);
      A = asignar(P, R, lista.map(entradaAsig));
    }
    var o = { mes: mes, cerrado: !!ci, cierre: ci, metodo: P.metodo, capacidad: P.capacidad, pools: R, asig: A, ops: lista,
      mp: 0, ep: 0, mo: 0, cif: 0, unidades: 0, kg: 0, pend: 0, sinHoras: 0, sinKg: 0 };
    lista.forEach(function (x) { o.mp += x.mp; o.ep += x.ep; o.mo += x.mo; o.cif += x.cif; o.unidades += x.unidades; o.kg += x.kg; if (x.pend.length) o.pend++; if (x.sinHoras) o.sinHoras++; if (x.sinKg) o.sinKg++; });
    o.total = o.mp + o.ep + o.mo + o.cif;
    var usada = P.metodo === 'horas' ? A.horas : P.metodo === 'kg' ? o.kg : 0;
    o.ocupacion = P.metodo !== 'materiales' && P.capacidad > 0 ? usada / P.capacidad * 100 : null;
    m.mes[mes] = o;
    return o;
  };

  C.foto = function (D, mes, retiroOverride) {
    var m = calc(D), P = m.P, R = C.pools(D, mes, P);
    var lista = Object.keys(m.op).map(function (k) { return m.op[k]; }).filter(function (x) { return x.mes === mes && !x.esSaldoInicial; });
    var A = asignar(P, R, lista.map(entradaAsig));
    var mp = 0, ep = 0, und = 0, kg = 0; lista.forEach(function (x) { mp += x.mp; ep += x.ep; und += x.unidades; kg += x.kg; });
    var E = C.estado(D, mes);
    var retiro = retiroOverride != null ? Math.max(0, num(retiroOverride)) : E.liquidacion.utilidadRetirada;
    var utilRest = E.resultados.bruta - retiro;
    return {
      metodo: P.metodo, capacidad: P.capacidad,
      pools: { modEmp: r2(R.modEmp), capMOD: r2(R.capMOD), moExtra: r2(R.moExtra), cifVar: r2(R.cifVar), cifFijo: r2(R.cifFijo), moi: r2(R.moi), adm: r2(R.adm), admEmp: r2(R.admEmp), ven: r2(R.ven), produccion: r2(R.produccion) },
      ops: lista.map(function (x) { return [x.id, r2(A.ops[x.id][0]), r2(A.ops[x.id][1])]; }),
      absMO: r2(A.absMO), absCIF: r2(A.absCIF), noMO: A.noMO, noCIF: A.noCIF, horas: r2(A.horas), hh: r2(A.hh), kg: r2(kg),
      tasas: Object.keys(A.tasas).reduce(function (o, k) { o[k] = typeof A.tasas[k] === 'number' ? r2(A.tasas[k]) : A.tasas[k]; return o; }, {}),
      resumen: { ordenes: lista.length, unidades: und, kg: r2(kg), mp: r2(mp), ep: r2(ep) },
      kardexInicial: r2(E.liquidacion.kardexInicial),
      kardexFinal: r2(E.liquidacion.kardexFinal),
      utilidadBruta: r2(E.resultados.bruta),
      utilidadRetirada: r2(retiro),
      saldoUtilidadProximoMes: r2(utilRest),
      saldoTotalProximoMes: r2(E.liquidacion.kardexFinal + utilRest)
    };
  };

  C.materialesAl = function (D, fecha) {
    var P = calc(D).P, uso = {}, bj = {}, res = { valor: 0, pendientes: 0, lotes: [] };
    act(D.producciones).forEach(function (o) { if (o.fecha <= fecha) (o.consumos || []).forEach(function (c) { if (c.recepcionId) uso[c.recepcionId] = (uso[c.recepcionId] || 0) + num(c.cantidad); }); });
    act(D.empaques).forEach(function (e) { if (e.fecha <= fecha) (e.lineas || []).forEach(function (l) { uso[l.recepcionId] = (uso[l.recepcionId] || 0) + num(l.cantidad) + num(l.danados); }); });
    act(D.bajas).forEach(function (b) { if (b.tipo === 'MP' && b.fecha <= fecha) bj[b.refId] = (bj[b.refId] || 0) + num(b.cantidad); });
    act(D.recepciones).forEach(function (r) {
      if (r.estado === 'Rechazado' || r.fecha > fecha) return;
      var q = n3(num(r.cantidad) - (uso[r.id] || 0) - (bj[r.id] || 0)); if (q <= 0) return;
      var u = C.costoUnit(D, r, P);
      if (u == null) res.pendientes++; else res.valor += q * u;
      res.lotes.push({ r: r, q: q, u: u });
    });
    return res;
  };
  C.productoAl = function (D, fecha) {
    var sal = {}, res = { valor: 0, lotes: [] };
    act(D.despachos).forEach(function (d) { if (d.fecha <= fecha) (d.items || []).forEach(function (i) { sal[i.opId] = (sal[i.opId] || 0) + num(i.cantidad); }); });
    act(D.bajas).forEach(function (b) { if (b.tipo === 'PT' && b.fecha <= fecha) sal[b.refId] = (sal[b.refId] || 0) + num(b.cantidad); });
    act(D.producciones).forEach(function (o) { if (o.fecha <= fecha) (o.consumos || []).forEach(function (c) { if (c.opOrigenId) sal[c.opOrigenId] = (sal[c.opOrigenId] || 0) + num(c.cantidad); }); });
    act(D.producciones).forEach(function (o) {
      if (o.fecha > fecha) return;
      var q = n3(num(o.cantidadProducida) - (sal[o.id] || 0)); if (q <= 0) return;
      var u = C.unitOP(D, o.id); res.valor += q * u; res.lotes.push({ o: o, q: q, u: u });
    });
    return res;
  };

  C.grupoInv = function (ins) { return TP.esEmpaque(ins) ? 'EP' : 'MP'; };
  C.inventario = function (D, fecha) {
    fecha = fecha || TP.hoy();
    var mat = C.materialesAl(D, fecha), pt = C.productoAl(D, fecha);
    var G = { MP: { lotes: [], valor: 0, pendientes: 0, porInsumo: {} }, EP: { lotes: [], valor: 0, pendientes: 0, porInsumo: {} } };
    mat.lotes.forEach(function (l) {
      var ins = porId(D.insumos, l.r.insumoId), g = G[C.grupoInv(ins)], v = l.u == null ? 0 : l.q * l.u;
      g.lotes.push({ r: l.r, ins: ins, q: l.q, u: l.u, valor: v });
      if (l.u == null) g.pendientes++; else g.valor += v;
      var k = l.r.insumoId, x = g.porInsumo[k] || (g.porInsumo[k] = { ins: ins, q: 0, valor: 0, lotes: 0, pendientes: 0 });
      x.q = n3(x.q + l.q); x.valor += v; x.lotes++; if (l.u == null) x.pendientes++;
    });
    var porProd = {};
    pt.lotes.forEach(function (l) { var k = l.o.recetaId, x = porProd[k] || (porProd[k] = { recetaId: k, q: 0, valor: 0, lotes: 0 }); x.q = n3(x.q + l.q); x.valor += l.q * l.u; x.lotes++; });
    return { fecha: fecha, mp: G.MP, ep: G.EP, pt: { lotes: pt.lotes.map(function (l) { return { o: l.o, q: l.q, u: l.u, valor: l.q * l.u }; }), valor: pt.valor, porProducto: porProd }, total: G.MP.valor + G.EP.valor + pt.valor };
  };

  C.kardex = function (D, insumoId, desde, hasta) {
    var P = calc(D).P, mov = [], lotes = {};
    act(D.recepciones).forEach(function (r) {
      if (r.insumoId !== insumoId || r.estado === 'Rechazado') return;
      lotes[r.id] = r;
      var pv = porId(D.proveedores, r.proveedorId);
      mov.push({
        fecha: r.fecha, ord: r.esSaldoInicial ? -1 : 0, creado: r.creado || '', esSaldoInicial: !!r.esSaldoInicial,
        tipo: r.esSaldoInicial ? 'Saldo inicial (apertura)' : 'Entrada', clase: 'ent', doc: r.codigo || '',
        det: r.esSaldoInicial ? ('Saldo inicial de inventario' + (r.obs && r.obs !== 'Saldo inicial del kárdex' ? ' · ' + r.obs : '')) : ('Compra' + (pv ? ' · ' + pv.nombre : '') + (r.factura ? ' · factura ' + r.factura : '')),
        lote: r.loteInterno || '', q: num(r.cantidad), u: C.costoUnit(D, r, P)
      });
    });
    act(D.producciones).forEach(function (o) {
      (o.consumos || []).forEach(function (c) { var r = lotes[c.recepcionId]; if (!r) return; var rc = porId(D.recetas, o.recetaId); mov.push({ fecha: o.fecha, ord: 1, creado: o.creado || '', tipo: 'Consumo en producción', clase: 'sal', doc: o.codigo || '', det: (rc ? rc.nombre : '') + (o.lote ? ' · lote ' + o.lote : ''), lote: r.loteInterno || '', q: num(c.cantidad), u: C.costoUnit(D, r, P) }); });
    });
    act(D.empaques).forEach(function (e) {
      (e.lineas || []).forEach(function (l) { var r = lotes[l.recepcionId]; if (!r) return; var o = porId(D.producciones, e.opId); mov.push({ fecha: e.fecha, ord: 1, creado: e.creado || '', tipo: 'Consumo en empaque', clase: 'sal', doc: e.codigo || '', det: (o && o.lote ? 'Lote ' + o.lote : '') + (num(l.danados) ? ' · incluye ' + TP.fmt(l.danados) + ' dañados' : ''), lote: r.loteInterno || '', q: num(l.cantidad) + num(l.danados), u: C.costoUnit(D, r, P) }); });
    });
    act(D.bajas).forEach(function (b) {
      if (b.tipo !== 'MP') return; var r = lotes[b.refId]; if (!r) return;
      mov.push({ fecha: b.fecha, ord: 2, creado: b.creado || '', tipo: b.motivo === C.MOTIVO_CONTEO ? 'Merma por conteo físico' : 'Baja · ' + b.motivo, clase: 'mer', doc: b.codigo || '', det: b.obs || '', lote: r.loteInterno || '', q: num(b.cantidad), u: C.costoUnit(D, r, P) });
    });
    return libroKardex(mov, desde, hasta);
  };
  C.kardexPT = function (D, recetaId, desde, hasta) {
    var mov = [], opsProp = {};
    act(D.producciones).forEach(function (o) {
      if (o.recetaId !== recetaId) return;
      opsProp[o.id] = o;
      mov.push({
        fecha: o.fecha, ord: o.esSaldoInicial ? -1 : 0, creado: o.creado || '', esSaldoInicial: !!o.esSaldoInicial,
        tipo: o.esSaldoInicial ? 'Saldo inicial (apertura)' : 'Producción', clase: 'ent', doc: o.codigo || '',
        det: o.esSaldoInicial ? ('Saldo inicial de producto terminado' + (o.obs && o.obs !== 'Saldo inicial del kárdex' ? ' · ' + o.obs : '')) : 'Orden de producción',
        lote: o.lote || '', q: num(o.cantidadProducida), u: C.unitOP(D, o.id)
      });
    });
    act(D.producciones).forEach(function (o) {
      (o.consumos || []).forEach(function (c) {
        if (!c.opOrigenId || !opsProp[c.opOrigenId]) return;
        var rc = porId(D.recetas, o.recetaId);
        mov.push({ fecha: o.fecha, ord: 1, creado: o.creado || '', tipo: 'Uso como semielaborado', clase: 'sal', doc: o.codigo || '', det: (rc ? rc.nombre : '') + (o.lote ? ' · lote ' + o.lote : ''), lote: opsProp[c.opOrigenId].lote || '', q: num(c.cantidad), u: C.unitOP(D, c.opOrigenId) });
      });
    });
    act(D.despachos).forEach(function (d) {
      (d.items || []).forEach(function (i) { var o = porId(D.producciones, i.opId); if (!o || o.recetaId !== recetaId) return; var cl = porId(D.clientes, d.clienteId); mov.push({ fecha: d.fecha, ord: 1, creado: d.creado || '', tipo: (d.tipoSalida || 'Venta') === 'Venta' ? 'Venta' : d.tipoSalida, clase: 'sal', doc: d.codigo || '', det: cl ? cl.nombre : '', lote: o.lote || '', q: num(i.cantidad), u: C.unitOP(D, o.id) }); });
    });
    act(D.bajas).forEach(function (b) {
      if (b.tipo !== 'PT') return; var o = porId(D.producciones, b.refId); if (!o || o.recetaId !== recetaId) return;
      mov.push({ fecha: b.fecha, ord: 2, creado: b.creado || '', tipo: b.motivo === C.MOTIVO_CONTEO ? 'Merma por conteo físico' : 'Baja · ' + b.motivo, clase: 'mer', doc: b.codigo || '', det: b.obs || '', lote: o.lote || '', q: num(b.cantidad), u: C.unitOP(D, o.id) });
    });
    return libroKardex(mov, desde, hasta);
  };
  function libroKardex(mov, desde, hasta) {
    mov.sort(function (a, b) { return String(a.fecha).localeCompare(String(b.fecha)) || a.ord - b.ord || String(a.creado).localeCompare(String(b.creado)); });
    var q = 0, v = 0, ini = null, out = [], pend = 0, T = { ent: 0, entV: 0, sal: 0, salV: 0, mer: 0, merV: 0 };
    mov.forEach(function (m) {
      var esAperturaDesde = !!(m.esSaldoInicial && desde && m.fecha === desde);
      if (ini === null && desde && m.fecha >= desde && !esAperturaDesde) ini = { q: n3(q), v: Math.abs(v) < 0.005 ? 0 : v };
      var val = m.u == null ? 0 : m.q * m.u;
      if (m.u == null) pend++;
      if (m.clase === 'ent') { q += m.q; v += val; } else { q -= m.q; v -= val; }
      m.valor = val; m.saldoQ = n3(q); m.saldoV = Math.abs(v) < 0.005 ? 0 : v;
      if (esAperturaDesde) {
        if (ini === null) ini = { q: n3(q), v: Math.abs(v) < 0.005 ? 0 : v, doc: m.doc || '', lote: m.lote || '', u: m.u };
        else { ini.q = n3(q); ini.v = Math.abs(v) < 0.005 ? 0 : v; }
      } else if ((!desde || m.fecha >= desde) && (!hasta || m.fecha <= hasta)) {
        out.push(m);
        if (m.clase === 'ent') { T.ent += m.q; T.entV += val; } else if (m.clase === 'sal') { T.sal += m.q; T.salV += val; } else { T.mer += m.q; T.merV += val; }
      }
    });
    if (ini === null) ini = desde ? { q: n3(q), v: Math.abs(v) < 0.005 ? 0 : v } : { q: 0, v: 0 };
    var fin = out.length ? { q: out[out.length - 1].saldoQ, v: out[out.length - 1].saldoV } : ini;
    if (hasta && !out.length) fin = ini;
    return { inicial: ini, movimientos: out, final: fin, totales: T, sinCosto: pend };
  }

  C.mermas = function (D, desde, hasta) {
    var P = calc(D).P, lista = [], porMotivo = {}, total = 0;
    act(D.bajas).forEach(function (b) {
      if (b.fecha < desde || b.fecha > hasta) return;
      var u, item = '', lote = '', unidad = '';
      if (b.tipo === 'MP') { var r = porId(D.recepciones, b.refId), m = r ? porId(D.insumos, r.insumoId) : null; u = C.costoUnit(D, r, P); item = m ? m.nombre : ''; lote = r ? r.loteInterno : ''; unidad = m ? m.unidad : ''; }
      else { var o = porId(D.producciones, b.refId), rc = o ? porId(D.recetas, o.recetaId) : null; u = o ? C.unitOP(D, o.id) : 0; item = rc ? rc.nombre : ''; lote = o ? o.lote : ''; unidad = TP.unidadReceta ? TP.unidadReceta(rc) : 'und'; }
      var v = num(b.cantidad) * (u || 0); total += v;
      var x = porMotivo[b.motivo] || (porMotivo[b.motivo] = { motivo: b.motivo, n: 0, valor: 0 }); x.n++; x.valor += v;
      lista.push({ b: b, item: item, lote: lote, unidad: unidad, u: u, valor: v, conteo: b.motivo === C.MOTIVO_CONTEO });
    });
    return { lista: lista, porMotivo: Object.keys(porMotivo).map(function (k) { return porMotivo[k]; }).sort(function (a, b) { return b.valor - a.valor; }), total: total };
  };

  C.ultimoCosto = function (D, insumoId, P) {
    P = P || calc(D).P;
    var rs = act(D.recepciones).filter(function (r) { return r.insumoId === insumoId && r.estado !== 'Rechazado' && C.costoUnit(D, r, P) != null; })
      .sort(function (a, b) { return String(b.fecha).localeCompare(String(a.fecha)) || String(b.creado || '').localeCompare(String(a.creado || '')); });
    return rs.length ? C.costoUnit(D, rs[0], P) : null;
  };
  C.costoReceta = function (D, rc, prof) {
    prof = prof || 0;
    var P = calc(D).P, tanda = 0, emp = 0, falta = [];
    (rc.ingredientes || []).forEach(function (i) {
      if (i.recetaId && prof < 4) {
        var sub = porId(D.recetas, i.recetaId);
        if (sub) { var cs = C.costoReceta(D, sub, prof + 1); tanda += num(i.cantidad) * cs.unidad; cs.falta.forEach(function (f) { falta.push(f); }); }
        return;
      }
      var u = C.ultimoCosto(D, i.insumoId, P); if (u == null) falta.push(i.insumoId); else tanda += num(i.cantidad) * u;
    });
    (rc.empaques || []).forEach(function (e) { var u = C.ultimoCosto(D, e.insumoId, P); if (u == null) falta.push(e.insumoId); else emp += u / (num(e.upe) || 1); });
    var rend = num(rc.rendimiento), mpU = rend > 0 ? tanda / rend : 0;
    return { tanda: tanda, mpUnidad: mpU, empUnidad: emp, unidad: mpU + emp, porKg: num(rc.pesoUnidad) > 0 ? (mpU + emp) / (num(rc.pesoUnidad) / 1000) : null, falta: TP.copia(falta).filter(function (x, i, a) { return a.indexOf(x) === i; }) };
  };

  C.compras = function (D, desde, hasta) {
    var P = calc(D).P;
    return act(D.recepciones).filter(function (r) { return !r.esSaldoInicial && r.fecha >= desde && r.fecha <= hasta && r.estado !== 'Rechazado'; }).map(function (r) {
      var sub = num(r.cantidad) * num(r.costoUnitario), iva = sub * num(r.ivaPct) / 100, u = C.costoUnit(D, r, P);
      return { r: r, subtotal: sub, iva: iva, total: sub + iva, inventario: u == null ? 0 : num(r.cantidad) * u, pendiente: C.pendienteCosto(r) };
    });
  };
  C.salidas = function (D, desde, hasta) {
    var out = [];
    act(D.despachos).forEach(function (d) {
      if (d.fecha < desde || d.fecha > hasta) return;
      var tipo = d.tipoSalida || 'Venta';
      (d.items || []).forEach(function (i, k) {
        var o = porId(D.producciones, i.opId), q = num(i.cantidad), cu = C.unitOP(D, i.opId), venta = tipo === 'Venta';
        var sub = venta ? q * num(i.precio) : 0, iva = sub * num(i.iva) / 100;
        out.push({ d: d, i: i, k: k, o: o, recetaId: o ? o.recetaId : '', tipo: tipo, venta: venta, cantidad: q, precio: num(i.precio), subtotal: sub, iva: iva, total: sub + iva, costoU: cu, costo: q * cu, utilidad: venta ? sub - q * cu : -q * cu, pendiente: venta && !(num(i.precio) > 0) });
      });
    });
    return out;
  };
  C.bajasValor = function (D, desde, hasta) {
    var P = calc(D).P, mat = 0, pt = 0;
    act(D.bajas).forEach(function (b) {
      if (b.fecha < desde || b.fecha > hasta) return;
      if (b.tipo === 'MP') { var u = C.costoUnit(D, porId(D.recepciones, b.refId), P); mat += num(b.cantidad) * (u || 0); }
      else pt += num(b.cantidad) * C.unitOP(D, b.refId);
    });
    return { mat: mat, pt: pt };
  };
  C.consumosValor = function (D, desde, hasta) {
    var P = calc(D).P, v = 0;
    act(D.producciones).forEach(function (o) { if (!o.esSaldoInicial && o.fecha >= desde && o.fecha <= hasta) (o.consumos || []).forEach(function (c) { if (c.recepcionId) v += num(c.cantidad) * (C.costoUnit(D, porId(D.recepciones, c.recepcionId), P) || 0); }); });
    act(D.empaques).forEach(function (e) { if (e.fecha >= desde && e.fecha <= hasta) (e.lineas || []).forEach(function (l) { v += (num(l.cantidad) + num(l.danados)) * (C.costoUnit(D, porId(D.recepciones, l.recepcionId), P) || 0); }); });
    return v;
  };

  C.estado = function (D, mes) {
    var ini = mes + '-01', fin = finMes(mes), antes = TP.sumarDias(ini, -1), M = C.mes(D, mes), P = calc(D).P;
    var miIni = C.materialesAl(D, antes), miFin = C.materialesAl(D, fin);
    var siMP = 0;
    act(D.recepciones).forEach(function (r) {
      if (!r.esSaldoInicial || r.estado === 'Rechazado' || r.fecha !== ini) return;
      var u = C.costoUnit(D, r, P); if (u != null) siMP += num(r.cantidad) * u;
    });
    var compras = C.compras(D, ini, fin), compraV = 0, compraPend = 0;
    compras.forEach(function (c) { compraV += c.inventario; if (c.pendiente) compraPend++; });
    var bj = C.bajasValor(D, ini, fin), consumos = C.consumosValor(D, ini, fin), mer = C.mermas(D, ini, fin);
    var ptIni = C.productoAl(D, antes), ptFin = C.productoAl(D, fin);
    var siPT = 0;
    act(D.producciones).forEach(function (o) {
      if (!o.esSaldoInicial || o.fecha !== ini) return;
      siPT += num(o.cantidadProducida) * C.unitOP(D, o.id);
    });
    var sal = C.salidas(D, ini, fin), ventas = 0, ivaV = 0, costoV = 0, noVenta = 0, precioPend = 0, unidadesV = 0;
    sal.forEach(function (s) { if (s.venta) { ventas += s.subtotal; ivaV += s.iva; costoV += s.costo; unidadesV += s.cantidad; if (s.pendiente) precioPend++; } else noVenta += s.costo; });
    var R = M.pools, noAbs = M.asig.noMO + M.asig.noCIF;
    var bruta = ventas - costoV, adm = num(R.adm), ven = num(R.ven) + noVenta, perd = bj.mat + bj.pt;
    var kIniMP = miIni.valor + siMP, kIniPT = ptIni.valor + siPT, kIni = kIniMP + kIniPT;
    var kFinMP = miFin.valor, kFinPT = ptFin.valor, kFin = kFinMP + kFinPT;
    var ciAnt = C.cierre(D, mesAnterior(mes));
    var arrAnt = ciAnt ? {
      mes: ciAnt.periodo,
      kardexFinal: ciAnt.kardexFinal != null ? num(ciAnt.kardexFinal) : 0,
      utilidadRetirada: num(ciAnt.utilidadRetirada),
      saldoUtilidadProximoMes: ciAnt.saldoUtilidadProximoMes != null ? num(ciAnt.saldoUtilidadProximoMes) : 0,
      saldoTotalProximoMes: ciAnt.saldoTotalProximoMes != null ? num(ciAnt.saldoTotalProximoMes) : 0
    } : null;
    var utilAnt = arrAnt ? arrAnt.saldoUtilidadProximoMes : 0;
    var utilRet = C.retiroMes(D, mes);
    var utilRest = utilAnt + bruta - utilRet;
    return {
      mes: mes, desde: ini, hasta: fin, cerrado: M.cerrado, M: M,
      materiales: { inicial: kIniMP, compras: compraV, consumos: consumos, bajas: bj.mat, final: miFin.valor, pendientes: miFin.pendientes, comprasPend: compraPend },
      produccion: { mp: M.mp, ep: M.ep, mo: M.mo, cif: M.cif, total: M.total, unidades: M.unidades, ordenes: M.ops.length },
      pt: { inicial: kIniPT, produccion: M.total, costoVentas: costoV, noVenta: noVenta, bajas: bj.pt, final: ptFin.valor },
      ventas: { neto: ventas, iva: ivaV, unidades: unidadesV, pendientes: precioPend },
      resultados: { ventas: ventas, costoVentas: costoV, bruta: bruta, margenBruto: ventas > 0 ? bruta / ventas * 100 : null, noAbsorbido: noAbs, noMO: M.asig.noMO, noCIF: M.asig.noCIF, adm: adm, ven: ven, noVenta: noVenta, perdidas: perd, mermasPorMotivo: mer.porMotivo, operacional: bruta - noAbs - adm - ven - perd },
      liquidacion: {
        kardexInicialMP: kIniMP, kardexInicialPT: kIniPT, kardexInicial: kIni,
        kardexFinalMP: kFinMP, kardexFinalPT: kFinPT, kardexFinal: kFin,
        saldoUtilidadAnterior: utilAnt, utilidadBruta: bruta,
        utilidadRetirada: utilRet, saldoUtilidadProximoMes: utilRest,
        saldoTotalProximoMes: kFin + utilRest, arrastreAnterior: arrAnt
      }
    };
  };

  C.porProducto = function (D, desde, hasta) {
    var o = {};
    act(D.producciones).forEach(function (op) {
      if (op.esSaldoInicial || op.fecha < desde || op.fecha > hasta) return;
      var x = C.op(D, op.id), k = op.recetaId, p = o[k] || (o[k] = { recetaId: k, ordenes: 0, unidades: 0, mp: 0, ep: 0, mo: 0, cif: 0, total: 0, vendidas: 0, ventas: 0, costoV: 0 });
      p.ordenes++; p.unidades += x.unidades; p.mp += x.mp; p.ep += x.ep; p.mo += x.mo; p.cif += x.cif; p.total += x.total;
    });
    C.salidas(D, desde, hasta).forEach(function (s) {
      if (!s.venta) return;
      var p = o[s.recetaId] || (o[s.recetaId] = { recetaId: s.recetaId, ordenes: 0, unidades: 0, mp: 0, ep: 0, mo: 0, cif: 0, total: 0, vendidas: 0, ventas: 0, costoV: 0 });
      p.vendidas += s.cantidad; p.ventas += s.subtotal; p.costoV += s.costo;
    });
    return Object.keys(o).map(function (k) { var p = o[k]; p.unit = p.unidades ? p.total / p.unidades : 0; p.precioProm = p.vendidas ? p.ventas / p.vendidas : 0; p.margen = p.ventas ? (p.ventas - p.costoV) / p.ventas * 100 : null; return p; });
  };

  function encadenarPrep(coll, fn) { var prev = TP.EXT.prep[coll]; TP.EXT.prep[coll] = function (D, r, p) { if (prev) prev(D, r, p); fn(D, r, p); }; }
  encadenarPrep('producciones', function (D, r) {
    if (esHora(r.horaInicio) && esHora(r.horaFin)) {
      var a = r.horaInicio.split(':'), b = r.horaFin.split(':'), mi = (+b[0] * 60 + +b[1]) - (+a[0] * 60 + +a[1]);
      if (mi <= 0) mi += 1440;
      r.horas = Math.round(mi / 60 * 100) / 100;
    } else { r.horaInicio = esHora(r.horaInicio) ? r.horaInicio : ''; r.horaFin = esHora(r.horaFin) ? r.horaFin : ''; }
    r.operarios = Math.max(0, Math.round(num(r.operarios)));
    if (r.horas > 0 && !r.operarios) r.operarios = 1;
  });
  encadenarPrep('despachos', function (D, r) {
    if (C.TIPOS_SALIDA.indexOf(r.tipoSalida) < 0) r.tipoSalida = 'Venta';
    if (r.tipoSalida !== 'Venta') { r.facturaVenta = ''; (r.items || []).forEach(function (i) { i.precio = 0; i.iva = 0; }); }
  });
  encadenarPrep('empleados', function (D, r) {
    if (!C.area(r.area)) r.area = 'MOD';
    if (!(r.horasMes > 0)) r.horasMes = C.params(D).horasMes;
  });
  encadenarPrep('gastos', function (D, r) {
    var rb = C.rubro(r.rubro); r.clase = rb ? rb.c : ''; r.unidadConsumo = rb && rb.u ? rb.u : '';
    if (!esMes(r.periodo) && esFecha(r.desde)) r.periodo = mesDe(r.desde);
    if (esMes(r.periodo)) {
      if (!esFecha(r.desde)) r.desde = r.periodo + '-01';
      if (!esFecha(r.hasta)) r.hasta = finMes(r.periodo);
    }
  });
  encadenarPrep('cierres', function (D, r) {
    if (esMes(r.periodo)) {
      var ret = r.utilidadRetirada != null && r.utilidadRetirada !== '' ? Math.max(0, num(r.utilidadRetirada)) : C.retiroMes(D, r.periodo);
      Object.assign(r, C.foto(D, r.periodo, ret));
    }
  });

  function msgMes(m) { var n = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']; return esMes(m) ? n[+m.slice(5, 7) - 1] + ' de ' + m.slice(0, 4) : m; }
  C.nombreMes = msgMes;
  function cerradoMsg(m, que) { return 'El mes de ' + msgMes(m) + ' ya tiene cierre de costos: ' + que + '. Si necesita hacerlo, el administrador debe reabrir ese cierre primero.'; }

  var vRec = TP.VAL.recepciones;
  TP.VAL.recepciones = function (D, r, prev) {
    var e = vRec(D, r, prev); if (e) return e;
    if (r.costoUnitario < 0) return 'El valor unitario de compra no puede ser negativo.';
    if (r.ivaPct < 0 || r.ivaPct > 100) return 'El IVA debe estar entre 0 y 100 %.';
    if (prev && (num(r.costoUnitario) !== num(prev.costoUnitario) || num(r.ivaPct) !== num(prev.ivaPct) || !!r.sinCosto !== !!prev.sinCosto)) {
      var b = C.bloqueoLote(D, prev.id); if (b) return cerradoMsg(b, 'el lote ' + prev.loteInterno + ' se usó en ese mes y su costo no se puede cambiar');
    }
    return '';
  };
  var vRct = TP.VAL.recetas;
  TP.VAL.recetas = function (D, r, prev) {
    var e = vRct(D, r, prev); if (e) return e;
    if (r.precioVenta < 0) return 'El precio de venta no puede ser negativo.';
    if (r.ivaVenta < 0 || r.ivaVenta > 100) return 'El IVA de venta debe estar entre 0 y 100 %.';
    if (r.pesoUnidad < 0 || r.pesoUnidad > 100000) return 'Revise el peso por unidad (en gramos o mililitros).';
    return '';
  };
  var vOP = TP.VAL.producciones;
  TP.VAL.producciones = function (D, r, prev) {
    var e = vOP(D, r, prev); if (e) return e;
    if (C.mesCerrado(D, mesDe(r.fecha))) return cerradoMsg(mesDe(r.fecha), 'no se pueden registrar órdenes con esa fecha');
    if (r.horas < 0 || r.horas > 24) return 'Las horas de proceso deben estar entre 0 y 24.';
    if (r.operarios > 200) return 'Revise el número de operarios.';
    return '';
  };
  var vDes = TP.VAL.despachos;
  TP.VAL.despachos = function (D, r, prev) {
    var e = vDes(D, r, prev); if (e) return e;
    for (var i = 0; i < r.items.length; i++) {
      if (r.items[i].precio < 0) return 'El precio de venta no puede ser negativo.';
      if (r.items[i].iva < 0 || r.items[i].iva > 100) return 'El IVA de venta debe estar entre 0 y 100 %.';
    }
    return '';
  };
  TP.VAL.empleados = function (D, r) {
    if (!r.nombre) return 'Escriba el nombre de la persona.';
    if (!TP.unico(D.empleados, 'nombre', r.nombre, r.id)) return 'Ya existe una persona registrada con ese nombre.';
    if (!C.area(r.area)) return 'Seleccione el área de trabajo.';
    if (!(r.salario > 0)) return 'Escriba el salario o pago mensual.';
    if (r.auxTransporte < 0) return 'El auxilio de transporte no puede ser negativo.';
    if (r.factor < 0 || r.factor > 100) return 'El factor prestacional debe estar entre 0 y 100 %.';
    if (!(r.horasMes > 0) || r.horasMes > 400) return 'Las horas contratadas al mes deben estar entre 1 y 400.';
    if (!esFecha(r.fechaIngreso)) return 'Indique la fecha de ingreso (desde ahí se cuenta su costo).';
    if (r.fechaRetiro && !esFecha(r.fechaRetiro)) return 'La fecha de retiro no es válida.';
    if (r.fechaRetiro && r.fechaRetiro < r.fechaIngreso) return 'La fecha de retiro no puede ser anterior al ingreso.';
    return '';
  };
  TP.VAL.gastos = function (D, r, prev) {
    if (!esMes(r.periodo)) return 'Indique el mes al que corresponde el gasto.';
    if (!esFecha(r.desde) || !esFecha(r.hasta)) return 'Indique el periodo del gasto: el mes completo, una semana o un rango de días.';
    if (mesDe(r.desde) !== r.periodo || mesDe(r.hasta) !== r.periodo) return 'El periodo del gasto debe quedar dentro de ' + msgMes(r.periodo) + '. Si el recibo cubre dos meses, regístrelo en dos partes.';
    if (r.hasta < r.desde) return 'En el periodo del gasto, el día final no puede ser anterior al inicial.';
    if (!C.rubro(r.rubro)) return 'Seleccione el concepto del gasto.';
    if (!(r.valor > 0)) return 'Escriba el valor del gasto.';
    if (r.fecha && !esFecha(r.fecha)) return 'La fecha de la factura no es válida.';
    if (r.consumo < 0) return 'El consumo no puede ser negativo.';
    if (C.mesCerrado(D, r.periodo)) return cerradoMsg(r.periodo, 'no se pueden registrar ni corregir gastos de ese mes');
    if (prev && prev.periodo !== r.periodo && C.mesCerrado(D, prev.periodo)) return cerradoMsg(prev.periodo, 'este gasto no se puede mover a otro mes');
    return '';
  };
  TP.VAL.cierres = function (D, r) {
    if (!esMes(r.periodo)) return 'Seleccione el mes que va a cerrar.';
    if (r.periodo > mesDe(TP.hoy())) return 'No se puede cerrar un mes que aún no ha empezado.';
    if (act(D.cierres).some(function (c) { return c.id !== r.id && c.periodo === r.periodo; })) return 'El mes de ' + msgMes(r.periodo) + ' ya está cerrado.';
    var m = calc(D), P = m.P, ops = act(D.producciones).filter(function (o) { return !o.esSaldoInicial && mesDe(o.fecha) === r.periodo; });
    var pend = ops.filter(function (o) { return m.op[o.id] && m.op[o.id].pend.length; });
    if (pend.length) return 'Antes de cerrar registre el costo de los insumos usados en ' + pend.slice(0, 3).map(function (o) { return o.codigo || o.lote; }).join(', ') + (pend.length > 3 ? ' y ' + (pend.length - 3) + ' órdenes más' : '') + ' (Costos → Compras).';
    if (P.metodo === 'kg') {
      var sinK = ops.filter(function (o) { return !(C.kgOP(D, o) > 0); });
      if (sinK.length) return 'Con el método por kilos, cada orden necesita sus kilos: registre el peso por unidad en la receta de ' + sinK.slice(0, 3).map(function (o) { var rc = porId(D.recetas, o.recetaId); return rc ? rc.nombre : (o.codigo || o.lote); }).filter(function (x, i, a) { return a.indexOf(x) === i; }).join(', ') + '.';
    }
    if (P.metodo === 'horas') {
      var sinH = ops.filter(function (o) { return !(num(o.horas) > 0); });
      if (sinH.length) return 'Con el método por horas, cada orden necesita sus horas de proceso. Faltan en ' + sinH.slice(0, 3).map(function (o) { return o.codigo || o.lote; }).join(', ') + (sinH.length > 3 ? ' y ' + (sinH.length - 3) + ' más' : '') + '. Cambie el método o corrija las órdenes.';
    }
    return '';
  };
  TP.VAL.ajustes = function () { return 'Use la pantalla de parámetros.'; };
  var vBaj = TP.VAL.bajas;
  TP.VAL.bajas = function (D, r, prev) {
    var e = vBaj(D, r, prev); if (e) return e;
    if (C.mesCerrado(D, mesDe(r.fecha))) return cerradoMsg(mesDe(r.fecha), 'no se pueden registrar bajas ni mermas con esa fecha');
    return '';
  };
  TP.EXT.alCrear = TP.EXT.alCrear || {};
  TP.EXT.alCrear.recepciones = function (D, r, nivelCostos) {
    if (nivelCostos !== 'e' || r.estado === 'Rechazado' || r.sinCosto || num(r.costoUnitario) > 0) return '';
    var m = porId(D.insumos, r.insumoId);
    return 'Escriba cuánto costó el lote: el valor total de la factura o el valor por ' + (m ? m.unidad : 'unidad') + '. Si no tuvo costo (muestra o donación), marque «Sin costo».';
  };

  function encadenarDep(coll, fn) { var prev = TP.EXT.deps[coll]; TP.EXT.deps[coll] = function (D, r) { return (prev && prev(D, r)) || fn(D, r) || ''; }; }
  encadenarDep('producciones', function (D, r) { var m = mesDe(r.fecha); return C.mesCerrado(D, m) ? cerradoMsg(m, 'la orden ' + (r.codigo || '') + ' no se puede anular') : ''; });
  encadenarDep('empaques', function (D, r) { var o = porId(D.producciones, r.opId), m = o ? mesDe(o.fecha) : ''; return m && C.mesCerrado(D, m) ? cerradoMsg(m, 'el empaque de esa orden no se puede anular') : ''; });
  encadenarDep('gastos', function (D, r) { return C.mesCerrado(D, r.periodo) ? cerradoMsg(r.periodo, 'el gasto no se puede anular') : ''; });
  encadenarDep('bajas', function (D, r) { var m = mesDe(r.fecha); return C.mesCerrado(D, m) ? cerradoMsg(m, 'la baja no se puede anular') : ''; });

  TP.EXT.ops.costear = function (x) {
    if (x.coll !== 'recepciones') return x.fail('Operación no válida.', 'FORMATO');
    var prev = porId(x.D.recepciones, txt(x.req.id, 60));
    if (!prev) return x.fail('El ingreso no existe.');
    if (prev.anulado) return x.fail('El ingreso está anulado.');
    if (prev.estado === 'Rechazado') return x.fail('El lote fue rechazado: no entra al inventario y no lleva costo.');
    var e = TP.limpiarCon({ costoUnitario: 'n', ivaPct: 'n', sinCosto: 'b', factura: 't60' }, x.req.entrada || {});
    if (!e.sinCosto && !(e.costoUnitario > 0)) return x.fail('Escriba el valor unitario de compra (antes de IVA) o marque «Sin costo».');
    if (e.costoUnitario < 0) return x.fail('El valor unitario no puede ser negativo.');
    if (e.ivaPct < 0 || e.ivaPct > 100) return x.fail('El IVA debe estar entre 0 y 100 %.');
    var b = C.bloqueoLote(x.D, prev.id); if (b) return x.fail(cerradoMsg(b, 'el lote ' + prev.loteInterno + ' se usó en ese mes y su costo no se puede cambiar'));
    var n = TP.copia(prev);
    n.costoUnitario = e.sinCosto ? 0 : e.costoUnitario; n.ivaPct = e.sinCosto ? 0 : e.ivaPct; n.sinCosto = e.sinCosto;
    if (e.factura) n.factura = e.factura;
    n.costeadoPor = x.u.usuario; n.costeado = x.iso(); n.upd = x.marca();
    x.guardarCambio(x.p, x.D, 'recepciones', n);
    x.registrarActividad(x.u, x.p, { coll: 'recepciones' });
    return x.ok({ rec: n, extra: [] });
  };
  TP.EXT.ops.precio = function (x) {
    if (x.coll !== 'despachos') return x.fail('Operación no válida.', 'FORMATO');
    var prev = porId(x.D.despachos, txt(x.req.id, 60));
    if (!prev) return x.fail('El despacho no existe.');
    if (prev.anulado) return x.fail('El despacho está anulado.');
    if ((prev.tipoSalida || 'Venta') !== 'Venta') return x.fail('Este despacho es una salida sin venta (' + prev.tipoSalida + '): no lleva precio.');
    var e = TP.limpiarCon({ facturaVenta: 't60', items: [{ precio: 'n', iva: 'n' }] }, x.req.entrada || {});
    if (e.items.length !== (prev.items || []).length) return x.fail('La lista de productos no coincide con el despacho. Recargue y vuelva a intentar.');
    for (var i = 0; i < e.items.length; i++) {
      var o = porId(x.D.producciones, prev.items[i].opId), nm = o ? (porId(x.D.recetas, o.recetaId) || {}).nombre : '';
      if (!(e.items[i].precio > 0)) return x.fail('Escriba el precio unitario de ' + (nm || 'cada producto') + '.');
      if (e.items[i].iva < 0 || e.items[i].iva > 100) return x.fail('El IVA debe estar entre 0 y 100 %.');
    }
    var n = TP.copia(prev);
    n.items = prev.items.map(function (it, k) { return Object.assign({}, it, { precio: e.items[k].precio, iva: e.items[k].iva }); });
    if (e.facturaVenta) n.facturaVenta = e.facturaVenta;
    n.valoradoPor = x.u.usuario; n.valorado = x.iso(); n.upd = x.marca();
    x.guardarCambio(x.p, x.D, 'despachos', n);
    x.registrarActividad(x.u, x.p, { coll: 'despachos' });
    return x.ok({ rec: n, extra: [] });
  };
  TP.EXT.ops.horasOP = function (x) {
    if (x.coll !== 'producciones') return x.fail('Operación no válida.', 'FORMATO');
    if (!TP.puede(x.u, 'editar')) return x.fail('Solo un jefe o el administrador corrigen las horas de una orden.', 'PERMISO');
    var prev = porId(x.D.producciones, txt(x.req.id, 60));
    if (!prev) return x.fail('La orden no existe.');
    if (prev.anulado) return x.fail('La orden está anulada.');
    if (C.mesCerrado(x.D, mesDe(prev.fecha))) return x.fail(cerradoMsg(mesDe(prev.fecha), 'las horas de la orden no se pueden cambiar'));
    var e = TP.limpiarCon({ horaInicio: 't5', horaFin: 't5', operarios: 'n', motivo: 't300' }, x.req.entrada || {});
    if (!esHora(e.horaInicio) || !esHora(e.horaFin)) return x.fail('Indique la hora de inicio y la hora de fin (HH:MM).');
    if (!(e.operarios >= 1) || e.operarios > 200) return x.fail('Indique cuántos operarios trabajaron.');
    var n = TP.copia(prev); n.horaInicio = e.horaInicio; n.horaFin = e.horaFin; n.operarios = e.operarios;
    TP.EXT.prep.producciones(x.D, n);
    if (!(n.horas > 0) || n.horas > 24) return x.fail('Revise las horas: la duración debe estar entre unos minutos y 24 horas.');
    n.mod = x.iso(); n.modPor = x.u.usuario; n.motivoMod = e.motivo || 'Registro de horas de proceso'; n.upd = x.marca();
    x.guardarCambio(x.p, x.D, 'producciones', n);
    x.registrarActividad(x.u, x.p, {});
    return x.ok({ rec: n, extra: [] });
  };
  TP.EXT.ops.conteo = function (x) {
    if (x.coll !== 'bajas') return x.fail('Operación no válida.', 'FORMATO');
    var base = txt(x.req.id, 40);
    if (!/^[A-Za-z0-9_-]{6,40}$/.test(base)) return x.fail('Identificador de registro no válido.', 'FORMATO');
    var e = TP.limpiarCon({ fecha: 't10', obs: 't500', responsable: 't80', items: [{ tipo: 't2', refId: 't60', contado: 'n' }] }, x.req.entrada || {});
    if (!esFecha(e.fecha)) return x.fail('Indique la fecha del conteo.');
    if (C.mesCerrado(x.D, mesDe(e.fecha))) return x.fail(cerradoMsg(mesDe(e.fecha), 'no se pueden registrar mermas con esa fecha'));
    if (!e.items.length) return x.fail('Escriba lo que contó en al menos un lote.');
    var nuevos = [], ya = [];
    for (var k = 0; k < e.items.length; k++) {
      var it = e.items[k], disp, nombre, id = base + '-' + k;
      var existe = porId(x.D.bajas, id); if (existe) { ya.push(existe); continue; }
      if (it.tipo === 'MP') { var rc = porId(x.D.recepciones, it.refId); if (!rc || rc.anulado || rc.estado === 'Rechazado') return x.fail('Uno de los lotes ya no existe o fue rechazado. Recargue y vuelva a intentar.'); disp = TP.dispLote(x.D, rc); nombre = 'el lote ' + (rc.loteInterno || ''); }
      else if (it.tipo === 'PT') { var o = porId(x.D.producciones, it.refId); if (!o || o.anulado) return x.fail('Uno de los lotes de producto ya no existe. Recargue y vuelva a intentar.'); disp = TP.dispOP(x.D, o); nombre = 'el lote ' + (o.lote || ''); }
      else return x.fail('Tipo de lote no válido.', 'FORMATO');
      if (it.contado < 0) return x.fail('Lo contado no puede ser negativo.');
      if (it.contado > disp + 1e-9) return x.fail('En ' + nombre + ' contó ' + TP.fmt(it.contado) + ' y el sistema dice ' + TP.fmt(disp) + '. Si encontró más de lo registrado, registre un ingreso: el conteo solo descuenta faltantes.');
      var dif = n3(disp - it.contado); if (dif <= 0) continue;
      nuevos.push({ id: id, fecha: e.fecha, tipo: it.tipo, refId: it.refId, cantidad: dif, motivo: C.MOTIVO_CONTEO, responsable: e.responsable || x.u.nombre, obs: (e.obs ? e.obs + ' · ' : '') + 'Conteo físico: había ' + TP.fmt(it.contado) + ' y el sistema decía ' + TP.fmt(disp) + '.', contado: it.contado, sistema: disp });
    }
    if (!nuevos.length && !ya.length) return x.fail('No hay faltantes: lo contado coincide con lo que dice el sistema.');
    nuevos.forEach(function (r) {
      TP.asignar(x.D, 'bajas', r);
      r.creado = x.iso(); r.creadoPor = x.u.usuario; r.anulado = false; r.upd = x.marca();
      x.guardarCambio(x.p, x.D, 'bajas', r);
    });
    var todos = ya.concat(nuevos);
    if (nuevos.length) x.registrarActividad(x.u, x.p, { coll: 'bajas' });
    return x.ok({ rec: todos[0], extra: todos.slice(1).map(function (r) { return { coll: 'bajas', rec: r }; }) });
  };

  TP.EXT.ops.ajustar = function (x) {
    if (x.coll !== 'ajustes') return x.fail('Operación no válida.', 'FORMATO');
    if (!TP.puede(x.u, 'editar')) return x.fail('Solo el administrador o un jefe pueden cambiar los parámetros de costos.', 'PERMISO');
    var e = TP.limpiarCon(TP.ESQ.ajustes, x.req.entrada || {});
    if (!C.METODOS.some(function (m) { return m.k === e.metodo; })) return x.fail('Seleccione el método de asignación.');
    if (e.metodo === 'materiales') e.capacidad = 0;
    if (e.capacidad < 0) return x.fail('La capacidad normal no puede ser negativa. Déjela en 0 si no la va a usar.');
    if (e.metodo === 'horas' && e.capacidad > 744) return x.fail('La capacidad normal no puede pasar de 744 horas de planta al mes.');
    if (e.factor < 0 || e.factor > 100) return x.fail('El factor prestacional debe estar entre 0 y 100 %.');
    if (!(e.horasMes > 0 && e.horasMes <= 400)) return x.fail('Las horas contratadas al mes deben estar entre 1 y 400.');
    var prev = act(x.D.ajustes)[0], antes = C.params(x.D);
    if (!!e.ivaAlCosto !== !!antes.ivaAlCosto && act(x.D.cierres).length) return x.fail('Hay meses cerrados: el tratamiento del IVA no se puede cambiar porque modificaría el costo de lo ya cerrado.');
    if (!e.retirosMes && prev && prev.retirosMes) e.retirosMes = prev.retirosMes;
    var n = prev ? Object.assign(TP.copia(prev), e) : Object.assign({ id: 'parametros-costos', codigo: 'PAR-01', creado: x.iso(), creadoPor: x.u.usuario, anulado: false }, e);
    n.mod = x.iso(); n.modPor = x.u.usuario; n.upd = x.marca();
    x.guardarCambio(x.p, x.D, 'ajustes', n);
    x.registrarActividad(x.u, x.p, { coll: 'ajustes' });
    return x.ok({ rec: n, extra: [] });
  };

  TP.EXT.ops.saldoInicial = function (x) {
    var e = TP.limpiarCon({ tipo: 't2', itemId: 't60', mes: 't7', cantidadReg: 'n', unidadReg: 't20', costoUnitario: 'n', obs: 't300' }, x.req.entrada || {});
    if (e.tipo !== 'MP' && e.tipo !== 'PT') return x.fail('Tipo no válido.', 'FORMATO');
    if (!esMes(e.mes)) return x.fail('Indique el mes de apertura (AAAA-MM).');
    if (C.mesCerrado(x.D, e.mes)) return x.fail(cerradoMsg(e.mes, 'no se puede registrar saldo inicial en un mes cerrado'));
    var id = txt(x.req.id, 60);
    if (!/^[A-Za-z0-9_-]{6,60}$/.test(id)) return x.fail('Identificador de registro no válido.', 'FORMATO');
    if (!(e.cantidadReg > 0)) return x.fail('Escriba una cantidad inicial mayor que cero.');
    if (e.costoUnitario < 0) return x.fail('El costo unitario no puede ser negativo.');
    var fecha = e.mes + '-01', cu = Math.round(e.costoUnitario * 10000) / 10000;
    if (e.tipo === 'MP') {
      if (x.coll !== 'recepciones') return x.fail('Operación no válida.', 'FORMATO');
      var exMP = porId(x.D.recepciones, id); if (exMP) return x.ok({ rec: exMP, extra: [] });
      var ins = porId(x.D.insumos, e.itemId);
      if (!ins || ins.anulado) return x.fail('Seleccione un insumo o empaque válido.');
      var uReg = e.unidadReg || ins.unidad, qInv = TP.convertirU(e.cantidadReg, uReg, ins.unidad);
      if (!(qInv > 0)) return x.fail('La cantidad convertida debe ser mayor que cero.');
      var rec = {
        id: id, fecha: fecha, insumoId: ins.id, proveedorId: '', loteProveedor: 'SALDO INICIAL',
        loteInterno: '', cantidad: qInv, unidadReg: uReg, cantidadReg: e.cantidadReg,
        factura: 'Saldo inicial ' + e.mes, fechaFab: '', fechaVenc: '', temperatura: null,
        checks: [], estado: 'Aprobado', recibio: x.u.nombre, obs: e.obs || ('Saldo inicial del kárdex (' + e.mes + ')'),
        esSaldoInicial: true, sinCosto: !(cu > 0), costoUnitario: cu, ivaPct: 0,
        costeadoPor: x.u.usuario, costeado: x.iso(),
        creado: x.iso(), creadoPor: x.u.usuario, anulado: false, upd: x.marca()
      };
      TP.asignar(x.D, 'recepciones', rec);
      x.guardarCambio(x.p, x.D, 'recepciones', rec);
      x.registrarActividad(x.u, x.p, { coll: 'recepciones' });
      return x.ok({ rec: rec, extra: [] });
    }
    if (x.coll !== 'producciones') return x.fail('Operación no válida.', 'FORMATO');
    var exPT = porId(x.D.producciones, id); if (exPT) return x.ok({ rec: exPT, extra: [] });
    var rc = porId(x.D.recetas, e.itemId);
    if (!rc || rc.anulado) return x.fail('Seleccione un producto válido.');
    var uBasePT = TP.unidadReceta ? TP.unidadReceta(rc) : 'und';
    var uRegPT = e.unidadReg || uBasePT, qPT = TP.convertirU(e.cantidadReg, uRegPT, uBasePT);
    if (!(qPT > 0)) return x.fail('La cantidad convertida debe ser mayor que cero.');
    var op = {
      id: id, fecha: fecha, recetaId: rc.id, tandas: 0, lote: '',
      fechaVenc: num(rc.vidaUtil) > 0 ? TP.sumarDias(fecha, rc.vidaUtil) : '',
      responsable: x.u.nombre, consumos: [], pasos: [],
      cantidadProducida: qPT, merma: 0, horaInicio: '', horaFin: '', horas: 0, operarios: 0,
      liberado: 'Liberado', obs: e.obs || ('Saldo inicial del kárdex (' + e.mes + ')'),
      esSaldoInicial: true, costoInicialUnit: cu,
      creado: x.iso(), creadoPor: x.u.usuario, anulado: false, upd: x.marca()
    };
    TP.asignar(x.D, 'producciones', op);
    x.guardarCambio(x.p, x.D, 'producciones', op);
    x.registrarActividad(x.u, x.p, { coll: 'producciones' });
    return x.ok({ rec: op, extra: [] });
  };

  TP.EXT.ops.retirarUtilidad = function (x) {
    if (x.coll !== 'ajustes') return x.fail('Operación no válida.', 'FORMATO');
    var e = TP.limpiarCon({ mes: 't7', utilidadRetirada: 'n' }, x.req.entrada || {});
    if (!esMes(e.mes)) return x.fail('Indique el mes de liquidación.');
    if (e.utilidadRetirada < 0) return x.fail('Las ganancias retiradas no pueden ser negativas.');
    var prev = act(x.D.ajustes)[0], mp = C.retirosMap(x.D), ret = r2(e.utilidadRetirada);
    mp[e.mes] = ret;
    var n = prev ? TP.copia(prev) : Object.assign({ id: 'parametros-costos', codigo: 'PAR-01', creado: x.iso(), creadoPor: x.u.usuario, anulado: false }, C.DEF);
    n.retirosMes = JSON.stringify(mp); n.mod = x.iso(); n.modPor = x.u.usuario; n.upd = x.marca();
    x.guardarCambio(x.p, x.D, 'ajustes', n);
    var extra = [], ci = C.cierre(x.D, e.mes);
    if (ci) {
      var ci2 = TP.copia(ci);
      Object.assign(ci2, C.foto(x.D, e.mes, ret));
      ci2.utilidadRetirada = ret;
      ci2.porcentajeRetiro = ci2.utilidadBruta > 0 ? r2(ret / ci2.utilidadBruta * 100) : 0;
      ci2.mod = x.iso(); ci2.modPor = x.u.usuario; ci2.upd = x.marca();
      x.guardarCambio(x.p, x.D, 'cierres', ci2);
      extra.push({ coll: 'cierres', rec: ci2 });
    }
    x.registrarActividad(x.u, x.p, { coll: 'ajustes' });
    return x.ok({ rec: n, extra: extra });
  };

  var demoBase = TP.datosDemo;
  TP.datosDemo = function (f) {
    var D = demoBase(f), T = f || TP.hoy(), n = 0;
    C.COLECCIONES.forEach(function (c) { D[c] = D[c] || []; });
    function d(k) { return TP.sumarDias(T, k); }
    function add(coll, o, dia) { o.id = 'dc' + (++n) + 'x' + Date.now().toString(36); o.codigo = o.codigo || ''; o.creado = (dia || T) + 'T15:00:00.000Z'; o.creadoPor = 'demo'; o.anulado = false; o.upd = 1; D[coll].push(o); return o; }
    var porCod = function (coll, c) { return D[coll].filter(function (x) { return x.codigo === c; })[0]; };
    var COSTO = { 'MP-001': [3200, 0], 'MP-002': [18500, 0], 'MP-003': [24000, 0], 'AD-001': [1800, 0], 'MP-004': [6500, 0], 'MP-005': [19000, 0], 'MP-006': [520, 0], 'MP-007': [3400, 0], 'AD-002': [4200, 0], 'EP-001': [85, 19], 'EP-002': [110, 19], 'ES-001': [2300, 19] };
    D.recepciones.forEach(function (r) {
      var m = TP.porId(D.insumos, r.insumoId), c = m ? COSTO[m.codigo] : null;
      if (!c || r.estado === 'Rechazado' || r.codigo === 'REC-0002') return;
      r.costoUnitario = c[0]; r.ivaPct = c[1]; r.sinCosto = false; r.costeadoPor = 'diana';
    });
    var arepa = porCod('recetas', 'PT-001'), pan = porCod('recetas', 'PT-002');
    arepa.precioVenta = 1700; arepa.ivaVenta = 0; arepa.pesoUnidad = 90; pan.precioVenta = 1950; pan.ivaVenta = 0; pan.pesoUnidad = 40;
    [['OP-0001', '06:30', '08:00'], ['OP-0002', '06:15', '07:15'], ['OP-0003', '06:00', '08:00']].forEach(function (h) { var o = porCod('producciones', h[0]); if (o) { o.horaInicio = h[1]; o.horaFin = h[2]; o.operarios = 2; TP.EXT.prep.producciones(D, o); } });
    var PRECIO = {}; PRECIO[D.clientes[0].id] = [1700, 1950]; PRECIO[D.clientes[1].id] = [1750, 2000]; PRECIO[D.clientes[2].id] = [1800, 2050];
    var precioDe = function (cli, rid) { var p = PRECIO[cli] || [1700, 1950]; return rid === arepa.id ? p[0] : p[1]; };
    var nfe = 1000;
    D.despachos.forEach(function (de) { de.tipoSalida = 'Venta'; de.facturaVenta = 'FE-' + (++nfe); de.items.forEach(function (i) { var o = TP.porId(D.producciones, i.opId); i.precio = precioDe(de.clienteId, o.recetaId); i.iva = 0; }); de.valoradoPor = 'diana'; });

    var ini0 = TP.sumarDias(mesAnterior(mesDe(T)) + '-01', -400);
    [['Carlos Ortiz', '80.123.456', 'Operario de producción', 'MOD', 1600000, 249095, ini0],
      ['Yeimi Castro', '1.032.444.555', 'Operaria de producción', 'MOD', 1600000, 249095, TP.sumarDias(ini0, 120)],
      ['Laura Méndez', '52.987.654', 'Jefe de calidad y producción', 'MOI', 2800000, 0, TP.sumarDias(ini0, -200)],
      ['Diana Ruiz', '1.019.222.333', 'Auxiliar contable y de ventas', 'ADM', 1900000, 249095, TP.sumarDias(ini0, 60)]].forEach(function (e, i) {
      add('empleados', { codigo: 'EMP-00' + (i + 1), nombre: e[0], documento: e[1], cargo: e[2], area: e[3], salario: e[4], auxTransporte: e[5], factor: 40, horasMes: 182, fechaIngreso: e[6], fechaRetiro: '', obs: '' }, e[6]);
    });
    add('ajustes', { id: 'parametros-costos', codigo: 'PAR-01', metodo: 'horas', capacidad: 176, ivaAlCosto: false, factor: 40, horasMes: 182 });
    D.ajustes[0].id = 'parametros-costos';

    var inicio = mesAnterior(mesDe(T)) + '-01', dias = TP.difDias(inicio, T), plan = [];
    var sem = 11; function az(m) { sem = (sem * 9301 + 49297) % 233280; return sem / 233280 * m; }
    for (var k = dias; k >= 7; k--) {
      var fe = d(-k), dow = TP.parseF(fe).getDay(); if (dow === 0) continue;
      var esA = dow % 2 === 1, rc = esA ? arepa : pan, tandas = esA ? 10 : 8;
      plan.push({ fecha: fe, rc: rc, tandas: tandas, cant: Math.round(num(rc.rendimiento) * tandas * (0.97 + az(0.025))), merma: 0, horas: esA ? 6 : 5.5 });
    }
    var perecedero = { 'MP-002': 10, 'MP-003': 30, 'MP-005': 12, 'MP-006': 15, 'MP-007': 7 };
    var lotes = {}, nfac = 7000;
    function prvDe(m) { return D.proveedores.filter(function (p) { return (p.insumos || []).indexOf(m.id) >= 0; })[0] || D.proveedores[0]; }
    function semana(fe) { var x = TP.parseF(fe); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return TP.hoy(x); }
    plan.forEach(function (p) {
      var rec = p.rc;
      p.consumos = rec.ingredientes.map(function (i) {
        var m = TP.porId(D.insumos, i.insumoId), key = m.codigo + '|' + (perecedero[m.codigo] ? semana(p.fecha) : 'unico');
        var L = lotes[key] || (lotes[key] = { m: m, fecha: perecedero[m.codigo] && TP.sumarDias(semana(p.fecha), -1) > inicio ? TP.sumarDias(semana(p.fecha), -1) : inicio, cant: 0, vida: perecedero[m.codigo] || 180 });
        if (L.fecha > p.fecha) L.fecha = p.fecha;
        var q = n3(num(i.cantidad) * p.tandas); L.cant = n3(L.cant + q);
        return { L: L, q: q };
      });
      p.emp = rec.empaques.map(function (e) {
        var m = TP.porId(D.insumos, e.insumoId), key = m.codigo + '|unico', L = lotes[key] || (lotes[key] = { m: m, fecha: inicio, cant: 0, vida: 0 });
        var req = Math.ceil(p.cant / num(e.upe)), dn = az(1) > 0.7 ? 1 : 0; L.cant += req + dn;
        return { L: L, upe: num(e.upe), req: req, dn: dn, m: m };
      });
    });
    Object.keys(lotes).sort().forEach(function (key) {
      var L = lotes[key], m = L.m, c = COSTO[m.codigo] || [0, 0], f2 = L.fecha;
      var var1 = 1 + (az(0.06) - 0.03);
      var temp = m.almacenamiento && m.almacenamiento.indexOf('Refrigeración') === 0 ? String(Math.round((2.5 + az(1.4)) * 10) / 10) : '';
      L.rec = add('recepciones', { fecha: f2, insumoId: m.id, proveedorId: prvDe(m).id, loteProveedor: 'H-' + TP.yymmdd(f2) + '-' + m.codigo.slice(-3), loteInterno: TP.genLoteMP(D, m, f2), cantidad: n3(L.cant), factura: 'FV-' + (++nfac), fechaFab: L.vida ? TP.sumarDias(f2, -2) : '', fechaVenc: L.vida ? TP.sumarDias(f2, L.vida) : '',
        temperatura: temp, checks: TP.checksPara(m).map(function (t) { return { t: t, v: t.indexOf('Temperatura') === 0 && !temp ? 'NA' : 'C' }; }), estado: 'Aprobado', recibio: 'Laura Méndez', obs: '',
        costoUnitario: Math.round(c[0] * var1), ivaPct: c[1], sinCosto: false, costeadoPor: 'diana' }, f2);
    });
    var ck = TP.CK_EMQ.map(function (t) { return { t: t, v: 'C' }; }), dk = TP.CK_DES.map(function (t) { return { t: t, v: 'C' }; });
    var SAN = TP.SAN, ckV = SAN ? SAN.CK_VEH.map(function (c) { return { t: c.t, v: 'C' }; }) : [];
    var clientesA = [[D.clientes[0], 0.5], [D.clientes[1], 0.3], [D.clientes[2], 0.2]];
    plan.forEach(function (p) {
      var h0 = 6 * 60 + Math.round(az(3)) * 15, h1 = h0 + Math.round(p.horas * 60);
      var o = add('producciones', { fecha: p.fecha, recetaId: p.rc.id, tandas: p.tandas, lote: TP.genLotePT(D, p.rc, p.fecha), fechaVenc: TP.sumarDias(p.fecha, p.rc.vidaUtil), responsable: 'Laura Méndez',
        consumos: p.consumos.map(function (c) { return { insumoId: c.L.m.id, recepcionId: c.L.rec.id, cantidad: c.q }; }),
        pasos: p.rc.pasos.map(function (s) { return { texto: s.texto, parametro: s.parametro, pcc: s.pcc, valor: s.pcc ? (s.texto.indexOf('Enfr') === 0 ? '23 °C a los 45 min' : (80 + Math.round(az(6))) + ' °C') : '', cumple: true }; }),
        cantidadProducida: p.cant, merma: Math.round(az(4)), liberado: 'Liberado', obs: '', horaInicio: TP.z2(Math.floor(h0 / 60)) + ':' + TP.z2(h0 % 60), horaFin: TP.z2(Math.floor(h1 / 60)) + ':' + TP.z2(h1 % 60), horas: 0, operarios: 2 }, p.fecha);
      TP.EXT.prep.producciones(D, o);
      add('empaques', { fecha: p.fecha, opId: o.id, unidades: p.cant, lineas: p.emp.map(function (e) { return { insumoId: e.m.id, upe: e.upe, requeridos: e.req, recepcionId: e.L.rec.id, cantidad: e.req, danados: e.dn }; }), checks: ck, estado: 'Conforme', peso: '', responsable: 'Carlos Ortiz', obs: '' }, p.fecha);
      var fd = TP.sumarDias(p.fecha, 1); if (TP.parseF(fd).getDay() === 0) fd = TP.sumarDias(fd, 1);
      if (fd >= d(-6)) fd = TP.sumarDias(p.fecha, 0);
      var resto = p.cant;
      clientesA.forEach(function (ca, j) {
        var q = j === clientesA.length - 1 ? resto : Math.round(p.cant * ca[1]); resto -= q; if (q <= 0) return;
        var de = add('despachos', { fecha: fd, clienteId: ca[0].id, pedidoId: '', remision: 'RM-' + (900 + n), items: [{ opId: o.id, cantidad: q, precio: precioDe(ca[0].id, p.rc.id), iva: 0 }], placa: 'WMK482', conductor: 'Pedro Silva', temperatura: String(Math.round((2.8 + az(1.2)) * 10) / 10), responsable: 'Laura Méndez', checks: dk, obs: '', tipoSalida: 'Venta', facturaVenta: 'FE-' + (++nfe), valoradoPor: 'diana' }, fd);
        if (SAN) { var v = { fecha: fd, hora: '05:' + TP.z2(30 + j * 8), despachoId: de.id, placa: 'WMK482', tipoVehiculo: 'Furgón refrigerado', propiedad: 'Propio', empresa: '', conductor: 'Pedro Silva', documento: '79.555.123', temperatura: '3.' + Math.round(az(9)), checks: ckV, decision: 'Aceptado', accion: '', inspector: 'Laura Méndez', obs: '' }; TP.EXT.prep.vehiculos(D, v); add('vehiculos', v, fd); }
      });
    });
    var meses = []; for (var mm = mesDe(inicio); mm <= mesDe(T); mm = TP.sumarDias(finMes(mm), 1).slice(0, 7)) meses.push(mm);
    var ng = 0;
    meses.forEach(function (mes) {
      var actual = mes === mesDe(T), fac = actual ? 0.9 : 1;
      [['Energía eléctrica', 1450000, 1890, 'Empresa de energía'], ['Agua y alcantarillado', 380000, 62, 'Empresa de acueducto'], ['Gas', 860000, 340, 'Empresa de gas'], ['Material indirecto (etiquetas, cinta, guantes, gorros)', 180000, 0, 'Distribuidora Andina de Insumos'],
        ['Arriendo de la planta', 1800000, 0, 'Inmobiliaria del Centro'], ['Aseo, desinfección y control de plagas', 250000, 0, 'Fumigaciones Seguras'], ['Depreciación de maquinaria y equipos', 300000, 0, ''], ['Análisis de laboratorio', 210000, 0, 'Laboratorio de alimentos'],
        ['Gastos de administración (oficina, contador, papelería)', 650000, 0, 'Contador público'], ['Fletes y transporte de despachos', 900000, 0, 'Combustible y peajes']].forEach(function (g) {
        var fijo = ['Arriendo de la planta', 'Depreciación de maquinaria y equipos', 'Gastos de administración (oficina, contador, papelería)'].indexOf(g[0]) >= 0;
        var v = fijo ? g[1] : Math.round(g[1] * fac * (0.95 + az(0.1)) / 100) * 100;
        var fg = actual ? d(-2) : TP.sumarDias(finMes(mes), 2);
        add('gastos', { codigo: 'GTO-' + ('000' + (++ng)).slice(-4), periodo: mes, rubro: g[0], valor: v, fecha: fg > T ? T : fg, factura: g[3] ? 'F-' + (5100 + ng) : '', proveedor: g[3], consumo: g[2] ? Math.round(g[2] * fac) : 0, obs: '' }, fg > T ? T : fg);
      });
    });
    D.gastos.forEach(function (g) { TP.EXT.prep.gastos(D, g); });
    ['recepciones', 'producciones', 'empaques', 'despachos', 'vehiculos'].forEach(function (coll) {
      var pf = TP.prefijo(coll, {}), campo = 'fecha';
      D[coll].slice().sort(function (a, b) { return String(a[campo]).localeCompare(String(b[campo])) || String(a.creado).localeCompare(String(b.creado)) || String(a.codigo).localeCompare(String(b.codigo)); })
        .forEach(function (r, i) { var s = String(i + 1); while (s.length < pf[1]) s = '0' + s; r.codigo = pf[0] + '-' + s; });
    });
    TP.tocar(D);
    var cie = { periodo: mesAnterior(mesDe(T)), obs: 'Cierre mensual revisado por gerencia.' };
    Object.assign(cie, C.foto(D, cie.periodo));
    add('cierres', Object.assign(cie, { codigo: 'CIE-001' }), TP.sumarDias(finMes(cie.periodo), 3)).creadoPor = 'gerencia';
    TP.tocar(D);
    return D;
  };

  TP.COST = C;
})(typeof TP !== 'undefined' ? TP : (typeof global !== 'undefined' ? global.TP : this.TP));
