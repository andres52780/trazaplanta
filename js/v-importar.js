/* =====================================================================
   TrazaPlanta · IMPORTAR / MIGRAR DESDE EXCEL (.xlsx / .csv)
   ---------------------------------------------------------------------
   - Descarga la plantilla oficial multi-hoja (.xlsx) para clientes / IA.
   - Copia un prompt listo para ChatGPT / Gemini / Claude para transformar
     exportaciones de software contable (Siigo, Alegra, World Office, etc.).
   - Lee archivos .xlsx y .csv 100 % en el navegador, previsualiza por hoja
     y carga en bloques directos al servidor en orden topológico.
   ===================================================================== */
'use strict';

var IMP = { archivo: '', bloques: [], subiendo: false, progreso: '', resultado: null, csvColl: 'insumos', omitirExist: true, verGuia: false };

var IMP_META = [
  { coll: 'insumos', hoja: 'Insumos', tit: 'Materias primas e insumos', aliasHoja: ['insumos', 'materias primas', 'materias primas e insumos', 'inventario inicial mp', 'mp'] },
  { coll: 'proveedores', hoja: 'Proveedores', tit: 'Proveedores', aliasHoja: ['proveedores', 'terceros proveedores'] },
  { coll: 'clientes', hoja: 'Clientes', tit: 'Clientes', aliasHoja: ['clientes', 'terceros clientes'] },
  { coll: 'recetas', hoja: 'Recetas', tit: 'Recetas y productos', aliasHoja: ['recetas', 'productos', 'recetas y productos', 'fichas tecnicas'] },
  { coll: 'recepciones', hoja: 'Recepciones', tit: 'Recepciones / compras / saldos MP', aliasHoja: ['recepciones', 'compras', 'ingresos', 'entradas', 'saldos mp'] },
  { coll: 'producciones', hoja: 'Produccion', tit: 'Producción / saldos PT', aliasHoja: ['produccion', 'ordenes de produccion', 'op', 'saldos pt'] },
  { coll: 'despachos', hoja: 'Despachos', tit: 'Despachos / ventas', aliasHoja: ['despachos', 'ventas', 'salidas', 'remisiones'] },
  { coll: 'pedidos', hoja: 'Pedidos', tit: 'Pedidos de clientes', aliasHoja: ['pedidos', 'ordenes de pedido'] }
];

