/* Pruebas del núcleo y del motor del servidor (Node 18+).
   Ejecutar:  node tests/core.test.js  */
'use strict';
const path = require('path');
const crypto = require('crypto');
global.TP = require(path.join(__dirname, '../js/core.js'));
require(path.join(__dirname, '../js/core-sanitario.js'));
require(path.join(__dirname, '../js/core-calidad.js'));
require(path.join(__dirname, '../js/core-costos.js'));
const { MemStore, sembrarDemo, DEMO_CLAVE } = require(path.join(__dirname, '../js/demo-server.js'));

let fallos = 0, total = 0;
function ok(cond, msg) { total++; if (!cond) { fallos++; console.log('  ✗ ' + msg); } }
function eq(a, b, msg) { ok(JSON.stringify(a) === JSON.stringify(b), msg + ' (esperado ' + JSON.stringify(b) + ', obtenido ' + JSON.stringify(a) + ')'); }
function seccion(t) { console.log('• ' + t); }

// ---------- SHA-256
seccion('SHA-256 igual a la referencia');
['', 'abc', 'TrazaPlanta', 'ñandú áéíóú 😀', 'x'.repeat(55), 'y'.repeat(56), 'z'.repeat(64), 'w'.repeat(1000)].forEach(s => {
  eq(TP.sha256(s), crypto.createHash('sha256').update(s, 'utf8').digest('hex'), 'sha256 de ' + JSON.stringify(s.slice(0, 12)));
});

// ---------- Motor con datos demo
const st = new MemStore(); st.cargar(sembrarDemo());
const E = TP.Engine(st);
const call = (req) => JSON.parse(JSON.stringify(E.handle(JSON.parse(JSON.stringify(req)))));

seccion('Inicio de sesión');
let r = call({ accion: 'login', usuario: 'carlos', clave: 'mala' });
eq(r.code, 'CREDENCIALES', 'clave incorrecta rechazada');
r = call({ accion: 'login', usuario: 'CARLOS', clave: DEMO_CLAVE });
ok(r.ok, 'login usuario de planta (mayúsculas permitidas): ' + r.error);
const tCarlos = r.data.token; const pl1 = r.data.plantas[0].id;
eq(r.data.plantas.length, 1, 'usuario de planta ve solo su planta');
r = call({ accion: 'login', usuario: 'andres', clave: DEMO_CLAVE }); const tAdm = r.data.token;
eq(r.data.plantas.length, 2, 'administrador ve todas las plantas');
r = call({ accion: 'login', usuario: 'laura', clave: DEMO_CLAVE }); const tJefe = r.data.token;
r = call({ accion: 'pull', token: 'falso', plantaId: pl1 });
eq(r.code, 'SESION', 'token falso rechazado');

seccion('Lectura de datos');
r = call({ accion: 'pull', token: tCarlos, plantaId: pl1, desde: 0 });
ok(r.ok && r.data.completo, 'pull completo');
const D = r.data.colecciones; TP.tocar(D);
eq(D.insumos.length, 12, '12 insumos demo');
r = call({ accion: 'pull', token: tCarlos, plantaId: 'pldemo2' });
eq(r.code, 'PERMISO', 'usuario no lee otra planta');

const ins = (n) => D.insumos.find(x => x.nombre.indexOf(n) === 0);
const harina = ins('Harina'), queso = ins('Queso campesino'), bolsa = ins('Bolsa polipropileno 20');
const prv = D.proveedores[0];
eq(TP.stockInsumo(D, harina.id), 225, 'stock de harina = 100+150-10-15');
const arepa = D.recetas.find(x => x.nombre.indexOf('Arepa') === 0);

