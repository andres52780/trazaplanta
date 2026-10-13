# TrazaPlanta · Cómo funcionan los usuarios y las claves

## En una frase

Los usuarios se guardan en la hoja **Usuarios** del libro **TrazaPlanta · Maestro**, en su Google Drive. **Se crean desde la aplicación**, nunca escribiendo en la hoja. La aplicación genera la clave temporal y la guarda cifrada.

## 1. El primer usuario: usted

Usted no se crea a mano. Lo crea la función **instalar** del servidor, que se ejecuta una sola vez (vea GUIA-ACTIVACION.md, paso A4, o ANTIGRAVITY.md):

- Usuario: **andres**
- Nivel: **Administrador general**
- Correo: andres52780@gmail.com
- Clave: una **clave temporal** que aparece en el registro de ejecución de Apps Script

Al entrar la primera vez, la aplicación le obliga a cambiar esa clave por una suya.

## 2. Crear una planta (un cliente)

1. Entre como administrador.
2. **Panel maestro → Nueva planta.**
3. Escriba el nombre del cliente, el NIT y la ciudad.

El servidor crea en su Drive la hoja `TrazaPlanta · <nombre>` dentro de la carpeta **Plantas**.

## 3. Crear el usuario de una persona

1. Menú **Usuarios → Nuevo usuario** (o acepte «Crear usuario» justo después de crear la planta).
2. Escriba el **nombre completo** de la persona. El **usuario** se sugiere solo: minúsculas, sin espacios ni tildes, por ejemplo `juan.perez`. Puede cambiarlo.
3. Elija el **nivel**:

| Nivel | Para quién | Puede | No puede |
|---|---|---|---|
| Usuario de planta | Operario, auxiliar | Registrar todo en su planta | Corregir ni anular |
| Jefe de calidad | Responsable de calidad del cliente | Registrar, corregir y anular en su planta (con motivo) | Ver otras plantas ni crear usuarios |
| Administrador general | Usted (o un socio de confianza) | Todo, en todas las plantas | — |

4. Elija la **planta** (no aplica para administrador general).
5. Pulse **Crear usuario**.

La aplicación muestra un **mensaje listo para enviar** con el enlace, el usuario y la clave temporal. Pulse **Copiar mensaje** y envíelo por WhatsApp o por correo. **La clave temporal no se vuelve a mostrar**; si se pierde, restablézcala (punto 5).

## 4. Primer ingreso de la persona

1. Abre el enlace e instala TrazaPlanta.
2. Entra con su usuario y la clave temporal.
3. El programa le exige crear su propia clave (mínimo 6 caracteres, distinta del usuario).
4. Desde ahí entra con su clave. La sesión dura 30 días en ese equipo.

## 5. Tareas frecuentes

| Necesita | Haga esto |
|---|---|
| Alguien olvidó su clave | **Usuarios → Restablecer clave.** Sale un mensaje nuevo con otra clave temporal. Las sesiones abiertas de esa persona se cierran. |
| Alguien ya no trabaja con el cliente | **Usuarios → Desactivar.** No puede entrar; sus registros se conservan con su nombre. |
| Cambiar el nivel o la planta de alguien | **Usuarios → Editar.** |
| Cambiar su propia clave | **Mi cuenta → Cambiar mi clave.** |
| Usted olvidó su clave | En el editor de Apps Script ejecute **restablecerClaveAdministrador**. |
| Suspender a todo un cliente | **Panel maestro → Editar planta → Desactivada.** Ninguno de sus usuarios entra. |

## 6. Qué hay en la hoja «Usuarios»

| Columna | Contenido |
|---|---|
| Usuario | Nombre de ingreso (único en todo el sistema) |
| Nombre | Nombre completo de la persona |
| Nivel | `super`, `jefe` o `usuario` |
| Planta | Nombre de su planta («Todas» para el administrador) |
| Correo | Opcional |
| Activo | Sí / No |
| Debe cambiar la clave | Sí mientras use una clave temporal |
| Creado · Último ingreso | Fechas |
| ID planta, seguridad 1, seguridad 2 | Ocultas. «Seguridad» es la clave **cifrada**: nadie, ni usted, puede leer la clave real |

**No escriba ni borre filas a mano.** Una clave escrita en la hoja no funciona porque el programa compara la clave cifrada. Use siempre la aplicación.

## 7. Seguridad

- Las claves se cifran con SHA-256 y una «sal» distinta por usuario, repetido 300 veces.
- Tras 5 intentos fallidos, el usuario queda bloqueado 10 minutos.
- Los permisos se verifican en el servidor: aunque alguien manipule la aplicación, el servidor rechaza lo que su nivel no permite.
- La hoja **Sesiones** (oculta) guarda las sesiones activas cifradas. Se limpia sola.
