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