seccion('Crear insumo y recepción');
const idIns = TP.uid();
r = call({ accion: 'escribir', token: tCarlos, plantaId: pl1, op: 'crear', coll: 'insumos', rec: { id: idIns, nombre: 'Canela molida', tipo: 'Aditivo o ingrediente menor', unidad: 'kg', stockMin: 1, codigo: 'XX-999', anulado: true } });
ok(r.ok, 'crea insumo: ' + r.error);
eq(r.data.rec.codigo, 'AD-003', 'código automático por tipo (ignora el enviado)');
eq(r.data.rec.anulado, false, 'campo protegido no se puede inyectar');
r = call({ accion: 'escribir', token: tCarlos, plantaId: pl1, op: 'crear', coll: 'insumos', rec: { id: idIns, nombre: 'Canela molida', tipo: 'Aditivo o ingrediente menor', unidad: 'kg' } });
ok(r.ok && r.data.repetido, 'reenvío del mismo registro no duplica (idempotente)');
r = call({ accion: 'escribir', token: tCarlos, plantaId: pl1, op: 'crear', coll: 'insumos', rec: { id: TP.uid(), nombre: 'canela MOLIDA', tipo: 'Aditivo o ingrediente menor', unidad: 'kg' } });
ok(!r.ok && /Ya existe/.test(r.error), 'nombre repetido rechazado');

const idRec = TP.uid();
r = call({ accion: 'escribir', token: tCarlos, plantaId: pl1, op: 'crear', coll: 'recepciones', rec: { id: idRec, fecha: TP.hoy(), insumoId: idIns, proveedorId: prv.id, loteProveedor: 'CN-1', cantidad: 5, fechaVenc: TP.sumarDias(TP.hoy(), 300), estado: 'Aprobado', checks: [{ t: 'a', v: 'C' }, { t: 'b', v: 'XX' }] } });
ok(r.ok, 'recepción creada: ' + r.error);
eq(r.data.rec.loteInterno, 'AD-003-' + TP.yymmdd(TP.hoy()) + '-1', 'lote interno automático');
eq(r.data.rec.checks[1].v, 'NA', 'valor de verificación inválido se normaliza');
ok(r.data.extra.some(x => x.coll === 'proveedores' && x.rec.insumos.indexOf(idIns) >= 0), 'proveedor queda asociado al insumo');
r = call({ accion: 'escribir', token: tCarlos, plantaId: pl1, op: 'crear', coll: 'recepciones', rec: { id: TP.uid(), fecha: TP.hoy(), insumoId: idIns, proveedorId: prv.id, loteProveedor: 'CN-2', cantidad: 2, fechaVenc: TP.sumarDias(TP.hoy(), -3), estado: 'Aprobado' } });
ok(!r.ok && /vencimiento/.test(r.error), 'vencido al recibir se rechaza si no está marcado Rechazado');

seccion('Permisos de edición');
r = call({ accion: 'escribir', token: tCarlos, plantaId: pl1, op: 'editar', coll: 'insumos', rec: { id: idIns, nombre: 'Canela', tipo: 'Aditivo o ingrediente menor', unidad: 'kg' }, motivo: 'error' });
eq(r.code, 'PERMISO', 'usuario de planta NO puede editar');
r = call({ accion: 'escribir', token: tCarlos, plantaId: pl1, op: 'anular', coll: 'recepciones', id: idRec, motivo: 'prueba' });
eq(r.code, 'PERMISO', 'usuario de planta NO puede anular');
r = call({ accion: 'escribir', token: tJefe, plantaId: pl1, op: 'editar', coll: 'insumos', rec: { id: idIns, nombre: 'Canela en polvo', tipo: 'Aditivo o ingrediente menor', unidad: 'kg' }, motivo: '' });
ok(!r.ok && /motivo/.test(r.error), 'edición exige motivo');
r = call({ accion: 'escribir', token: tJefe, plantaId: pl1, op: 'editar', coll: 'insumos', rec: { id: idIns, nombre: 'Canela en polvo', tipo: 'Aditivo o ingrediente menor', unidad: 'kg' }, motivo: 'Nombre comercial' });
ok(r.ok && r.data.rec.codigo === 'AD-003' && r.data.rec.modPor === 'laura', 'jefe edita, conserva código y deja rastro');
r = call({ accion: 'escribir', token: tJefe, plantaId: 'pldemo2', op: 'crear', coll: 'insumos', rec: { id: TP.uid(), nombre: 'X', tipo: 'Materia prima', unidad: 'kg' } });
eq(r.code, 'PERMISO', 'jefe no escribe en otra planta');

