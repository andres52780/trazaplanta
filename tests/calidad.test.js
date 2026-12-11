/* Pruebas de calidad: áreas, condiciones ambientales (%HR / °C),
   evaluación cuantitativa de proveedores, calidad por categoría y liberación de lotes. */
'use strict';
const path = require('path');
global.TP = require(path.join(__dirname, '../js/core.js'));
require(path.join(__dirname, '../js/core-sanitario.js'));
require(path.join(__dirname, '../js/core-calidad.js'));
require(path.join(__dirname, '../js/core-costos.js'));
const { MemStore, sembrarDemo, DEMO_CLAVE } = require(path.join(__dirname, '../js/demo-server.js'));

let fallos = 0, total = 0;
function ok(cond, msg) { total++; if (!cond) { fallos++; console.log('  ✗ ' + msg); } }
function eq(a, b, msg) { ok(JSON.stringify(a) === JSON.stringify(b), msg + ' (esperado ' + JSON.stringify(b) + ', obtenido ' + JSON.stringify(a) + ')'); }

const st = new MemStore(); st.cargar(sembrarDemo());
const E = TP.Engine(st);
const call = (req) => JSON.parse(JSON.stringify(E.handle(JSON.parse(JSON.stringify(req)))));

const tJefe = call({ accion: 'login', usuario: 'laura', clave: DEMO_CLAVE }).data.token;
const tCarlos = call({ accion: 'login', usuario: 'carlos', clave: DEMO_CLAVE }).data.token;
const pl1 = 'pldemo1';
const D0 = call({ accion: 'pull', token: tJefe, plantaId: pl1 }).data.colecciones; TP.tocar(D0);

console.log('• Áreas y condiciones ambientales (°C y % HR)');
const idAr = TP.uid();
let r = call({ accion: 'escribir', token: tJefe, plantaId: pl1, op: 'crear', coll: 'areas', rec: { id: idAr, nombre: 'Cuarto maduración', tipoZona: 'Almacenamiento refrigerado', tMin: '8', tMax: '12', hMin: '75', hMax: '85' } });
ok(r.ok && /^ARE-/.test(r.data.rec.codigo), 'crea área con rangos de temperatura y humedad: ' + r.error);
r = call({ accion: 'escribir', token: tJefe, plantaId: pl1, op: 'crear', coll: 'condiciones', rec: { id: TP.uid(), fecha: TP.hoy(), hora: '09:00', areaId: idAr, momento: 'Inicial', temperatura: '10', humedad: '92', checks: [], accion: '' } });
ok(!r.ok && /acción correctiva/.test(r.error), 'humedad fuera de rango exige acción correctiva');
r = call({ accion: 'escribir', token: tJefe, plantaId: pl1, op: 'crear', coll: 'condiciones', rec: { id: TP.uid(), fecha: TP.hoy(), hora: '09:00', areaId: idAr, momento: 'Inicial', temperatura: '10', humedad: '92', checks: TP.CAL.CK_AREA.map(t => ({ t, v: 'C' })), accion: 'Se encendió deshumidificador para bajar a 82% HR' } });
ok(r.ok && r.data.rec.conforme === false && r.data.rec.conformeTemp === true && r.data.rec.conformeHum === false, 'desviación ambiental detectada con precisión');

console.log('• Criterios de calidad por categoría de insumo y recepción');
const idInsQuim = TP.uid();
r = call({ accion: 'escribir', token: tCarlos, plantaId: pl1, op: 'crear', coll: 'insumos', rec: { id: idInsQuim, nombre: 'Desinfectante amonio', tipo: 'Otro insumo', unidad: 'L', categoriaCalidad: 'Químicos de limpieza', tempMin: '10', tempMax: '30', criteriosExtra: ['Presentar hoja MSDS vigente'] } });
ok(r.ok, 'crea insumo con categoría de calidad y rangos: ' + r.error);
const cksQ = TP.checksPara(r.data.rec);
ok(cksQ.some(t => /MSDS/.test(t)) && cksQ.some(t => /Concentración/.test(t)), 'checksPara agrega criterios específicos de Químicos + extras');

console.log('• Evaluación cuantitativa de proveedores');
const prvId = D0.proveedores[1].id;
r = call({ accion: 'escribir', token: tJefe, plantaId: pl1, op: 'crear', coll: 'evalprov', rec: { id: TP.uid(), fecha: TP.hoy(), proveedorId: prvId, calidad: 2, transporte: 2, puntualidad: 2, docs: 3, empaque: 2, aplicarEstado: true, planMejora: 'Auditoría y corrección inmediata de cadena de frío.' } });
ok(r.ok && r.data.rec.puntaje < 60 && r.data.rec.estadoSugerido === 'Suspendido', 'calcula puntaje ponderado y sugiere Suspendido: ' + r.error);
ok(r.data.extra.some(x => x.coll === 'proveedores' && x.rec.estado === 'Suspendido'), 'actualiza estado del proveedor al aplicar evaluación');

console.log('• Liberación de lotes y bloqueo de producto Retenido');
const rctPT = D0.recetas.find(x => TP.esRecetaPT(x)), har = D0.insumos.find(x => x.codigo === 'MP-001');
const D1 = call({ accion: 'pull', token: tJefe, plantaId: pl1 }).data.colecciones; TP.tocar(D1);
const lotH = TP.lotesDisp(D1, har.id)[0];
const idOpRet = TP.uid();
r = call({ accion: 'escribir', token: tCarlos, plantaId: pl1, op: 'crear', coll: 'producciones', rec: { id: idOpRet, fecha: TP.hoy(), recetaId: rctPT.id, tandas: 1, consumos: [{ insumoId: har.id, recepcionId: lotH.id, cantidad: 5 }], pasos: rctPT.pasos.map(p => ({ texto: p.texto, pcc: p.pcc, valor: p.pcc ? '80 °C' : '', cumple: true })), cantidadProducida: 90, liberado: 'Retenido', obsCalidad: 'En espera de liberación microbiológica' } });
ok(r.ok && r.data.rec.liberado === 'Retenido', 'crea producción retenida: ' + r.error);
r = call({ accion: 'escribir', token: tCarlos, plantaId: pl1, op: 'crear', coll: 'despachos', rec: { id: TP.uid(), fecha: TP.hoy(), clienteId: D0.clientes[0].id, items: [{ opId: idOpRet, cantidad: 10 }] } });
ok(!r.ok && /retenido/i.test(r.error), 'impide despachar lote Retenido por calidad');

console.log('\n' + (total - fallos) + ' de ' + total + ' pruebas correctas.');
process.exit(fallos ? 1 : 0);
