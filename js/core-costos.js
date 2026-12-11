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
