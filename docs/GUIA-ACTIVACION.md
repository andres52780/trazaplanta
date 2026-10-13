# TrazaPlanta · Guía de activación

Esta guía deja funcionando el sistema con su cuenta **andres52780@gmail.com**. Se hace una sola vez y toma unos 30 minutos. Al terminar tendrá:

- La base de datos en su Google Drive (carpeta **TrazaPlanta**), donde verá todos los registros de todas las plantas.
- El servidor que conecta la aplicación con su Drive.
- La aplicación publicada en internet, con un enlace que cada cliente abre e instala con un botón.

Necesita: un computador, su cuenta de Google y la carpeta **TrazaPlanta** descomprimida (el archivo .zip que recibió).

> Los nombres de los botones de Google y Netlify pueden variar un poco con el tiempo. Si un botón no aparece exactamente igual, busque el más parecido.

---

## Parte A · El servidor en Google (unos 20 minutos)

### A1. Crear el proyecto

1. Entre a **https://script.google.com** con la cuenta andres52780@gmail.com.
2. Pulse **Nuevo proyecto**.
3. Arriba a la izquierda, donde dice «Proyecto sin título», haga clic y escriba **TrazaPlanta servidor**. Pulse **Cambiar nombre**.

### A2. Mostrar el archivo de configuración

1. En la barra izquierda pulse el engranaje **Configuración del proyecto**.
2. Marque la casilla **Mostrar el archivo de manifiesto «appsscript.json» en el editor**.
3. Vuelva al editor con el icono **< >** (Editor) de la barra izquierda.

### A3. Pegar los tres archivos

En la carpeta del proyecto, abra la carpeta **backend**. Abra cada archivo con el Bloc de notas, seleccione todo (Ctrl+A), copie (Ctrl+C) y péguelo así:

| En el editor de Google | Pegue el contenido de |
|---|---|
| **appsscript.json** (borre todo lo que tenga y pegue) | `backend/appsscript.json` |
| **Código.gs** o **Code.gs** (borre todo y pegue) | `backend/Code.gs` |
| Archivo nuevo **Core** (vea abajo) | `backend/Core.gs` |

Para crear el archivo **Core**: pulse el **+** junto a «Archivos» → **Secuencia de comandos** → escriba `Core` → Enter. Borre lo que trae y pegue el contenido de `backend/Core.gs`.

Pulse **Guardar** (el icono del disquete o Ctrl+S).

### A4. Instalar la base de datos

1. Arriba, en la lista de funciones (junto al botón «Ejecutar»), elija **instalar**.
2. Pulse **Ejecutar**.
3. Google pedirá permiso:
   - **Revisar permisos** → elija su cuenta.
   - Aparecerá «Google no ha verificado esta app». Es normal: el programa es suyo. Pulse **Configuración avanzada** → **Ir a TrazaPlanta servidor (no seguro)** → **Permitir**.
4. Abajo se abre el **Registro de ejecución**. Busque estas líneas y **anótelas**:

```
 SU USUARIO:       andres
 CLAVE TEMPORAL:   xxxx-1234
```

En su Google Drive ya aparece la carpeta **TrazaPlanta** con el libro **TrazaPlanta · Maestro**.

### A5. Publicar el servidor

1. Arriba a la derecha pulse **Implementar** → **Nueva implementación**.
2. Junto a «Seleccionar tipo» pulse el engranaje → **Aplicación web**.
3. Complete:
   - Descripción: `Versión 1`
   - Ejecutar como: **Yo (andres52780@gmail.com)**
   - Quién tiene acceso: **Cualquier usuario**
4. Pulse **Implementar** (si pide permisos otra vez, acéptelos igual que en A4).
5. Copie la **URL de la aplicación web**. Termina en `/exec`. Guárdela: es la dirección de su servidor.
6. Pruebe: pegue esa URL en una pestaña nueva. Debe decir **«TrazaPlanta · servidor activo»**.

> «Cualquier usuario» significa que la aplicación puede comunicarse con el servidor. Nadie ve sus datos sin usuario y clave, y nadie tiene acceso a su Drive.

---

## Parte B · Publicar la aplicación (unos 10 minutos)

### B1. Conectar la aplicación con su servidor

1. En la carpeta del proyecto abra **js/config.js** con el Bloc de notas.
2. En la línea `API_URL: ''`, pegue la URL entre las comillas:

```js
API_URL: 'https://script.google.com/macros/s/AKfy...../exec',
```

3. Guarde el archivo.

### B2. Subir la aplicación a Netlify (gratis)

1. Entre a **https://app.netlify.com** y cree una cuenta. Puede pulsar «Sign up with Google».
2. Busque **Add new project** (o «Add new site») → **Deploy manually**.
3. Arrastre la carpeta **TrazaPlanta** completa al recuadro. El archivo `index.html` está en la raíz, así que la dirección abre directo la aplicación.
4. En unos segundos Netlify le da una dirección como `https://nombre-raro-123.netlify.app`.
5. Para un nombre más claro: **Site configuration** (o «Project configuration») → **Change site name** → por ejemplo `trazaplanta-andres`. Su dirección quedará `https://trazaplanta-andres.netlify.app`.