var IMP_COLS = {
  insumos: {
    nombre: ['nombre', 'insumo', 'materia prima', 'descripcion', 'item'],
    tipo: ['tipo', 'categoria', 'clase'],
    unidad: ['unidad', 'um', 'u m', 'unidad de medida'],
    stockMin: ['stock minimo', 'minimo', 'stock min'],
    almacenamiento: ['almacenamiento', 'bodega', 'conservacion'],
    alergenos: ['alergenos', 'alergeno'],
    especificacion: ['especificacion', 'ficha', 'especificaciones', 'observaciones'],
    categoriaCalidad: ['categoria calidad', 'categoria de calidad', 'grupo calidad']
  },
  proveedores: {
    nombre: ['nombre', 'proveedor', 'razon social'],
    nit: ['nit', 'documento', 'identificacion', 'rut'],
    contacto: ['contacto', 'persona de contacto', 'asesor'],
    telefono: ['telefono', 'celular', 'tel'],
    correo: ['correo', 'email', 'correo electronico'],
    ciudad: ['ciudad', 'municipio'],
    estado: ['estado'],
    obs: ['observaciones', 'notas', 'obs']
  },
  clientes: {
    nombre: ['nombre', 'cliente', 'razon social'],
    nit: ['nit', 'documento', 'identificacion'],
    contacto: ['contacto', 'persona de contacto'],
    telefono: ['telefono', 'celular', 'tel'],
    correo: ['correo', 'email', 'correo electronico'],
    direccion: ['direccion', 'dir'],
    obs: ['observaciones', 'notas', 'obs']
  },
  recetas: {
    nombre: ['producto', 'nombre', 'receta'],
    presentacion: ['presentacion', 'empaque comercial'],
    destino: ['destino', 'tipo producto'],
    unidad: ['unidad', 'um'],
    rendimiento: ['rinde por tanda', 'rendimiento', 'rinde', 'cantidad por tanda'],
    vidaUtil: ['vida util dias', 'vida util', 'dias vida util'],
    almacenamiento: ['almacenamiento', 'conservacion'],
    ingredientes: ['ingredientes insumo cantidad', 'ingredientes', 'ingredientes por tanda', 'formula'],
    empaques: ['empaques empaque und por empaque', 'empaques', 'material de empaque'],
    precioVenta: ['precio venta', 'precio', 'precio unitario'],
    ivaVenta: ['iva venta', 'iva'],
    obs: ['observaciones', 'notas', 'obs']
  },
  recepciones: {
    fecha: ['fecha', 'fecha ingreso', 'fecha compra', 'fecha recepcion'],
    insumo: ['insumo', 'materia prima', 'codigo insumo', 'producto', 'item'],
    proveedor: ['proveedor', 'tercero'],
    loteProveedor: ['lote proveedor', 'lote prov', 'lote'],
    loteInterno: ['lote interno'],
    cantidad: ['cantidad', 'cant'],
    fechaFab: ['fecha fabricacion', 'fabricacion'],
    fechaVenc: ['fecha vencimiento', 'vencimiento', 'vence'],
    factura: ['factura', 'numero factura', 'documento', 'remision'],
    temperatura: ['temperatura c', 'temperatura', 'temp'],
    estado: ['estado', 'estado del lote'],
    costoUnitario: ['costo unitario', 'costo', 'valor unitario', 'precio unitario'],
    ivaPct: ['iva', 'iva pct', 'porcentaje iva'],
    esSaldoInicial: ['saldo inicial', 'es saldo inicial'],
    recibio: ['recibio', 'responsable'],
    obs: ['observaciones', 'notas', 'obs']
  },
  producciones: {
    fecha: ['fecha', 'fecha produccion'],
    producto: ['producto', 'receta', 'codigo producto'],
    tandas: ['tandas', 'baches', 'lotes'],
    cantidadProducida: ['cantidad producida', 'cantidad', 'unidades producidas', 'unidades'],
    merma: ['merma', 'desperdicio'],
    lote: ['lote', 'lote pt', 'lote producto'],
    fechaVenc: ['fecha vencimiento', 'vencimiento', 'vence'],
    esSaldoInicial: ['saldo inicial', 'es saldo inicial'],
    costoInicialUnit: ['costo unitario inicial', 'costo inicial', 'costo unitario'],
    responsable: ['responsable', 'operario'],
    obs: ['observaciones', 'notas', 'obs']
  },
  despachos: {
    fecha: ['fecha', 'fecha despacho', 'fecha venta'],
    cliente: ['cliente', 'tercero'],
    producto: ['producto', 'receta', 'item'],
    cantidad: ['cantidad', 'unidades', 'cant'],
    lote: ['lote', 'lote producto'],
    remision: ['remision', 'numero remision'],
    facturaVenta: ['factura venta', 'factura', 'numero factura'],
    tipoSalida: ['tipo salida', 'tipo'],
    placa: ['placa', 'vehiculo'],
    conductor: ['conductor', 'transportador'],
    temperatura: ['temperatura c', 'temperatura', 'temp'],
    responsable: ['responsable'],
    obs: ['observaciones', 'notas', 'obs']
  },
  pedidos: {
    fechaPedido: ['fecha pedido', 'fecha del pedido', 'fecha'],
    fechaEntrega: ['fecha entrega', 'fecha de entrega', 'entrega'],
    cliente: ['cliente'],
    producto: ['producto', 'receta'],
    cantidad: ['cantidad', 'unidades', 'cant'],
    nota: ['nota', 'observaciones', 'obs'],
    recibio: ['recibio', 'tomo el pedido', 'vendedor']
  }
};

