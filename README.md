# TrazaPlanta 2.0

Sistema de trazabilidad para plantas de alimentos: insumos, proveedores, clientes, recetas, recepción con inspección de calidad, producción por lotes (FEFO), empaque, despacho, libreta de pedidos, inventario calculado, rastreo de lotes, niveles de usuario y registro de actividad diaria.

- **Aplicación**: PWA instalable (computador, Android, iPhone), HTML + CSS + JavaScript sin frameworks ni compilación.
- **Servidor**: Google Apps Script publicado como aplicación web.
- **Base de datos**: Google Sheets en el Drive de la cuenta administradora (`andres52780@gmail.com`).

> Puesta en marcha: **docs/GUIA-ACTIVACION.md** (manual) o **ANTIGRAVITY.md** (para que el agente la haga).
> Usuarios y claves: **docs/USUARIOS.md**.

---

## 1. Arquitectura

```
 Celular / PC (PWA)                         Google (cuenta del administrador)
 ┌─────────────────────────────┐   HTTPS   ┌──────────────────────────────┐
 │ index.html + js/*.js        │  POST     │ Apps Script (aplicación web) │
 │  · core.js  (reglas)        │ ────────▶ │  Code.gs  → SheetStore        │
 │  · api.js   (cola + caché)  │ ◀──────── │  Core.gs  → TP.Engine (mismo  │
 │  · IndexedDB (copia local)  │   JSON    │            core.js)           │
 │  · sw.js    (sin conexión)  │           └──────────────┬───────────────┘
 └─────────────────────────────┘                          │
                                         Drive/TrazaPlanta/
                                           TrazaPlanta · Maestro   (Plantas, Usuarios, Actividad, Sesiones, Config)
                                           Plantas/TrazaPlanta · <planta>  (una pestaña por módulo)
```

**Idea central:** `js/core.js` contiene TODAS las reglas de negocio (validaciones, códigos, lotes, FEFO, inventario, permisos y el motor que atiende solicitudes). El mismo archivo se ejecuta:

1. en el navegador, para validar antes de enviar y para el **modo demostración** (`demo-server.js` usa `TP.Engine` con un almacén en memoria/localStorage);
2. en Google Apps Script, copiado como `backend/Core.gs` por `tools/build.py`.

Así la app y el servidor nunca discrepan. **Toda regla nueva va en `core.js`.**

## 2. Estructura

```
index.html              ★ la app (está en la raíz: la dirección publicada abre directo aquí)
.nojekyll               para que GitHub Pages sirva todos los archivos tal cual
manifest.webmanifest    instalación como programa
sw.js                   service worker (caché de la app; VERSION lo pone build.py)
css/app.css             estilos (tema claro, adaptable a celular)
icons/                  íconos PNG
js/config.js            ★ API_URL del servidor (único archivo a editar al publicar)
js/core.js              ★ reglas compartidas app/servidor (TP)
js/demo-server.js       almacén en memoria + datos de ejemplo (modo demo)
js/ui.js                utilidades de interfaz (tablas, ventanas, formatos)
js/api.js               estado S, sesión, IndexedDB, cola de envío, sincronización
js/v-maestros.js        vistas: insumos, proveedores, clientes, recetas
js/v-operacion.js       vistas: recepción, producción, empaque, despacho, pedidos
js/v-control.js         vistas: panel de planta, inventario, trazabilidad
js/v-admin.js           vistas: panel maestro (plantas + actividad), usuarios
js/v-cuenta.js          login, cambio de clave, mi cuenta, instalación, guía técnica
js/app.js               controlador: menú por rol, acciones (A), cambios (CHG/INP), arranque
backend/
  Code.gs                 doGet/doPost, SheetStore (Google Sheets), funciones de editor
  Core.gs                 GENERADO desde js/core.js — no editar
  appsscript.json         zona horaria, permisos, configuración de app web
tools/build.py            copia core, versiona sw.js, revisa sintaxis, corre pruebas, genera demo
tests/core.test.js        pruebas del motor (Node)
tests/gas.test.js         pruebas del servidor con simulación de SpreadsheetApp/DriveApp
tests/e2e.py              prueba en navegador real (Playwright) con los tres niveles
ANTIGRAVITY.md            instrucciones para el agente: activar servidor y publicar
dist/TrazaPlanta-demo.html  la app completa en un archivo, modo demo
docs/                     guía de activación, manual de usuario, lista de pruebas
```