seccion('Producción con lotes FEFO y validación de existencias');
r = call({ accion: 'pull', token: tCarlos, plantaId: pl1 }); const D2 = r.data.colecciones; TP.tocar(D2);
const lotesH = TP.lotesDisp(D2, harina.id);
const fe = TP.asignarFEFO(lotesH, x => TP.dispLote(D2, x), 100);
eq(fe.lineas.length, 2, 'FEFO reparte 100 kg en 2 lotes (75 + 25)');
eq(fe.lineas[0].cantidad, 75, 'primero se agota el lote que vence antes');
const pasos = arepa.pasos.map(p => ({ texto: p.texto, parametro: p.parametro, pcc: p.pcc, valor: p.pcc ? '80 °C' : '', cumple: true }));
const consumosOK = [{ insumoId: harina.id, recepcionId: fe.lineas[0].id, cantidad: 5 }, { insumoId: queso.id, recepcionId: TP.lotesDisp(D2, queso.id)[0].id, cantidad: 2 }];
r = call({ accion: 'escribir', token: tCarlos, plantaId: pl1, op: 'crear', coll: 'producciones', rec: { id: TP.uid(), fecha: TP.hoy(), recetaId: arepa.id, tandas: 1, consumos: [{ insumoId: harina.id, recepcionId: fe.lineas[0].id, cantidad: 9999 }], pasos, cantidadProducida: 100 } });
ok(!r.ok && /solo tiene/.test(r.error), 'no permite usar más de lo disponible');
r = call({ accion: 'escribir', token: tCarlos, plantaId: pl1, op: 'crear', coll: 'producciones', rec: { id: TP.uid(), fecha: TP.hoy(), recetaId: arepa.id, tandas: 1, consumos: consumosOK, pasos: pasos.map(p => Object.assign({}, p, { valor: '' })), cantidadProducida: 100 } });
ok(!r.ok && /punto crítico/.test(r.error), 'exige valor en los PCC');
const rech = D2.recepciones.find(x => x.estado === 'Rechazado');
r = call({ accion: 'escribir', token: tCarlos, plantaId: pl1, op: 'crear', coll: 'producciones', rec: { id: TP.uid(), fecha: TP.hoy(), recetaId: arepa.id, tandas: 1, consumos: [{ insumoId: rech.insumoId, recepcionId: rech.id, cantidad: 1 }], pasos, cantidadProducida: 100 } });
ok(!r.ok && /rechazado/.test(r.error), 'no permite usar lote rechazado');
const idOP = TP.uid();
r = call({ accion: 'escribir', token: tCarlos, plantaId: pl1, op: 'crear', coll: 'producciones', rec: { id: idOP, fecha: TP.hoy(), recetaId: arepa.id, tandas: 1, consumos: consumosOK, pasos, cantidadProducida: 98, merma: 2 } });
ok(r.ok, 'producción registrada: ' + r.error);
const lotePT = r.data.rec.lote;
ok(/^PT-001-\d{6}-0\d$/.test(lotePT), 'lote de producto automático: ' + lotePT);
eq(r.data.rec.fechaVenc, TP.sumarDias(TP.hoy(), 12), 'vencimiento según vida útil');

seccion('Empaque');
r = call({ accion: 'pull', token: tCarlos, plantaId: pl1 }); const D3 = r.data.colecciones; TP.tocar(D3);
const lb = TP.lotesDisp(D3, bolsa.id)[0];
r = call({ accion: 'escribir', token: tCarlos, plantaId: pl1, op: 'crear', coll: 'empaques', rec: { id: TP.uid(), fecha: TP.hoy(), opId: idOP, unidades: 200, lineas: [{ insumoId: bolsa.id, upe: 5, recepcionId: lb.id, cantidad: 20 }] } });
ok(!r.ok && /pendientes/.test(r.error), 'no empaca más de lo producido');
r = call({ accion: 'escribir', token: tCarlos, plantaId: pl1, op: 'crear', coll: 'empaques', rec: { id: TP.uid(), fecha: TP.hoy(), opId: idOP, unidades: 98, lineas: [{ insumoId: bolsa.id, upe: 5, requeridos: 20, recepcionId: lb.id, cantidad: 20, danados: 1 }], checks: TP.CK_EMQ.map(t => ({ t, v: 'C' })) } });
ok(r.ok && r.data.rec.estado === 'Conforme', 'empaque registrado conforme: ' + r.error);

