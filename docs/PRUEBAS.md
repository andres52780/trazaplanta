# TrazaPlanta · Lista de verificación antes de entregar a un cliente

Hágala una vez con el servidor real (después de la activación) usando la «Planta de práctica» (`crearPlantaDemo` en el editor de Apps Script).

## Servidor

- [ ] La URL /exec abierta en el navegador dice «TrazaPlanta · servidor activo».
- [ ] En Drive existe TrazaPlanta → TrazaPlanta · Maestro y la carpeta Plantas.

## Acceso

- [ ] Entra el administrador y el panel maestro muestra las plantas.
- [ ] Una clave incorrecta muestra «Usuario o clave incorrectos».
- [ ] Un usuario nuevo con clave temporal debe crear su clave antes de continuar.
- [ ] El usuario de planta solo ve su planta y no ve «Editar» ni «Anular».

## Operación (con el usuario de práctica)

- [ ] Registrar un insumo nuevo: recibe código (MP-0xx).
- [ ] Registrar una recepción: recibe REC-xxxx y lote interno; aparece en la hoja «Recepciones» de Drive.
- [ ] Nueva producción: los ingredientes se llenan solos; el lote propuesto es el que vence primero.
- [ ] Sin valor en un PCC, no deja guardar.
- [ ] Empaque: calcula bolsas y cajas requeridas.
- [ ] Anotar un pedido para hoy: aparece en el panel y con número rojo en el menú.
- [ ] Despachar el pedido: queda «Despachado» y el inventario baja.
- [ ] Trazabilidad del lote producido: muestra insumos, proveedor y cliente; conciliación 100 %.

## Correcciones (con jefe de calidad o administrador)

- [ ] Corregir una recepción pide motivo y queda «Corregido» en la app y en la hoja.
- [ ] Anular el despacho devuelve el producto al inventario y el pedido a «Pendiente».

## Sin conexión

- [ ] Con el celular en modo avión, registrar un insumo: queda «Enviando…» con código «por asignar».
- [ ] Al quitar el modo avión, recibe su código solo.

## Actividad

- [ ] En el panel maestro, el calendario de la planta de práctica marca hoy en verde oscuro.
- [ ] En «Actividad diaria» aparece una sola fila por persona para hoy, con las veces que abrió y lo que registró.

## Instalación

- [ ] En computador (Chrome o Edge) aparece «Instalar TrazaPlanta».
- [ ] En Android se instala con icono propio.
- [ ] En iPhone se agrega a la pantalla de inicio desde Safari.
