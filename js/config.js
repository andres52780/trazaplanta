/* =====================================================================
   TrazaPlanta · CONFIGURACIÓN
   ---------------------------------------------------------------------
   ÚNICO archivo que usted debe editar al publicar la aplicación.

   API_URL  → Dirección del servidor de Google Apps Script. Es la URL que
              aparece al «Implementar como aplicación web» y termina en
              /exec. Mientras esté vacía, la app funciona en MODO
              DEMOSTRACIÓN con datos ficticios guardados en el equipo.
   APP_URL  → Dirección pública donde quedó publicada esta aplicación
              (por ejemplo https://trazaplanta.netlify.app/). Se usa en el
              mensaje de bienvenida que se envía a cada usuario nuevo.
              Si se deja vacía se usa la dirección actual.
   SOPORTE  → Correo que verán los usuarios para pedir ayuda.
   ===================================================================== */
window.TRAZA_CONFIG = {
  API_URL: 'https://script.google.com/macros/s/AKfycbyqil1P6RGWb2o-f_yVfovP9-ULKgrSq3OMAksp7GOLxSuKVZuYSdvPIdto4_hrWD2ioQ/exec',
  APP_URL: 'https://andres52780.github.io/trazaplanta/',
  SOPORTE: 'andres52780@gmail.com'
};