seccion('Pedidos y despacho');
const cli = D3.clientes[0];
const idPed = TP.uid();
r = call({ accion: 'escribir', token: tCarlos, plantaId: pl1, op: 'crear', coll: 'pedidos', rec: { id: idPed, clienteId: cli.id, fechaPedido: TP.hoy(), fechaEntrega: TP.sumarDias(TP.hoy(), -1), items: [{ recetaId: arepa.id, cantidad: 10 }] } });
ok(!r.ok && /entrega/.test(r.error), 'entrega anterior al pedido rechazada');
r = call({ accion: 'escribir', token: tCarlos, plantaId: pl1, op: 'crear', coll: 'pedidos', rec: { id: idPed, clienteId: cli.id, fechaPedido: TP.hoy(), fechaEntrega: TP.hoy(), items: [{ recetaId: arepa.id, cantidad: 10 }], estado: 'Despachado' } });
ok(r.ok && r.data.rec.estado === 'Pendiente' && r.data.rec.codigo === 'PED-0004', 'pedido nuevo siempre Pendiente: ' + (r.error || r.data.rec.codigo));
const idDes = TP.uid();
r = call({ accion: 'escribir', token: tCarlos, plantaId: pl1, op: 'crear', coll: 'despachos', rec: { id: idDes, fecha: TP.hoy(), clienteId: D3.clientes[1].id, pedidoId: idPed, items: [{ opId: idOP, cantidad: 10 }] } });
ok(!r.ok && /otro cliente/.test(r.error), 'pedido de otro cliente rechazado');
r = call({ accion: 'escribir', token: tCarlos, plantaId: pl1, op: 'crear', coll: 'despachos', rec: { id: idDes, fecha: TP.hoy(), clienteId: cli.id, pedidoId: idPed, items: [{ opId: idOP, cantidad: 99 }] } });
ok(!r.ok && /solo tiene/.test(r.error), 'no despacha más de lo disponible');
r = call({ accion: 'escribir', token: tCarlos, plantaId: pl1, op: 'crear', coll: 'despachos', rec: { id: idDes, fecha: TP.hoy(), clienteId: cli.id, pedidoId: idPed, items: [{ opId: idOP, cantidad: 10 }], checks: TP.CK_DES.map(t => ({ t, v: 'C' })) } });
ok(r.ok, 'despacho registrado: ' + r.error);
ok(r.data.extra[0] && r.data.extra[0].rec.estado === 'Despachado', 'pedido pasa a Despachado');
r = call({ accion: 'escribir', token: tCarlos, plantaId: pl1, op: 'estado', coll: 'pedidos', id: idPed, estado: 'Cancelado' });
ok(!r.ok && /despachado/.test(r.error), 'no se cancela un pedido ya despachado');

seccion('Anulaciones y dependencias');
r = call({ accion: 'escribir', token: tJefe, plantaId: pl1, op: 'anular', coll: 'producciones', id: idOP, motivo: 'Prueba' });
ok(!r.ok && /Anule primero/.test(r.error), 'no anula producción con empaque y despacho');
r = call({ accion: 'escribir', token: tJefe, plantaId: pl1, op: 'anular', coll: 'despachos', id: idDes, motivo: 'Error de digitación' });
ok(r.ok && r.data.extra[0].rec.estado === 'Pendiente', 'anular despacho devuelve el pedido a Pendiente');
r = call({ accion: 'pull', token: tCarlos, plantaId: pl1 }); const D4 = r.data.colecciones; TP.tocar(D4);
eq(TP.dispOP(D4, D4.producciones.find(x => x.id === idOP)), 98, 'producto vuelve al inventario tras anular despacho');
r = call({ accion: 'escribir', token: tCarlos, plantaId: pl1, op: 'estado', coll: 'pedidos', id: idPed, estado: 'Cancelado', motivo: 'Cliente canceló' });
ok(r.ok && r.data.rec.estado === 'Cancelado', 'usuario de planta puede cancelar un pedido pendiente');
r = call({ accion: 'escribir', token: tJefe, plantaId: pl1, op: 'anular', coll: 'recepciones', id: idRec, motivo: 'x' });
ok(!r.ok && /motivo/.test(r.error), 'anular exige motivo de al menos 3 letras');

