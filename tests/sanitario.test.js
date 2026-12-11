/* Pruebas de control sanitario (equipos, temperaturas, vehículos, recall y PQRS). */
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
const pl1 = 'pldemo1';
const D0 = call({ accion: 'pull', token: tJefe, plantaId: pl1 }).data.colecciones; TP.tocar(D0);

console.log('• Equipos y temperaturas');
const idEq = TP.uid();
let r = call({ accion: 'escribir', token: tJefe, plantaId: pl1, op: 'crear', coll: 'equipos', rec: { id: idEq, nombre: 'Congelador ensayo', tipo: 'Congelador', tMin: -25, tMax: -18 } });
ok(r.ok && r.data.rec.codigo.indexOf('EQ-') === 0, 'crea equipo: ' + r.error);
r = call({ accion: 'escribir', token: tJefe, plantaId: pl1, op: 'crear', coll: 'temperaturas', rec: { id: TP.uid(), fecha: TP.hoy(), hora: '08:00', equipoId: idEq, momento: 'Inicial', valor: '-10', accion: '' } });
ok(!r.ok && /acción correctiva/.test(r.error), 'temperatura fuera de rango exige acción correctiva');
r = call({ accion: 'escribir', token: tJefe, plantaId: pl1, op: 'crear', coll: 'temperaturas', rec: { id: TP.uid(), fecha: TP.hoy(), hora: '08:00', equipoId: idEq, momento: 'Inicial', valor: '-10', accion: 'Se ajustó termostato y cerró puerta' } });
ok(r.ok && r.data.rec.conforme === false, 'temperatura fuera de rango con acción queda no conforme: ' + r.error);

console.log('• Inspección de vehículos (21 puntos y criterios críticos)');
const cksBad = TP.SAN.CK_VEH.map((c, i) => ({ t: c.t, v: i === 0 ? 'NC' : 'C' }));
r = call({ accion: 'escribir', token: tJefe, plantaId: pl1, op: 'crear', coll: 'vehiculos', rec: { id: TP.uid(), fecha: TP.hoy(), hora: '07:00', placa: 'XYZ987', conductor: 'Mario', checks: cksBad, decision: 'Aceptado', accion: 'Todo bien' } });
ok(!r.ok && /debe rechazarse/.test(r.error), 'criterio crítico NC exige Rechazado');
r = call({ accion: 'escribir', token: tJefe, plantaId: pl1, op: 'crear', coll: 'vehiculos', rec: { id: TP.uid(), fecha: TP.hoy(), hora: '07:00', placa: 'XYZ987', conductor: 'Mario', checks: cksBad, decision: 'Rechazado', accion: 'Conductor sin licencia vigente, vehículo rechazado' } });
ok(r.ok && r.data.rec.criticos === 1, 'vehículo rechazado por crítico: ' + r.error);

console.log('• Recall, seguimiento y PQRS');
const idOp = D0.producciones[0].id, cli = D0.clientes[0].id;
const idRcl = TP.uid();
r = call({ accion: 'escribir', token: tJefe, plantaId: pl1, op: 'crear', coll: 'recalls', rec: { id: idRcl, clase: 'Recall', tipo: 'II', fechaInicio: TP.hoy(), horaInicio: '09:00', origen: 'Cliente o consumidor', causa: 'Error de rotulado o etiquetado', descripcion: 'Fecha mal impresa en etiqueta frontal del lote.', lotes: [{ opId: idOp }] } });
ok(r.ok && /^RCL-/.test(r.data.rec.codigo), 'crea recall: ' + r.error);
r = call({ accion: 'escribir', token: tJefe, plantaId: pl1, op: 'seguir', coll: 'recalls', id: idRcl, entrada: { tipo: 'Cierre', fecha: TP.hoy(), hora: '10:00', detalle: 'Cerrando caso sin localizar lote todavía' } });
ok(!r.ok && /localización/.test(r.error), 'no deja cerrar recall sin localizar el lote');
r = call({ accion: 'escribir', token: tJefe, plantaId: pl1, op: 'seguir', coll: 'recalls', id: idRcl, entrada: { tipo: 'Lote localizado en planta', fecha: TP.hoy(), hora: '09:20', opId: idOp, cantidad: 10, detalle: 'Separado en cuarentena' } });
ok(r.ok && r.data.rec.seguimiento.length === 1, 'agrega seguimiento a recall: ' + r.error);

const idPqr = TP.uid();
r = call({ accion: 'escribir', token: tJefe, plantaId: pl1, op: 'crear', coll: 'pqrs', rec: { id: idPqr, tipo: 'Queja', canal: 'WhatsApp o llamada', fechaRecibido: TP.hoy(), horaRecibido: '10:00', clienteId: cli, asunto: 'Empaque abierto', descripcion: 'El cliente reportó una bolsa con sellado incompleto en la entrega.' } });
ok(r.ok && r.data.rec.fechaLimite > TP.hoy(), 'PQRS calcula fecha límite de 15 días hábiles: ' + r.error);
r = call({ accion: 'escribir', token: tJefe, plantaId: pl1, op: 'seguir', coll: 'pqrs', id: idPqr, entrada: { tipo: 'Respuesta al cliente', fecha: TP.hoy(), hora: '11:00', medio: 'WhatsApp', detalle: 'Se envió reposición inmediata al punto de venta.' } });
ok(r.ok && r.data.rec.estado === 'Respondida', 'PQRS pasa a Respondida al registrar respuesta');

console.log('\n' + (total - fallos) + ' de ' + total + ' pruebas correctas.');
process.exit(fallos ? 1 : 0);