function limpiarCab(s) {
  return TP.normTexto(String(s || '').replace(/[*()°%.:;/-]+/g, ' '));
}

function detectarCollHoja(nombreHoja) {
  var k = limpiarCab(nombreHoja);
  if (!k || k === 'instrucciones' || k === 'ejemplos' || k === 'ejemplo' || k === 'guia') return null;
  for (var i = 0; i < IMP_META.length; i++) {
    if (IMP_META[i].aliasHoja.indexOf(k) >= 0) return IMP_META[i].coll;
  }
  for (var j = 0; j < IMP_META.length; j++) {
    for (var a = 0; a < IMP_META[j].aliasHoja.length; a++) {
      if (k.indexOf(IMP_META[j].aliasHoja[a]) >= 0) return IMP_META[j].coll;
    }
  }
  return null;
}

function mapearFilasHoja(coll, filas) {
  if (!filas || filas.length < 2) return [];
  var mapa = IMP_COLS[coll]; if (!mapa) return [];
  // Buscar la fila de encabezados (fila 0, o la primera que coincida con >= 2 columnas conocidas)
  var hdrIdx = 0, mejorMatch = -1, mejorMapa = {};
  for (var r = 0; r < Math.min(5, filas.length); r++) {
    var row = filas[r] || [], colToKey = {}, hits = 0;
    for (var c = 0; c < row.length; c++) {
      var h = limpiarCab(row[c]);
      if (!h) continue;
      var keys = Object.keys(mapa);
      for (var k = 0; k < keys.length; k++) {
        var campo = keys[k], als = mapa[campo];
        if (als.indexOf(h) >= 0) { if (colToKey[c] === undefined) { colToKey[c] = campo; hits++; } break; }
      }
    }
    if (hits > mejorMatch) { mejorMatch = hits; hdrIdx = r; mejorMapa = colToKey; }
  }
  if (mejorMatch < 1) return [];
  var out = [];
  for (var i = hdrIdx + 1; i < filas.length; i++) {
    var fr = filas[i] || [];
    if (!fr.some(function (x) { return String(x || '').trim() !== ''; })) continue;
    var obj = { _fila: i + 1 };
    var tieneAlgo = false;
    Object.keys(mejorMapa).forEach(function (ci) {
      var v = fr[Number(ci)];
      if (v != null && String(v).trim() !== '') { obj[mejorMapa[ci]] = String(v).trim(); tieneAlgo = true; }
    });
    if (tieneAlgo) out.push(obj);
  }
  return out;
}

function promptParaIA() {
  var lineas = [
    'Necesito migrar los datos de mi empresa (exportados desde mi sistema contable / Excel) al formato oficial de Excel (.xlsx) de TrazaPlanta.',
    'Genera un archivo Excel (.xlsx) con EXACTAMENTE las hojas que apliquen de esta lista (sin cambiar los nombres de hoja ni los encabezados de la fila 1):',
    ''
  ];
  TPXLSX.PLANTILLA_ESQ.forEach(function (def) {
    lineas.push('Hoja "' + def.hoja + '":');
    lineas.push('  Columnas: ' + def.cols.join(' | '));
  });
  lineas.push('');
  lineas.push('REGLAS OBLIGATORIAS:');
  lineas.push('1. Todas las fechas en formato AAAA-MM-DD (ejemplo: 2026-12-11).');
  lineas.push('2. Tipos válidos en Insumos: Materia prima (MP), Aditivo o ingrediente menor (AD), Empaque primario (EP), Empaque secundario (ES), Otro insumo (OI).');
  lineas.push('3. Unidades válidas: kg, g, L, mL, und.');
  lineas.push('4. En Recepciones, Produccion, Despachos y Pedidos, usa EXACTAMENTE el mismo Nombre de Insumo, Proveedor, Cliente o Producto que en las hojas maestras.');
  lineas.push('5. Para cargar saldos iniciales de inventario sin proveedor o sin descontar materias primas, pon "Sí" en la columna "Saldo inicial".');
  lineas.push('6. En Recetas, escribe Ingredientes así: "Harina de trigo: 3.5; Sal: 0.1" y Empaques así: "Bolsa 20x30: 10".');
  lineas.push('7. No agregues filas de totales, subtítulos ni celdas combinadas. Los datos deben empezar en la fila 2 de cada hoja.');
  return lineas.join('\n');
}