seccion('Sincronización incremental');
r = call({ accion: 'pull', token: tCarlos, plantaId: pl1 }); const t0 = r.data.serverTime;
r = call({ accion: 'pull', token: tCarlos, plantaId: pl1, desde: t0 + 1000 }); // la app usa margen; aquí se verifica que sin cambios nuevos no llega nada
ok(r.ok && !r.data.completo && TP.COLECCIONES.every(c => r.data.colecciones[c].length === 0), 'pull incremental sin cambios vacío');

seccion('Administración y actividad diaria');
r = call({ accion: 'admin.resumen', token: tCarlos });
eq(r.code, 'PERMISO', 'usuario no entra a administración');
r = call({ accion: 'admin.resumen', token: tAdm });
ok(r.ok && r.data.plantas.length === 2, 'resumen de plantas');
const p1 = r.data.plantas.find(p => p.id === pl1), p2 = r.data.plantas.find(p => p.id === 'pldemo2');
eq(p1.diasSinRegistro, 0, 'planta 1 registró hoy');
ok(p2.diasSinRegistro >= 9, 'planta 2 lleva días sin registrar: ' + p2.diasSinRegistro);
r = call({ accion: 'admin.actividad', token: tAdm, desde: TP.hoy(), hasta: TP.hoy() });
const aC = r.data.find(a => a.usuario === 'carlos');
ok(aC && aC.aperturas === 1, 'una fila por usuario y día, aperturas contadas: ' + JSON.stringify(aC && aC.aperturas));
ok(aC && aC.registros === 6 && aC.detalle.recepciones === 1 && aC.detalle.producciones === 1, 'registros del día contados por tipo');
r = call({ accion: 'ping', token: tCarlos, apertura: true, plantaId: pl1 });
r = call({ accion: 'admin.actividad', token: tAdm, desde: TP.hoy(), hasta: TP.hoy() });
eq(r.data.filter(a => a.usuario === 'carlos').length, 1, 'sigue habiendo una sola fila del día');
eq(r.data.find(a => a.usuario === 'carlos').aperturas, 2, 'la segunda apertura suma');

r = call({ accion: 'admin.planta', token: tAdm, planta: { nombre: 'Panadería Nueva', ciudad: 'Tunja' } });
ok(r.ok && r.data.id, 'crea planta'); const pNueva = r.data.id;
r = call({ accion: 'admin.usuario', token: tAdm, nuevo: true, usuario: { usuario: 'Pedro Pérez', nombre: 'Pedro', rol: 'usuario', plantaId: pNueva } });
ok(!r.ok && /caracteres/.test(r.error), 'usuario con espacios rechazado');
r = call({ accion: 'admin.usuario', token: tAdm, nuevo: true, usuario: { usuario: 'pedro', nombre: 'Pedro Pérez', rol: 'usuario', plantaId: pNueva } });
ok(r.ok && /^[a-z]{4}-\d{4}$/.test(r.data.clave), 'crea usuario con clave temporal ' + (r.data && r.data.clave));
const claveTemp = r.data.clave;
r = call({ accion: 'login', usuario: 'pedro', clave: claveTemp });
ok(r.ok && r.data.usuario.cambiarClave, 'primer ingreso exige cambiar la clave');
const tPedro = r.data.token;
r = call({ accion: 'clave', token: tPedro, actual: claveTemp, nueva: '123' });
ok(!r.ok, 'clave corta rechazada');
r = call({ accion: 'clave', token: tPedro, actual: claveTemp, nueva: 'MiClave2026' });
ok(r.ok && !r.data.usuario.cambiarClave, 'cambio de clave');
r = call({ accion: 'login', usuario: 'pedro', clave: 'MiClave2026' }); ok(r.ok, 'entra con la nueva clave');
r = call({ accion: 'admin.restablecer', token: tAdm, usuario: 'pedro' });
ok(r.ok && r.data.clave !== 'MiClave2026', 'restablecer clave');
r = call({ accion: 'pull', token: tPedro, plantaId: pNueva });
eq(r.code, 'SESION', 'restablecer cierra las sesiones abiertas');
r = call({ accion: 'admin.usuario', token: tAdm, usuario: { usuario: 'andres', nombre: 'Andrés', rol: 'usuario', plantaId: pNueva } });
ok(!r.ok, 'el administrador no se quita su propio nivel');
for (let i = 0; i < 5; i++) call({ accion: 'login', usuario: 'marta', clave: 'x' });
r = call({ accion: 'login', usuario: 'marta', clave: DEMO_CLAVE });
eq(r.code, 'BLOQUEO', 'bloqueo tras 5 intentos fallidos');
r = call({ accion: 'admin.config', token: tAdm, umbral: 5 });
eq(r.data.umbral, 5, 'umbral de inactividad configurable');

