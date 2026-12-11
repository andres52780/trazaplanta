#!/usr/bin/env python3
"""
TrazaPlanta · construcción
---------------------------------------------------------------------
Ejecutar desde la carpeta del proyecto:   python3 tools/build.py

1. Copia js/core.js a backend/Core.gs (las reglas son las mismas en
   la aplicación y en el servidor).
2. Pone una versión nueva en sw.js para que los usuarios reciban
   el aviso de actualización.
3. Revisa la sintaxis de todos los archivos JavaScript (requiere Node).
4. Ejecuta las pruebas automáticas (tests/*.test.js).
5. Genera dist/TrazaPlanta-demo.html: la app completa en un solo
   archivo, en modo demostración, útil para mostrarla sin servidor.
"""
import hashlib, os, re, subprocess, sys, shutil, tempfile

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
APP = RAIZ
CORES = ['core.js', 'core-sanitario.js', 'core-calidad.js', 'core-costos.js']
JS = ['config.js', 'core.js', 'core-sanitario.js', 'core-calidad.js', 'core-costos.js', 'xlsx.js', 'demo-server.js', 'ui.js', 'api.js', 'v-maestros.js', 'v-operacion.js', 'v-control.js', 'v-importar.js', 'v-sanitario.js', 'v-calidad.js', 'v-costos.js', 'v-admin.js', 'v-cuenta.js', 'app.js']

def leer(p):
    with open(p, encoding='utf-8') as f:
        return f.read()

def escribir(p, t):
    os.makedirs(os.path.dirname(p), exist_ok=True)
    with open(p, 'w', encoding='utf-8') as f:
        f.write(t)

def paso(t):
    print('\n▸ ' + t)

def main():
    paso('Copiando el núcleo al servidor')
    core = leer(os.path.join(APP, 'js', 'core.js'))
    cabecera = '/* ARCHIVO GENERADO por tools/build.py a partir de js/core*.js.\n   No lo edite aquí: edite los módulos en js/ y vuelva a ejecutar el script. */\n'
    bundle = '\n'.join(['\n/* ===== %s ===== */\n%s' % (c, leer(os.path.join(APP, 'js', c))) for c in CORES])
    escribir(os.path.join(RAIZ, 'backend', 'Core.gs'), cabecera + bundle)
    print('  backend/Core.gs actualizado')

    paso('Versionando la aplicación')
    h = hashlib.sha256()
    for f in ['index.html', 'manifest.webmanifest', 'css/app.css'] + ['js/' + x for x in JS]:
        h.update(leer(os.path.join(APP, f)).encode('utf-8'))
    ver = re.search(r"var VERSION = '([^']+)'", core).group(1)
    etiqueta = 'tp-%s-%s' % (ver, h.hexdigest()[:10])
    sw = os.path.join(APP, 'sw.js')
    escribir(sw, re.sub(r"const VERSION = '[^']*';", "const VERSION = '%s';" % etiqueta, leer(sw)))
    print('  sw.js →', etiqueta)

    paso('Revisando sintaxis')
    if not shutil.which('node'):
        print('  Node no está instalado: se omite la revisión y las pruebas.')
    else:
        errores = 0
        archivos = [os.path.join(APP, 'js', x) for x in JS] + [sw]
        tmp = tempfile.mkdtemp()
        for gs in ['Code.gs', 'Core.gs']:
            destino = os.path.join(tmp, gs + '.js')
            shutil.copy(os.path.join(RAIZ, 'backend', gs), destino)
            archivos.append(destino)
        for a in archivos:
            r = subprocess.run(['node', '--check', a], capture_output=True, text=True)
            if r.returncode:
                errores += 1
                print('  ✗', os.path.basename(a), r.stderr.strip().splitlines()[-1] if r.stderr else '')
        print('  %d archivos revisados, %d con errores' % (len(archivos), errores))
        if errores:
            sys.exit(1)

        paso('Pruebas automáticas')
        for t in sorted(os.listdir(os.path.join(RAIZ, 'tests'))):
            if t.endswith('.test.js'):
                r = subprocess.run(['node', os.path.join(RAIZ, 'tests', t)], capture_output=True, text=True)
                ult = (r.stdout.strip().splitlines() or ['(sin salida)'])[-1]
                print('  %s %s: %s' % ('✓' if r.returncode == 0 else '✗', t, ult))
                if r.returncode:
                    print(r.stdout[-2000:], r.stderr[-2000:])
                    sys.exit(1)

    paso('Generando la demostración en un solo archivo')
    idx = leer(os.path.join(APP, 'index.html'))
    css = leer(os.path.join(APP, 'css', 'app.css'))
    scripts = []
    for x in JS:
        t = leer(os.path.join(APP, 'js', x))
        if x == 'config.js':
            t = "window.TRAZA_CONFIG = { API_URL: '', APP_URL: '', SOPORTE: 'andres52780@gmail.com', SW: false, DESCARGAS: false };"
        scripts.append('<script>\n/* ' + x + ' */\n' + t.replace('</script', '<\\/script') + '\n</script>')
    fuentes = re.search(r'(<link rel="preconnect" href="https://fonts.googleapis.com">.*?display=swap">)', idx, re.S).group(1)
    cuerpo = re.search(r'<body>(.*?)<!-- El orden importa', idx, re.S).group(1)
    demo = '<title>TrazaPlanta</title>\n' + fuentes + '\n<style>\n' + css + '\n</style>\n' + cuerpo.strip() + '\n' + '\n'.join(scripts) + '\n'
    escribir(os.path.join(RAIZ, 'dist', 'TrazaPlanta-demo.html'), demo)
    print('  dist/TrazaPlanta-demo.html (%d KB)' % (len(demo.encode('utf-8')) // 1024))
    print('\nListo.')

if __name__ == '__main__':
    main()
