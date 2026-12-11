/* Pruebas de migración desde Excel (.xlsx / .csv), plantilla oficial,
   importación en lote en el servidor y baja masiva continua de alertas. */
'use strict';
const path = require('path');
const zlib = require('zlib');
global.TP = require(path.join(__dirname, '../js/core.js'));
require(path.join(__dirname, '../js/core-sanitario.js'));
require(path.join(__dirname, '../js/core-calidad.js'));
require(path.join(__dirname, '../js/core-costos.js'));
const TPXLSX = require(path.join(__dirname, '../js/xlsx.js'));
const { MemStore, sembrarDemo, DEMO_CLAVE } = require(path.join(__dirname, '../js/demo-server.js'));

let fallos = 0, total = 0;
function ok(cond, msg) { total++; if (!cond) { fallos++; console.log('  ✗ ' + msg); } }

(async function () {
  console.log('• Plantilla oficial y lectura/escritura multi-hoja .xlsx / .csv');
  const tplBytes = TPXLSX.plantillaMigracion();
  ok(tplBytes && tplBytes.length > 4000 && tplBytes[0] === 0x50 && tplBytes[1] === 0x4B, 'genera plantilla .xlsx válida');
  const tplLeida = await TPXLSX.leer(tplBytes);
  ok(tplLeida.hojas.length === 10, 'plantilla tiene 10 hojas (Instrucciones + Ejemplos + 8 módulos), obtuvo ' + tplLeida.hojas.length);
  ok(!!tplLeida.porNombre['Insumos'] && !!tplLeida.porNombre['Recepciones'] && !!tplLeida.porNombre['Despachos'], 'contiene hojas esperadas');

  // Prueba de lectura con libro personalizado y CSV
  const libroBytes = TPXLSX.construirLibro([
    { nombre: 'Insumos', filas: [['Nombre*', 'Tipo*', 'Unidad*', 'Stock mínimo'], ['Azúcar impalpable', 'MP', 'kg', 10], ['Bolsa especial 15x25', 'EP', 'und', 200]] },
    { nombre: 'Proveedores', filas: [['Nombre*', 'NIT', 'Ciudad'], ['Ingenio del Sur', '900.888.777-1', 'Cali']] }
  ]);
  const leido = await TPXLSX.leer(libroBytes);
  ok(leido.hojas.length === 2 && leido.porNombre['Insumos'].length === 3, 'lee libro multi-hoja correctamente');
  ok(leido.porNombre['Insumos'][1][0] === 'Azúcar impalpable' && leido.porNombre['Insumos'][1][3] === '10', 'conserva texto con tildes y números');

  const csvRows = TPXLSX.leerCSV('Nombre;Tipo;Unidad\n"Sal marina, fina";AD;kg\nAceite vegetal;MP;L');
  ok(csvRows.length === 3 && csvRows[1][0] === 'Sal marina, fina' && csvRows[2][2] === 'L', 'lee CSV con separador ; y comillas');

  // Prueba de lectura de archivo ZIP con compresión Deflate (method 8, como Excel/openpyxl)
  function makeDeflateXlsx() {
    const entries = [
      { name: '[Content_Types].xml', data: '<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/sharedStrings.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sharedStrings+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>' },
      { name: '_rels/.rels', data: '<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>' },
      { name: 'xl/workbook.xml', data: '<?xml version="1.0"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Recepciones" sheetId="1" r:id="rId1"/></sheets></workbook>' },
      { name: 'xl/_rels/workbook.xml.rels', data: '<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>' },
      { name: 'xl/sharedStrings.xml', data: '<?xml version="1.0"?><sst><si><t>Fecha</t></si><si><t>Insumo</t></si><si><t>Harina</t></si></sst>' },
      { name: 'xl/styles.xml', data: '<?xml version="1.0"?><styleSheet><cellXfs count="2"><xf numFmtId="0"/><xf numFmtId="14"/></cellXfs></styleSheet>' },
      { name: 'xl/worksheets/sheet1.xml', data: '<?xml version="1.0"?><worksheet><sheetData><row r="1"><c r="A1" t="s"><v>0</v></c><c r="B1" t="s"><v>1</v></c></row><row r="2"><c r="A2" s="1"><v>46367</v></c><c r="B2" t="s"><v>2</v></c></row></sheetData></worksheet>' }
    ];
    const files = [], cd = []; let off = 0;
    const u16 = v => [v & 255, (v >>> 8) & 255];
    const u32 = v => [v & 255, (v >>> 8) & 255, (v >>> 16) & 255, (v >>> 24) & 255];
    for (const e of entries) {
      const name = Buffer.from(e.name, 'utf8'), raw = Buffer.from(e.data, 'utf8'), comp = zlib.deflateRawSync(raw);
      const lfh = Buffer.from([0x50, 0x4B, 0x03, 0x04, 20, 0, 0, 0, 8, 0, 0, 0, 0, 0, ...u32(0), ...u32(comp.length), ...u32(raw.length), ...u16(name.length), 0, 0]);
      const cdh = Buffer.from([0x50, 0x4B, 0x01, 0x02, 20, 0, 20, 0, 0, 0, 8, 0, 0, 0, 0, 0, ...u32(0), ...u32(comp.length), ...u32(raw.length), ...u16(name.length), 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, ...u32(off)]);
      files.push(lfh, name, comp); cd.push(cdh, name); off += lfh.length + name.length + comp.length;
    }
    const cdBuf = Buffer.concat(cd);
    const eocd = Buffer.from([0x50, 0x4B, 0x05, 0x06, 0, 0, 0, 0, ...u16(entries.length), ...u16(entries.length), ...u32(cdBuf.length), ...u32(off), 0, 0]);
    return Buffer.concat([...files, cdBuf, eocd]);
  }
  const defLeido = await TPXLSX.leer(makeDeflateXlsx());
  ok(defLeido.porNombre['Recepciones'][1][0] === '2026-12-11' && defLeido.porNombre['Recepciones'][1][1] === 'Harina', 'lee .xlsx comprimido Deflate + sharedStrings + fecha serial Excel (46367 -> 2026-12-11)');

  console.log('• Importación masiva en servidor (catálogos, saldos, FEFO y despachos)');
  const st = new MemStore(); st.cargar(sembrarDemo());
  const E = TP.Engine(st);
  const call = (req) => JSON.parse(JSON.stringify(E.handle(JSON.parse(JSON.stringify(req)))));
  const tok = call({ accion: 'login', usuario: 'andres', clave: DEMO_CLAVE }).data.token;
  const pl2 = 'pldemo2'; // planta vacía para migrar desde cero

  let r = call({ accion: 'importar', token: tok, plantaId: pl2, coll: 'insumos', filas: [
    { _fila: 2, nombre: 'Harina especial', tipo: 'MP', unidad: 'kg', stockMin: 20 },
    { _fila: 3, nombre: 'Bolsa x10', tipo: 'EP', unidad: 'und', stockMin: 100 },
    { _fila: 4, nombre: 'Harina especial', tipo: 'MP', unidad: 'kg' } // duplicado en el mismo archivo -> omitido
  ] });
  ok(r.ok && r.data.creados === 2 && r.data.omitidos === 1 && r.data.errores.length === 0, 'importa insumos y omite duplicados: ' + JSON.stringify(r));

  r = call({ accion: 'importar', token: tok, plantaId: pl2, coll: 'proveedores', filas: [
    { _fila: 2, nombre: 'Molino Andino', nit: '900111222', ciudad: 'Manizales' }
  ] });
  ok(r.ok && r.data.creados === 1, 'importa proveedores');

  r = call({ accion: 'importar', token: tok, plantaId: pl2, coll: 'clientes', filas: [
    { _fila: 2, nombre: 'Tienda La 23', nit: '800333444' }
  ] });
  ok(r.ok && r.data.creados === 1, 'importa clientes');

  r = call({ accion: 'importar', token: tok, plantaId: pl2, coll: 'recetas', filas: [
    { _fila: 2, nombre: 'Empanada Tradicional', destino: 'PT', unidad: 'und', rendimiento: 50, vidaUtil: 30, ingredientes: 'Harina especial: 5', empaques: 'Bolsa x10: 10', precioVenta: 2500 }
  ] });
  ok(r.ok && r.data.creados === 1 && r.data.registros[0].ingredientes.length === 1, 'importa recetas resolviendo ingredientes y empaques por nombre');

  const hoy = TP.hoy(), ayer = TP.sumarDias(hoy, -1), hace20 = TP.sumarDias(hoy, -20), venc = TP.sumarDias(hoy, 20), vencido = TP.sumarDias(hoy, -5);
  r = call({ accion: 'importar', token: tok, plantaId: pl2, coll: 'recepciones', filas: [
    { _fila: 2, fecha: ayer, insumo: 'Harina especial', proveedor: 'Molino Andino', loteProveedor: 'L-01', cantidad: 30, fechaVenc: venc, costoUnitario: 4000, ivaPct: 5 },
    { _fila: 3, fecha: hace20, insumo: 'Bolsa x10', esSaldoInicial: 'Sí', cantidad: 500, fechaVenc: vencido },
    { _fila: 4, fecha: ayer, insumo: 'Insumo fantasma', proveedor: 'Molino Andino', cantidad: 10 }
  ] });
  ok(r.ok && r.data.creados === 2 && r.data.errores.length === 1 && r.data.errores[0].fila === 4, 'importa recepciones + saldo inicial y reporta fila con error');

  r = call({ accion: 'importar', token: tok, plantaId: pl2, coll: 'producciones', filas: [
    { _fila: 2, fecha: hoy, producto: 'Empanada Tradicional', tandas: 2, cantidadProducida: 100 },
    { _fila: 3, fecha: ayer, producto: 'Empanada Tradicional', tandas: 1, cantidadProducida: 40, esSaldoInicial: 'Sí', costoInicialUnit: 1200, fechaVenc: vencido }
  ] });
  ok(r.ok && r.data.creados === 2 && r.data.registros[0].consumos.length === 1 && r.data.registros[0].consumos[0].cantidad === 10, 'importa producción con consumo FEFO automático y saldo inicial PT');

  r = call({ accion: 'importar', token: tok, plantaId: pl2, coll: 'despachos', filas: [
    { _fila: 2, fecha: hoy, cliente: 'Tienda La 23', producto: 'Empanada Tradicional', cantidad: 30, remision: 'REM-99', facturaVenta: 'FE-10' }
  ] });
  ok(r.ok && r.data.creados === 1 && r.data.registros[0].items.length === 1, 'importa despachos asignando lote PT por FEFO');

  r = call({ accion: 'importar', token: tok, plantaId: pl2, coll: 'pedidos', filas: [
    { _fila: 2, fechaPedido: hoy, fechaEntrega: TP.sumarDias(hoy, 2), cliente: 'Tienda La 23', producto: 'Empanada Tradicional', cantidad: 25 }
  ] });
  ok(r.ok && r.data.creados === 1, 'importa pedidos de clientes');

  console.log('• Baja masiva continua de múltiples alertas en lote');
  const D2 = call({ accion: 'pull', token: tok, plantaId: pl2 }).data.colecciones; TP.tocar(D2);
  const recVenc = D2.recepciones.find(x => x.fechaVenc === vencido);
  const opVenc = D2.producciones.find(x => x.fechaVenc === vencido);
  ok(TP.dispLote(D2, recVenc) === 500 && TP.dispOP(D2, opVenc) > 0, 'lotes vencidos tienen saldo antes de la baja continua');

  r = call({ accion: 'escribir', token: tok, plantaId: pl2, op: 'bajaMasiva', coll: 'bajas', id: TP.uid(), entrada: {
    fecha: hoy, motivo: 'Vencimiento', responsable: 'Andrés', obs: 'Baja continua',
    items: [
      { tipo: 'MP', refId: recVenc.id, cantidad: 500, modo: 'todo', motivo: 'Vencimiento' },
      { tipo: 'PT', refId: opVenc.id, cantidad: TP.dispOP(D2, opVenc), modo: 'todo', motivo: 'Vencimiento' }
    ]
  } });
  ok(r.ok && r.data.rec && r.data.extra.length === 1, 'baja masiva guarda múltiples lotes en una operación: ' + r.error);

  const D3 = call({ accion: 'pull', token: tok, plantaId: pl2 }).data.colecciones; TP.tocar(D3);
  ok(TP.dispLote(D3, D3.recepciones.find(x => x.id === recVenc.id)) === 0 && TP.dispOP(D3, D3.producciones.find(x => x.id === opVenc.id)) === 0, 'tras la baja continua ambos lotes vencidos quedan en saldo 0');

  console.log('\n' + (total - fallos) + ' de ' + total + ' pruebas correctas.');
  process.exit(fallos ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
