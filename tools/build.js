#!/usr/bin/env node
/**
 * TrazaPlanta · construcción (Node.js)
 * Equivalente exacto de tools/build.py para entornos sin Python.
 * Ejecutar: node tools/build.js
 */
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const os = require('os');
const { spawnSync } = require('child_process');

const RAIZ = path.dirname(__dirname);
const CORES = ['core.js', 'core-sanitario.js', 'core-calidad.js', 'core-costos.js'];
const JS = ['config.js', 'core.js', 'core-sanitario.js', 'core-calidad.js', 'core-costos.js', 'xlsx.js', 'demo-server.js', 'ui.js', 'api.js', 'v-maestros.js', 'v-operacion.js', 'v-control.js', 'v-importar.js', 'v-sanitario.js', 'v-calidad.js', 'v-costos.js', 'v-admin.js', 'v-cuenta.js', 'app.js'];

const leer = (p) => fs.readFileSync(p, 'utf8');
const escribir = (p, t) => { fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, t, 'utf8'); };
const paso = (t) => console.log('\n▸ ' + t);

paso('Copiando el núcleo al servidor');
const core = leer(path.join(RAIZ, 'js', 'core.js'));
const cabecera = '/* ARCHIVO GENERADO por tools/build.js a partir de js/core*.js.\n   No lo edite aquí: edite los módulos en js/ y vuelva a ejecutar el script. */\n';
const bundle = CORES.map((c) => `\n/* ===== ${c} ===== */\n` + leer(path.join(RAIZ, 'js', c))).join('\n');
escribir(path.join(RAIZ, 'backend', 'Core.gs'), cabecera + bundle);
console.log('  backend/Core.gs actualizado (' + CORES.length + ' módulos)');

paso('Versionando la aplicación');
const h = crypto.createHash('sha256');
['index.html', 'manifest.webmanifest', 'css/app.css'].concat(JS.map(x => 'js/' + x)).forEach(f => {
  h.update(leer(path.join(RAIZ, f)), 'utf8');
});
const ver = core.match(/var VERSION = '([^']+)'/)[1];
const etiqueta = `tp-${ver}-${h.digest('hex').slice(0, 10)}`;
const swPath = path.join(RAIZ, 'sw.js');
escribir(swPath, leer(swPath).replace(/const VERSION = '[^']*';/, `const VERSION = '${etiqueta}';`));
console.log('  sw.js →', etiqueta);

paso('Revisando sintaxis');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'tp-chk-'));
const archivos = JS.map(x => path.join(RAIZ, 'js', x)).concat([swPath]);
['Code.gs', 'Core.gs'].forEach(gs => {
  const dest = path.join(tmp, gs + '.js');
  fs.copyFileSync(path.join(RAIZ, 'backend', gs), dest);
  archivos.push(dest);
});
let errores = 0;
for (const a of archivos) {
  const r = spawnSync(process.execPath, ['--check', a], { encoding: 'utf8' });
  if (r.status !== 0) {
    errores++;
    console.log('  ✗', path.basename(a), (r.stderr || '').trim().split('\n').pop());
  }
}
fs.rmSync(tmp, { recursive: true, force: true });
console.log(`  ${archivos.length} archivos revisados, ${errores} con errores`);
if (errores) process.exit(1);

paso('Pruebas automáticas');
const testsDir = path.join(RAIZ, 'tests');
for (const t of fs.readdirSync(testsDir).sort()) {
  if (!t.endsWith('.test.js')) continue;
  const r = spawnSync(process.execPath, [path.join(testsDir, t)], { encoding: 'utf8' });
  const lines = (r.stdout || '').trim().split('\n').filter(Boolean);
  const ult = lines[lines.length - 1] || '(sin salida)';
  console.log(`  ${r.status === 0 ? '✓' : '✗'} ${t}: ${ult}`);
  if (r.status !== 0) {
    console.error(r.stdout, r.stderr);
    process.exit(1);
  }
}

paso('Generando la demostración en un solo archivo');
const idx = leer(path.join(RAIZ, 'index.html'));
const css = leer(path.join(RAIZ, 'css', 'app.css'));
const scripts = JS.map(x => {
  let t = leer(path.join(RAIZ, 'js', x));
  if (x === 'config.js') t = "window.TRAZA_CONFIG = { API_URL: '', APP_URL: '', SOPORTE: 'andres52780@gmail.com', SW: false, DESCARGAS: true };";
  return `<script>\n/* ${x} */\n${t.replace(/<\/script/g, '<\\/script')}\n</script>`;
});
const fuentes = idx.match(/(<link rel="preconnect" href="https:\/\/fonts\.googleapis\.com">[\s\S]*?display=swap">)/)[1];
const cuerpo = idx.match(/<body>([\s\S]*?)<!-- El orden importa/)[1];
const demo = `<title>TrazaPlanta</title>\n${fuentes}\n<style>\n${css}\n</style>\n${cuerpo.trim()}\n${scripts.join('\n')}\n`;
escribir(path.join(RAIZ, 'dist', 'TrazaPlanta-demo.html'), demo);
console.log(`  dist/TrazaPlanta-demo.html (${Math.floor(Buffer.byteLength(demo, 'utf8') / 1024)} KB)`);
console.log('\nListo.');