V.importar = {
  planta: true,
  shell: function () {
    var guiaHtml = '';
    if (IMP.verGuia) {
      guiaHtml = '<div class="tw" style="margin-top:12px">' + tabla(
        [{ h: 'Hoja Excel' }, { h: 'Columnas exactas (fila 1)' }],
        TPXLSX.PLANTILLA_ESQ.map(function (d) { return { c: ['<b>' + esc(d.hoja) + '</b>', '<span class="sub">' + esc(d.cols.join(' · ')) + '</span>'] }; })
      ) + '</div>';
    }
    var bloqHtml = '';
    if (IMP.bloques.length) {
      var totSel = IMP.bloques.filter(function (b) { return b.sel; }).reduce(function (s, b) { return s + b.filas.length; }, 0);
      bloqHtml = '<section class="card" style="margin-bottom:16px"><header><h2>Paso 3 · Vista previa: ' + esc(IMP.archivo) + '</h2>' + pill(totSel + ' filas listas', totSel ? 'ok' : 'warn') + '</header><div class="bd">' +
        '<p class="hint">Los datos se cargan en orden automático (catálogos primero, luego movimientos) y se guardan inmediatamente en Google Sheets.</p>' +
        '<label class="dt" style="margin-bottom:12px;display:inline-flex"><input type="checkbox" data-chg="impOmitir"' + (IMP.omitirExist ? ' checked' : '') + '> Omitir Insumos, Proveedores, Clientes y Recetas que ya existan en la planta (evita duplicados)</label>' +
        '<div class="tw">' + tabla(
          [{ h: 'Cargar' }, { h: 'Módulo / Hoja' }, { h: 'Filas detectadas', c: 'num' }, { h: 'Ejemplo de primeras filas' }],
          IMP.bloques.map(function (b, idx) {
            var meta = IMP_META.filter(function (m) { return m.coll === b.coll; })[0] || { tit: b.coll };
            var muestra = b.filas.slice(0, 3).map(function (r) {
              var k = r.nombre || r.insumo || r.producto || r.cliente || '';
              var extra = r.cantidad ? ' × ' + r.cantidad : (r.cantidadProducida ? ' × ' + r.cantidadProducida : (r.unidad ? ' (' + r.unidad + ')' : ''));
              return (r.fecha ? r.fecha + ' · ' : '') + k + extra;
            }).join(' | ');
            return {
              c: [
                '<input type="checkbox" data-chg="impSelBloque" data-idx="' + idx + '"' + (b.sel ? ' checked' : '') + (IMP.subiendo ? ' disabled' : '') + '>',
                '<b>' + esc(meta.tit) + '</b><div class="sub">Hoja «' + esc(b.hoja) + '»</div>',
                '<b>' + b.filas.length + '</b>',
                '<span class="sub">' + esc(muestra) + (b.filas.length > 3 ? ' …' : '') + '</span>'
              ]
            };
          })
        ) + '</div>' +
        (IMP.progreso ? '<div style="margin-top:12px;padding:10px 12px;border-radius:8px;background:var(--pri-soft);color:var(--pri-dark);font-weight:500">' + esc(IMP.progreso) + '</div>' : '') +
        '<div style="display:flex;gap:10px;flex-wrap:wrap;margin-top:14px">' +
        '<button class="btn pri" data-act="impEjecutar"' + (IMP.subiendo || !totSel ? ' disabled' : '') + '>' + (IMP.subiendo ? 'Cargando en el servidor…' : 'Cargar ahora en el servidor (' + totSel + ' filas)') + '</button>' +
        '<button class="btn ghost" data-act="impLimpiar"' + (IMP.subiendo ? ' disabled' : '') + '>Cambiar archivo</button>' +
        '</div></div></section>';
    }

    var resHtml = '';
    if (IMP.resultado) {
      var R = IMP.resultado;
      resHtml = '<section class="card"><header><h2>Resultado de la migración</h2>' + pill(R.creados + ' cargados', R.errores.length ? 'warn' : 'ok') + '</header><div class="bd">' +
        '<div class="kpis" style="margin-bottom:14px">' +
        '<div class="kpi"><span>Registros cargados</span><b>' + R.creados + '</b><small>guardados en el servidor</small></div>' +
        '<div class="kpi"><span>Ya existentes (omitidos)</span><b>' + R.omitidos + '</b><small>no se duplicaron</small></div>' +
        '<div class="kpi"><span>Filas con novedad</span><b class="' + (R.errores.length ? 'bad' : '') + '">' + R.errores.length + '</b><small>' + (R.errores.length ? 'revisar abajo' : 'sin errores') + '</small></div></div>' +
        '<div class="tw">' + tabla(
          [{ h: 'Hoja' }, { h: 'Cargados', c: 'num' }, { h: 'Omitidos', c: 'num' }, { h: 'Errores', c: 'num' }],
          R.porHoja.map(function (h) { return { c: ['<b>' + esc(h.hoja) + '</b>', h.creados, h.omitidos, h.errores] }; })
        ) + '</div>' +
        (R.errores.length ? '<div style="margin-top:14px"><div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px"><b>Detalle de filas no cargadas (' + R.errores.length + ')</b><button class="btn sm" data-act="impCopiarErrores">Copiar errores</button></div><div class="tw" style="max-height:300px;overflow:auto">' + tabla(
          [{ h: 'Hoja' }, { h: 'Fila Excel', c: 'num' }, { h: 'Motivo' }],
          R.errores.map(function (e) { return { c: [esc(e.hoja), e.fila, esc(e.error)] }; })
        ) + '</div></div>' : '<p class="okmsg" style="margin-top:12px">Todos los datos fueron cargados al servidor y sincronizados con la planta.</p>') +
        '</div></section>';
    }

    return head('Planta · Migración de datos', 'Importar desde Excel', 'Migre información desde otro software contable o desde un Excel organizado con IA y cárguela inmediatamente al servidor de ' + esc(nombrePlanta()) + '.', '<button class="btn" data-act="impCopiarPrompt">Copiar guía para IA</button><button class="btn pri" data-act="impPlantilla">Descargar plantilla Excel (.xlsx)</button>') +
      '<div class="cols2" style="margin-bottom:16px">' +
      '<section class="card"><header><h2>Paso 1 · Plantilla oficial y formato IA</h2></header><div class="bd">' +
      '<p class="hint">Descargue la plantilla oficial con las 8 hojas listas (<b>Insumos, Proveedores, Clientes, Recetas, Recepciones, Produccion, Despachos y Pedidos</b>). Puede llenarla en Excel o copiar las instrucciones para que una IA convierta los archivos de Siigo, Alegra, World Office, Helisa o cualquier Excel al formato exacto.</p>' +
      '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px">' +
      '<button class="btn pri" data-act="impPlantilla">Descargar plantilla (.xlsx)</button>' +
      '<button class="btn" data-act="impCopiarPrompt">Copiar instrucciones para IA</button>' +
      '<button class="btn ghost" data-act="impToggleGuia">' + (IMP.verGuia ? 'Ocultar columnas' : 'Ver columnas de cada hoja') + '</button>' +
      '</div>' + guiaHtml + '</div></section>' +
      '<section class="card"><header><h2>Paso 2 · Anexar archivo Excel (.xlsx o .csv)</h2></header><div class="bd">' +
      '<p class="hint">Seleccione el archivo Excel (.xlsx) ya diligenciado. La aplicación lee automáticamente todas las hojas que tengan datos y le muestra una vista previa antes de cargar al servidor.</p>' +
      '<div style="display:flex;flex-direction:column;gap:10px;margin-top:10px">' +
      '<input type="file" id="imp_file" accept=".xlsx,.csv,.txt" data-chg="impArchivo" style="padding:10px;border:2px dashed var(--line);border-radius:10px;background:var(--bg)">' +
      '<label class="fld"><span>Solo si sube un archivo .CSV (una sola tabla), elija el módulo destino</span><select id="imp_csv_coll" data-chg="impCsvColl">' + IMP_META.map(function (m) { return opt(m.coll, m.tit, IMP.csvColl); }).join('') + '</select></label>' +
      '</div></div></section></div>' + bloqHtml + resHtml;
  }
};

