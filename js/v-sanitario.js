/* =====================================================================
   TrazaPlanta · VISTAS SANITARIAS
   Temperaturas y equipos, inspección de vehículos (21 pts), recall y PQRS.
   ===================================================================== */
'use strict';
(function () {
  var SN = TP.SAN; if (!SN) return;
  function EQ(id) { return TP.porId(S.D.equipos, id); }
  function RCL(id) { return TP.porId(S.D.recalls, id); }
  function PQR(id) { return TP.porId(S.D.pqrs, id); }
  function horaAhora() { return TP.ahora().slice(11, 16); }

  /* -------------------------------------------------------------------
     1. TEMPERATURAS Y EQUIPOS
     ------------------------------------------------------------------- */
  function eqTempBadge(eq, v) {
    if (v === '' || v == null) return '<span class="muted">—</span>';
    var okT = eq && SN.esTemp(v) ? (SN.tNum(v) >= num(eq.tMin) && SN.tNum(v) <= num(eq.tMax)) : true;
    return '<span class="pill ' + (okT ? 'ok' : 'bad') + '">' + esc(v) + ' °C</span>';
  }
  function faltantesHoy(fecha) {
    var eqs = act(S.D.equipos), tms = act(S.D.temperaturas).filter(function (t) { return t.fecha === fecha; });
    return eqs.filter(function (e) { return !tms.some(function (t) { return t.equipoId === e.id; }); });
  }
  V.temperaturas = {
    planta: true,
    shell: function () {
      var f = F();
      if (!f.fecha) f.fecha = TP.hoy();
      if (!f.mes) f.mes = TP.hoy().slice(0, 7);
      var T = [['dia', 'Control diario'], ['mes', 'Matriz mensual'], ['equipos', 'Equipos de frío']];
      var tab = f.tab || 'dia';
      var filtros = tab === 'dia' ? '<label class="dt">Fecha <input type="date" data-f="fecha" value="' + esc(f.fecha) + '"></label><select data-f="eq" aria-label="Equipo"><option value="">Todos los equipos</option>' + act(S.D.equipos).map(function (e) { return opt(e.id, e.nombre, f.eq); }).join('') + '</select>' :
        tab === 'mes' ? '<label class="dt">Mes <input type="month" data-f="mes" value="' + esc(f.mes) + '"></label><select data-f="eq" aria-label="Equipo"><option value="">Todos los equipos</option>' + act(S.D.equipos).map(function (e) { return opt(e.id, e.nombre, f.eq); }).join('') + '</select>' :
        filtroAnulados(f, true);
      return head('Control sanitario', 'Temperaturas y equipos', 'Registro diario de temperaturas de cuartos fríos, neveras, congeladores y abatidores (Inicial / Intermedia / Final).', '<button class="btn" data-act="nuevoEq">Nuevo equipo</button><button class="btn pri" data-act="nuevaTemp">Registrar temperatura</button>') +
        '<div class="tabs" role="tablist">' + T.map(function (t) { return '<button role="tab" aria-selected="' + (tab === t[0]) + '" data-act="tmpTab" data-t="' + t[0] + '">' + t[1] + '</button>'; }).join('') + '</div>' +
        '<div class="toolbar">' + filtros + '<span class="grow"></span>' + TBLBTN + '</div><div id="tbl"></div>';
    },
    table: function () {
      var f = F(), tab = f.tab || 'dia';
      if (tab === 'equipos') {
        var eqs = S.D.equipos.filter(function (e) { return f.anul || !e.anulado; }).sort(alfa);
        if (!eqs.length) return empty('No hay equipos registrados. Cree sus neveras, cuartos fríos o congeladores.', '<button class="btn pri" data-act="nuevoEq">Registrar equipo</button>');
        return '<p class="count">' + eqs.length + ' equipos</p>' + tabla([{ h: 'Código' }, { h: 'Equipo' }, { h: 'Tipo' }, { h: 'Rango permitido' }, { h: 'Ubicación' }, { c: 'act' }],
          eqs.map(function (e) {
            return { id: e.id, cls: clsFila(e), c: [cod(e), '<b>' + esc(e.nombre) + '</b>' + marcas(e, true), esc(e.tipo), '<span class="mono">' + fmtN(e.tMin) + ' a ' + fmtN(e.tMax) + ' °C</span>', esc(e.ubicacion || '—'),
              '<button class="btn sm pri" data-act="nuevaTemp" data-eq="' + e.id + '">Medir</button>' + accionesCatalogo('equipos', e)] };
          }), { sel: true });
      }
      if (tab === 'mes') {
        var mes = f.mes || TP.hoy().slice(0, 7), dMes = new Date(Number(mes.slice(0, 4)), Number(mes.slice(5, 7)), 0).getDate();
        var eqsM = act(S.D.equipos).filter(function (e) { return !f.eq || e.id === f.eq; }).sort(alfa);
        if (!eqsM.length) return empty('Registre equipos para visualizar la matriz mensual.');
        var lects = act(S.D.temperaturas).filter(function (t) { return String(t.fecha).indexOf(mes) === 0; });
        var hdrs = [{ h: 'Equipo' }, { h: 'Rango' }];
        for (var d = 1; d <= dMes; d++) hdrs.push({ h: String(d), c: 'num' });
        var rowsM = eqsM.map(function (e) {
          var cs = ['<b>' + esc(e.nombre) + '</b>', '<span class="mono sub">' + fmtN(e.tMin) + '..' + fmtN(e.tMax) + '</span>'];
          for (var d2 = 1; d2 <= dMes; d2++) {
            var ff = mes + '-' + ('0' + d2).slice(-2), ls = lects.filter(function (t) { return t.equipoId === e.id && t.fecha === ff; });
            if (!ls.length) cs.push('<span class="muted">·</span>');
            else {
              var bad = ls.some(function (t) { return !t.conforme; });
              cs.push('<span class="pill ' + (bad ? 'bad' : 'ok') + '" title="' + esc(ls.map(function (t) { return t.momento + ' ' + t.hora + ': ' + t.valor + '°C'; }).join(' | ')) + '">' + ls.map(function (t) { return esc(t.valor); }).join('/') + '</span>');
            }
          }
          return { id: e.id, c: cs };
        });
        var desvs = lects.filter(function (t) { return !t.conforme; });
        return '<div class="sumbar"><div><span>Lecturas del mes</span><b>' + lects.length + '</b></div><div><span>Conformes</span><b>' + (lects.length - desvs.length) + '</b></div><div><span>Fuera de rango</span><b class="' + (desvs.length ? 'bad' : '') + '">' + desvs.length + '</b></div></div>' + tabla(hdrs, rowsM, { sel: true });
      }
      var fecha = f.fecha || TP.hoy();
      var tms = S.D.temperaturas.filter(function (t) { return (f.anul || !t.anulado) && t.fecha === fecha && (!f.eq || t.equipoId === f.eq); }).sort(porFechaDesc('creado'));
      var falt = faltantesHoy(fecha);
      var bar = falt.length ? '<div class="banner" style="background:var(--warn-soft);color:var(--warn)"><span><b>Pendientes del ' + fmtD(fecha) + ':</b> ' + falt.map(function (e) { return esc(e.nombre); }).join(', ') + '</span></div>' : '';
      if (!tms.length) return bar + empty('Sin registros de temperatura el ' + fmtD(fecha) + '.', '<button class="btn pri" data-act="nuevaTemp">Registrar temperatura</button>');
      return bar + '<p class="count">' + tms.length + ' mediciones el ' + fmtD(fecha) + '</p>' + tabla([{ h: 'Registro' }, { h: 'Equipo' }, { h: 'Momento / Hora' }, { h: 'Temperatura', c: 'num' }, { h: 'Rango' }, { h: 'Estado' }, { h: 'Acción / Obs.' }, { c: 'act' }],
        tms.map(function (t) {
          var eq = EQ(t.equipoId);
          return { id: t.id, cls: clsFila(t), c: [cod(t) + '<div class="sub">' + fmtD(t.fecha) + '</div>' + marcas(t), '<b>' + esc(eq ? eq.nombre : '(eliminado)') + '</b>', esc(t.momento) + ' · <span class="mono">' + esc(t.hora) + '</span>', eqTempBadge(eq, t.valor), eq ? '<span class="mono">' + fmtN(eq.tMin) + ' a ' + fmtN(eq.tMax) + ' °C</span>' : '—', t.conforme ? pill('Conforme', 'ok') : pill('Fuera de rango', 'bad'), esc([t.accion, t.obs].filter(Boolean).join(' · ') || '—'), accionAnular('temperaturas', t)] };
        }), { sel: true });
    }
  };
  FORMS.equipos = function (id) {
    var prev = id ? EQ(id) : null;
    var e = prev || { nombre: '', tipo: SN.TIPOS_EQ[0].k, tMin: SN.TIPOS_EQ[0].min, tMax: SN.TIPOS_EQ[0].max, ubicacion: '', obs: '' };
    openModal(prev ? 'Corregir equipo' : 'Nuevo equipo de frío', '<form id="fEq" onsubmit="return false"><div class="grid">' +
      fld('Nombre del equipo', '<input id="eq_nom" value="' + esc(e.nombre) + '" placeholder="Ej.: Cuarto frío lácteos #1">', 'span2 req') +
      fld('Tipo', '<select id="eq_tipo" data-chg="eqTipo">' + SN.TIPOS_EQ.map(function (t) { return opt(t.k, t.k, e.tipo); }).join('') + '</select>', 'span2 req') +
      fld('Temperatura mínima (°C)', '<input id="eq_tmin" type="number" step="0.1" value="' + esc(e.tMin) + '">', 'req') +
      fld('Temperatura máxima (°C)', '<input id="eq_tmax" type="number" step="0.1" value="' + esc(e.tMax) + '">', 'req') +
      fld('Ubicación en planta', '<input id="eq_ubi" value="' + esc(e.ubicacion) + '" placeholder="Ej.: Zona de recepción / Bodega">', 'span2') +
      fld('Observaciones', '<textarea id="eq_obs" rows="2">' + esc(e.obs) + '</textarea>', 'span-all') + '</div>' + motivoHTML(prev) + '</form>',
      { footer: '<button class="btn pri" data-act="guardarEq" data-id="' + (id || '') + '">Guardar equipo</button>' });
  };
  function formTemp(eqId) {
    var eqs = act(S.D.equipos).sort(alfa);
    if (!eqs.length) { toast('Primero registre un equipo en «Equipos de frío».', 'warn'); return; }
    var defEq = EQ(eqId || eqs[0].id) || eqs[0];
    openModal('Registrar temperatura', '<form id="fTmp" onsubmit="return false"><div class="grid">' +
      fld('Fecha', '<input type="date" id="tm_fecha" value="' + esc(F('temperaturas').fecha || TP.hoy()) + '">', 'req') +
      fld('Hora', '<input type="time" id="tm_hora" value="' + horaAhora() + '">', 'req') +
      fld('Equipo', '<select id="tm_eq" data-chg="tmpEq">' + eqs.map(function (e) { return opt(e.id, e.nombre + ' (' + e.tMin + ' a ' + e.tMax + ' °C)', defEq.id); }).join('') + '</select>', 'span2 req') +
      fld('Momento del día', '<select id="tm_mom">' + SN.MOMENTOS.map(function (m) { return opt(m, m, 'Inicial'); }).join('') + '</select>', 'req') +
      fld('Temperatura medida (°C)', '<input type="number" id="tm_val" step="0.1" inputmode="decimal"><small id="tm_rng">Rango: ' + fmtN(defEq.tMin) + ' a ' + fmtN(defEq.tMax) + ' °C</small>', 'req') +
      fld('Responsable', '<input id="tm_resp" value="' + esc(yo().nombre) + '">', 'span2') +
      fld('Acción correctiva (obligatoria si sale de rango)', '<input id="tm_acc" placeholder="Ej.: ajuste de termostato, traslado de producto">', 'span-all') +
      fld('Observaciones', '<textarea id="tm_obs" rows="2"></textarea>', 'span-all') + '</div></form>',
      { footer: '<button class="btn pri" data-act="guardarTemp">Guardar medición</button>' });
  }

  /* -------------------------------------------------------------------
     2. INSPECCIÓN DE VEHÍCULOS (21 puntos)
     ------------------------------------------------------------------- */
  V.vehiculos = {
    planta: true,
    shell: function () {
      var f = F();
      return head('Control sanitario', 'Inspección de vehículos', 'Lista de verificación de 21 puntos antes del despacho en vehículo propio o tercero.', '<button class="btn pri" data-act="nuevaVeh">Nueva inspección</button>') +
        '<div class="toolbar"><input type="search" class="w-search" data-f="q" value="' + esc(f.q) + '" placeholder="Placa, conductor o código" aria-label="Buscar"><label class="dt opc">Desde <input type="date" data-f="desde" value="' + esc(f.desde) + '"></label><label class="dt opc">Hasta <input type="date" data-f="hasta" value="' + esc(f.hasta) + '"></label>' + filtroAnulados(f) + '<span class="grow"></span>' + TBLBTN + '</div><div id="tbl"></div>';
    },
    table: function () {
      var f = F(), q = f.q.trim().toLowerCase();
      if (!S.D.vehiculos.length) return empty('No hay inspecciones de vehículos.', '<button class="btn pri" data-act="nuevaVeh">Registrar primera inspección</button>');
      var rows = S.D.vehiculos.filter(function (v) { return (f.anul || !v.anulado) && (!f.desde || v.fecha >= f.desde) && (!f.hasta || v.fecha <= f.hasta) && (!q || [v.codigo, v.placa, v.conductor, v.tipoVehiculo].join(' ').toLowerCase().indexOf(q) >= 0); }).sort(porFechaDesc('fecha'));
      if (!rows.length) return empty('Ninguna inspección coincide.');
      return '<p class="count">' + rows.length + ' inspecciones</p>' + tabla([{ h: 'Inspección' }, { h: 'Placa' }, { h: 'Conductor' }, { h: 'Tipo / Propiedad' }, { h: 'Temp.', c: 'num' }, { h: 'Decisión' }, { c: 'act' }],
        rows.map(function (v) {
          return { id: v.id, cls: clsFila(v), c: [cod(v) + '<div class="sub">' + fmtD(v.fecha) + ' ' + esc(v.hora || '') + '</div>' + marcas(v), '<b class="mono">' + esc(v.placa) + '</b>', esc(v.conductor || '—'), esc(v.tipoVehiculo || '') + '<div class="sub">' + esc(v.propiedad || '') + '</div>', v.temperatura !== '' && v.temperatura != null ? esc(v.temperatura) + ' °C' : '—', pill(v.decision, v.decision === 'Aceptado' ? 'ok' : v.decision === 'Rechazado' ? 'bad' : 'warn') + (v.noConformes ? '<div class="sub">' + v.noConformes + ' NC (' + v.criticos + ' crít.)</div>' : ''), '<button class="btn sm" data-act="verVeh" data-id="' + v.id + '">Ver</button>' + accionAnular('vehiculos', v)] };
        }), { sel: true });
    }
  };
  function formVeh() {
    var gr = {}; SN.CK_VEH.forEach(function (it, idx) { gr[it.g] = gr[it.g] || []; gr[it.g].push({ it: it, idx: idx }); });
    openModal('Inspección sanitaria de vehículo', '<form id="fVeh" onsubmit="return false"><div class="grid">' +
      fld('Fecha', '<input type="date" id="vh_fecha" value="' + TP.hoy() + '">', 'req') +
      fld('Hora', '<input type="time" id="vh_hora" value="' + horaAhora() + '">', 'req') +
      fld('Placa', '<input id="vh_placa" class="mono" placeholder="ABC123">', 'req') +
      fld('Conductor', '<input id="vh_cond">', 'req') +
      fld('Cédula conductor', '<input id="vh_doc">') +
      fld('Tipo vehículo', '<select id="vh_tv">' + SN.TIPOS_VEH.map(function (t) { return opt(t, t); }).join('') + '</select>') +
      fld('Propiedad', '<select id="vh_prp">' + SN.PROPIEDAD.map(function (p) { return opt(p, p); }).join('') + '</select>') +
      fld('Temperatura furgón (°C)', '<input id="vh_temp" type="number" step="0.1" placeholder="Opcional">') +
      fld('Inspector', '<input id="vh_resp" value="' + esc(yo().nombre) + '">') + '</div>' +
      '<h3 class="sec">21 puntos de verificación higiénico-sanitaria</h3><p class="hint">Si algún punto crítico está en NC, el vehículo debe marcarse como Rechazado.</p>' +
      Object.keys(gr).map(function (gNom) {
        return '<h4 style="margin:12px 0 6px">' + esc(gNom) + '</h4><div class="cks">' + gr[gNom].map(function (x) {
          var key = 'vh_' + x.idx;
          return '<div class="ck"><span class="t">' + esc(x.it.t) + (x.it.c ? ' ' + pill('Crítico', 'bad') : '') + '</span><span class="opts"><label><input type="radio" name="' + key + '" value="C" checked> C</label><label><input type="radio" name="' + key + '" value="NC"> NC</label><label><input type="radio" name="' + key + '" value="NA"> NA</label></span></div>';
        }).join('') + '</div>';
      }).join('') +
      '<div class="grid" style="margin-top:14px">' + fld('Decisión', '<select id="vh_dec">' + SN.DECISIONES.map(function (d) { return opt(d, d, 'Aceptado'); }).join('') + '</select>', 'req') +
      fld('Acción tomada (obligatoria si hay NC)', '<input id="vh_acc" placeholder="Ej.: limpieza de furgón / cambio de vehículo">', 'span2') +
      fld('Observaciones', '<textarea id="vh_obs" rows="2"></textarea>', 'span-all') + '</div></form>',
      { wide: true, footer: '<button class="btn pri" data-act="guardarVeh">Guardar inspección</button>' });
  }
  function verVeh(id) {
    var v = TP.porId(S.D.vehiculos, id); if (!v) return;
    openModal('Inspección ' + (v.codigo || ''), '<div class="sumbar"><div><span>Placa</span><b class="mono">' + esc(v.placa) + '</b></div><div><span>Fecha</span><b>' + fmtD(v.fecha) + ' ' + esc(v.hora || '') + '</b></div><div><span>Conductor</span><b>' + esc(v.conductor || '—') + '</b></div><div><span>Decisión</span><b>' + pill(v.decision, v.decision === 'Aceptado' ? 'ok' : v.decision === 'Rechazado' ? 'bad' : 'warn') + '</b></div></div>' +
      (v.accion ? '<p><b>Acción:</b> ' + esc(v.accion) + '</p>' : '') +
      '<h3 class="sec">Puntos verificados</h3>' + ckTabla(v.checks) + (v.obs ? '<p><b>Observaciones:</b> ' + esc(v.obs) + '</p>' : '') + infoRegistro(v), { wide: true });
  }

  /* -------------------------------------------------------------------
     3. RECALL Y DEVOLUCIONES
     ------------------------------------------------------------------- */
  V.recall = {
    planta: true,
    shell: function () {
      var f = F(), T = [['activos', 'Abiertos'], ['cerrados', 'Cerrados'], ['', 'Todos']];
      return head('Control sanitario', 'Recall y devoluciones', 'Gestión de retiros de mercado (Clase I, II, III), simulacros y devoluciones con seguimiento cronológico y trazabilidad.', '<button class="btn" data-act="ir" data-v="trazabilidad">Simulacro / Rastreo</button><button class="btn pri" data-act="nuevoRecall">Nuevo recall / devolución</button>') +
        '<div class="tabs" role="tablist">' + T.map(function (t) { return '<button role="tab" aria-selected="' + ((f.tab || 'activos') === t[0]) + '" data-act="rclTab" data-t="' + t[0] + '">' + t[1] + '</button>'; }).join('') + '</div>' +
        '<div class="toolbar"><select data-f="tipo"><option value="">Recall y devoluciones</option>' + opt('Recall', 'Recall') + opt('Devolución', 'Devolución') + '</select><input type="search" class="w-search" data-f="q" value="' + esc(f.q) + '" placeholder="Causa, descripción o código">' + filtroAnulados(f) + '<span class="grow"></span>' + TBLBTN + '</div><div id="tbl"></div>';
    },
    table: function () {
      var f = F(), q = f.q.trim().toLowerCase(), tab = f.tab == null ? 'activos' : f.tab;
      var rows = S.D.recalls.filter(function (r) {
        if (!f.anul && r.anulado) return false;
        if (tab === 'activos' && r.estado === 'Cerrado') return false;
        if (tab === 'cerrados' && r.estado !== 'Cerrado') return false;
        if (f.tipo && r.clase !== f.tipo) return false;
        return !q || [r.codigo, r.causa, r.descripcion].join(' ').toLowerCase().indexOf(q) >= 0;
      }).sort(porFechaDesc('fechaInicio'));
      if (!rows.length) return empty('No hay casos de recall o devolución en este filtro.');
      return '<p class="count">' + rows.length + ' casos</p>' + tabla([{ h: 'Caso' }, { h: 'Tipo / Riesgo' }, { h: 'Lotes / Origen' }, { h: 'Eficacia', c: 'num' }, { h: 'Estado' }, { c: 'act' }],
        rows.map(function (r) {
          var esRcl = r.clase === 'Recall', R = esRcl ? SN.resumenRecall(S.D, r) : null;
          var lotesTxt = esRcl ? (r.lotes || []).map(function (l) { var o = OPR(l.opId); return o ? o.lote : ''; }).filter(Boolean).join(', ') : (r.refTipo === 'PT' && OPR(r.refId) ? OPR(r.refId).lote : r.cantidad + ' u');
          return { id: r.id, cls: clsFila(r), c: [cod(r) + '<div class="sub">' + fmtD(r.fechaInicio) + ' ' + esc(r.horaInicio || '') + '</div>' + marcas(r), pill(r.clase, esRcl ? 'bad' : 'warn') + (esRcl ? '<div class="sub">Clase ' + esc(r.tipo) + (r.simulacro ? ' · Simulacro' : '') + '</div>' : '<div class="sub">' + esc(r.subtipo || '') + '</div>'), '<span class="mono">' + esc(lotesTxt || '—') + '</span><div class="sub">' + esc(r.causa) + '</div>', R ? fmtN(R.eficacia) + ' %' : '—', estPill(r.estado), '<button class="btn sm" data-act="verRecall" data-id="' + r.id + '">Seguimiento</button>' + accionAnular('recalls', r)] };
        }), { sel: true });
    }
  };
  function formRecall(pre) {
    pre = pre || {};
    var ops = act(S.D.producciones).sort(porFechaDesc('fecha'));
    var opPre = pre.lote ? ops.filter(function (o) { return o.lote === pre.lote; })[0] : null;
    openModal('Nuevo recall o devolución', '<form id="fRcl" onsubmit="return false"><div class="grid">' +
      fld('Fecha inicio', '<input type="date" id="rk_f" value="' + TP.hoy() + '">', 'req') +
      fld('Hora inicio', '<input type="time" id="rk_h" value="' + horaAhora() + '">', 'req') +
      fld('Tipo de evento', '<select id="rk_cls" data-chg="rclClase">' + opt('Recall', 'Recall (retiro de mercado)', pre.clase || 'Recall') + opt('Devolución', 'Devolución puntual', pre.clase || 'Recall') + '</select>', 'req') +
      fld('Clase de riesgo (Recall)', '<select id="rk_tipo">' + SN.CLASES.map(function (c) { return opt(c.k, c.t, 'I'); }).join('') + '</select>') +
      fld('Causa detectada', '<select id="rk_cau">' + SN.CAUSAS.map(function (c) { return opt(c, c); }).join('') + '</select>', 'span2 req') +
      fld('Origen alerta', '<select id="rk_ori">' + SN.ORIGENES.map(function (o) { return opt(o, o, pre.pqrsId ? 'PQRS recibida' : SN.ORIGENES[0]); }).join('') + '</select>') +
      '<label class="dt"><input type="checkbox" id="rk_sim"> Es un simulacro</label></div>' +
      '<div id="rk_blk_rcl" class="grid" style="margin-top:8px">' +
      fld('Lote de producto afectado', '<select id="rk_op"><option value="">Seleccione lote…</option>' + ops.map(function (o) { return opt(o.id, (o.lote || o.codigo) + ' · ' + nomRct(o.recetaId), opPre ? opPre.id : (pre.opId || '')); }).join('') + '</select>', 'span2 req') +
      fld('Coordinador', '<input id="rk_crd" value="' + esc(yo().nombre) + '">') + '</div>' +
      '<div id="rk_blk_dev" class="grid" style="margin-top:8px" hidden>' +
      fld('Subtipo', '<select id="rk_sub">' + SN.SUBTIPOS_DEV.map(function (s) { return opt(s, s); }).join('') + '</select>') +
      fld('Cliente (si aplica)', '<select id="rk_cli">' + listaOptions(S.D.clientes, pre.clienteId || '', 'Seleccione cliente…') + '</select>') +
      fld('Lote devuelto', '<select id="rk_ref"><option value="">Seleccione lote PT…</option>' + ops.map(function (o) { return opt(o.id, (o.lote || o.codigo) + ' · ' + nomRct(o.recetaId)); }).join('') + '</select>') +
      fld('Cantidad devuelta', '<input type="number" id="rk_cant" min="0.01" step="any" value="1">') +
      fld('Disposición inicial', '<select id="rk_disp">' + SN.DISPOSICIONES.map(function (d) { return opt(d, d); }).join('') + '</select>', 'span2') + '</div>' +
      '<div class="grid" style="margin-top:8px">' + fld('Descripción detallada', '<textarea id="rk_desc" rows="2" data-pqrs="' + esc(pre.pqrsId || '') + '">' + esc(pre.motivo || '') + '</textarea>', 'span-all req') + '</div></form>',
      { wide: true, footer: '<button class="btn pri" data-act="guardarRecall">Abrir caso</button>' });
  }
  function verRecall(id) {
    var r = RCL(id); if (!r) return;
    var esRcl = r.clase === 'Recall', R = esRcl ? SN.resumenRecall(S.D, r) : null, seg = r.seguimiento || [];
    var cerrado = r.estado === 'Cerrado', grupo = SN.claseDe(r);
    var firstOp = (r.lotes || [])[0] ? OPR(r.lotes[0].opId) : (r.refId ? OPR(r.refId) : null);
    openModal(r.clase + ' ' + (r.codigo || ''), (R ? '<div class="sumbar"><div><span>Producido</span><b>' + fmtN(R.producido) + '</b></div><div><span>Despachado</span><b>' + fmtN(R.despachado) + '</b></div><div><span>Localizado + Recup.</span><b>' + fmtN(R.enPlanta + R.recuperado) + '</b></div><div><span>Eficacia</span><b>' + fmtN(R.eficacia) + ' %</b></div><div><span>Estado</span><b>' + estPill(r.estado) + '</b></div></div>' : '<div class="sumbar"><div><span>Subtipo</span><b>' + esc(r.subtipo) + '</b></div><div><span>Cantidad</span><b>' + fmtN(r.cantidad) + '</b></div><div><span>Disposición</span><b>' + esc(r.disposicion) + '</b></div><div><span>Estado</span><b>' + estPill(r.estado) + '</b></div></div>') +
      '<p><b>Causa:</b> ' + esc(r.causa) + '<br><b>Descripción:</b> ' + esc(r.descripcion) + '</p>' +
      (R && R.afectados.length ? '<h3 class="sec">Clientes afectados (' + R.afectados.length + ')</h3>' + tabla([{ h: 'Cliente' }, { h: 'Unidades', c: 'num' }, { h: 'Despachos' }, { h: 'Notificado' }], R.afectados.map(function (a) { return { c: [esc(nomCli(a.clienteId)), fmtN(a.unidades), esc(a.despachos.join(', ')), R.notificados[a.clienteId] ? pill('Sí', 'ok') : pill('Pendiente', 'warn')] }; })) : '') +
      '<h3 class="sec">Bitácora de seguimiento</h3>' + (seg.length ? tabla([{ h: 'Fecha y hora' }, { h: 'Paso' }, { h: 'Detalle' }, { h: 'Registró' }], seg.map(function (a) { return { c: [fmtD(a.fecha) + ' ' + esc(a.hora || ''), pill(a.tipo, ''), esc(a.detalle || a.disposicion || ''), esc(a.nombreUsuario || a.usuario || '')] }; })) : '<p class="muted">Sin seguimientos aún.</p>') +
      (!cerrado && puedeReg('recall') ? '<h3 class="sec">Registrar avance</h3><div class="grid">' +
        fld('Paso', '<select id="sg_tp">' + SN.PASOS[grupo].map(function (p) { return opt(p, p); }).join('') + '</select>') +
        fld('Fecha', '<input type="date" id="sg_f" value="' + TP.hoy() + '">') +
        fld('Hora', '<input type="time" id="sg_h" value="' + horaAhora() + '">') +
        fld('Medio (si aplica)', '<select id="sg_m">' + SN.MEDIOS.map(function (m) { return opt(m, m); }).join('') + '</select>') +
        fld('Cliente (si aplica)', '<select id="sg_cl">' + listaOptions(S.D.clientes, r.clienteId || '', 'Opcional') + '</select>') +
        fld('Lote (si aplica)', '<select id="sg_op">' + ((r.lotes || []).map(function (l) { var o = OPR(l.opId); return o ? opt(o.id, o.lote || o.codigo) : ''; }).join('') || (firstOp ? opt(firstOp.id, firstOp.lote) : '')) + '</select>') +
        fld('Cantidad (si aplica)', '<input type="number" id="sg_q" min="0" step="any" value="0">') +
        fld('Disposición (si aplica)', '<select id="sg_dp">' + SN.DISPOSICIONES.map(function (d) { return opt(d, d, 'Destrucción'); }).join('') + '</select>') +
        fld('Detalle del avance', '<input id="sg_det" placeholder="Describa lo ejecutado (mín. 10 letras para cierre)">', 'span-all') + '</div>' : '') + infoRegistro(r),
      { wide: true, footer: !cerrado && puedeReg('recall') ? '<button class="btn pri" data-act="seguirRecall" data-id="' + r.id + '">Guardar seguimiento</button>' : '' });
  }

  /* -------------------------------------------------------------------
     4. PQRS DE CLIENTES (SLA 15 días hábiles)
     ------------------------------------------------------------------- */
  V.pqrs = {
    planta: true,
    shell: function () {
      var f = F();
      return head('Control sanitario', 'PQRS de clientes', 'Peticiones, quejas, reclamos y sugerencias con plazo legal de 15 días hábiles y seguimiento cronológico.', '<button class="btn pri" data-act="nuevaPqr">Registrar PQRS</button>') +
        '<div class="toolbar"><select data-f="estado"><option value="">Todos los estados</option>' + ['Recibida', 'En trámite', 'Respondida', 'Cerrada'].map(function (e) { return opt(e, e, f.estado); }).join('') + '</select><input type="search" class="w-search" data-f="q" value="' + esc(f.q) + '" placeholder="Cliente, asunto o código">' + filtroAnulados(f) + '<span class="grow"></span>' + TBLBTN + '</div><div id="tbl"></div>';
    },
    table: function () {
      var f = F(), q = f.q.trim().toLowerCase();
      var rows = S.D.pqrs.filter(function (p) { return (f.anul || !p.anulado) && (!f.estado || p.estado === f.estado) && (!q || [p.codigo, p.asunto, p.descripcion, p.nombre].join(' ').toLowerCase().indexOf(q) >= 0); }).sort(porFechaDesc('fechaRecibido'));
      if (!rows.length) return empty('No hay PQRS registradas.');
      return '<p class="count">' + rows.length + ' PQRS</p>' + tabla([{ h: 'PQRS' }, { h: 'Tipo / Prioridad' }, { h: 'Cliente' }, { h: 'Asunto' }, { h: 'Fecha límite' }, { h: 'Estado' }, { c: 'act' }],
        rows.map(function (p) {
          var vnc = p.estado === 'Cerrada' ? fmtD(p.fechaCierre) : vencPill(p.fechaLimite);
          return { id: p.id, cls: clsFila(p), c: [cod(p) + '<div class="sub">' + fmtD(p.fechaRecibido) + '</div>' + marcas(p), esc(p.tipo) + '<div class="sub">' + pill(p.prioridad, p.prioridad === 'Alta' ? 'bad' : '') + '</div>', '<b>' + esc(p.nombre || nomCli(p.clienteId)) + '</b>', esc(p.asunto), vnc, estPill(p.estado),
            '<button class="btn sm" data-act="verPqr" data-id="' + p.id + '">Seguimiento</button>' + (!p.anulado && p.estado !== 'Cerrada' && puedeReg('recall') ? '<button class="btn sm ghost" data-act="escalarPqr" data-id="' + p.id + '">Escalar a Recall</button>' : '') + accionAnular('pqrs', p)] };
        }), { sel: true });
    }
  };
  function formPqr() {
    var ops = act(S.D.producciones).sort(porFechaDesc('fecha'));
    openModal('Registrar PQRS', '<form id="fPqr" onsubmit="return false"><div class="grid">' +
      fld('Fecha recibido', '<input type="date" id="pq_f" value="' + TP.hoy() + '">', 'req') +
      fld('Hora', '<input type="time" id="pq_h" value="' + horaAhora() + '">') +
      fld('Tipo', '<select id="pq_tipo">' + SN.TIPOS_PQRS.map(function (t) { return opt(t, t, 'Queja'); }).join('') + '</select>', 'req') +
      fld('Canal', '<select id="pq_can">' + SN.CANALES.map(function (c) { return opt(c, c); }).join('') + '</select>', 'req') +
      fld('Cliente registrado', '<select id="pq_cli">' + listaOptions(S.D.clientes, '', 'No registrado / particular') + '</select>', 'span2') +
      fld('Nombre quien reporta', '<input id="pq_nom" placeholder="Si no es cliente registrado">') +
      fld('Contacto (tel. / correo)', '<input id="pq_con">') +
      fld('Lote relacionado (opcional)', '<select id="pq_op"><option value="">Ninguno</option>' + ops.map(function (o) { return opt(o.id, (o.lote || o.codigo) + ' · ' + nomRct(o.recetaId)); }).join('') + '</select>', 'span2') +
      fld('Asunto corto', '<input id="pq_asu">', 'span-all req') +
      fld('Descripción detallada', '<textarea id="pq_desc" rows="3"></textarea>', 'span-all req') + '</div></form>',
      { wide: true, footer: '<button class="btn pri" data-act="guardarPqr">Guardar PQRS</button>' });
  }
  function verPqr(id) {
    var p = PQR(id), cerrado = p.estado === 'Cerrada', seg = p.seguimiento || []; if (!p) return;
    openModal('PQRS ' + (p.codigo || ''), '<div class="sumbar"><div><span>Tipo</span><b>' + esc(p.tipo) + ' (' + esc(p.prioridad) + ')</b></div><div><span>Recibida</span><b>' + fmtD(p.fechaRecibido) + '</b></div><div><span>Plazo límite</span><b>' + fmtD(p.fechaLimite) + '</b></div><div><span>Estado</span><b>' + estPill(p.estado) + '</b></div></div>' +
      '<p><b>Asunto:</b> ' + esc(p.asunto) + '<br><b>Descripción:</b> ' + esc(p.descripcion) + '</p>' +
      '<h3 class="sec">Seguimiento</h3>' + (seg.length ? tabla([{ h: 'Fecha' }, { h: 'Paso' }, { h: 'Detalle' }, { h: 'Usuario' }], seg.map(function (s) { return { c: [fmtD(s.fecha) + ' ' + esc(s.hora || ''), pill(s.tipo, ''), esc(s.detalle), esc(s.nombreUsuario || s.usuario || '')] }; })) : '<p class="muted">Sin avances aún.</p>') +
      (!cerrado && puedeReg('pqrs') ? '<h3 class="sec">Registrar avance o respuesta</h3><div class="grid">' +
        fld('Tipo de avance', '<select id="pqs_tp">' + SN.PASOS.PQRS.map(function (t) { return opt(t, t); }).join('') + '</select>') +
        fld('Fecha', '<input type="date" id="pqs_f" value="' + TP.hoy() + '">') +
        fld('Hora', '<input type="time" id="pqs_h" value="' + horaAhora() + '">') +
        fld('Medio', '<select id="pqs_m">' + SN.MEDIOS.map(function (m) { return opt(m, m); }).join('') + '</select>') +
        fld('Detalle / respuesta al cliente', '<textarea id="pqs_det" rows="2" placeholder="Mínimo 10 caracteres"></textarea>', 'span-all') + '</div>' : '') + infoRegistro(p),
      { wide: true, footer: !cerrado && puedeReg('pqrs') ? '<button class="btn pri" data-act="seguirPqr" data-id="' + p.id + '">Guardar seguimiento</button>' : '' });
  }

  Object.assign(ACT_EXT, {
    tmpTab: function (b) { F('temperaturas').tab = b.dataset.t; render(); },
    rclTab: function (b) { F('recall').tab = b.dataset.t; render(); },
    nuevoEq: function () { FORMS.equipos(); },
    guardarEq: function (b) { var prev = b.dataset.id ? EQ(b.dataset.id) : null; if (guardarRegistro('equipos', { nombre: $('#eq_nom').value, tipo: $('#eq_tipo').value, tMin: $('#eq_tmin').value, tMax: $('#eq_tmax').value, ubicacion: $('#eq_ubi').value, obs: $('#eq_obs').value }, prev)) closeModal(); },
    nuevaTemp: function (b) { formTemp(b.dataset.eq || ''); },
    guardarTemp: function () { if (guardarRegistro('temperaturas', { fecha: $('#tm_fecha').value, hora: $('#tm_hora').value, equipoId: $('#tm_eq').value, momento: $('#tm_mom').value, valor: $('#tm_val').value, responsable: $('#tm_resp').value, accion: $('#tm_acc').value, obs: $('#tm_obs').value }, null)) closeModal(); },
    nuevaVeh: function () { formVeh(); },
    verVeh: function (b) { verVeh(b.dataset.id); },
    guardarVeh: function () {
      var checks = SN.CK_VEH.map(function (it, idx) {
        var chk = $('input[name="vh_' + idx + '"]:checked', $('#fVeh'));
        return { t: it.t, v: chk ? chk.value : 'C' };
      });
      if (guardarRegistro('vehiculos', { fecha: $('#vh_fecha').value, hora: $('#vh_hora').value, placa: $('#vh_placa').value, conductor: $('#vh_cond').value, documento: $('#vh_doc').value, tipoVehiculo: $('#vh_tv').value, propiedad: $('#vh_prp').value, temperatura: $('#vh_temp').value, checks: checks, decision: $('#vh_dec').value, accion: $('#vh_acc').value, inspector: $('#vh_resp').value, obs: $('#vh_obs').value }, null)) closeModal();
    },
    nuevoRecall: function () { formRecall(); },
    verRecall: function (b) { verRecall(b.dataset.id); },
    guardarRecall: function () {
      var cls = $('#rk_cls').value, oid = $('#rk_op') ? $('#rk_op').value : '';
      var rec = { clase: cls, tipo: $('#rk_tipo').value, simulacro: $('#rk_sim').checked, fechaInicio: $('#rk_f').value, horaInicio: $('#rk_h').value, causa: $('#rk_cau').value, origen: $('#rk_ori').value, pqrsId: $('#rk_desc').dataset.pqrs || '', lotes: oid ? [{ opId: oid }] : [], coordinador: $('#rk_crd') ? $('#rk_crd').value : '', subtipo: $('#rk_sub').value, clienteId: $('#rk_cli').value, refTipo: 'PT', refId: $('#rk_ref').value, cantidad: $('#rk_cant').value, disposicion: $('#rk_disp').value, descripcion: $('#rk_desc').value };
      if (guardarRegistro('recalls', rec, null)) closeModal();
    },
    seguirRecall: function (b) {
      guardar({ op: 'seguir', coll: 'recalls', id: b.dataset.id, entrada: { tipo: $('#sg_tp').value, fecha: $('#sg_f').value, hora: $('#sg_h').value, medio: $('#sg_m').value, clienteId: $('#sg_cl').value, opId: $('#sg_op').value, cantidad: $('#sg_q').value, disposicion: $('#sg_dp').value, detalle: $('#sg_det').value } });
      closeModal();
    },
    nuevaPqr: function () { formPqr(); },
    verPqr: function (b) { verPqr(b.dataset.id); },
    seguirPqr: function (b) {
      guardar({ op: 'seguir', coll: 'pqrs', id: b.dataset.id, entrada: { tipo: $('#pqs_tp').value, fecha: $('#pqs_f').value, hora: $('#pqs_h').value, medio: $('#pqs_m').value, detalle: $('#pqs_det').value } });
      closeModal();
    },
    guardarPqr: function () { if (guardarRegistro('pqrs', { fechaRecibido: $('#pq_f').value, horaRecibido: $('#pq_h').value, tipo: $('#pq_tipo').value, canal: $('#pq_can').value, clienteId: $('#pq_cli').value, nombre: $('#pq_nom').value, contacto: $('#pq_con').value, opId: $('#pq_op').value, asunto: $('#pq_asu').value, descripcion: $('#pq_desc').value }, null)) closeModal(); },
    escalarPqr: function (b) {
      var p = PQR(b.dataset.id); if (!p) return;
      var o = p.opId ? OPR(p.opId) : null;
      formRecall({ clase: 'Recall', pqrsId: p.id, opId: p.opId, lote: o ? o.lote : '', clienteId: p.clienteId, motivo: 'Escalado desde PQRS ' + (p.codigo || '') + ': ' + p.descripcion });
    }
  });
  Object.assign(CHG_EXT, {
    eqTipo: function (el) {
      var t = SN.TIPOS_EQ.filter(function (x) { return x.k === el.value; })[0];
      if (t) { $('#eq_tmin').value = t.min; $('#eq_tmax').value = t.max; }
    },
    tmpEq: function (el) { var eq = EQ(el.value); if (eq && $('#tm_rng')) $('#tm_rng').textContent = 'Rango: ' + fmtN(eq.tMin) + ' a ' + fmtN(eq.tMax) + ' °C'; },
    rclClase: function (el) { var esR = el.value === 'Recall'; $('#rk_blk_rcl').hidden = !esR; $('#rk_blk_dev').hidden = esR; }
  });

  window.ALERTAS_EXTRA = window.ALERTAS_EXTRA || [];
  window.ALERTAS_EXTRA.push(function (D, hoy) {
    var out = [];
    if (puedeVer('temperaturas')) {
      act(D.temperaturas).filter(function (t) { return t.fecha === hoy && !t.conforme; }).forEach(function (t) {
        var eq = TP.porId(D.equipos, t.equipoId);
        out.push({ k: 'bad', p: 'Temp. fuera rango', t: (eq ? eq.nombre : 'Equipo') + ' · ' + t.valor + ' °C', s: t.momento + ' del ' + fmtD(t.fecha) + (t.accion ? ' · ' + t.accion : ''), v: 'temperaturas' });
      });
    }
    if (puedeVer('recall')) {
      act(D.recalls).filter(function (r) { return r.estado !== 'Cerrado'; }).forEach(function (r) {
        out.push({ k: r.clase === 'Recall' ? 'bad' : 'warn', p: r.clase + ' abierto', t: (r.codigo || '') + ' · ' + r.causa, s: r.descripcion, v: 'recall' });
      });
    }
    if (puedeVer('pqrs')) {
      act(D.pqrs).filter(function (p) { return p.estado !== 'Cerrada'; }).forEach(function (p) {
        var d = TP.difDias(hoy, p.fechaLimite || SN.sumarHabiles(p.fechaRecibido, 15));
        if (d <= 3) out.push({ k: d < 0 ? 'bad' : 'warn', p: d < 0 ? 'PQRS vencida' : 'PQRS por vencer', t: (p.codigo || '') + ' · ' + (p.nombre || nomCli(p.clienteId)), s: p.asunto, v: 'pqrs' });
      });
    }
    return out;
  });

  window.GUIA_EXTRA = window.GUIA_EXTRA || [];
  window.GUIA_EXTRA.push({
    id: 'g-san', mod: 'temperaturas', t: 'Control sanitario',
    html: function () {
      return '<section id="g-san"><h2>Control sanitario (BPM / HACCP)</h2><ul><li><b>Temperaturas y equipos:</b> defina sus cuartos fríos, congeladores o equipos térmicos con su rango mínimo y máximo (°C). Las desviaciones alertan en rojo y exigen acción correctiva.</li><li><b>Inspección de vehículos:</b> verificación de 21 puntos higiénico-sanitarios; los ítems críticos en No Conforme rechazan automáticamente el vehículo.</li><li><b>Recall y devoluciones:</b> seguimiento de casos por lote con cálculo de eficacia y bitácora cronológica de acciones.</li><li><b>PQRS:</b> control de peticiones, quejas y reclamos con plazo legal de 15 días hábiles y escalamiento directo a Recall.</li></ul></section>';
    }
  });
})();