> Alternativa: GitHub Pages. Suba la carpeta a un repositorio y en Settings → Pages elija la rama `main` y la carpeta `/ (root)`. Antigravity puede hacerlo por usted: vea **ANTIGRAVITY.md**.

### B3. Su primer ingreso

1. Abra su dirección de Netlify.
2. Pulse **Instalar TrazaPlanta** (o el icono de instalar en la barra de direcciones de Chrome o Edge).
3. Entre con el usuario **andres** y la **clave temporal** de A4.
4. El programa le pedirá crear su propia clave. A partir de ahí entra con esa clave.

---

## Parte C · Su primer cliente (5 minutos)

1. En el **Panel maestro** pulse **Nueva planta** y escriba el nombre del cliente (ej.: «Lácteos San José · Chía»). Se crea su hoja en Drive.
2. Acepte **Crear usuario**. Escriba el nombre de la persona que va a registrar. El usuario se sugiere solo (ej.: `juan.perez`). Elija el nivel:
   - **Usuario de planta:** registra pero no corrige.
   - **Jefe de calidad:** registra y corrige en su planta.
3. Aparece un mensaje con el enlace, el usuario y la clave temporal. Pulse **Copiar mensaje** y envíelo por WhatsApp.
4. El cliente abre el enlace en su computador o celular, pulsa **Instalar TrazaPlanta**, entra y crea su clave. Listo.

Para practicar sin tocar datos reales, en el editor de Apps Script ejecute **crearPlantaDemo**: crea una «Planta de práctica» con datos y un usuario. Las credenciales aparecen en el registro.

---

## Dónde ver la información

En **Google Drive → TrazaPlanta**:

- **TrazaPlanta · Maestro**
  - **Plantas:** sus clientes y el enlace a la hoja de cada uno.
  - **Usuarios:** quién tiene acceso y su último ingreso.
  - **Actividad:** una fila por persona y por día, con veces que abrió el programa y qué registró.
- **Plantas → TrazaPlanta · (nombre de la planta)**: una pestaña por módulo (Insumos, Recepciones, Producción, Empaque, Despachos, Pedidos, Bajas…).

**No edite las hojas a mano.** Las columnas A y B están ocultas y son las que usa el programa. Para corregir algo, use la aplicación con su usuario: queda registrado quién corrigió y por qué.

---

## Cómo actualizar

**Cambios en la aplicación** (pantallas, textos):

1. Haga el cambio (usted o Antigravity).
2. Ejecute `python3 tools/build.py` desde la carpeta del proyecto.
3. En Netlify, abra su sitio → **Deploys** → arrastre otra vez la carpeta **TrazaPlanta**.
4. Los usuarios verán el aviso «Hay una versión nueva» con el botón **Actualizar**.

**Cambios en el servidor** (`Code.gs` o `Core.gs`):

1. Pegue los archivos nuevos en el editor de Apps Script y guarde.
2. Vaya a **Implementar → Administrar implementaciones** → lápiz (editar) → en «Versión» elija **Nueva versión** → **Implementar**.
3. **No cree una implementación nueva**: cambiaría la URL y tendría que actualizar config.js.

Si cambió `core.js`, ejecute antes `tools/build.py`: eso actualiza `backend/Core.gs`.

---

## Problemas frecuentes

| Qué pasa | Qué hacer |
|---|---|
| «El servidor no respondió como se esperaba» | La URL de config.js está mal copiada, o en A5 el acceso no quedó en «Cualquier usuario». |
| Olvidó su clave de administrador | En el editor de Apps Script ejecute **restablecerClaveAdministrador**. La clave nueva sale en el registro. |
| Un cliente olvidó su clave | Panel → **Usuarios** → **Restablecer clave** → copie el mensaje y envíelo. |
| «El servidor está ocupado» | Muchas personas guardaron al mismo tiempo. La aplicación reintenta sola en segundos. |
| Necesita los enlaces de las hojas | En el editor ejecute **verEnlaces**. |
| Quiere desactivar un cliente que no pagó | Panel maestro → **Editar** en la planta → Estado: **Desactivada**. Sus usuarios no podrán entrar; los datos se conservan. |

## Seguridad

- Las claves se guardan cifradas, nunca en texto.
- Las sesiones duran 30 días. Restablecer una clave o desactivar un usuario las cierra.
- Tras 5 intentos fallidos el usuario se bloquea 10 minutos.
- Los clientes no tienen acceso a su Drive: solo el servidor, con su cuenta, lee y escribe.
- Google guarda el historial de versiones de cada hoja. Además, descargue cada mes una copia: en la hoja, **Archivo → Descargar → Microsoft Excel**.