seccion('Validación en la app = validación en el servidor');
const recX = TP.limpiar('bajas', { fecha: TP.hoy(), tipo: 'PT', refId: idOP, cantidad: 1e6, motivo: 'Vencimiento' });
ok(/solo tiene/.test(TP.validar(D4, 'bajas', recX)), 'la app puede validar antes de enviar');

seccion('Recetas semielaboradas (vuelven como materia prima) y estandarización');
const idSalsa = TP.uid();
r = call({ accion: 'escribir', token: tCarlos, plantaId: pl1, op: 'crear', coll: 'recetas', rec: { id: idSalsa, nombre: 'Salsa especial', destino: 'MP', unidad: 'kg', rendimiento: 10, vidaUtil: 15, ingredientes: [{ insumoId: harina.id, cantidad: 2 }], pasos: [{ texto: 'Mezclar', parametro: '75 °C', pcc: true }] } });
ok(r.ok && r.data.rec.destino === 'MP' && r.data.rec.unidad === 'kg', 'crea receta semielaborada MP en kg: ' + r.error);
const idFinal = TP.uid();
r = call({ accion: 'escribir', token: tCarlos, plantaId: pl1, op: 'crear', coll: 'recetas', rec: { id: idFinal, nombre: 'Producto con salsa', destino: 'PT', unidad: 'und', rendimiento: 50, vidaUtil: 10, ingredientes: [{ insumoId: harina.id, cantidad: 3 }, { recetaId: idSalsa, cantidad: 2 }], pasos: [] } });
ok(r.ok && r.data.rec.ingredientes.some(i => i.recetaId === idSalsa), 'crea receta final que usa salsa semielaborada: ' + r.error);
// Referencia circular rechazada
r = call({ accion: 'escribir', token: tJefe, plantaId: pl1, op: 'editar', coll: 'recetas', rec: { id: idSalsa, nombre: 'Salsa especial', destino: 'MP', unidad: 'kg', rendimiento: 10, vidaUtil: 15, ingredientes: [{ insumoId: harina.id, cantidad: 2 }, { recetaId: idSalsa, cantidad: 1 }], pasos: [] }, motivo: 'Prueba ciclo' });
ok(!r.ok && /sí misma/.test(r.error), 'rechaza receta que se usa a sí misma');
// No permite quitar marca MP si otra receta la usa
r = call({ accion: 'escribir', token: tJefe, plantaId: pl1, op: 'editar', coll: 'recetas', rec: { id: idSalsa, nombre: 'Salsa especial', destino: 'PT', unidad: 'kg', rendimiento: 10, vidaUtil: 15, ingredientes: [{ insumoId: harina.id, cantidad: 2 }], pasos: [] }, motivo: 'Cambio destino' });
ok(!r.ok && /utiliza como ingrediente/.test(r.error), 'impide quitar destino MP si otra receta la usa');
// Producir salsa y consumirla en producto final
r = call({ accion: 'pull', token: tCarlos, plantaId: pl1 }); const D5 = r.data.colecciones; TP.tocar(D5);
const loteH = TP.lotesDisp(D5, harina.id)[0];
const idOPSalsa = TP.uid();
r = call({ accion: 'escribir', token: tCarlos, plantaId: pl1, op: 'crear', coll: 'producciones', rec: { id: idOPSalsa, fecha: TP.hoy(), recetaId: idSalsa, tandas: 1, consumos: [{ insumoId: harina.id, recepcionId: loteH.id, cantidad: 2 }], pasos: [{ texto: 'Mezclar', parametro: '75 °C', pcc: true, valor: '78 °C', cumple: true }], cantidadProducida: 10 } });
ok(r.ok, 'produce lote de salsa semielaborada: ' + r.error);
const idOPFinal = TP.uid();
r = call({ accion: 'escribir', token: tCarlos, plantaId: pl1, op: 'crear', coll: 'producciones', rec: { id: idOPFinal, fecha: TP.hoy(), recetaId: idFinal, tandas: 1, consumos: [{ insumoId: harina.id, recepcionId: loteH.id, cantidad: 3 }, { recetaId: idSalsa, opOrigenId: idOPSalsa, cantidad: 2 }], pasos: [], cantidadProducida: 50 } });
ok(r.ok, 'produce lote final consumiendo lote de salsa: ' + r.error);
r = call({ accion: 'pull', token: tCarlos, plantaId: pl1 }); const D6 = r.data.colecciones; TP.tocar(D6);
eq(TP.dispOP(D6, D6.producciones.find(x => x.id === idOPSalsa)), 8, 'descuenta salsa usada como materia prima (10 - 2 = 8)');
eq(TP.pendEmp(D6, D6.producciones.find(x => x.id === idOPSalsa)), 0, 'salsa MP sin empaques no queda pendiente por empacar');
r = call({ accion: 'escribir', token: tCarlos, plantaId: pl1, op: 'crear', coll: 'despachos', rec: { id: TP.uid(), fecha: TP.hoy(), clienteId: cli.id, items: [{ opId: idOPSalsa, cantidad: 1 }] } });
ok(!r.ok && /materia prima interna/.test(r.error), 'impide despachar receta marcada solo como MP interna');
r = call({ accion: 'escribir', token: tJefe, plantaId: pl1, op: 'anular', coll: 'producciones', id: idOPSalsa, motivo: 'Prueba' });
ok(!r.ok && /usado en otra producción/.test(r.error), 'impide anular lote de salsa ya consumido en otro producto');
// Baja por estandarización de inventario
r = call({ accion: 'escribir', token: tCarlos, plantaId: pl1, op: 'crear', coll: 'bajas', rec: { id: TP.uid(), fecha: TP.hoy(), tipo: 'PT', refId: idOPSalsa, cantidad: 1.5, motivo: 'Estandarización de inventario', obs: 'Conteo físico 6.5 kg' } });
ok(r.ok, 'registra baja por estandarización en semielaborado: ' + r.error);
r = call({ accion: 'pull', token: tCarlos, plantaId: pl1 }); const D7 = r.data.colecciones; TP.tocar(D7);
eq(TP.dispOP(D7, D7.producciones.find(x => x.id === idOPSalsa)), 6.5, 'saldo exacto tras baja por estandarización (8 - 1.5 = 6.5)');

