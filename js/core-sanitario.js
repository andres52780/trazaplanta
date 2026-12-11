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