function impDescargarPlantilla() {
  var bytes = TPXLSX.plantillaMigracion();
  descargarBin('Plantilla-Migracion-TrazaPlanta.xlsx', bytes, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  toast('Plantilla Excel descargada.', 'ok');
}

function impLeerArchivo(el) {
  var f = el.files && el.files[0];
  if (!f) return;
  IMP.resultado = null; IMP.progreso = ''; IMP.bloques = []; IMP.archivo = f.name;
  var esCsv = /\.(csv|tsv|txt)$/i.test(f.name);
  if (esCsv) {
    var rd = new FileReader();
    rd.onload = function () {
      try {
        var filas = TPXLSX.leerCSV(String(rd.result || ''));
        var mapped = mapearFilasHoja(IMP.csvColl, filas);
        if (!mapped.length) return toast('No se reconocieron columnas válidas en el CSV para ' + IMP.csvColl + '.', 'warn');
        IMP.bloques = [{ coll: IMP.csvColl, hoja: f.name, filas: mapped, sel: true }];
        render();
      } catch (e) { toast('Error leyendo CSV: ' + e.message, 'bad'); }
    };
    rd.readAsText(f, 'utf-8');
    return;
  }
  var rd2 = new FileReader();
  rd2.onload = function () {
    TPXLSX.leer(rd2.result).then(function (libro) {
      var porColl = {};
      libro.hojas.forEach(function (h) {
        var coll = detectarCollHoja(h.nombre);
        if (!coll) return;
        var mapped = mapearFilasHoja(coll, h.filas);
        if (!mapped.length) return;
        if (!porColl[coll]) porColl[coll] = { coll: coll, hoja: h.nombre, filas: [], sel: true };
        porColl[coll].filas = porColl[coll].filas.concat(mapped);
      });
      IMP.bloques = TP.IMPORT_COLLS.map(function (c) { return porColl[c]; }).filter(Boolean);
      if (!IMP.bloques.length) toast('No se encontraron hojas con datos válidos. Verifique que los nombres de hoja y encabezados coincidan con la plantilla.', 'warn');
      else toast('Archivo leído: ' + IMP.bloques.length + ' ' + (IMP.bloques.length === 1 ? 'hoja' : 'hojas') + ' listas para cargar.', 'ok');
      render();
    }, function (e) {
      toast(e && e.message ? e.message : 'No se pudo leer el archivo Excel.', 'bad');
    });
  };
  rd2.readAsArrayBuffer(f);
}

function impEjecutar() {
  if (IMP.subiendo) return;
  if (!S.online && !DEMO) return toast('Necesita conexión a internet para cargar la migración al servidor.', 'warn');
  var sel = IMP.bloques.filter(function (b) { return b.sel && b.filas.length; });
  if (!sel.length) return toast('Seleccione al menos una hoja para cargar.', 'warn');
  IMP.subiendo = true; IMP.resultado = null; IMP.progreso = 'Iniciando carga al servidor…';
  render();

  var TAM = 80;
  var res = { creados: 0, omitidos: 0, errores: [], porHoja: [] };

  sel.reduce(function (prom, bloq) {
    return prom.then(function () {
      var hRes = { hoja: bloq.hoja, coll: bloq.coll, creados: 0, omitidos: 0, errores: 0 };
      res.porHoja.push(hRes);
      var chunks = [];
      for (var i = 0; i < bloq.filas.length; i += TAM) chunks.push(bloq.filas.slice(i, i + TAM));
      return chunks.reduce(function (p2, ch, ci) {
        return p2.then(function () {
          IMP.progreso = 'Cargando «' + bloq.hoja + '» · bloque ' + (ci + 1) + ' de ' + chunks.length + ' (' + hRes.creados + '/' + bloq.filas.length + ')…';
          render();
          return llamar({
            accion: 'importar', plantaId: S.plantaId, coll: bloq.coll, filas: ch, omitirExistentes: IMP.omitirExist
          }).then(function (r) {
            if (!r.ok) {
              if (r.code === 'SESION') { sesionExpirada(); throw new Error(r.error); }
              hRes.errores += ch.length;
              res.errores.push({ hoja: bloq.hoja, fila: ch[0]._fila || 2, error: r.error || 'Error del servidor' });
              return;
            }
            hRes.creados += r.data.creados || 0;
            hRes.omitidos += r.data.omitidos || 0;
            res.creados += r.data.creados || 0;
            res.omitidos += r.data.omitidos || 0;
            (r.data.errores || []).forEach(function (er) {
              hRes.errores++;
              res.errores.push({ hoja: bloq.hoja, fila: er.fila, error: er.error });
            });
          });
        });
      }, Promise.resolve());
    });
  }, Promise.resolve()).then(function () {
    IMP.subiendo = false; IMP.progreso = ''; IMP.resultado = res;
    return sincronizar(true).then(function () {
      render();
      toast('Migración terminada: ' + res.creados + ' registros cargados en el servidor.', res.errores.length ? 'warn' : 'ok');
    });
  }, function (e) {
    IMP.subiendo = false; IMP.progreso = '';
    render();
    toast(e && e.message ? e.message : 'No se pudo completar la migración.', 'bad');
  });
}

Object.assign(ACT_EXT, {
  impPlantilla: function () { impDescargarPlantilla(); },
  impCopiarPrompt: function () { copyText(promptParaIA(), 'Instrucciones para IA copiadas. Péguelas en ChatGPT, Gemini o Claude junto con el archivo de su cliente.'); },
  impToggleGuia: function () { IMP.verGuia = !IMP.verGuia; render(); },
  impEjecutar: function () { impEjecutar(); },
  impLimpiar: function () { IMP.archivo = ''; IMP.bloques = []; IMP.resultado = null; IMP.progreso = ''; render(); },
  impCopiarErrores: function () {
    if (!IMP.resultado || !IMP.resultado.errores.length) return;
    var t = IMP.resultado.errores.map(function (e) { return e.hoja + '\tFila ' + e.fila + '\t' + e.error; }).join('\n');
    copyText(t, 'Lista de errores copiada.');
  },
  toggleAlertas: function () { S._verTodasAlertas = !S._verTodasAlertas; render(); },
  bmQuitar: function (b) { var tr = b.closest('tr'); if (tr) tr.remove(); actualizarResumenBajaMas(); },
  bajaContinuaGuiada: function () { iniciarBajaContinuaGuiada(); },
  bcConfirmar: function (b) { bcConfirmar(b); },
  bcOmitir: function () { bcOmitir(); },
  bcBajarRestantes: function (b) { bcBajarRestantes(b); }
});

Object.assign(CHG_EXT, {
  impArchivo: function (el) { impLeerArchivo(el); },
  impCsvColl: function (el) { IMP.csvColl = el.value; },
  impOmitir: function (el) { IMP.omitirExist = el.checked; },
  impSelBloque: function (el) { var b = IMP.bloques[Number(el.dataset.idx)]; if (b) b.sel = el.checked; render(); }
});