## 3. Comandos

```bash
python3 tools/build.py        # SIEMPRE después de cambiar algo: copia Core.gs, versiona, prueba
node tests/core.test.js       # 76 pruebas del motor
node tests/gas.test.js        # 46 pruebas del servidor simulado
python3 tests/e2e.py          # 65 pruebas en navegador (requiere playwright + chromium)
python3 -m http.server 8080   # probar la app en http://localhost:8080 (modo demo si API_URL está vacío)
```

Despliegue del servidor con **clasp** (opcional, recomendado para Antigravity): copie `backend/.clasp.json.ejemplo` a `backend/.clasp.json`, ponga el `scriptId` del proyecto y ejecute `clasp push` desde `backend/`. Luego en el editor: Implementar → Administrar implementaciones → editar → *Nueva versión* (la URL no cambia).

## 4. Modelo de datos

Colecciones por planta (`TP.COLECCIONES`): `insumos, proveedores, clientes, recetas, recepciones, producciones, empaques, despachos, pedidos, bajas`.

Los campos aceptados de cada colección están en `ESQ` dentro de `core.js` (lista blanca: el servidor descarta cualquier otro campo). Campos que solo pone el servidor: `codigo, creado, creadoPor, anulado, anuladoPor, fechaAnul, motivoAnul, mod, modPor, motivoMod, upd`; en pedidos además `estado, despachoId`; en empaques `estado`.

Relaciones principales:

| Registro | Referencia |
|---|---|
| recepción | `insumoId`, `proveedorId` |
| producción | `recetaId`; `consumos[]: {insumoId, recepcionId, cantidad}` |
| empaque | `opId` (producción); `lineas[]: {insumoId, recepcionId, cantidad, danados, upe}` |
| despacho | `clienteId`, `pedidoId?`; `items[]: {opId, cantidad}` |
| pedido | `clienteId`; `items[]: {recetaId, cantidad}` |
| baja | `tipo: 'MP'` → `refId` = recepción; `tipo: 'PT'` → `refId` = producción |

**El inventario no se guarda: se calcula** (`TP.dispLote`, `TP.dispOP`, `TP.stockInsumo`, `TP.stockPT`). Disponible = recibido − consumos (producción + empaque, incluidos dañados) − bajas. Los registros anulados no cuentan. Llame `TP.tocar(D)` después de modificar datos en memoria (invalida el índice interno).

Códigos: insumos por tipo (`MP, AD, EP, ES, OI`), `PRV, CLI, PT` (3 dígitos); `REC, OP, EMQ, DES, PED, BJ` (4 dígitos). Lote interno `MP-001-AAMMDD-n`; lote PT `PT-001-AAMMDD-nn`. Los asigna el servidor bajo bloqueo (`LockService`), así que no se duplican.

En Google Sheets cada pestaña tiene: **A = id**, **B = JSON del registro (fuente de verdad)**, luego columnas legibles (definidas en `COLUMNAS()` de `Code.gs`) y 4 columnas de control. A y B van ocultas. Las columnas legibles pueden cambiar sin romper nada; el programa solo lee A y B.

## 5. Protocolo (POST JSON a la URL /exec)

Todas las respuestas: `{ ok: true, data }` o `{ ok: false, error, code }`. Códigos de error: `SESION, PERMISO, VALIDACION, FORMATO, CREDENCIALES, BLOQUEO, OCUPADO, INTERNO`.

