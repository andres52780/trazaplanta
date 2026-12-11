/* =====================================================================
   TrazaPlanta · VISTAS DE CALIDAD Y ÁREAS DE PLANTA
   Áreas, condiciones ambientales (%HR / °C) y evaluación cuantitativa de proveedores.
   ===================================================================== */
'use strict';
(function () {
  var CAL = TP.CAL; if (!CAL) return;
  function ARE(id) { return TP.porId(S.D.areas, id); }
  function horaAhora() { return TP.hora(); }

  /* -------------------------------------------------------------------
     1. ÁREAS Y CONDICIONES AMBIENTALES
     ------------------------------------------------------------------- */
  V.condiciones = {
    planta: true,
    shell: function () {
      var f = F();
      if (!f.fecha) f.fecha = TP.hoy();
      if (!f.mes) f.mes = TP.hoy().slice(0, 7);
      var T = [['dia', 'Control diario'], ['mes', 'Matriz mensual'], ['areas', 'Áreas de la planta']];
      var tab = f.tab || 'dia';
      var filtros = tab === 'dia' ? '<label class="dt">Fecha <input type="date" data-f="fecha" value="' + esc(f.fecha) + '"></label><select data-f="area" aria-label="Área"><option value="">Todas las áreas</option>' + act(S.D.areas).map(function (a) { return opt(a.id, a.nombre, f.area); }).join('') + '</select><label class="dt"><input type="checkbox" data-f="dev"' + (f.dev ? ' checked' : '') + '> Solo desviaciones</label>' :
        tab === 'mes' ? '<label class="dt">Mes <input type="month" data-f="mes" value="' + esc(f.mes) + '"></label><select data-f="area" aria-label="Área"><option value="">Todas las áreas</option>' + act(S.D.areas).map(function (a) { return opt(a.id, a.nombre, f.area); }).join('') + '</select>' :
        filtroAnulados(f, true);
      return head('Control y calidad', 'Áreas y condiciones ambientales', 'Define las zonas físicas de la planta y monitorea temperatura (°C), humedad relativa (% HR) y verificación higiénica BPM.', '<button class="btn" data-act="nuevaArea">Nueva área</button><button class="btn pri" data-act="nuevaCondicion">Registrar medición</button>') +
        '<div class="tabs" role="tablist">' + T.map(function (t) { return '<button role="tab" aria-selected="' + (tab === t[0]) + '" data-act="ambTab" data-t="' + t[0] + '">' + t[1] + '</button>'; }).join('') + '</div>' +
        '<div class="toolbar">' + filtros + '<span class="grow"></span>' + TBLBTN + '</div><div id="tbl"></div>';
    },
    table: function () {
      var f = F(), tab = f.tab || 'dia';
      if (tab === 'areas') {
        var ars = S.D.areas.filter(function (a) { return f.anul || !a.anulado; }).sort(alfa);
        if (!ars.length) return empty('Aún no ha configurado las áreas de la planta.', '<button class="btn" data-act="areasRapidas">Crear áreas típicas de planta</button> <button class="btn pri" data-act="nuevaArea">Crear área manual</button>');
        return '<p class="count">' + ars.length + ' áreas configuradas</p>' + tabla([{ h: 'Código' }, { h: 'Área / Zona' }, { h: 'Tipo' }, { h: 'Temp. objetivo' }, { h: 'Humedad objetivo' }, { h: 'Frecuencia' }, { c: 'act' }],
          ars.map(function (a) {
            var rt = a.tMin !== '' || a.tMax !== '' ? (a.tMin || '—') + ' a ' + (a.tMax || '—') + ' °C' : 'N/A';
            var rh = a.hMin !== '' || a.hMax !== '' ? (a.hMin || '—') + ' a ' + (a.hMax || '—') + ' % HR' : 'N/A';
            return { id: a.id, cls: clsFila(a), c: [cod(a), '<b>' + esc(a.nombre) + '</b><div class="sub">' + esc(a.responsable || '') + '</div>' + marcas(a, true), esc(a.tipoZona), '<span class="mono">' + esc(rt) + '</span>', '<span class="mono">' + esc(rh) + '</span>', esc(a.frecuencia || ''),
              '<button class="btn sm pri" data-act="nuevaCondicion" data-area="' + a.id + '">Medir</button>' + accionesCatalogo('areas', a)] };
          }), { sel: true });
      }
      if (tab === 'mes') {
        var mes = f.mes || TP.hoy().slice(0, 7), dMes = new Date(Number(mes.slice(0, 4)), Number(mes.slice(5, 7)), 0).getDate();
        var arsM = act(S.D.areas).filter(function (a) { return !f.area || a.id === f.area; }).sort(alfa);
        if (!arsM.length) return empty('Cree primero las áreas de la planta en la pestaña «Áreas de la planta».');
        var regs = act(S.D.condiciones).filter(function (r) { return String(r.fecha).indexOf(mes) === 0; });
        var hdrs = [{ h: 'Área' }, { h: 'Parámetros' }];
        for (var d = 1; d <= dMes; d++) hdrs.push({ h: String(d), c: 'num' });
        var rowsM = arsM.map(function (a) {
          var pr = [a.tMin !== '' || a.tMax !== '' ? (a.tMin || '—') + '..' + (a.tMax || '—') + '°C' : '', a.hMin !== '' || a.hMax !== '' ? (a.hMin || '—') + '..' + (a.hMax || '—') + '%' : ''].filter(Boolean).join(' · ') || 'BPM';
          var cs = ['<b>' + esc(a.nombre) + '</b>', '<span class="mono sub">' + esc(pr) + '</span>'];
          for (var d2 = 1; d2 <= dMes; d2++) {
            var ff = mes + '-' + ('0' + d2).slice(-2), ls = regs.filter(function (r) { return r.areaId === a.id && r.fecha === ff; });
            if (!ls.length) cs.push('<span class="muted">·</span>');
            else {
              var bad = ls.some(function (r) { return !r.conforme; });
              cs.push('<span class="pill ' + (bad ? 'bad' : 'ok') + '" title="' + esc(ls.map(function (r) { return (r.momento || '') + ': ' + (r.temperatura !== '' ? r.temperatura + '°C ' : '') + (r.humedad !== '' ? r.humedad + '%HR' : ''); }).join(' | ')) + '">' + ls.length + (bad ? ' !' : ' ok') + '</span>');
            }
          }
          return { id: a.id, c: cs };
        });
        var desvs = regs.filter(function (r) { return !r.conforme; });
        return '<div class="sumbar"><div><span>Mediciones del mes</span><b>' + regs.length + '</b></div><div><span>Conformes</span><b>' + (regs.length - desvs.length) + '</b></div><div><span>Desviaciones</span><b class="' + (desvs.length ? 'bad' : '') + '">' + desvs.length + '</b></div></div>' + tabla(hdrs, rowsM, { sel: true });
      }
      var fecha = f.fecha || TP.hoy();
      var arsD = act(S.D.areas);
      var list = S.D.condiciones.filter(function (r) { return (f.anul || !r.anulado) && r.fecha === fecha && (!f.area || r.areaId === f.area) && (!f.dev || !r.conforme); }).sort(porFechaDesc('creado'));
      var pend = arsD.filter(function (a) { return !list.some(function (r) { return !r.anulado && r.areaId === a.id; }); });
      var bar = !arsD.length ? '<div class="banner" style="background:var(--warn-soft);color:var(--warn)"><span>Aún no tiene áreas configuradas.</span><button class="btn sm pri" data-act="areasRapidas">Crear áreas típicas</button></div>' :
        pend.length ? '<div class="banner" style="background:var(--warn-soft);color:var(--warn)"><span><b>Sin lectura hoy (' + fmtD(fecha) + '):</b> ' + pend.map(function (a) { return esc(a.nombre); }).join(', ') + '</span></div>' : '';
      if (!list.length) return bar + empty('No hay mediciones ambientales el ' + fmtD(fecha) + '.', arsD.length ? '<button class="btn pri" data-act="nuevaCondicion">Registrar medición</button>' : '<button class="btn pri" data-act="areasRapidas">Crear áreas típicas</button>');
      return bar + '<p class="count">' + list.length + ' controles ambientales el ' + fmtD(fecha) + '</p>' + tabla([{ h: 'Registro' }, { h: 'Área' }, { h: 'Momento / Hora' }, { h: 'Temp. (°C)', c: 'num' }, { h: 'Humedad (% HR)', c: 'num' }, { h: 'BPM / Estado' }, { h: 'Acción correctiva / Obs.' }, { c: 'act' }],
        list.map(function (r) {
          var a = ARE(r.areaId);
          return { id: r.id, cls: clsFila(r), c: [cod(r) + '<div class="sub">' + fmtD(r.fecha) + '</div>' + marcas(r), '<b>' + esc(a ? a.nombre : '(área eliminada)') + '</b>', esc(r.momento || 'Inicial') + ' · <span class="mono">' + esc(r.hora || '') + '</span>', r.temperatura !== '' && r.temperatura != null ? pill(esc(r.temperatura) + ' °C', r.conformeTemp === false ? 'bad' : 'ok') : '—', r.humedad !== '' && r.humedad != null ? pill(esc(r.humedad) + ' %', r.conformeHum === false ? 'bad' : 'ok') : '—', r.conforme ? pill('Conforme', 'ok') : pill('Fuera de rango', 'bad'), esc([r.accion, r.obs].filter(Boolean).join(' · ') || '—'), '<button class="btn sm" data-act="verCondicion" data-id="' + r.id + '">Ver</button>' + accionAnular('condiciones', r)] };
        }), { sel: true });
    }
  };
  FORMS.areas = function (id) {
    var prev = id ? ARE(id) : null;
    var z0 = CAL.ZONAS[0];
    var a = prev || { nombre: '', tipoZona: z0.k, tMin: String(z0.tMin), tMax: String(z0.tMax), hMin: String(z0.hMin), hMax: String(z0.hMax), frecuencia: CAL.FRECUENCIAS[0], responsable: yo().nombre, obs: '' };
    openModal(prev ? 'Editar área de la planta' : 'Nueva área de la planta', '<form id="fArea" onsubmit="return false"><div class="grid">' +
      fld('Nombre del área o sala', '<input id="ar_nom" value="' + esc(a.nombre) + '" placeholder="Ej.: Sala de empaque primario">', 'span2 req') +
      fld('Tipo de zona sanitaria', '<select id="ar_tipo" data-chg="areaZona">' + CAL.ZONAS.map(function (z) { return opt(z.k, z.k, a.tipoZona); }).join('') + '</select>', 'req') +
      fld('Frecuencia de inspección', '<select id="ar_frec">' + CAL.FRECUENCIAS.map(function (fr) { return opt(fr, fr, a.frecuencia); }).join('') + '</select>') +
      fld('Temp. mínima (°C)', '<input id="ar_tmin" type="number" step="0.1" value="' + esc(a.tMin || '') + '" placeholder="Opcional">') +
      fld('Temp. máxima (°C)', '<input id="ar_tmax" type="number" step="0.1" value="' + esc(a.tMax || '') + '" placeholder="Opcional">') +
      fld('Humedad mín. (% HR)', '<input id="ar_hmin" type="number" step="0.1" value="' + esc(a.hMin || '') + '" placeholder="Opcional">') +
      fld('Humedad máx. (% HR)', '<input id="ar_hmax" type="number" step="0.1" value="' + esc(a.hMax || '') + '" placeholder="Opcional">') +
      fld('Responsable del área', '<input id="ar_resp" value="' + esc(a.responsable || '') + '">', 'span2') +
      fld('Observaciones / criterios del área', '<textarea id="ar_obs" rows="2">' + esc(a.obs || '') + '</textarea>', 'span-all') + '</div>' + motivoHTML(prev) + '</form>',
      { footer: '<button class="btn pri" data-act="guardarArea" data-id="' + (id || '') + '">Guardar área</button>' });
  };
  function modalCondicion(areaId) {
    var ars = act(S.D.areas).sort(alfa);
    if (!ars.length) { toast('Primero cree las áreas en «Áreas de la planta».', 'warn'); return; }
    var a0 = ARE(areaId || ars[0].id) || ars[0];
    openModal('Registrar condición ambiental', '<form id="fCond" onsubmit="return false"><div class="grid">' +
      fld('Fecha', '<input type="date" id="cn_fecha" value="' + esc(F('condiciones').fecha || TP.hoy()) + '">', 'req') +
      fld('Hora', '<input type="time" id="cn_hora" value="' + horaAhora() + '">', 'req') +
      fld('Área de la planta', '<select id="cn_area" data-chg="ambArea">' + ars.map(function (a) { return opt(a.id, a.nombre + ' (' + a.tipoZona + ')', a0.id); }).join('') + '</select>', 'span2 req') +
      fld('Momento del control', '<select id="cn_mom">' + CAL.MOMENTOS.map(function (m) { return opt(m, m, 'Inicial'); }).join('') + '</select>') +
      fld('Temperatura (°C)', '<input type="number" id="cn_t" step="0.1" inputmode="decimal" data-inp="ambCheck"><small id="cn_trng"></small>') +
      fld('Humedad relativa (% HR)', '<input type="number" id="cn_h" min="0" max="100" step="0.1" inputmode="decimal" data-inp="ambCheck"><small id="cn_hrng"></small>') +
      fld('Termohigrómetro / equipo', '<input id="cn_eq" placeholder="Ej.: TH-01">') +
      fld('Responsable', '<input id="cn_resp" value="' + esc(yo().nombre) + '">') + '</div>' +
      '<h3 class="sec">Verificación BPM del área</h3>' + checksHTML(CAL.CK_AREA, 'ak') +
      '<div class="grid" style="margin-top:12px">' + fld('Acción correctiva (obligatoria si sale de rango)', '<input id="cn_acc" placeholder="Ej.: encendido de deshumidificador / ajuste aire">', 'span-all') +
      fld('Observaciones', '<textarea id="cn_obs" rows="2"></textarea>', 'span-all') + '</div></form>',
      { wide: true, footer: '<button class="btn pri" data-act="guardarCondicion">Guardar control</button>' });
    CHG.ambArea($('#cn_area'));
  }
  function verCondicion(id) {
    var r = TP.porId(S.D.condiciones, id), a = r ? ARE(r.areaId) : null; if (!r) return;
    openModal('Control ambiental ' + (r.codigo || ''), '<div class="sumbar"><div><span>Área</span><b>' + esc(a ? a.nombre : '—') + '</b></div><div><span>Fecha y hora</span><b>' + fmtD(r.fecha) + ' ' + esc(r.hora || '') + ' · ' + esc(r.momento) + '</b></div><div><span>Temperatura</span><b>' + (r.temperatura !== '' ? esc(r.temperatura) + ' °C' : '—') + '</b></div><div><span>Humedad</span><b>' + (r.humedad !== '' ? esc(r.humedad) + ' % HR' : '—') + '</b></div><div><span>Resultado</span><b>' + (r.conforme ? pill('Conforme', 'ok') : pill('Fuera de rango', 'bad')) + '</b></div></div>' +
      (r.accion ? '<p><b>Acción correctiva:</b> ' + esc(r.accion) + '</p>' : '') +
      '<h3 class="sec">Verificación BPM</h3>' + ckTabla(r.checks) + (r.obs ? '<p><b>Observaciones:</b> ' + esc(r.obs) + '</p>' : '') + infoRegistro(r), { wide: true });
  }

  /* -------------------------------------------------------------------
     2. EVALUACIÓN CUANTITATIVA DE PROVEEDORES
     ------------------------------------------------------------------- */
  V.evaluaciones = {
    planta: true,
    shell: function () {
      var f = F(), evs = act(S.D.evalprov);
      var prom = evs.length ? evs.reduce(function (s, e) { return s + num(e.puntaje); }, 0) / evs.length : 0;
      var apr = evs.filter(function (e) { return num(e.puntaje) >= 85; }).length;
      var bjs = evs.filter(function (e) { return num(e.puntaje) < 70; }).length;
      return head('Control y calidad', 'Evaluación de proveedores', 'Calificación cuantitativa ponderada sobre 100 puntos basada en inocuidad, cadena de frío, cumplimiento, documentación e historial de recepciones.', '<button class="btn pri" data-act="nuevaEvalProv">Nueva evaluación</button>') +
        '<div class="kpis"><div class="kpi"><span>Evaluaciones registradas</span><b>' + evs.length + '</b><small>activas</small></div><div class="kpi"><span>Promedio planta</span><b>' + (evs.length ? fmtN(prom) + ' / 100' : '—') + '</b><small>calificación ponderada</small></div><div class="kpi"><span>Aprobados (≥85 pts)</span><b>' + apr + '</b><small>confiables</small></div><div class="kpi"><span>Críticos (&lt;70 pts)</span><b class="' + (bjs ? 'bad' : '') + '">' + bjs + '</b><small>requieren plan</small></div></div>' +
        '<div class="toolbar"><select data-f="prv"><option value="">Todos los proveedores</option>' + act(S.D.proveedores).sort(alfa).map(function (p) { return opt(p.id, p.nombre, f.prv); }).join('') + '</select><label class="dt opc">Desde <input type="date" data-f="desde" value="' + esc(f.desde) + '"></label><label class="dt opc">Hasta <input type="date" data-f="hasta" value="' + esc(f.hasta) + '"></label>' + filtroAnulados(f) + '<span class="grow"></span>' + TBLBTN + '</div><div id="tbl"></div>';
    },
    table: function () {
      var f = F();
      var rows = S.D.evalprov.filter(function (e) { return (f.anul || !e.anulado) && (!f.prv || e.proveedorId === f.prv) && (!f.desde || e.fecha >= f.desde) && (!f.hasta || e.fecha <= f.hasta); }).sort(porFechaDesc('fecha'));
      if (!rows.length) return empty('No hay evaluaciones de proveedores todavía.', '<button class="btn pri" data-act="nuevaEvalProv">Evaluar un proveedor</button>');
      return '<p class="count">' + rows.length + ' evaluaciones</p>' + tabla([{ h: 'Código' }, { h: 'Fecha' }, { h: 'Proveedor' }, { h: 'Aprob. entregas', c: 'num' }, { h: 'Puntaje', c: 'num' }, { h: 'Calificación' }, { h: 'Plan / Observaciones' }, { c: 'act' }],
        rows.map(function (e) {
          var p = PRV(e.proveedorId), cl = CAL.clasificarPuntaje(num(e.puntaje));
          return { id: e.id, cls: clsFila(e), c: [cod(e) + marcas(e), fmtD(e.fecha), '<b>' + esc(p ? p.nombre : '(eliminado)') + '</b><div class="sub">' + esc(e.periodo || '') + '</div>', e.entregasEval ? fmtN(e.pctAprobacion) + ' % (' + e.entregasEval + ')' : '—', '<b>' + fmtN(e.puntaje) + ' / 100</b>', pill(e.clasificacion || cl.clasif, cl.k), esc(e.planMejora || e.obs || '—'), '<button class="btn sm" data-act="evaluarProv" data-id="' + e.proveedorId + '">Reevaluar</button>' + accionAnular('evalprov', e)] };
        }), { sel: true });
    }
  };
  function evalHistHtml(d) {
    return '<div><span>Recepciones totales</span><b>' + d.entregas + '</b></div><div><span>Aprobadas</span><b>' + d.aprobadas + '</b></div><div><span>Condicionadas</span><b>' + d.condicionadas + '</b></div><div><span>Rechazadas</span><b class="' + (d.rechazadas ? 'bad' : '') + '">' + d.rechazadas + '</b></div><div><span>% Aprobación</span><b>' + (d.pctAprobacion != null ? fmtN(d.pctAprobacion) + ' %' : '—') + '</b></div>';
  }
  function modalEvaluarProveedor(prvId) {
    var ps = act(S.D.proveedores).sort(alfa);
    if (!ps.length) { toast('Primero registre proveedores en «Proveedores».', 'warn'); return; }
    var pid = prvId || ps[0].id, des = CAL.desempenoProveedor(S.D, pid);
    openModal('Evaluación cuantitativa de proveedor', '<form id="fEvalP" onsubmit="return false"><div class="grid">' +
      fld('Fecha evaluación', '<input type="date" id="ev_f" value="' + TP.hoy() + '">', 'req') +
      fld('Proveedor', '<select id="ev_prv" data-chg="evalPrv">' + ps.map(function (p) { return opt(p.id, p.nombre, pid); }).join('') + '</select>', 'span2 req') +
      fld('Periodo evaluado', '<input id="ev_per" value="Evaluación periódica">') +
      fld('Evaluador', '<input id="ev_resp" value="' + esc(yo().nombre) + '">', 'span2') + '</div>' +
      '<div class="sumbar" id="ev_hist" style="margin:10px 0">' + evalHistHtml(des) + '</div>' +
      '<h3 class="sec">Criterios ponderados (escala 1 a 5 · máximo 100 puntos)</h3>' +
      '<div class="tw"><table class="t"><thead><tr><th>Criterio de evaluación</th><th class="num">Peso</th><th>Calificación (1 a 5)</th></tr></thead><tbody>' +
      CAL.CRITERIOS_PROV.map(function (c) {
        return '<tr class="ev-row" data-k="' + c.k + '"><td><b>' + esc(c.t) + '</b></td><td class="num">' + c.peso + ' %</td><td><select class="ev-sel" data-chg="evalCalc">' + CAL.ESCALA_PROV.map(function (e) { return opt(e.v, e.t, '5'); }).join('') + '</select></td></tr>';
      }).join('') + '</tbody></table></div>' +
      '<div class="sumbar" style="margin-top:10px"><div><span>Puntaje calculado</span><b id="ev_tot">100 / 100</b></div><div><span>Resultado sugerido</span><b id="ev_res">' + pill('Aprobado · Confiable', 'ok') + '</b></div></div>' +
      '<label class="dt" style="margin-top:10px"><input type="checkbox" id="ev_ap" checked> Actualizar estado del proveedor automáticamente (≥85 Aprobado · 70–84 En evaluación · &lt;70 Suspendido)</label>' +
      '<div class="grid" style="margin-top:10px">' +
      fld('Plan de mejora (obligatorio si puntaje &lt; 85)', '<textarea id="ev_plan" rows="2" placeholder="Compromisos del proveedor, acciones preventivas…"></textarea>', 'span-all') +
      fld('Observaciones', '<input id="ev_obs">', 'span-all') + '</div></form>',
      { wide: true, footer: '<button class="btn pri" data-act="guardarEvalProv">Guardar evaluación</button>' });
  }
  function leerCriteriosForm() {
    var o = {};
    $$('#fEvalP .ev-row').forEach(function (tr) { o[tr.dataset.k] = num($('.ev-sel', tr).value); });
    return o;
  }
  function calcEvalUI() {
    var r = CAL.calcPuntaje(leerCriteriosForm());
    if ($('#ev_tot')) $('#ev_tot').textContent = fmtN(r.puntaje) + ' / 100';
    if ($('#ev_res')) $('#ev_res').innerHTML = pill(r.clasif, r.k);
  }

  Object.assign(ACT_EXT, {
    ambTab: function (b) { F('condiciones').tab = b.dataset.t; render(); },
    nuevaArea: function () { FORMS.areas(); },
    areasRapidas: function () {
      var presets = [
        { nombre: 'Zona de recepción de materias primas', tipoZona: 'Zona de recepción', tMin: '10', tMax: '24', hMin: '40', hMax: '75' },
        { nombre: 'Cuarto frío de refrigeración', tipoZona: 'Almacenamiento refrigerado', tMin: '0', tMax: '4', hMin: '70', hMax: '90' },
        { nombre: 'Sala de proceso y cocción', tipoZona: 'Zona intermedia / proceso térmico', tMin: '15', tMax: '30', hMin: '35', hMax: '75' },
        { nombre: 'Zona limpia · Empaque y rotulado', tipoZona: 'Zona limpia / empaque', tMin: '12', tMax: '20', hMin: '40', hMax: '65' },
        { nombre: 'Bodega de ingredientes secos y empaques', tipoZona: 'Almacenamiento seco', tMin: '15', tMax: '25', hMin: '35', hMax: '65' }
      ];
      presets.forEach(function (p) { guardar({ op: 'crear', coll: 'areas', rec: Object.assign({ id: TP.uid(), frecuencia: CAL.FRECUENCIAS[0], responsable: yo().nombre, obs: '' }, p) }); });
      toast('Se crearon 5 áreas estándar de planta.', 'ok');
    },
    guardarArea: function (b) {
      var prev = b.dataset.id ? ARE(b.dataset.id) : null;
      if (guardarRegistro('areas', { nombre: $('#ar_nom').value, tipoZona: $('#ar_tipo').value, tMin: $('#ar_tmin').value, tMax: $('#ar_tmax').value, hMin: $('#ar_hmin').value, hMax: $('#ar_hmax').value, frecuencia: $('#ar_frec').value, responsable: $('#ar_resp').value, obs: $('#ar_obs').value }, prev)) closeModal();
    },
    nuevaCondicion: function (b) { modalCondicion(b.dataset.area || ''); },
    verCondicion: function (b) { verCondicion(b.dataset.id); },
    guardarCondicion: function () {
      var rec = { fecha: $('#cn_fecha').value, hora: $('#cn_hora').value, areaId: $('#cn_area').value, momento: $('#cn_mom').value, temperatura: $('#cn_t').value, humedad: $('#cn_h').value, equipoMedicion: $('#cn_eq').value, checks: readChecks(CAL.CK_AREA, 'ak', $('#fCond')), accion: $('#cn_acc').value, responsable: $('#cn_resp').value, obs: $('#cn_obs').value };
      if (guardarRegistro('condiciones', rec, null)) closeModal();
    },
    nuevaEvalProv: function () { modalEvaluarProveedor(''); },
    evaluarProv: function (b) { modalEvaluarProveedor(b.dataset.id); },
    guardarEvalProv: function () {
      var cr = leerCriteriosForm();
      var rec = Object.assign({ fecha: $('#ev_f').value, proveedorId: $('#ev_prv').value, periodo: $('#ev_per').value, aplicarEstado: $('#ev_ap').checked, evaluador: $('#ev_resp').value, planMejora: $('#ev_plan').value, obs: $('#ev_obs').value }, cr);
      if (guardarRegistro('evalprov', rec, null)) closeModal();
    }
  });
  Object.assign(CHG_EXT, {
    areaZona: function (el) {
      var z = CAL.ZONAS.filter(function (x) { return x.k === el.value; })[0]; if (!z) return;
      if ($('#ar_tmin')) $('#ar_tmin').value = z.tMin;
      if ($('#ar_tmax')) $('#ar_tmax').value = z.tMax;
      if ($('#ar_hmin')) $('#ar_hmin').value = z.hMin;
      if ($('#ar_hmax')) $('#ar_hmax').value = z.hMax;
    },
    ambArea: function (el) {
      if (!el) return;
      var a = ARE(el.value); if (!a) return;
      if ($('#cn_trng')) $('#cn_trng').textContent = a.tMin !== '' || a.tMax !== '' ? 'Objetivo: ' + (a.tMin || '—') + ' a ' + (a.tMax || '—') + ' °C' : 'Sin límite fijo de T°';
      if ($('#cn_hrng')) $('#cn_hrng').textContent = a.hMin !== '' || a.hMax !== '' ? 'Objetivo: ' + (a.hMin || '—') + ' a ' + (a.hMax || '—') + ' % HR' : 'Sin límite fijo de % HR';
      INP.ambCheck();
    },
    evalPrv: function (el) { if ($('#ev_hist')) $('#ev_hist').innerHTML = evalHistHtml(CAL.desempenoProveedor(S.D, el.value)); },
    evalCalc: function () { calcEvalUI(); }
  });
  Object.assign(INP_EXT, {
    ambCheck: function () {
      var a = ARE($('#cn_area') ? $('#cn_area').value : ''), elT = $('#cn_t'), elH = $('#cn_h');
      if (a && elT && elT.value !== '') elT.style.borderColor = CAL.enRango(elT.value, a.tMin, a.tMax) ? 'var(--ok)' : 'var(--bad)'; else if (elT) elT.style.borderColor = '';
      if (a && elH && elH.value !== '') elH.style.borderColor = CAL.enRango(elH.value, a.hMin, a.hMax) ? 'var(--ok)' : 'var(--bad)'; else if (elH) elH.style.borderColor = '';
    }
  });

  window.ALERTAS_EXTRA = window.ALERTAS_EXTRA || [];
  window.ALERTAS_EXTRA.push(function (D, hoy) {
    var out = [];
    if (puedeVer('condiciones')) {
      act(D.condiciones).filter(function (c) { return c.fecha === hoy && !c.conforme; }).forEach(function (c) {
        var a = TP.porId(D.areas, c.areaId);
        out.push({ k: 'bad', p: 'Ambiente fuera rango', t: (a ? a.nombre : 'Área') + ' · ' + (c.temperatura !== '' ? c.temperatura + '°C ' : '') + (c.humedad !== '' ? c.humedad + '%HR' : ''), s: (c.momento || '') + (c.accion ? ' · ' + c.accion : ' · Revise condiciones del área.'), v: 'condiciones' });
      });
    }
    return out;
  });

  window.GUIA_EXTRA = window.GUIA_EXTRA || [];
  window.GUIA_EXTRA.push({
    id: 'g-calidad', mod: 'condiciones', t: 'Áreas, ambiente y proveedores',
    html: function () {
      return '<section id="g-calidad"><h2>Áreas de planta, condiciones ambientales y proveedores</h2><ul><li><b>Áreas de la planta:</b> cree las salas o zonas (recepción, proceso, cuartos fríos, bodega de secos) con sus rangos de temperatura (°C) y humedad relativa (% HR). Registre lecturas diarias por momento (Inicial, Intermedia, Final). Si un parámetro está fuera de rango, el sistema exige acción correctiva.</li><li><b>Calidad por tipo de alimento:</b> en cada insumo defina categoría de inspección y temperatura esperada para que en Recepción se verifiquen automáticamente los requisitos exactos.</li><li><b>Evaluación cuantitativa de proveedores:</b> evalúe sobre 100 puntos ponderados combinando evidencia histórica de recepciones con inocuidad, cadena de frío, cumplimiento y documentación.</li></ul></section>';
    }
  });
})();
