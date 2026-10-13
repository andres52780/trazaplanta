# Instrucciones para Antigravity · Activar y publicar TrazaPlanta

Agente: este archivo te dice exactamente cómo poner TrazaPlanta en producción en la cuenta de Google **andres52780@gmail.com** y publicar la aplicación en GitHub Pages. Lee también `README.md` (arquitectura) y `docs/USUARIOS.md`.

Hay **tres momentos en que el usuario (Andrés) debe actuar él mismo**, porque Google exige que una persona autorice. Están marcados con 👤. Pídeselos y espera su confirmación.

---

## Requisitos en el equipo

- Node.js 18 o superior (`node -v`), Python 3 (`python3 --version`) y git.
- Una cuenta de GitHub y la herramienta `gh` con sesión iniciada (`gh auth status`). Si falta: `gh auth login`.

## Paso 0 · Guardar el estado inicial

```bash
git init && git add . && git commit -m "TrazaPlanta 2.0"
```

## Paso 1 · Herramienta de Google Apps Script (clasp)

```bash
npm install -g @google/clasp
```

👤 **Andrés:** abrir https://script.google.com/home/usersettings con andres52780@gmail.com y **activar «API de Google Apps Script»**.

```bash
clasp login
```

👤 **Andrés:** en el navegador que se abre, elegir andres52780@gmail.com y pulsar **Permitir**.

## Paso 2 · Crear y subir el servidor

Desde la raíz del proyecto:

```bash
python3 tools/build.py          # genera backend/Core.gs y corre las pruebas (deben pasar todas)
cd backend
clasp create --type standalone --title "TrazaPlanta servidor" --rootDir .
#   (en clasp 3.x el comando es: clasp create-script --type standalone --title "TrazaPlanta servidor" --rootDir .)
clasp push --force               # sube Code.gs, Core.gs y appsscript.json
```

Si `clasp create` reemplazó `appsscript.json`, restáuralo con `git checkout backend/appsscript.json` y vuelve a hacer `clasp push --force`. Debe incluir la sección `webapp` con `executeAs: USER_DEPLOYING` y `access: ANYONE_ANONYMOUS`.

## Paso 3 · Instalar la base de datos

```bash
clasp open                       # en clasp 3.x: clasp open-script
```

👤 **Andrés:** en el editor que se abre:

1. Elegir la función **instalar** en la lista de arriba y pulsar **Ejecutar**.
2. Aceptar los permisos: **Revisar permisos → su cuenta → Configuración avanzada → Ir a TrazaPlanta servidor → Permitir**.
3. Copiar del **Registro de ejecución** la **CLAVE TEMPORAL** del usuario `andres` y guardarla.

Esto crea en su Drive la carpeta `TrazaPlanta`, el libro `TrazaPlanta · Maestro` y el usuario administrador.

## Paso 4 · Publicar el servidor como aplicación web

```bash
clasp deploy --description "Versión 1"      # en clasp 3.x: clasp create-deployment --description "Versión 1"
clasp deployments                           # en clasp 3.x: clasp list-deployments
```

Toma el **ID de implementación** que NO es `@HEAD`. La URL del servidor es:

```
https://script.google.com/macros/s/<ID_DE_IMPLEMENTACION>/exec
```

Verifícala: `curl -sL "<URL>"` debe contener «TrazaPlanta · servidor activo». Si Google pide autorizar la app web, 👤 Andrés abre la URL en el navegador y acepta.

Guarda el ID de implementación en `backend/IMPLEMENTACION.txt`: lo necesitarás para actualizar sin cambiar la URL.

## Paso 5 · Conectar la aplicación y publicarla en GitHub Pages

1. En `js/config.js` pon la URL en `API_URL`.
2. Desde la raíz:

```bash
python3 tools/build.py
git add . && git commit -m "Conectar con el servidor"
gh repo create trazaplanta --public --source . --push
gh api -X POST repos/{owner}/trazaplanta/pages -f "source[branch]=main" -f "source[path]=/"
```

(Reemplaza `{owner}` por el usuario de GitHub; `gh api user -q .login` lo muestra.) El repositorio debe ser público para usar GitHub Pages gratis. No contiene contraseñas: el servidor exige usuario y clave.

3. La aplicación queda en `https://<usuario>.github.io/trazaplanta/`. Pon esa dirección en `APP_URL` de `js/config.js`, ejecuta `python3 tools/build.py`, haz commit y push.
4. Espera 1–2 minutos y abre la dirección. Debe mostrar la pantalla de ingreso **sin** el aviso de «Modo demostración».

`index.html` está en la raíz a propósito: la dirección publicada abre la aplicación directamente. No la muevas a una subcarpeta.

## Paso 6 · Verificar

👤 **Andrés:** entrar con `andres` y la clave temporal, crear su clave, crear una planta de prueba y un usuario. Usa la lista de `docs/PRUEBAS.md`.

Opcional: en el editor de Apps Script ejecutar `crearPlantaDemo` para tener una planta de práctica con datos.

---

## Cómo hacer cambios después

| Cambio | Qué hacer |
|---|---|
| Reglas de negocio | Editar `js/core.js` (nunca `backend/Core.gs`), luego `python3 tools/build.py` |
| Pantallas o estilos | Editar `js/*.js` o `css/app.css`, luego `python3 tools/build.py` |
| Publicar la app | `git commit` + `git push` (GitHub Pages se actualiza solo; los usuarios ven «Hay una versión nueva») |
| Publicar el servidor | `cd backend && clasp push --force && clasp deploy -i <ID_DE_IMPLEMENTACION> --description "…"` (en clasp 3.x: `clasp update-deployment <ID> …`) |

**Nunca crees una implementación nueva para actualizar**: cambiaría la URL y todas las apps instaladas perderían la conexión.

Antes de cada publicación, `python3 tools/build.py` debe terminar en «Listo» con todas las pruebas correctas. La prueba en navegador es `python3 tests/e2e.py` (requiere `pip install playwright` y `playwright install chromium`).