| acción | parámetros | respuesta |
|---|---|---|
| `info` | — | `{version}` |
| `login` | `usuario, clave` | `{token, usuario, plantas, serverTime}` |
| `ping` | `token, apertura, plantaId` | `{usuario, plantas, serverTime}` — registra actividad |
| `salir` | `token` | — |
| `clave` | `token, actual, nueva` | `{usuario}` |
| `pull` | `token, plantaId, desde` | `{serverTime, completo, colecciones}` — `desde=0` trae todo |
| `escribir` | `token, plantaId, coll, op, rec / id, motivo, estado` | `{rec, extra:[{coll, rec}]}` |
| `admin.resumen` | `token` | plantas con actividad de 35 días |
| `admin.planta` | `token, planta` | crea (con hoja en Drive) o edita |
| `admin.usuarios` | `token` | lista |
| `admin.usuario` | `token, nuevo, usuario` | crea (devuelve `clave` temporal) o edita |
| `admin.restablecer` | `token, usuario` | `{usuario, clave}` |
| `admin.actividad` | `token, desde, hasta, plantaId` | filas día × usuario |
| `admin.config` | `token, umbral?` | `{umbral}` |

`op` de escribir: `crear` (idempotente por `rec.id`: reenviar no duplica), `editar` (requiere motivo), `anular` (requiere motivo; revisa dependencias), `reactivar` (catálogos), `estado` (pedidos: Pendiente/Cancelado).

## 6. Niveles de usuario

| Rol | Clave | Puede |
|---|---|---|
| Usuario de planta | `usuario` | Registrar todo en su planta. No corrige ni anula (solo cambia estado de pedidos). |
| Jefe de calidad | `jefe` | Lo anterior + corregir (`EDITABLES`) y anular en su planta, con motivo. |
| Administrador general | `super` | Todas las plantas, usuarios, actividad, corregir todo. |

Los permisos se verifican en el servidor (`TP.puede`, `TP.accesoPlanta`); la interfaz solo oculta botones.

## 7. Actividad diaria

Una fila por usuario y día en la hoja `Actividad` (clave `AAAA-MM-DD|usuario`): primera entrada, última actividad, veces que abrió (login + ping con `apertura` al abrir o volver tras 30 min) y registros creados por tipo. Se escribe en `login`, `ping` y `escribir`. El panel maestro marca una planta como atrasada si supera el umbral de días sin registrar (configurable).

## 8. Funcionamiento sin internet (app)

`api.js` aplica cada operación de inmediato en memoria (registro con `_pend`), la guarda en la **cola** (`S.outbox`, IndexedDB por usuario) y la envía en orden. Errores de red → se reintenta (cada 30 s, al volver la conexión o al abrir la app). Errores de validación → quedan con `_err` para *Reintentar* o *Descartar* en «Mi cuenta» (descartar revierte con la copia `op.antes`). `pull` incremental usa `desde = serverTime − 2 min` y no pisa registros con operaciones pendientes.

## 9. Convenciones

- Textos de interfaz en español de Colombia, trato de «usted».
- `core.js` sin APIs del navegador ni de Google, todo síncrono, compatible con Apps Script V8.
- Vistas: objeto `V[nombre] = { planta, shell(), table(), after() }`. `shell` pinta encabezado y filtros; `table` pinta `#tbl` (se refresca sola al filtrar).
- Botones: `data-act="accion"` → `A.accion(boton)` en `app.js`. Listas: `data-chg` → `CHG`; campos: `data-inp` → `INP`; filtros: `data-f`.
- Formularios: `FORMS[coleccion](id?)` abre; `guardarRegistro(coll, rec, prev)` valida con `TP.validar` y encola.
- Después de cualquier cambio: `python3 tools/build.py`.

## 10. Límites conocidos y siguientes pasos sugeridos

- Google Sheets + Apps Script es adecuado para decenas de plantas con pocos usuarios simultáneos cada una. Las escrituras pasan por un bloqueo global; si hay mucha concurrencia el servidor responde `OCUPADO` y la app reintenta. Si el uso crece mucho, migrar el `SheetStore` a una base de datos dedicada: el motor (`TP.Engine`) no cambia, solo el almacén.
- Cada solicitud de lectura recorre las hojas de la planta; con miles de filas por pestaña conviene archivar por año.
- Ideas: impresión de etiquetas de lote, adjuntar fotos de facturas/certificados (Drive), informes PDF de trazabilidad, recordatorios por correo de inactividad (disparador diario de Apps Script), inventario físico guiado.
