# Creativito en admira.studio

La ventana que abre `/creativito` en la consola ⌘ Experto. Es el asistente de diseño de admira.live/windows95: misma mesa, mismos dibujos y mismo consejero.

## Qué es copia y qué es propio

| Fichero | Origen |
| --- | --- |
| `creativito/win95-asistente-{taller,escena,diseno}.mjs`, `creativito/start-programs.png`, `admira-logo-retro.svg` | Copia exacta del repositorio del Consejo. **No se editan aquí.** |
| `creativito/index.html`, `creativito.css`, `creativito.mjs`, `idioma.mjs` | Propios: la página que monta la mesa, su aspecto y los textos en inglés |
| `assets/creativito-ventana.mjs` | Propio: el marco (mover, tamaño, minimizar, maximizar, cerrar) |
| `functions/api/council/diseno.js` y `vale.js`, `functions/_vale-creativito.js` | Propios: el encargo desde aquí |

La copia se renueva con `node scripts/creativito-copia.mjs <clon del repositorio del Consejo>`. Con `--comprobar` solo mira si está intacta. `creativito/ORIGEN.json` guarda de qué commit salió.

Los dibujos de Admira y Nike son demos que se dibujan en el navegador. Todo lo demás es un encargo a Walt Disney.

## Cómo viaja un encargo

1. La mesa llama a `/api/council/diseno`, la misma ruta que en admira.live.
2. Aquí se comprueba la sesión y que la cuenta sea del equipo de AdmiraNeXT. Las cuentas asignadas a un cliente, los invitados, los partners y las sesiones de agente reciben un aviso claro y no se envía nada.
3. Se reenvía a admira.live con un vale firmado que dura un minuto y solo lleva una huella de la persona, nunca su correo.
4. admira.live pregunta a `/api/council/vale` si el vale es nuestro, entrega el encargo a Disney y guarda el recibo a nombre de esa huella.

No hay clave compartida entre los dos sitios. **admira.live se publica antes**: mientras no conozca el vale, los encargos contestan «admira.live no ha aceptado encargos desde admira.studio. No se ha enviado nada.» y las demos siguen funcionando.

## Qué no está

La fila Demo, «Estilo», «Interactuar», «Música», el micrófono, el altavoz del globo y su doble clic para pedir otro consejo pertenecen al escritorio de Win95 y no a la mesa.

`/creativito` con la ventana ya abierta conserva lo que haya en la mesa; en Win95 vuelve a dibujar el logo.

## Interactivos de AInimation

Desde el editor, «Abrir en Admira Studio» abre la mesa en una pestaña con su propia sesión. La dirección solo lleva el sitio de origen, el idioma y un identificador aleatorio. Las dos ventanas verifican el origen, la pestaña y ese identificador. El encargo se rellena en la mesa y espera a que la persona pulse Diseñar. Siguen vigentes los permisos de Studio.

«Usar en AInimation» entrega únicamente una imagen PNG del dibujo actual al editor que abrió la mesa. Si se edita el encargo hay que dibujarlo otra vez. Guardar SVG sigue disponible. El proyecto, la cuenta y los datos del consejero se quedan en sus respectivos sitios.
