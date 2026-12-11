/* =====================================================================
   TrazaPlanta · VISTAS DE COSTOS Y CONTABILIDAD DE GESTIÓN
   P&G, compras e IVA, gastos semanales/mensuales, nómina, costo por lote,
   ventas, inventario valorizado + kárdex + conteo físico + saldo inicial y cierre.
   ===================================================================== */
'use strict';
(function () {
  var CO = TP.COST; if (!CO) return;
  function mesDef() { return TP.hoy().slice(0, 7); }
  function EMP(id) { return TP.porId(S.D.empleados, id); }
  function GST(id) { return TP.porId(S.D.gastos, id); }

  /* -------------------------------------------------------------------
     1. RESUMEN FINANCIERO (P&G + LIQUIDACIÓN + PARÁMETROS)
     ------------------------------------------------------------------- */
  V.costos = {
    planta: true,
    shell: function () {
      var f = F(), mes = f.mes || mesDef();
      return head('Costos y finanzas', 'Resumen financiero y P&G', 'Estado de resultados mensual real, liquidación de inventario y ganancias, más parámetros de asignación de costos.',
        '<button class="btn" data-act="ir" data-v="cierre">Cierre de mes</button>' + (puedeReg('costos') ? '<button class="btn pri" data-act="modalRetiro">Liquidar / Retirar utilidad</button>' : '')) +
        '<div class="toolbar"><label class="dt">Mes <input type="month" data-f="mes" value="' + esc(mes) + '"></label><span class="grow"></span>' + TBLBTN + '</div><div id="tbl"></div>';
    },
    table: function () {
      var f = F(), mes = f.mes || mesDef(), E = CO.estado(S.D, mes), P = CO.params(S.D);
      var R = E.resultados, L = E.liquidacion, ps = CO.porProducto(S.D, E.desde, E.hasta).sort(function (a, b) { return b.ventas - a.ventas; });
      var aviso = (E.materiales.comprasPend ? '<div class="banner" style="background:var(--warn-soft);color:var(--warn)"><span>Hay <b>' + E.materiales.comprasPend + '</b> compras sin costo unitario este mes. Complételas en Compras e IVA.</span><button class="btn sm" data-act="ir" data-v="compras">Revisar</button></div>' : '') +
        (E.ventas.pendientes ? '<div class="banner" style="background:var(--warn-soft);color:var(--warn)"><span>Hay <b>' + E.ventas.pendientes + '</b> líneas de venta sin precio unitario. Complételas en Ventas.</span><button class="btn sm" data-act="ir" data-v="ventas">Revisar</button></div>' : '');
      var kpis = '<div class="kpis">' +
        '<div class="kpi"><span>Ventas netas</span><b>' + cop(R.ventas) + '</b><small>IVA ventas: ' + cop(E.ventas.iva) + '</small></div>' +
        '<div class="kpi"><span>Utilidad bruta</span><b class="' + (R.bruta < 0 ? 'bad' : '') + '">' + cop(R.bruta) + '</b><small>Margen bruto: ' + (R.margenBruto != null ? fmtN(R.margenBruto) + ' %' : '—') + '</small></div>' +
        '<div class="kpi"><span>Resultado operacional</span><b class="' + (R.operacional < 0 ? 'bad' : '') + '">' + cop(R.operacional) + '</b><small>Después de gastos y mermas</small></div>' +
        '<div class="kpi"><span>Inventario final valorizado</span><b>' + cop(L.kardexFinal) + '</b><small>MP ' + cop(L.kardexFinalMP) + ' · PT ' + cop(L.kardexFinalPT) + '</small></div></div>';

      var pyp = '<section class="card"><header><h2>Estado de resultados · ' + esc(mes) + '</h2>' + (E.cerrado ? pill('Mes cerrado', 'ok') : pill('Mes abierto', 'info')) + '</header>' +
        tabla([{ h: 'Concepto' }, { h: 'Valor', c: 'num' }], [
          ['Ingresos por ventas (sin IVA)', cop(R.ventas)],
          ['(−) Costo de ventas', cop(R.costoVentas)],
          ['<b>(=) Utilidad bruta</b>', '<b>' + cop(R.bruta) + '</b>'],
          ['(−) Mano de obra y CIF no absorbidos', cop(R.noAbsorbido)],
          ['(−) Gastos de administración', cop(R.adm)],
          ['(−) Gastos de ventas y salidas sin cobro', cop(R.ven)],
          ['(−) Mermas y bajas del periodo', cop(R.perdidas)],
          ['<b>(=) Utilidad / pérdida operacional</b>', '<b class="' + (R.operacional < 0 ? 'bad' : '') + '">' + cop(R.operacional) + '</b>']
        ].map(function (x) { return { c: x }; })) + '</section>';

      var liq = '<section class="card"><header><h2>Liquidación y arrastre de capital</h2></header><div class="bd">' +
        '<div class="kvs">' +
        '<div><span>Inventario inicial (MP + PT)</span>' + cop(L.kardexInicial) + '</div>' +
        '<div><span>Compras del mes</span>' + cop(E.materiales.compras) + '</div>' +
        '<div><span>Utilidad acumulada anterior</span>' + cop(L.saldoUtilidadAnterior) + '</div>' +
        '<div><span>Utilidad bruta del mes</span>' + cop(L.utilidadBruta) + '</div>' +
        '<div><span>Utilidad retirada / entregada</span>' + cop(L.utilidadRetirada) + '</div>' +
        '<div><span>Saldo de utilidad para el próximo mes</span><b>' + cop(L.saldoUtilidadProximoMes) + '</b></div>' +
        '<div><span>Inventario final (MP + PT)</span><b>' + cop(L.kardexFinal) + '</b></div>' +
        '<div><span>Total activo + utilidad proyectada</span><b>' + cop(L.saldoTotalProximoMes) + '</b></div></div>' +
        '</div></section>';

      var params = '<section class="card" style="margin-top:18px"><header><h2>Parámetros de asignación de costos</h2></header><div class="bd"><form id="fAj" onsubmit="return false"><div class="grid">' +
        fld('Método de reparto de MOD y CIF', '<select id="aj_met">' + CO.METODOS.map(function (m) { return opt(m.k, m.t, P.metodo); }).join('') + '</select>', 'span2') +
        fld('Capacidad normal mensual (' + (CO.metodo(P.metodo).u || 'N/A') + ')', '<input type="number" id="aj_cap" min="0" step="any" value="' + esc(P.capacidad) + '"><small>0 = absorber 100% en la producción real.</small>') +
        fld('Factor prestacional defecto (%)', '<input type="number" id="aj_fac" min="0" max="100" step="any" value="' + esc(P.factor) + '">') +
        fld('Horas contratadas/mes defecto', '<input type="number" id="aj_hm" min="1" max="400" step="any" value="' + esc(P.horasMes) + '">') +
        '<label class="dt" style="align-self:end;padding-bottom:8px"><input type="checkbox" id="aj_iva"' + (P.ivaAlCosto ? ' checked' : '') + '> Sumar IVA de compras al costo del insumo</label>' +
        '</div>' + (puedeEditar() && puedeReg('costos') ? '<div class="vh-a" style="margin-top:12px"><button class="btn pri" data-act="guardarAjustes">Guardar parámetros</button></div>' : '') + '</form></div></section>';

      var prodTbl = ps.length ? '<section class="card" style="margin-top:18px"><header><h2>Rentabilidad por producto · ' + esc(mes) + '</h2></header>' +
        tabla([{ h: 'Producto' }, { h: 'Producido', c: 'num' }, { h: 'Costo unit.', c: 'num' }, { h: 'Vendido', c: 'num' }, { h: 'Ventas netas', c: 'num' }, { h: 'Margen', c: 'num' }],
          ps.map(function (p) {
            return { id: p.recetaId, c: ['<b>' + esc(nomRct(p.recetaId)) + '</b>', fmtN(p.unidades), p.unidades ? copU(p.unit) : '—', fmtN(p.vendidas), cop(p.ventas), p.margen != null ? pill(fmtN(p.margen) + ' %', p.margen >= 25 ? 'ok' : p.margen >= 10 ? 'warn' : 'bad') : '—'] };
          }), { sel: true }) + '</section>' : '';

      return aviso + kpis + '<div class="cols2">' + pyp + liq + '</div>' + prodTbl + params;
    }
  };

  /* -------------------------------------------------------------------
     2. COMPRAS E IVA
     ------------------------------------------------------------------- */
  V.compras = {
    planta: true,
    shell: function () {
      var f = F(), mes = f.mes || mesDef();
      return head('Costos y finanzas', 'Compras e IVA', 'Costeo de recepciones de insumos e IVA soportado. Registre el precio unitario de las compras pendientes.',
        (puedeReg('costos') ? '<button class="btn" data-act="modalSaldoIni">Registrar saldo inicial</button>' : '')) +
        '<div class="toolbar"><label class="dt">Mes <input type="month" data-f="mes" value="' + esc(mes) + '"></label><select data-f="prv"><option value="">Todos los proveedores</option>' + act(S.D.proveedores).sort(alfa).map(function (p) { return opt(p.id, p.nombre, f.prv); }).join('') + '</select><span class="grow"></span>' + TBLBTN + '</div><div id="tbl"></div>';
    },
    table: function () {
      var f = F(), mes = f.mes || mesDef(), list = CO.compras(S.D, mes + '-01', CO.finMes(mes)).filter(function (c) { return !f.prv || c.r.proveedorId === f.prv; });
      if (!list.length) return empty('No hay recepciones en ' + mes + '.');
      var sub = list.reduce(function (s, c) { return s + c.subtotal; }, 0), iva = list.reduce(function (s, c) { return s + c.iva; }, 0), tot = sub + iva;
      return '<div class="sumbar"><div><span>Compras</span><b>' + list.length + '</b></div><div><span>Subtotal compras</span><b>' + cop(sub) + '</b></div><div><span>IVA compras</span><b>' + cop(iva) + '</b></div><div><span>Total facturado</span><b>' + cop(tot) + '</b></div></div>' +
        tabla([{ h: 'Ingreso' }, { h: 'Insumo y lote' }, { h: 'Proveedor' }, { h: 'Cantidad', c: 'num' }, { h: 'Costo unit.', c: 'num' }, { h: 'IVA', c: 'num' }, { h: 'Total', c: 'num' }, { c: 'act' }],
          list.map(function (c) {
            var r = c.r, m = INS(r.insumoId), p = PRV(r.proveedorId);
            return { id: r.id, c: [cod(r) + '<div class="sub">' + fmtD(r.fecha) + (r.factura ? ' · ' + esc(r.factura) : '') + '</div>', '<b>' + esc(m ? m.nombre : '') + '</b><div class="sub mono">' + esc(r.loteInterno) + '</div>', esc(p ? p.nombre : '—'), fmtN(r.cantidad) + ' ' + esc(m ? m.unidad : ''), r.sinCosto ? pill('Sin costo', 'info') : c.pendiente ? pill('Pendiente', 'warn') : copU(r.costoUnitario), fmtN(r.ivaPct) + '% (' + cop(c.iva) + ')', '<b>' + cop(c.total) + '</b>', puedeReg('costos') ? '<button class="btn sm pri" data-act="costearModal" data-id="' + r.id + '">' + (c.pendiente ? 'Poner costo' : 'Ajustar') + '</button>' : ''] };
          }), { sel: true });
    }
  };

  /* -------------------------------------------------------------------
     3. GASTOS MENSUALES (CON SEMANAS Y RANGO)
     ------------------------------------------------------------------- */
  V.gastos = {
    planta: true,
    shell: function () {
      var f = F(), mes = f.mes || mesDef(), sems = CO.semanasMes(mes);
      return head('Costos y finanzas', 'Gastos mensuales y semanales', 'Servicios públicos, arriendo, mantenimiento, aseo y gastos administrativos/ventas. Se imputan al periodo seleccionado.', '<button class="btn pri" data-act="nuevoGasto">Registrar gasto</button>') +
        '<div class="toolbar"><label class="dt">Mes <input type="month" data-f="mes" value="' + esc(mes) + '"></label><select data-f="periodo"><option value="">Todo el mes</option>' + sems.map(function (s) { return opt(s.desde + '|' + s.hasta, 'Semana ' + s.n + ' (' + fmtD(s.desde) + ' – ' + fmtD(s.hasta) + ')', f.periodo); }).join('') + '</select><select data-f="cat"><option value="">Todas las categorías</option>' + Object.keys(CO.CLASES).map(function (k) { return opt(k, CO.CLASES[k], f.cat); }).join('') + '</select>' + filtroAnulados(f) + '<span class="grow"></span>' + TBLBTN + '</div><div id="tbl"></div>';
    },
    table: function () {
      var f = F(), mes = f.mes || mesDef();
      var rSel = f.periodo ? f.periodo.split('|') : null;
      var rows = S.D.gastos.filter(function (g) {
        if (!f.anul && g.anulado) return false;
        var pg = CO.periodoGasto(g);
        if (pg.mes !== mes) return false;
        if (rSel && (pg.hasta < rSel[0] || pg.desde > rSel[1])) return false;
        var rb = CO.rubro(g.rubro);
        if (f.cat && (!rb || rb.c !== f.cat)) return false;
        return true;
      }).sort(porFechaDesc('fecha'));
      if (!rows.length) return empty('No hay gastos registrados para ese periodo.', '<button class="btn pri" data-act="nuevoGasto">Registrar gasto</button>');
      var tot = act(rows).reduce(function (s, g) { return s + num(g.valor); }, 0);
      return '<div class="sumbar"><div><span>Registros</span><b>' + rows.length + '</b></div><div><span>Total gastos</span><b>' + cop(tot) + '</b></div></div>' +
        tabla([{ h: 'Código' }, { h: 'Concepto / Rubro' }, { h: 'Clase' }, { h: 'Periodo cubierto' }, { h: 'Proveedor / Factura' }, { h: 'Valor', c: 'num' }, { c: 'act' }],
          rows.map(function (g) {
            var rb = CO.rubro(g.rubro), pg = CO.periodoGasto(g);
            return { id: g.id, cls: clsFila(g), c: [cod(g) + marcas(g), '<b>' + esc(g.rubro) + '</b>' + (num(g.consumo) && rb && rb.u ? '<div class="sub">Consumo: ' + fmtN(g.consumo) + ' ' + esc(rb.u) + '</div>' : ''), pill(rb ? CO.CLASES[rb.c] : 'CIF', ''), esc(CO.rangoTxt(pg.desde, pg.hasta)), esc([g.proveedor, g.factura].filter(Boolean).join(' · ') || '—'), '<b>' + cop(g.valor) + '</b>', accionEditar('gastos', g) + accionAnular('gastos', g)] };
          }), { sel: true });
    }
  };
  FORMS.gastos = function (id) {
    var prev = id ? GST(id) : null, mes = F('gastos').mes || mesDef(), sems = CO.semanasMes(mes);
    var g = prev || { periodo: mes, desde: mes + '-01', hasta: CO.finMes(mes), rubro: CO.RUBROS[0].k, valor: '', fecha: TP.hoy(), factura: '', proveedor: '', consumo: '', obs: '' };
    var pVal = g.desde === g.periodo + '-01' && g.hasta === CO.finMes(g.periodo) ? 'mes' : 'rango';
    openModal(prev ? 'Corregir gasto' : 'Registrar gasto mensual o semanal', '<form id="fGst" onsubmit="return false"><div class="grid">' +
      fld('Mes contable', '<input type="month" id="gs_mes" data-chg="gstMes" value="' + esc(g.periodo) + '">', 'req') +
      fld('Periodo cubierto', '<select id="gs_per" data-chg="gstPer">' + opt('mes', 'Mes completo', pVal) + sems.map(function (s) { return opt(s.desde + '|' + s.hasta, 'Semana ' + s.n + ' (' + fmtD(s.desde) + '–' + fmtD(s.hasta) + ')', g.desde + '|' + g.hasta); }).join('') + opt('rango', 'Otro rango de días', pVal) + '</select>', 'span2 req') +
      fld('Desde', '<input type="date" id="gs_de" value="' + esc(g.desde) + '">') +
      fld('Hasta', '<input type="date" id="gs_ha" value="' + esc(g.hasta) + '">') +
      fld('Concepto / rubro', '<select id="gs_rub">' + CO.RUBROS.map(function (r) { return opt(r.k, r.k + ' (' + CO.CLASES[r.c] + ')', g.rubro); }).join('') + '</select>', 'span2 req') +
      fld('Valor ($ COP)', '<input type="number" id="gs_val" min="1" step="any" value="' + esc(g.valor) + '">', 'req') +
      fld('Consumo servicio (opcional)', '<input type="number" id="gs_con" min="0" step="any" value="' + esc(g.consumo || '') + '" placeholder="kWh / m³">') +
      fld('Proveedor', '<input id="gs_prv" value="' + esc(g.proveedor || '') + '">') +
      fld('Factura', '<input id="gs_fac" value="' + esc(g.factura || '') + '">') +
      fld('Fecha factura', '<input type="date" id="gs_fec" value="' + esc(g.fecha || TP.hoy()) + '">') +
      fld('Observaciones', '<textarea id="gs_obs" rows="2">' + esc(g.obs || '') + '</textarea>', 'span-all') + '</div>' + motivoHTML(prev) + '</form>',
      { wide: true, footer: '<button class="btn pri" data-act="guardarGasto" data-id="' + (id || '') + '">Guardar gasto</button>' });
  };

  /* -------------------------------------------------------------------
     4. PERSONAL Y NÓMINA
     ------------------------------------------------------------------- */
  V.personal = {
    planta: true,
    shell: function () {
      var f = F();
      return head('Costos y finanzas', 'Personal y nómina', 'Operarios directos (MOD), supervisores/calidad (MOI) y administración (ADM). Calcula costo mensual con prestaciones.', '<button class="btn pri" data-act="nuevo" data-coll="empleados">Nueva persona</button>') +
        '<div class="toolbar"><select data-f="tipo"><option value="">Todas las áreas</option>' + CO.AREAS.map(function (a) { return opt(a.k, a.t, f.tipo); }).join('') + '</select>' + filtroAnulados(f, true) + '<span class="grow"></span>' + TBLBTN + '</div><div id="tbl"></div>';
    },
    table: function () {
      var f = F(), mes = mesDef();
      var rows = S.D.empleados.filter(function (e) { return (f.anul || !e.anulado) && (!f.tipo || e.area === f.tipo); }).sort(alfa);
      if (!rows.length) return empty('No hay personal registrado.', '<button class="btn pri" data-act="nuevo" data-coll="empleados">Registrar empleado</button>');
      var P = CO.params(S.D), tot = act(rows).reduce(function (s, e) { return s + CO.costoEmpleadoMes(e, mes, P).costo; }, 0);
      return '<div class="sumbar"><div><span>Personas</span><b>' + rows.length + '</b></div><div><span>Costo nómina mensual estimado</span><b>' + cop(tot) + '</b></div></div>' +
        tabla([{ h: 'Código' }, { h: 'Nombre / Cargo' }, { h: 'Área' }, { h: 'Salario + Aux.', c: 'num' }, { h: 'Factor prest.', c: 'num' }, { h: 'Costo mes', c: 'num' }, { h: 'Ingreso / Retiro' }, { c: 'act' }],
          rows.map(function (e) {
            var ce = CO.costoEmpleadoMes(e, mes, P);
            return { id: e.id, cls: clsFila(e), c: [cod(e) + marcas(e, true), '<b>' + esc(e.nombre) + '</b><div class="sub">' + esc(e.cargo || '') + '</div>', pill(e.area, e.area === 'MOD' ? 'ok' : e.area === 'MOI' ? 'info' : ''), cop(num(e.salario) + num(e.auxTransporte)), fmtN(e.factor) + ' %', '<b>' + cop(ce.mensual) + '</b>', fmtD(e.fechaIngreso) + (e.fechaRetiro ? ' → ' + fmtD(e.fechaRetiro) : ''), accionesCatalogo('empleados', e)] };
          }), { sel: true });
    }
  };
  FORMS.empleados = function (id) {
    var prev = id ? EMP(id) : null, P = CO.params(S.D);
    var e = prev || { nombre: '', documento: '', cargo: '', area: 'MOD', salario: '', auxTransporte: 0, factor: P.factor, horasMes: P.horasMes, fechaIngreso: TP.hoy(), fechaRetiro: '', obs: '' };
    openModal(prev ? 'Editar empleado' : 'Nuevo empleado', '<form id="fEmp" onsubmit="return false"><div class="grid">' +
      fld('Nombre completo', '<input id="ep_nom" value="' + esc(e.nombre) + '">', 'span2 req') +
      fld('Documento', '<input id="ep_doc" value="' + esc(e.documento || '') + '">') +
      fld('Cargo', '<input id="ep_car" value="' + esc(e.cargo || '') + '">') +
      fld('Área contable', '<select id="ep_are">' + CO.AREAS.map(function (a) { return opt(a.k, a.t, e.area); }).join('') + '</select>', 'span2 req') +
      fld('Salario básico ($)', '<input type="number" id="ep_sal" min="1" step="any" value="' + esc(e.salario) + '">', 'req') +
      fld('Auxilio de transporte ($)', '<input type="number" id="ep_aux" min="0" step="any" value="' + esc(e.auxTransporte || 0) + '">') +
      fld('Factor prestacional (%)', '<input type="number" id="ep_fac" min="0" max="100" step="any" value="' + esc(e.factor) + '">') +
      fld('Horas contratadas/mes', '<input type="number" id="ep_hm" min="1" max="400" step="any" value="' + esc(e.horasMes) + '">') +
      fld('Fecha de ingreso', '<input type="date" id="ep_fi" value="' + esc(e.fechaIngreso) + '">', 'req') +
      fld('Fecha retiro (si aplica)', '<input type="date" id="ep_fr" value="' + esc(e.fechaRetiro || '') + '">') +
      fld('Observaciones', '<textarea id="ep_obs" rows="2">' + esc(e.obs || '') + '</textarea>', 'span-all') + '</div>' + motivoHTML(prev) + '</form>',
      { footer: '<button class="btn pri" data-act="guardarEmp" data-id="' + (id || '') + '">Guardar persona</button>' });
  };

  /* -------------------------------------------------------------------
     5. COSTO POR LOTE (ÓRDENES DE PRODUCCIÓN)
     ------------------------------------------------------------------- */
  V.costolote = {
    planta: true,
    shell: function () {
      var f = F(), mes = f.mes || mesDef();
      return head('Costos y finanzas', 'Costo real por lote', 'Desglose lote por lote: materias primas (incluidos semielaborados), empaque, mano de obra directa e indirectos de fabricación.') +
        '<div class="toolbar"><label class="dt">Mes <input type="month" data-f="mes" value="' + esc(mes) + '"></label><select data-f="rct">' + listaOptions(S.D.recetas, f.rct, 'Todas las recetas') + '</select><span class="grow"></span>' + TBLBTN + '</div><div id="tbl"></div>';
    },
    table: function () {
      var f = F(), mes = f.mes || mesDef();
      var ops = act(S.D.producciones).filter(function (o) { return !o.esSaldoInicial && CO.mesDe(o.fecha) === mes && (!f.rct || o.recetaId === f.rct); }).sort(porFechaDesc('fecha'));
      if (!ops.length) return empty('No hay órdenes de producción en ' + mes + '.');
      return '<p class="count">' + ops.length + ' lotes producidos</p>' + tabla([{ h: 'Orden / Lote' }, { h: 'Producto' }, { h: 'Producido', c: 'num' }, { h: 'MP + Emp.', c: 'num' }, { h: 'MOD + CIF', c: 'num' }, { h: 'Total lote', c: 'num' }, { h: 'Costo unit.', c: 'num' }, { c: 'act' }],
        ops.map(function (o) {
          var c = CO.op(S.D, o.id), r = RCT(o.recetaId), u = esc(unidadRct(r));
          return { id: o.id, c: [cod(o) + '<div class="sub mono">' + esc(o.lote) + '</div>', '<b>' + esc(r ? r.nombre : '') + '</b>', fmtN(o.cantidadProducida) + ' ' + u, cop(c.mp + c.ep) + (c.pend.length ? '<div class="sub">' + pill(c.pend.length + ' sin costo', 'warn') + '</div>' : ''), cop(c.mo + c.cif) + (c.sinHoras ? '<div class="sub">' + pill('Sin horas', 'warn') + '</div>' : c.sinKg ? '<div class="sub">' + pill('Sin peso kg', 'warn') + '</div>' : ''), '<b>' + cop(c.total) + '</b>', '<b>' + copU(c.unit) + '</b>', '<button class="btn sm" data-act="verOP" data-id="' + o.id + '">Detalle</button>' + (puedeEditar() && !c.cerrado ? '<button class="btn sm ghost" data-act="horasOPModal" data-id="' + o.id + '">Horas</button>' : '')] };
        }), { sel: true });
    }
  };

  /* -------------------------------------------------------------------
     6. VENTAS Y DESPACHOS VALORIZADOS
     ------------------------------------------------------------------- */
  V.ventas = {
    planta: true,
    shell: function () {
      var f = F(), mes = f.mes || mesDef();
      return head('Costos y finanzas', 'Ventas y márgenes', 'Detalle financiero de despachos: ingreso neto, IVA, costo real del lote vendido y utilidad.') +
        '<div class="toolbar"><label class="dt">Mes <input type="month" data-f="mes" value="' + esc(mes) + '"></label><select data-f="cli">' + listaOptions(S.D.clientes, f.cli, 'Todos los clientes') + '</select><select data-f="tipo"><option value="">Todos los tipos</option>' + CO.TIPOS_SALIDA.map(function (t) { return opt(t, t, f.tipo); }).join('') + '</select><span class="grow"></span>' + TBLBTN + '</div><div id="tbl"></div>';
    },
    table: function () {
      var f = F(), mes = f.mes || mesDef();
      var list = CO.salidas(S.D, mes + '-01', CO.finMes(mes)).filter(function (s) { return (!f.cli || s.d.clienteId === f.cli) && (!f.tipo || s.tipo === f.tipo); });
      if (!list.length) return empty('No hay despachos en ' + mes + '.');
      var ven = list.reduce(function (s, x) { return s + x.subtotal; }, 0), cos = list.reduce(function (s, x) { return s + x.costo; }, 0), ut = ven - cos;
      return '<div class="sumbar"><div><span>Ventas netas</span><b>' + cop(ven) + '</b></div><div><span>Costo de ventas</span><b>' + cop(cos) + '</b></div><div><span>Utilidad bruta</span><b>' + cop(ut) + '</b></div><div><span>Margen</span><b>' + (ven ? fmtN(ut / ven * 100) + ' %' : '—') + '</b></div></div>' +
        tabla([{ h: 'Despacho' }, { h: 'Cliente / Tipo' }, { h: 'Producto y lote' }, { h: 'Cant.', c: 'num' }, { h: 'Precio u.', c: 'num' }, { h: 'Venta neta', c: 'num' }, { h: 'Costo', c: 'num' }, { h: 'Utilidad', c: 'num' }, { c: 'act' }],
          list.map(function (x) {
            return { id: x.d.id + '_' + x.k, c: [cod(x.d) + '<div class="sub">' + fmtD(x.d.fecha) + (x.d.facturaVenta ? ' · ' + esc(x.d.facturaVenta) : '') + '</div>', '<b>' + esc(nomCli(x.d.clienteId)) + '</b><div class="sub">' + esc(x.tipo) + '</div>', esc(nomRct(x.recetaId)) + '<div class="sub mono">' + esc(x.o ? x.o.lote : '') + '</div>', fmtN(x.cantidad), x.venta ? (x.pendiente ? pill('Sin precio', 'warn') : copU(x.precio)) : pill(x.tipo, 'info'), cop(x.subtotal), cop(x.costo), pill(cop(x.utilidad), x.utilidad >= 0 ? 'ok' : 'bad'), x.venta && puedeReg('costos') ? '<button class="btn sm pri" data-act="precioDesModal" data-id="' + x.d.id + '">' + (x.pendiente ? 'Poner precio' : 'Precio') + '</button>' : ''] };
          }), { sel: true });
    }
  };

  /* -------------------------------------------------------------------
     7. INVENTARIO VALORIZADO, KÁRDEX Y CONTEO FÍSICO
     ------------------------------------------------------------------- */
  V.valinv = {
    planta: true,
    shell: function () {
      var f = F(), tab = f.tab || 'mp', T = [['mp', 'Materias primas valorizadas'], ['ep', 'Empaques valorizados'], ['pt', 'Productos valorizados'], ['kardex', 'Kárdex por ítem']];
      return head('Costos y finanzas', 'Inventario valorizado y kárdex', 'Valor económico real en bodega, costo promedio, kárdex histórico por movimiento, saldo inicial y ajuste por conteo físico.',
        (puedeReg('costos') ? '<button class="btn" data-act="modalSaldoIni">Saldo inicial</button>' : '') + (puedeReg('inventario') ? '<button class="btn pri" data-act="conteoFisico">Conteo físico</button>' : '')) +
        '<div class="tabs" role="tablist">' + T.map(function (t) { return '<button role="tab" aria-selected="' + (tab === t[0]) + '" data-act="valTab" data-t="' + t[0] + '">' + t[1] + '</button>'; }).join('') + '</div>' +
        '<div class="toolbar">' + (tab === 'kardex' ? '<select data-f="tipo" aria-label="Tipo"><option value="">Insumos y empaques</option>' + opt('PT', 'Productos y mezclas', f.tipo) + '</select>' + (f.tipo === 'PT' ? '<select data-f="q">' + listaOptions(S.D.recetas, f.q, 'Seleccione producto…') + '</select>' : '<select data-f="q">' + insOptions(f.q, null, 'Seleccione insumo…') + '</select>') : '<input type="search" class="w-search" data-f="q" value="' + esc(f.q) + '" placeholder="Buscar ítem o lote">') + '<span class="grow"></span>' + TBLBTN + '</div><div id="tbl"></div>';
    },
    table: function () {
      var f = F(), tab = f.tab || 'mp', INV = CO.inventario(S.D, TP.hoy());
      if (tab === 'kardex') {
        if (!f.q) return empty('Seleccione un insumo o producto arriba para ver su kárdex completo valorizado.');
        var k = f.tipo === 'PT' ? CO.kardexPT(S.D, f.q) : CO.kardex(S.D, f.q);
        var uTxt = f.tipo === 'PT' ? unidadRct(RCT(f.q)) : (INS(f.q) ? INS(f.q).unidad : '');
        return '<div class="sumbar"><div><span>Entradas</span><b>' + fmtN(k.totales.ent) + ' ' + esc(uTxt) + ' (' + cop(k.totales.entV) + ')</b></div><div><span>Salidas</span><b>' + fmtN(k.totales.sal) + ' ' + esc(uTxt) + ' (' + cop(k.totales.salV) + ')</b></div><div><span>Bajas / mermas</span><b>' + fmtN(k.totales.mer) + ' ' + esc(uTxt) + ' (' + cop(k.totales.merV) + ')</b></div><div><span>Saldo actual</span><b>' + fmtN(k.final.q) + ' ' + esc(uTxt) + ' (' + cop(k.final.v) + ')</b></div></div>' +
          (k.movimientos.length ? tabla([{ h: 'Fecha' }, { h: 'Movimiento' }, { h: 'Documento' }, { h: 'Detalle / Lote' }, { h: 'Cantidad', c: 'num' }, { h: 'Valor', c: 'num' }, { h: 'Saldo', c: 'num' }, { h: 'Saldo $', c: 'num' }],
            k.movimientos.map(function (m) {
              return { c: [fmtD(m.fecha), pill(m.tipo, m.clase === 'ent' ? 'ok' : m.clase === 'mer' ? 'bad' : 'info'), esc(m.doc || '—'), esc(m.det) + (m.lote ? ' <span class="mono sub">' + esc(m.lote) + '</span>' : ''), (m.clase === 'ent' ? '+' : '−') + fmtN(m.q) + ' ' + esc(uTxt), cop(m.valor), '<b>' + fmtN(m.saldoQ) + '</b>', '<b>' + cop(m.saldoV) + '</b>'] };
            })) : empty('Sin movimientos para este ítem.'));
      }
      if (tab === 'pt') {
        var rowsPT = INV.pt.lotes.filter(function (x) { return !f.q || [x.o.lote, nomRct(x.o.recetaId)].join(' ').toLowerCase().indexOf(f.q.toLowerCase()) >= 0; });
        if (!rowsPT.length) return '<div class="sumbar"><div><span>Valor total inventario planta</span><b>' + cop(INV.total) + '</b></div><div><span>Valor PT</span><b>' + cop(INV.pt.valor) + '</b></div></div>' + empty('Sin existencias de producto terminado.');
        return '<div class="sumbar"><div><span>Valor total MP</span><b>' + cop(INV.mp.valor) + '</b></div><div><span>Valor Empaques</span><b>' + cop(INV.ep.valor) + '</b></div><div><span>Valor Productos</span><b>' + cop(INV.pt.valor) + '</b></div><div><span>Total Inventario</span><b>' + cop(INV.total) + '</b></div></div>' +
          tabla([{ h: 'Producto / Semielaborado' }, { h: 'Lote' }, { h: 'Disponible', c: 'num' }, { h: 'Costo unit.', c: 'num' }, { h: 'Valor total', c: 'num' }],
            rowsPT.map(function (x) { var r = RCT(x.o.recetaId); return { id: x.o.id, c: ['<b>' + esc(r ? r.nombre : '') + '</b>', '<span class="mono">' + esc(x.o.lote || x.o.codigo) + '</span>', fmtN(x.q) + ' ' + esc(unidadRct(r)), copU(x.u), '<b>' + cop(x.valor) + '</b>'] }; }), { sel: true });
      }
      var G = tab === 'ep' ? INV.ep : INV.mp;
      var rowsM = G.lotes.filter(function (x) { return !f.q || [x.ins ? x.ins.nombre : '', x.r.loteInterno].join(' ').toLowerCase().indexOf(f.q.toLowerCase()) >= 0; });
      return '<div class="sumbar"><div><span>Valor ' + (tab === 'ep' ? 'empaques' : 'materias primas') + '</span><b>' + cop(G.valor) + '</b></div><div><span>Lotes con existencia</span><b>' + rowsM.length + '</b></div><div><span>Sin costo asignado</span><b class="' + (G.pendientes ? 'bad' : '') + '">' + G.pendientes + '</b></div></div>' +
        (rowsM.length ? tabla([{ h: 'Insumo' }, { h: 'Lote interno' }, { h: 'Disponible', c: 'num' }, { h: 'Costo unit.', c: 'num' }, { h: 'Valor', c: 'num' }],
          rowsM.map(function (x) { return { id: x.r.id, c: ['<b>' + esc(x.ins ? x.ins.nombre : '') + '</b>', '<span class="mono">' + esc(x.r.loteInterno) + '</span>', fmtN(x.q) + ' ' + esc(x.ins ? x.ins.unidad : ''), x.u == null ? pill('Sin costo', 'warn') : copU(x.u), '<b>' + cop(x.valor) + '</b>'] }; }), { sel: true }) : empty('Sin existencias.'));
    }
  };

  /* -------------------------------------------------------------------
     8. CIERRE DE MES
     ------------------------------------------------------------------- */
  V.cierre = {
    planta: true,
    shell: function () {
      var f = F(), mes = f.mes || mesDef();
      return head('Costos y finanzas', 'Cierre mensual de costos', 'Congela el costo de las órdenes y ventas de un mes cerrado para preservar informes contables históricos.') +
        '<div class="toolbar"><label class="dt">Mes a revisar <input type="month" data-f="mes" value="' + esc(mes) + '"></label><span class="grow"></span></div><div id="tbl"></div>';
    },
    table: function () {
      var mes = F().mes || mesDef(), E = CO.estado(S.D, mes), ci = CO.cierre(S.D, mes);
      var cis = act(S.D.cierres).sort(function (a, b) { return String(b.periodo).localeCompare(String(a.periodo)); });
      return '<section class="card" style="margin-bottom:18px"><header><h2>Estado de ' + esc(mes) + '</h2>' + (ci ? pill('Cerrado ' + esc(ci.codigo || ''), 'ok') : pill('Abierto', 'warn')) + '</header><div class="bd">' +
        '<div class="kvs"><div><span>Órdenes producidas</span>' + E.produccion.ordenes + '</div><div><span>Costo total producción</span>' + cop(E.produccion.total) + '</div><div><span>Compras pendientes de costo</span>' + E.materiales.comprasPend + '</div><div><span>Utilidad bruta</span><b>' + cop(E.resultados.bruta) + '</b></div></div>' +
        (puedeEditar() && puedeReg('costos') ? '<div class="vh-a" style="margin-top:14px">' + (ci ? '<button class="btn danger" data-act="reabrirMes" data-id="' + ci.id + '">Reabrir mes (anular cierre)</button>' : '<button class="btn pri" data-act="cerrarMes" data-mes="' + mes + '">Cerrar mes ' + esc(mes) + '</button>') + '</div>' : '') + '</div></section>' +
        (cis.length ? '<section class="card"><header><h2>Meses cerrados</h2></header>' + tabla([{ h: 'Cierre' }, { h: 'Periodo' }, { h: 'Órdenes' }, { h: 'Utilidad bruta', c: 'num' }, { h: 'Kárdex final', c: 'num' }, { h: 'Retiros', c: 'num' }],
          cis.map(function (c) { return { id: c.id, c: [cod(c), '<b>' + esc(c.periodo) + '</b>', c.resumen ? c.resumen.ordenes : '—', cop(c.utilidadBruta), cop(c.kardexFinal), cop(c.utilidadRetirada)] }; }), { sel: true }) + '</section>' : '');
    }
  };

  /* -------------------------------------------------------------------
     MODALES Y ACCIONES FINANCIERAS
     ------------------------------------------------------------------- */
  function modalConteoFisico() {
    var rs = act(S.D.recepciones).filter(function (r) { return dispLote(r) > 0; }).map(function (r) {
      var m = INS(r.insumoId);
      return { tipo: 'MP', id: r.id, nom: m ? m.nombre : '', lote: r.loteInterno, u: m ? m.unidad : '', disp: dispLote(r) };
    });
    var ops = act(S.D.producciones).filter(function (o) { return dispOP(o) > 0; }).map(function (o) {
      var r = RCT(o.recetaId);
      return { tipo: 'PT', id: o.id, nom: r ? r.nombre : '', lote: o.lote, u: unidadRct(r), disp: dispOP(o) };
    });
    var todos = rs.concat(ops);
    if (!todos.length) return toast('No hay existencias activas para contar.', 'warn');
    openModal('Conteo físico y ajuste por diferencia', '<form id="fConteo" onsubmit="return false">' +
      '<p class="hint">Escriba la cantidad física real únicamente en los lotes donde encontró faltante respecto al sistema. Se registrarán bajas automáticas por «Ajuste por conteo físico».</p>' +
      '<div class="grid">' + fld('Fecha del conteo', '<input type="date" id="ct_f" value="' + TP.hoy() + '">', 'req') + fld('Responsable', '<input id="ct_resp" value="' + esc(yo().nombre) + '">') + fld('Observación', '<input id="ct_obs" placeholder="Inventario mensual">', 'span2') + '</div>' +
      '<div class="tw" style="margin-top:12px"><table class="t"><thead><tr><th>Tipo</th><th>Ítem y lote</th><th class="num">En sistema</th><th>Conteo físico real</th></tr></thead><tbody>' +
      todos.slice(0, 80).map(function (x) {
        return '<tr class="ct-row" data-tipo="' + x.tipo + '" data-id="' + x.id + '" data-disp="' + x.disp + '"><td>' + pill(x.tipo, x.tipo === 'MP' ? 'info' : '') + '</td><td><b>' + esc(x.nom) + '</b><div class="sub mono">' + esc(x.lote) + '</div></td><td class="num">' + fmtN(x.disp) + ' ' + esc(x.u) + '</td><td><div class="qty"><input type="number" class="ct-q" min="0" max="' + x.disp + '" step="any" placeholder="' + fmtN(x.disp) + '"><span>' + esc(x.u) + '</span></div></td></tr>';
      }).join('') + '</tbody></table></div></form>',
      { wide: true, footer: '<button class="btn pri" data-act="guardarConteo">Aplicar ajustes de conteo</button>' });
  }
  function modalSaldoIni() {
    openModal('Registrar saldo inicial de apertura', '<form id="fSaldo" onsubmit="return false"><p class="hint">Permite abrir un mes con existencias previas en bodega y su costo unitario para iniciar el kárdex valorizado.</p><div class="grid">' +
      fld('Mes de apertura', '<input type="month" id="si_mes" value="' + mesDef() + '">', 'req') +
      fld('Tipo de inventario', '<select id="si_tipo" data-chg="siTipo">' + opt('MP', 'Insumo o empaque (MP)', 'MP') + opt('PT', 'Producto terminado o mezcla (PT)', 'MP') + '</select>', 'req') +
      fld('Ítem', '<select id="si_item">' + insOptions('') + '</select>', 'span2 req') +
      fld('Cantidad inicial', '<input type="number" id="si_q" min="0.001" step="any">', 'req') +
      fld('Unidad', '<input id="si_u" placeholder="kg / und / L">', 'req') +
      fld('Costo unitario ($ COP)', '<input type="number" id="si_cu" min="0" step="any" value="0">', 'req') +
      fld('Observación', '<input id="si_obs" value="Saldo inicial del kárdex">', 'span-all') + '</div></form>',
      { footer: '<button class="btn pri" data-act="guardarSaldoIni">Registrar saldo inicial</button>' });
    CHG.siTipo($('#si_tipo'));
  }

  Object.assign(ACT_EXT, {
    valTab: function (b) { F('valinv').tab = b.dataset.t; render(); },
    nuevoGasto: function () { FORMS.gastos(); },
    guardarGasto: function (b) {
      var prev = b.dataset.id ? GST(b.dataset.id) : null;
      if (guardarRegistro('gastos', { periodo: $('#gs_mes').value, desde: $('#gs_de').value, hasta: $('#gs_ha').value, rubro: $('#gs_rub').value, valor: $('#gs_val').value, consumo: $('#gs_con').value, proveedor: $('#gs_prv').value, factura: $('#gs_fac').value, fecha: $('#gs_fec').value, obs: $('#gs_obs').value }, prev)) closeModal();
    },
    guardarEmp: function (b) {
      var prev = b.dataset.id ? EMP(b.dataset.id) : null;
      if (guardarRegistro('empleados', { nombre: $('#ep_nom').value, documento: $('#ep_doc').value, cargo: $('#ep_car').value, area: $('#ep_are').value, salario: $('#ep_sal').value, auxTransporte: $('#ep_aux').value, factor: $('#ep_fac').value, horasMes: $('#ep_hm').value, fechaIngreso: $('#ep_fi').value, fechaRetiro: $('#ep_fr').value, obs: $('#ep_obs').value }, prev)) closeModal();
    },
    guardarAjustes: function () {
      guardar({ op: 'ajustar', coll: 'ajustes', id: 'parametros-costos', entrada: { metodo: $('#aj_met').value, capacidad: $('#aj_cap').value, factor: $('#aj_fac').value, horasMes: $('#aj_hm').value, ivaAlCosto: $('#aj_iva').checked } });
      toast('Parámetros de costos guardados.', 'ok');
    },
    costearModal: function (b) {
      var r = REC(b.dataset.id), m = r ? INS(r.insumoId) : null; if (!r) return;
      openModal('Costo de compra · ' + (r.codigo || ''), '<form id="fCostear" onsubmit="return false"><div class="grid">' +
        fld('Costo unitario (' + esc(m ? m.unidad : 'u') + ')', '<input type="number" id="cs_cu" min="0" step="any" value="' + esc(r.costoUnitario || '') + '">') +
        fld('IVA compra (%)', '<input type="number" id="cs_iva" min="0" max="100" step="any" value="' + esc(r.ivaPct || 0) + '">') +
        fld('Factura', '<input id="cs_fac" value="' + esc(r.factura || '') + '">') +
        '<label class="dt"><input type="checkbox" id="cs_sin"' + (r.sinCosto ? ' checked' : '') + '> Sin costo / muestra</label></div></form>',
        { footer: '<button class="btn pri" data-act="costearOP" data-id="' + r.id + '">Guardar costo</button>' });
    },
    costearOP: function (b) {
      guardar({ op: 'costear', coll: 'recepciones', id: b.dataset.id, entrada: { costoUnitario: $('#cs_cu').value, ivaPct: $('#cs_iva').value, factura: $('#cs_fac').value, sinCosto: $('#cs_sin').checked } });
      closeModal();
    },
    precioDesModal: function (b) {
      var d = TP.porId(S.D.despachos, b.dataset.id); if (!d) return;
      openModal('Precios de venta · ' + (d.codigo || ''), '<form id="fPrec" onsubmit="return false">' + fld('Factura de venta', '<input id="pr_fac" value="' + esc(d.facturaVenta || '') + '">') +
        '<div class="tw" style="margin-top:10px"><table class="t"><thead><tr><th>Producto / Lote</th><th>Cant.</th><th>Precio unitario</th><th>IVA %</th></tr></thead><tbody>' +
        (d.items || []).map(function (it, k) {
          var o = OPR(it.opId), rc = o ? RCT(o.recetaId) : null;
          return '<tr class="pr-row" data-k="' + k + '"><td><b>' + esc(rc ? rc.nombre : '') + '</b><div class="sub mono">' + esc(o ? o.lote : '') + '</div></td><td>' + fmtN(it.cantidad) + '</td><td><input type="number" class="pr-p" min="0" step="any" value="' + esc(it.precio || (rc ? rc.precioVenta : '') || '') + '"></td><td><input type="number" class="pr-i" min="0" max="100" step="any" value="' + esc(it.iva || (rc ? rc.ivaVenta : 0) || 0) + '"></td></tr>';
        }).join('') + '</tbody></table></div></form>',
        { wide: true, footer: '<button class="btn pri" data-act="guardarPrecioRct" data-id="' + d.id + '">Guardar precios</button>' });
    },
    guardarPrecioRct: function (b) {
      var items = $$('#fPrec .pr-row').map(function (tr) { return { precio: $('.pr-p', tr).value, iva: $('.pr-i', tr).value }; });
      guardar({ op: 'precio', coll: 'despachos', id: b.dataset.id, entrada: { facturaVenta: $('#pr_fac').value, items: items } });
      closeModal();
    },
    horasOPModal: function (b) {
      var o = OPR(b.dataset.id); if (!o) return;
      openModal('Horas de producción · ' + (o.codigo || ''), '<form id="fHrs" onsubmit="return false"><div class="grid">' +
        fld('Hora inicio', '<input type="time" id="hr_i" value="' + esc(o.horaInicio || '07:00') + '">', 'req') +
        fld('Hora fin', '<input type="time" id="hr_f" value="' + esc(o.horaFin || '12:00') + '">', 'req') +
        fld('Operarios', '<input type="number" id="hr_o" min="1" value="' + esc(o.operarios || 1) + '">', 'req') +
        fld('Motivo', '<input id="hr_m" value="Ajuste de horas de proceso">', 'span2') + '</div></form>',
        { footer: '<button class="btn pri" data-act="guardarHorasOP" data-id="' + o.id + '">Guardar horas</button>' });
    },
    guardarHorasOP: function (b) {
      guardar({ op: 'horasOP', coll: 'producciones', id: b.dataset.id, entrada: { horaInicio: $('#hr_i').value, horaFin: $('#hr_f').value, operarios: $('#hr_o').value, motivo: $('#hr_m').value } });
      closeModal();
    },
    conteoFisico: function () { modalConteoFisico(); },
    guardarConteo: function () {
      var items = [];
      $$('#fConteo .ct-row').forEach(function (tr) {
        var val = $('.ct-q', tr).value, disp = num(tr.dataset.disp);
        if (val !== '' && num(val) < disp) items.push({ tipo: tr.dataset.tipo, refId: tr.dataset.id, contado: num(val) });
      });
      if (!items.length) return err('Escriba una cantidad menor a la del sistema en al menos un lote para ajustar.');
      guardar({ op: 'conteo', coll: 'bajas', id: TP.uid(), entrada: { fecha: $('#ct_f').value, responsable: $('#ct_resp').value, obs: $('#ct_obs').value, items: items } });
      closeModal();
    },
    modalSaldoIni: function () { modalSaldoIni(); },
    guardarSaldoIni: function () {
      var tp = $('#si_tipo').value;
      guardar({ op: 'saldoInicial', coll: tp === 'MP' ? 'recepciones' : 'producciones', id: TP.uid(), entrada: { tipo: tp, itemId: $('#si_item').value, mes: $('#si_mes').value, cantidadReg: $('#si_q').value, unidadReg: $('#si_u').value, costoUnitario: $('#si_cu').value, obs: $('#si_obs').value } });
      closeModal();
    },
    modalRetiro: function () {
      var mes = F('costos').mes || mesDef(), E = CO.estado(S.D, mes);
      openModal('Liquidar / Retirar utilidad · ' + mes, '<form id="fRet" onsubmit="return false"><p class="hint">Utilidad bruta del mes: <b>' + cop(E.resultados.bruta) + '</b> · Acumulada disponible: <b>' + cop(E.liquidacion.saldoUtilidadAnterior + E.resultados.bruta) + '</b></p><div class="grid">' +
        fld('Utilidad retirada / entregada ($)', '<input type="number" id="rt_val" min="0" step="any" value="' + esc(E.liquidacion.utilidadRetirada || 0) + '">', 'req') + '</div></form>',
        { footer: '<button class="btn pri" data-act="guardarRetiro" data-mes="' + mes + '">Registrar retiro</button>' });
    },
    guardarRetiro: function (b) {
      guardar({ op: 'retirarUtilidad', coll: 'ajustes', id: 'parametros-costos', entrada: { mes: b.dataset.mes, utilidadRetirada: $('#rt_val').value } });
      closeModal();
    },
    cerrarMes: function (b) {
      var mes = b.dataset.mes;
      confirmBox('¿Cerrar costos del mes <b>' + esc(mes) + '</b>? No podrá modificar compras, producciones, gastos ni bajas de ese mes.', function () {
        guardar({ op: 'crear', coll: 'cierres', rec: { id: TP.uid(), periodo: mes, obs: 'Cierre mensual de costos.' } });
      }, 'Cerrar mes');
    },
    reabrirMes: function (b) {
      confirmBox('¿Reabrir este mes cerrado? Podrá volver a modificar registros de ese periodo.', function (mot) {
        guardar({ op: 'anular', coll: 'cierres', id: b.dataset.id, motivo: mot });
      }, 'Reabrir mes', 'Motivo');
    }
  });

  Object.assign(CHG_EXT, {
    gstPer: function (el) {
      var v = el.value, mes = $('#gs_mes').value || mesDef();
      if (v === 'mes') { $('#gs_de').value = mes + '-01'; $('#gs_ha').value = CO.finMes(mes); }
      else if (v.indexOf('|') > 0) { var p = v.split('|'); $('#gs_de').value = p[0]; $('#gs_ha').value = p[1]; }
    },
    gstMes: function (el) {
      var m = el.value; if (!CO.esMes(m)) return;
      $('#gs_de').value = m + '-01'; $('#gs_ha').value = CO.finMes(m);
    },
    siTipo: function (el) {
      if (el.value === 'PT') { $('#si_item').innerHTML = listaOptions(S.D.recetas, '', 'Seleccione producto o mezcla…'); $('#si_u').value = 'und'; }
      else { $('#si_item').innerHTML = insOptions(''); $('#si_u').value = 'kg'; }
    }
  });

  window.GUIA_EXTRA = window.GUIA_EXTRA || [];
  window.GUIA_EXTRA.push({
    id: 'g-costos', mod: 'costos', t: 'Costos y finanzas',
    html: function () {
      return '<section id="g-costos"><h2>Costos y contabilidad de gestión</h2><ul><li><b>Privacidad por usuario:</b> solo los usuarios con permiso en Costos ven precios de compra, nómina, ventas, márgenes y P&G.</li><li><b>Métodos de asignación:</b> elija asignar MOD y CIF por <b>kilos producidos</b> (recomendado), por <b>horas de proceso</b> o por <b>costo de materiales</b>.</li><li><b>Kárdex y conteo físico:</b> consulte la trazabilidad económica de cada insumo y producto (incluido el arrastre de semielaborados) y ajuste diferencias con Conteo físico.</li></ul></section>';
    }
  });
})();