seccion('Baja masiva desde alertas (pérdidas asumidas por empresa)');
const bMasId = TP.uid();
const rBM = call({
  accion: 'escribir', token: tCarlos, plantaId: pl1, op: 'bajaMasiva', coll: 'bajas', id: bMasId,
  entrada: { fecha: TP.hoy(), motivo: 'Pérdida por descuido / operación (empresa)', responsable: 'Carlos', obs: 'Cierre de turno', items: [{ tipo: 'PT', refId: idOPSalsa, cantidad: 1.5, modo: 'parcial' }, { tipo: 'MP', refId: idRec, cantidad: 2, modo: 'parcial', motivo: 'Pérdida en proceso (empresa)' }] }
});
ok(rBM.ok && rBM.data.rec && rBM.data.extra.length === 1, 'baja masiva atómica de 2 lotes: ' + rBM.error);
r = call({ accion: 'pull', token: tCarlos, plantaId: pl1 }); const D8 = r.data.colecciones; TP.tocar(D8);
eq(TP.dispOP(D8, D8.producciones.find(x => x.id === idOPSalsa)), 5, 'saldo tras baja masiva (6.5 - 1.5 = 5)');
eq(TP.dispLote(D8, D8.recepciones.find(x => x.id === idRec)), 3, 'saldo MP tras baja masiva en proceso (5 - 2 = 3)');

console.log('\n' + (total - fallos) + ' de ' + total + ' pruebas correctas.');
process.exit(fallos ? 1 : 0);
