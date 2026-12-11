/* Pruebas de costos, contabilidad de gestión, kárdex y permisos por módulo. */
'use strict';
const path = require('path');
global.TP = require(path.join(__dirname, '../js/core.js'));
require(path.join(__dirname, '../js/core-sanitario.js'));
require(path.join(__dirname, '../js/core-calidad.js'));
require(path.join(__dirname, '../js/core-costos.js'));
const { MemStore, sembrarDemo, DEMO_CLAVE } = require(path.join(__dirname, '../js/demo-server.js'));

let fallos = 0, total = 0;
function ok(cond, msg) { total++; if (!cond) { fallos++; console.log('  ✗ ' + msg); } }

const st = new MemStore(); st.cargar(sembrarDemo());
const E = TP.Engine(st);
const call = (req) => JSON.parse(JSON.stringify(E.handle(JSON.parse(JSON.stringify(req)))));

const tJefe = call({ accion: 'login', usuario: 'laura', clave: DEMO_CLAVE }).data.token;
const tCarlos = call({ accion: 'login', usuario: 'carlos', clave: DEMO_CLAVE }).data.token;
const pl1 = 'pldemo1';

console.log('• Privacidad de costos según permiso del usuario');
const DPriv = call({ accion: 'pull', token: tCarlos, plantaId: pl1 }).data.colecciones;
ok(DPriv.empleados.length === 0 && DPriv.gastos.length === 0, 'carlos sin permiso de costos no recibe empleados ni gastos');
ok(DPriv.recepciones.every(r => !r.costoUnitario), 'carlos no recibe precios unitarios de compra');
const DFull = call({ accion: 'pull', token: tJefe, plantaId: pl1 }).data.colecciones; TP.tocar(DFull);
ok(DFull.empleados.length >= 4 && DFull.recepciones.some(r => r.costoUnitario > 0), 'laura con permiso sí ve costos');

console.log('• Estado de resultados, kárdex y métodos de reparto');
const mes = TP.hoy().slice(0, 7);
const est = TP.COST.estado(DFull, mes);
ok(est.resultados.ventas > 0 && est.resultados.costoVentas > 0, 'P&G calcula ventas y costo de ventas reales');
const inv = TP.COST.inventario(DFull, TP.hoy());
ok(inv.total > 0 && inv.mp.valor > 0 && inv.pt.valor > 0, 'inventario valorizado suma MP, EP y PT');

const m1 = DFull.insumos[0].id;
const k = TP.COST.kardex(DFull, m1);
ok(k.movimientos.length > 0 && k.final.q >= 0, 'kárdex de MP reconstruye movimientos y saldo');

console.log('• Conteo físico y retiro de utilidad');
const rCt = call({
  accion: 'escribir', token: tJefe, plantaId: pl1, op: 'conteo', coll: 'bajas', id: TP.uid(),
  entrada: { fecha: TP.hoy(), responsable: 'Laura', obs: 'Conteo fin de mes', items: [{ tipo: 'MP', refId: DFull.recepciones[0].id, contado: Math.max(0, TP.dispLote(DFull, DFull.recepciones[0]) - 1) }] }
});
ok(rCt.ok && rCt.data.rec.motivo === TP.COST.MOTIVO_CONTEO, 'conteo físico registra ajuste automático: ' + rCt.error);

const rRet = call({ accion: 'escribir', token: tJefe, plantaId: pl1, op: 'retirarUtilidad', coll: 'ajustes', id: 'parametros-costos', entrada: { mes, utilidadRetirada: 500000 } });
ok(rRet.ok, 'registra retiro de utilidad mensual: ' + rRet.error);

console.log('\n' + (total - fallos) + ' de ' + total + ' pruebas correctas.');
process.exit(fallos ? 1 : 0);
