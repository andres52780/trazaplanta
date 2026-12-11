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
