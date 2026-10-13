"""
Prueba de punta a punta en un navegador real (Playwright + Chromium).
Recorre la app en modo demostración con los tres niveles de usuario.

Ejecutar:   python3 tests/e2e.py
Requiere:   pip install playwright && playwright install chromium
"""
import http.server, os, socketserver, sys, threading, glob
from playwright.sync_api import sync_playwright

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
APP = RAIZ
SALIDA = os.path.join(RAIZ, 'tests', 'capturas')
os.makedirs(SALIDA, exist_ok=True)
PUERTO = 8765

class H(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *a, **k): super().__init__(*a, directory=APP, **k)
    def log_message(self, *a): pass
socketserver.TCPServer.allow_reuse_address = True
srv = socketserver.TCPServer(('127.0.0.1', PUERTO), H)
threading.Thread(target=srv.serve_forever, daemon=True).start()

fallos, total, errores_js = [], [0], []
def ok(c, m):
    total[0] += 1
    if not c: fallos.append(m); print('  ✗', m)
def seccion(t): print('•', t)

def chromium():
    exe = glob.glob('/opt/pw-browsers/chromium_headless_shell-*/chrome-linux/headless_shell')
    return {'executable_path': exe[0]} if exe else {}

with sync_playwright() as pw:
    br = pw.chromium.launch(**chromium())
    ctx = br.new_context(viewport={'width': 1366, 'height': 900}, locale='es-CO', service_workers='block')
    pg = ctx.new_page()
    pg.on('pageerror', lambda e: errores_js.append(str(e)))
    pg.on('console', lambda m: errores_js.append(m.text) if m.type == 'error' and 'fonts.g' not in m.text and 'net::' not in m.text else None)
    pg.route('**/fonts.googleapis.com/**', lambda r: r.abort())
    pg.route('**/fonts.gstatic.com/**', lambda r: r.abort())

    def ir(v):
        pg.click('#side a[data-v="%s"]' % v); pg.wait_for_timeout(120)
    def toast_txt():
        return ' | '.join(pg.locator('#toast .tst').all_inner_texts())
    def esperar_envio():
        pg.wait_for_function("() => typeof S !== 'undefined' && S.outbox.length === 0 && !S.enviando", timeout=8000)
    def entrar(u):
        pg.goto('http://127.0.0.1:%d/' % PUERTO)
        pg.wait_for_selector('#fLogin')
        pg.click('[data-act=entrarDemo][data-u=%s]' % u)
        pg.wait_for_selector('#app:not([hidden])')
        pg.wait_for_function("() => S.D || S.view === 'maestro'", timeout=8000)
        pg.wait_for_timeout(300)
    def salir():
        pg.evaluate("() => { cerrarSesion().then(() => mostrarLogin()); }"); pg.wait_for_selector('#fLogin')
    def modal_err():
        e = pg.locator('#mErr'); return e.inner_text() if e.count() and e.is_visible() else ''

    # ---------------- Usuario de planta
    seccion('Ingreso como usuario de planta (carlos)')
    pg.goto('http://127.0.0.1:%d/' % PUERTO); pg.wait_for_selector('#fLogin')
    pg.screenshot(path=os.path.join(SALIDA, '01-login.png'))
    pg.fill('#lg_u', 'carlos'); pg.fill('#lg_c', 'mala'); pg.click('#lg_b'); pg.wait_for_timeout(500)
    ok('incorrectos' in pg.inner_text('#lgErr'), 'clave mala muestra error')
    entrar('carlos')
    ok(pg.locator('#side a[data-v=maestro]').count() == 0, 'usuario de planta no ve el panel maestro')
    ok('Arepas' in pg.inner_text('#side'), 'muestra su planta')
    pg.screenshot(path=os.path.join(SALIDA, '02-panel-planta.png'), full_page=True)

    for v in ['insumos', 'proveedores', 'clientes', 'recetas', 'recepcion', 'produccion', 'empaque', 'despacho', 'pedidos', 'inventario', 'trazabilidad', 'guia', 'cuenta']:
        ir(v); ok(pg.locator('#view h1').count() == 1, 'vista %s pinta su título' % v)
        if v in ('insumos', 'recepcion', 'despacho'):
            ok(pg.locator('#view [data-act=editar], #view [data-act=anular]').count() == 0, 'sin botones de corregir/anular en %s para usuario de planta' % v)
    ir('inventario')
    for t in ['lotes', 'pt', 'bajas']:
        pg.click('[data-act=invTab][data-t=%s]' % t); pg.wait_for_timeout(80)
        ok(pg.locator('#tbl').inner_text().strip() != '', 'inventario pestaña %s' % t)

    seccion('Filtro de una materia prima en recepción')
    ir('insumos'); pg.click('#tbl tr:has-text("Harina de maíz") [data-act=verIngresos]'); pg.wait_for_timeout(150)
    s = pg.inner_text('#tbl .sumbar')
    ok('total recibido aceptado' in s.lower() and '250' in s, 'muestra el total recibido de la harina: ' + s.replace('\n', ' ')[:120])

    seccion('Recepción nueva')
    pg.click('#view .vh [data-act=nuevo][data-coll=recepciones]'); pg.wait_for_selector('#fRec')
    ok(pg.input_value('#rc_ins') != '', 'el insumo filtrado viene preseleccionado')
    pg.fill('#rc_lp', '00987'); pg.fill('#rc_cant', '80'); pg.fill('#rc_fv', '2027-03-01')
    pg.click('#modal footer [data-act=guardarRec]:not([data-mas])'); pg.wait_for_timeout(150)
    ok(modal_err() == '', 'recepción sin error de validación: ' + modal_err())
    esperar_envio(); pg.wait_for_timeout(200)
    ok('Recepción REC-0015 guardada · lote MP-001-' in toast_txt(), 'aviso con el código y el lote: ' + toast_txt())
    ok(pg.locator('#tbl td:has-text("00987")').count() == 1, 'la recepción aparece en la lista')

    seccion('Producción con FEFO')
    ir('produccion'); pg.click('#view .vh [data-act=nuevaOP]'); pg.wait_for_selector('#fOP tbody.grp')
    n_grupos = pg.locator('#fOP tbody.grp').count()
    ok(n_grupos == 4, 'la receta de arepa despliega 4 ingredientes')
    pg.fill('#op_tandas', '3'); pg.wait_for_timeout(100)
    ok(pg.locator('#fOP tbody.grp').first.locator('tr.ln').count() >= 1, 'líneas de lote tras cambiar tandas')
    harina_q = pg.locator('#fOP tbody.grp').first.locator('.q').first.input_value()
    ok(harina_q in ('15', '15.0'), 'harina teórica = 3 tandas × 5 kg: ' + harina_q)
    pg.locator('#fOP .step .sv').nth(4).fill('81 °C'); pg.locator('#fOP .step .sv').nth(5).fill('22 °C')
    pg.fill('#op_cant', '290'); pg.click('#modal footer [data-act=guardarOP]'); pg.wait_for_timeout(150)
    ok(modal_err() == '', 'producción sin error: ' + modal_err())
    esperar_envio(); pg.wait_for_timeout(200)
    ok('Producción OP-0004' in toast_txt(), 'aviso de producción: ' + toast_txt())

    seccion('Empaque')
    ir('empaque'); pg.click('#view .vh [data-act=nuevoEMQ]'); pg.wait_for_selector('#em_tabla tbody.grp')
    ok(pg.locator('#em_tabla tbody.grp').count() == 2, 'trae bolsa y caja de la receta')
    req = pg.locator('#em_tabla tbody.grp').first.locator('.req').inner_text()
    ok(req in ('59', '58'), 'empaques requeridos calculados: ' + req)
    pg.click('#modal footer [data-act=guardarEMQ]'); pg.wait_for_timeout(150)
    ok(modal_err() == '', 'empaque sin error: ' + modal_err())
    esperar_envio()

    seccion('Pedido y despacho del pedido')
    ir('pedidos'); pg.click('#view .vh [data-act=nuevo][data-coll=pedidos]'); pg.wait_for_selector('#fPed')
    pg.select_option('#pd_cli', label='Tienda Doña Rosa'); pg.wait_for_timeout(80)
    pg.click('[data-act=cargarHabPed]'); pg.wait_for_timeout(80)
    ok(pg.locator('#pd_items .dr').count() == 2, 'carga el pedido habitual (2 productos)')
    pg.click('#modal footer [data-act=guardarPed]'); pg.wait_for_timeout(150); ok(modal_err() == '', 'pedido sin error: ' + modal_err())
    esperar_envio(); pg.wait_for_timeout(150)
    ok(pg.locator('#side a[data-v=pedidos] .badge').count() == 1, 'insignia de pedidos para hoy en el menú')
    pg.locator('#tbl [data-act=despacharPed]').first.click(); pg.wait_for_selector('#fDES')
    ok(pg.locator('#ds_tabla tbody.grp').count() >= 1, 'el despacho llega con los productos del pedido')
    pg.fill('#ds_placa', 'ABC123'); pg.click('#modal footer [data-act=guardarDES]'); pg.wait_for_timeout(150)
    ok(modal_err() == '', 'despacho sin error: ' + modal_err())
    esperar_envio(); pg.wait_for_timeout(200)
    pg.click('[data-act=pedTab][data-t=Despachado]'); pg.wait_for_timeout(100)
    ok(pg.locator('#tbl tr').count() >= 2, 'el pedido aparece como despachado')

    seccion('Trazabilidad')
    ir('trazabilidad'); pg.locator('.chips .chip').first.click(); pg.wait_for_timeout(150)
    ok(pg.locator('#tbl .trace').count() == 1, 'rastrea un lote desde los recientes')
    ok('conciliación' in pg.inner_text('#tbl').lower(), 'muestra el balance de conciliación')
    pg.screenshot(path=os.path.join(SALIDA, '03-trazabilidad.png'), full_page=True)

    seccion('Sin conexión (cola de envío)')
    pg.evaluate("() => { DEMO_LLAMAR = llamar; llamar = function(p){ return Promise.reject(new ErrorRed('Sin conexión')); }; S.online = false; }")
    ir('insumos'); pg.click('#view .vh [data-act=nuevo][data-coll=insumos]'); pg.wait_for_selector('#fIns')
    pg.fill('#m_nombre', 'Polvo de hornear'); pg.select_option('#m_tipo', 'Aditivo o ingrediente menor')
    pg.click('#modal footer [data-act=guardarIns][data-id=""]'); pg.wait_for_timeout(300)
    ok(pg.locator('#tbl tr:has-text("Polvo de hornear") .code.prov').count() == 1, 'registro sin internet aparece con código por asignar')
    ok('por enviar' in pg.inner_text('#side .sync'), 'el indicador muestra pendientes')
    pg.evaluate("() => { llamar = DEMO_LLAMAR; S.online = true; enviar(); }"); esperar_envio(); pg.wait_for_timeout(200)
    ok(pg.locator('#tbl tr:has-text("Polvo de hornear") .code.prov').count() == 0, 'al volver internet recibe su código')
    salir()

    # ---------------- Jefe de calidad
    seccion('Jefe de calidad (laura): corrige y anula')
    entrar('laura')
    ir('recepcion'); ok(pg.locator('#tbl [data-act=editar]').count() > 0, 'jefe ve botones de corregir')
    pg.locator('#tbl tr:has-text("00987") [data-act=editar]').click(); pg.wait_for_selector('#fRec')
    pg.fill('#rc_cant', '85'); pg.click('#modal footer [data-act=guardarRec]'); pg.wait_for_timeout(100)
    ok('motivo' in modal_err(), 'exige motivo para corregir')
    pg.fill('#motivo', 'La báscula marcaba 85 kg'); pg.click('#modal footer [data-act=guardarRec]'); pg.wait_for_timeout(100)
    esperar_envio(); pg.wait_for_timeout(150)
    ok(pg.locator('#tbl tr:has-text("00987") .pill:has-text("Corregido")').count() == 1, 'la corrección queda marcada')
    ir('despacho'); pg.locator('#tbl [data-act=anular]').first.click(); pg.wait_for_selector('#cfMotivo')
    pg.click('[data-act=cfSi]'); ok(pg.locator('#cfErr').is_visible(), 'anular sin motivo se bloquea')
    pg.fill('#cfMotivo', 'Prueba de anulación'); pg.click('[data-act=cfSi]'); esperar_envio(); pg.wait_for_timeout(150)
    ir('despacho'); pg.check('[data-f=anul]'); pg.wait_for_timeout(100)
    ok(pg.locator('#tbl tr.anul').count() == 1, 'el despacho anulado queda visible como anulado')
    salir()

    # ---------------- Administrador
    seccion('Administrador (andres): panel maestro y usuarios')
    entrar('andres')
    pg.wait_for_selector('#adm .cal'); pg.wait_for_timeout(300)
    ok(pg.locator('#adm table.rsp').first.locator('tbody tr').count() == 2, 'dos plantas en el panel')
    ok(pg.locator('#adm .cal').first.locator('i.r').count() > 10, 'calendario con días de registro')
    ok('hace' in pg.inner_text('#adm').lower() and 'atrasadas' in pg.inner_text('#adm').lower(), 'indicadores de inactividad')
    pg.wait_for_selector('#adm #tbl table'); ok(pg.locator('#adm #tbl tbody tr').count() >= 3, 'tabla de actividad diaria')
    pg.screenshot(path=os.path.join(SALIDA, '04-panel-maestro.png'), full_page=True)
    ir('usuarios'); pg.wait_for_selector('#tbl table')
    pg.click('#view .vh [data-act=formUsuario]'); pg.wait_for_selector('#fUs')
    pg.fill('#us_nombre', 'Pedro Pérez Gómez'); pg.wait_for_timeout(50)
    ok(pg.input_value('#us_usuario') == 'pedro.perez', 'sugiere el usuario: ' + pg.input_value('#us_usuario'))
    pg.select_option('#us_planta', label='Lácteos El Roble'); pg.click('#modal footer [data-act=guardarUsuario]')
    pg.wait_for_selector('#msjAcceso'); m = pg.inner_text('#msjAcceso')
    ok('Usuario: pedro.perez' in m and 'Clave temporal:' in m and 'Lácteos El Roble' in m, 'mensaje de bienvenida completo')
    pg.click('#modal [data-act=closeModal] >> nth=0')
    pg.select_option('#side select', label='Lácteos El Roble'); pg.wait_for_timeout(400)
    ok('Lácteos' in pg.inner_text('#view'), 'el administrador abre otra planta')
    salir()

    # ---------------- Nuevo usuario con clave temporal
    seccion('Primer ingreso de un usuario nuevo')
    clave = m.split('Clave temporal:')[1].split()[0]
    pg.fill('#lg_u', 'pedro.perez'); pg.fill('#lg_c', clave); pg.click('#lg_b'); pg.wait_for_selector('#fClave')
    ok(pg.locator('#modal [data-act=closeModal]').count() == 0, 'el cambio de clave es obligatorio')
    pg.fill('#ck_n', 'Pedro2026'); pg.fill('#ck_r', 'Pedro2026'); pg.click('#modal footer [data-act=guardarClave]'); pg.wait_for_selector('#fClave', state='detached', timeout=8000)
    ok(pg.locator('#fClave').count() == 0, 'clave cambiada y entra al programa')
    ok('Lácteos' in pg.inner_text('#side'), 've solo su planta')
    salir()

    # ---------------- Celular
    seccion('Celular (390 × 844)')
    pg.set_viewport_size({'width': 390, 'height': 844})
    entrar('carlos')
    ok(pg.evaluate('document.documentElement.scrollWidth <= window.innerWidth + 1'), 'sin desplazamiento horizontal en el panel')
    pg.screenshot(path=os.path.join(SALIDA, '05-celular-panel.png'))
    pg.click('#top [data-act=menu]'); pg.wait_for_timeout(300)
    ok(pg.evaluate("document.getElementById('app').classList.contains('menu')"), 'abre el menú lateral')
    pg.screenshot(path=os.path.join(SALIDA, '06-celular-menu.png'))
    pg.click('#side a[data-v=recepcion]'); pg.wait_for_timeout(250)
    ok(pg.evaluate('document.documentElement.scrollWidth <= window.innerWidth + 1'), 'sin desplazamiento horizontal en recepción')
    pg.screenshot(path=os.path.join(SALIDA, '07-celular-recepcion.png'))
    pg.click('#top [data-act=menu]'); pg.wait_for_timeout(250); pg.click('#side a[data-v=produccion]'); pg.wait_for_timeout(250)
    pg.click('#view .vh [data-act=nuevaOP]'); pg.wait_for_selector('#fOP tbody.grp')
    ok(pg.evaluate('document.documentElement.scrollWidth <= window.innerWidth + 1'), 'formulario de producción cabe en el celular')
    pg.screenshot(path=os.path.join(SALIDA, '08-celular-produccion.png'))
    br.close()

srv.shutdown()
if errores_js:
    print('\nErrores de JavaScript en la página:'); [print('  -', e) for e in errores_js[:20]]
print('\n%d de %d pruebas correctas. Errores JS: %d' % (total[0] - len(fallos), total[0], len(errores_js)))
sys.exit(1 if fallos or errores_js else 0)
