/* Pruebas del generador de Excel (.xlsx) sin dependencias.
   Ejecutar: node tests/xlsx.test.js */
'use strict';
const path = require('path');
const TPXLSX = require(path.join(__dirname, '../js/xlsx.js'));

let fallos = 0, total = 0;
function ok(cond, msg) { total++; if (!cond) { fallos++; console.log('  ✗ ' + msg); } }

console.log('• Generación de archivo .xlsx válido');
const filas = [
  ['Código', 'Nombre', 'Disponible', 'Unidad'],
  ['MP-001', 'Harina de maíz & "trigo"', '225', 'kg'],
  ['PT-001', 'Salsa especial', '12,5', 'L'],
  ['REC-0001', 'Lote con cero inicial 00123', '00123', 'und']
];
const bytes = TPXLSX.construir(filas, {
  hoja: 'Reporte/Insumos',
  titulo: 'Planta Prueba · Insumos',
  subtitulo: 'Generado automáticamente · 3 filas seleccionadas'
});

ok(bytes instanceof Uint8Array && bytes.length > 500, 'genera buffer Uint8Array no vacío');
ok(bytes[0] === 0x50 && bytes[1] === 0x4B && bytes[2] === 0x03 && bytes[3] === 0x04, 'firma ZIP PK\\x03\\x04 correcta');
const txt = Buffer.from(bytes).toString('utf8');
ok(txt.includes('xl/worksheets/sheet1.xml'), 'contiene sheet1.xml');
ok(txt.includes('xl/styles.xml'), 'contiene styles.xml');
ok(txt.includes('Harina de maíz &amp; &quot;trigo&quot;'), 'escapa XML correctamente');
ok(txt.includes('<v>225</v>') && txt.includes('<v>12.5</v>'), 'convierte números respetando decimales es-CO');
ok(txt.includes('>00123<'), 'conserva ceros a la izquierda como texto');

// Si ExcelJS está disponible en el equipo, valida lectura real del .xlsx
let ExcelJS = null;
try { ExcelJS = require('C:/Users/andre/Downloads/TrazaCostos/node_modules/exceljs'); } catch (e) { /* opcional */ }

(async () => {
  if (ExcelJS) {
    console.log('• Lectura cruzada con ExcelJS');
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(Buffer.from(bytes));
    const ws = wb.getWorksheet(1);
    ok(!!ws, 'ExcelJS abre el libro sin errores');
    ok(ws.name === 'Reporte Insumos', 'limpia caracteres inválidos del nombre de hoja: ' + ws.name);
    ok(ws.getRow(4).getCell(1).value === 'Código', 'encabezado en fila 4 tras título y subtítulo');
    ok(ws.getRow(5).getCell(3).value === 225, 'valor numérico leído por ExcelJS');
    ok(ws.getRow(6).getCell(3).value === 12.5, 'valor decimal leído por ExcelJS');
    ok(ws.getRow(7).getCell(3).value === '00123', 'código con ceros leído como texto');
  }
  console.log('\n' + (total - fallos) + ' de ' + total + ' pruebas correctas.');
  process.exit(fallos ? 1 : 0);
})();
