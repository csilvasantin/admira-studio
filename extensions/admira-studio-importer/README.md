# AdmiraStudioImporter

El código fuente corresponde a la **1.0.21**. El ZIP de 23 archivos y su huella se documentan en `candidate-1.0.21.json`. Conserva los permisos de la 1.0.20. Consulta la [guía del editor](../../docs/importar-fragmentos.md).

La **1.0.20 está publicada en [Chrome Web Store](https://chromewebstore.google.com/detail/admirastudioimporter/empmdckpifcmhnlalcmkpceanaehedhl)**, comprobado el **27-dic-2026** en la ficha pública y en el panel de Google («Publicado - público»). Es gratuita y está disponible en todas las regiones. Añade marcas **ENTRADA / SALIDA** y una franja verde del tramo seleccionado sobre la barra real de YouTube, tanto en el vídeo de origen como en el reproductor incrustado del importador. Cambian al escribir tiempos, mover los deslizadores o marcar el instante actual. La web muestra además una pista de selección junto al reproductor. Conserva los permisos existentes y mover las marcas no importa archivos. Se envió a revisión el **26-dic-2026**, con el OK de Carlos y publicación automática. Para incorporar estas marcas se canceló el envío 1.0.19; su ZIP y recibo originales se conservan.

La **1.0.19**, preparada el **19 de diciembre de 2026** y enviada a revisión el **26 de diciembre de 2026**, añade al panel el botón **Exportar a redes**: abre `https://admira.studio/publicar/` en una pestaña nueva, en el idioma del panel. No pide permisos nuevos y la extensión no interviene en la publicación. Su revisión se canceló para enviar la 1.0.20, que incluye esas mejoras y las candidatas 1.0.17 y 1.0.18; `/publicar/` ya está desplegada. Guía del exportador: [docs/exportador-redes.md](../../docs/exportador-redes.md).

El ZIP publicado es `extensions/AdmiraStudioImporter-v1.0.20.zip`; el recibo y checksum están en `submission-1.0.20.json`. La comprobación de publicación está en `publication-1.0.20.json`, separada del recibo original. El ZIP 1.0.19 y su recibo documentan el envío anterior, cancelado antes de subir la 1.0.20. No reconstruir ni sobrescribir ninguno de los dos ZIP.

La versión disponible en la tienda se indica en `release.json`. Recarga YouTube después de instalar una actualización. Las copias descomprimidas no se actualizan automáticamente: desactiva la copia de prueba antes de usar la de la tienda. El ZIP 1.0.19 enviado y su recibo se conservan intactos. Para generar el ZIP de la 1.0.18, usa el commit `2d63e2b7`, el último con esa versión.

La **1.0.18**, preparada el **11 de diciembre de 2026** y pendiente de envío, reúne la candidata 1.0.17 del 6 de diciembre (ES/ENG, logo oficial y recuperación del panel) con LinkedIn dentro del panel, la adaptación básica (siempre vertical y horizontal) y el botón **Importar** que explica qué falta cuando está bloqueado. Salta a 1.0.18 porque la 1.0.17 ya se envió a la Chrome Web Store. Conserva los permisos y el servicio de Stock de la 1.0.16. Sus mejoras se han incluido en el envío de la 1.0.19 del 26-dic-2026; en esa actualización no se envió un paquete 1.0.18 separado.

Si no se confirma la carga del formulario, el panel libera el botón y conserva los datos. Comprueba tu sesión y Stock antes de reintentar para evitar duplicados. Si Stock ya confirmó todo el lote, el panel abre Stock aunque no llegue la ficha final; no repite la importación. Las descargas largas que ya están activas continúan con los límites del servicio.

Los enlaces multimedia (LinkedIn y otras webs) y los envíos a pantalla se muestran en su formulario dentro del panel. Una vez guardado el archivo, el panel se cierra solo y abre su ficha en Stock, que crea la otra orientación con fondo difuminado. Si el envío a pantalla está pendiente, el panel espera: puedes reintentarlo desde el mismo formulario sin volver a importar el archivo, o pulsar «Ver contenido en Stock».

La cabecera utiliza el [icono vectorial verde oficial de Admira](https://admira.com/wp-content/uploads/2022/08/admira-icon_green.svg), disponible en el [catálogo de marca](https://admira.com/es/branding-es/). Se incluye sin modificar en `icons/admira.svg`, con sus proporciones originales y sin depender de una descarga al abrir el panel.

Junto a la versión, **ENG** cambia la interfaz a inglés y **ES** vuelve al español. Se recuerda el idioma en este navegador. Cambia las etiquetas de la interfaz, las ayudas, los avisos, el menú y el progreso; conserva los títulos del contenido, los nombres de proyecto, las etiquetas y las selecciones del formulario.

Para preparar el paquete de esta versión, sin instalarlo ni enviarlo a Google:

```sh
python3 scripts/package-importer.py /ruta/de/salida/AdmiraStudioImporter-v1.0.20.zip
```

Extensión Chrome Manifest V3 para importar imágenes, vídeos y audios desde enlaces públicos al Stock. La 1.0.8 añade prioridades 0, 1 y 2 y selección de pantalla en Studio. La 1.0.7 permite pegar un enlace de LinkedIn en el panel y conserva las opciones de YouTube.

## Qué incluye

- Botón flotante **IMPORTAR EN ADMIRA** dentro de YouTube.
- Panel lateral persistente con miniatura, título, canal, formato, comentarios y etiquetas.
- Importación de vídeo MP4 o audio MP3.
- Opción por vídeo **Cápsula con subtítulos en castellano**: conserva el original y crea una copia con el audio original y subtítulos visibles, hasta tres minutos. Requiere también la actualización web de Stock descrita más abajo.
- Inicio automático opcional y progreso completo dentro de Admira Studio.
- Menú contextual **Importar en Admira Studio**.
- Atajo `Alt+Shift+A` para importar el vídeo actual con los valores guardados.

La extensión no contiene claves ni descarga el vídeo por su cuenta. Abre un handoff seguro hacia `https://www.admira.studio/stock.html`, que reutiliza el flujo existente `yt-dlp → Stock` y la sesión del usuario.

La política específica de la extensión está publicada en `https://www.admira.studio/extensions/admira-studio-importer/privacy` y el soporte en `https://www.admira.studio/extensions/admira-studio-importer/support`.

## Instalación recomendada

Instala la versión publicada desde [Chrome Web Store](https://chromewebstore.google.com/detail/admirastudioimporter/empmdckpifcmhnlalcmkpceanaehedhl). En la comprobación del 27 de octubre de 2026, la 1.0.1 seguía publicada y Google había aceptado la 1.0.2 con publicación diferida: todavía no se había publicado. No sustituyas una instalación existente para revisar este cambio.

## Novedades por versión

Consulta [CHANGELOG.md](CHANGELOG.md) para comparar las versiones y la [ayuda pública, apartado Novedades](https://www.admira.studio/extensions/admira-studio-importer/support#novedades). La 1.0.1 importa vídeo/audio, comentarios y etiquetas; la 1.0.2 incorpora los selectores de idioma de subtítulos y formato de copia. El historial distingue las novedades del paquete de Chrome de las mejoras desplegadas en Stock.

La publicación de una extensión y el aviso de confianza de Navegación segura mejorada son comprobaciones distintas. Google decide la confianza del editor según su historial de cumplimiento; verificar el dominio no garantiza que desaparezca el aviso ni fija un plazo. [Ayuda de Chrome](https://support.google.com/chrome/answer/2664769?hl=es).

## Desarrollo y carga descomprimida

Para desarrollar una versión nueva en un perfil de pruebas, utiliza esta carpeta del código fuente. El ZIP público `AdmiraStudioImporter-v1.0.1.zip` corresponde a la versión anterior. Después:

1. Abre `chrome://extensions`.
2. Activa **Modo de desarrollador**.
3. Pulsa **Cargar descomprimida**.
4. Selecciona esta carpeta: `extensions/admira-studio-importer`.
5. Abre cualquier vídeo o Short de YouTube.

## Subtítulos y formatos (1.0.2 aprobada, publicación diferida)

La versión instalada 1.0.1 se mantiene intacta. En ella, la corrección web ya publicada permite pedir ES marcando un vídeo con `#capsula` en Etiquetas o Comentarios. La versión 1.0.2 añade dos selectores por vídeo: **Subtítulos / Subtitles: ninguno, castellano o inglés**, y **Formato de la copia: original, vertical 9:16, horizontal 16:9 o ambos**. Se restablecen al cambiar de vídeo y se desactivan en audio; no se guardan como preferencias.

El handoff conserva su formato existente. Transporta las opciones con etiquetas funcionales explícitas: `subtitulos-es`, `subtitles-en` o `sin-subtitulos`; `formato-original`, `adaptar-vertical`, `adaptar-horizontal` o `adaptar-ambos`. Las elecciones actuales sustituyen otras etiquetas de opción contradictorias; las etiquetas de cliente se conservan. Si se exceden diez etiquetas o 400 caracteres, el panel pide corregirlas antes de importar.

Stock mantiene el original. Si se combinan subtítulos y formato, transcribe y traduce una vez, prepara cada formato y coloca los subtítulos sobre su resolución final. Las copias de formato conservan la imagen completa sobre fondo desenfocado, la cadencia de origen y la pista de audio copiada. Una proporción ya existente se reutiliza; un cuadrado con «ambos» genera dos proporciones. La deduplicación distingue idioma y proporción, y un fallo parcial no vuelve a generar la copia ya guardada. El límite automático es de 180 segundos. La transcripción automática debe revisarse.

Esta ampliación depende de `assets/importer-options.mjs`, los módulos de cápsulas/subtítulos, `app.js` y `stock.html`. La web con subtítulos y formatos se desplegó tras PR139; las correcciones de reconocimiento y tiempos de PR142/143 se desplegaron después. La prueba real del 27 de octubre completó una generación automática nueva en ambos formatos, de 102,957279 segundos, con la pista de audio idéntica al original. El paquete 1.0.2 está aprobado por Google, con publicación diferida; no debe publicarse sin una instrucción posterior.

Para preparar el paquete revisable, sin instalar ni enviar a Google:

```sh
python3 scripts/package-importer.py /ruta/de/salida/AdmiraStudioImporter-v1.0.2-candidate.zip
```

Para la actualización oficial se sube ese paquete completo a la ficha existente, con versión superior a 1.0.1, se actualizan capturas/textos y se envía a revisión. Se recomienda publicación diferida para verificar la web antes de distribuir. Fuente: https://developer.chrome.com/docs/webstore/update. No es necesario crear otra extensión ni otro ID.

Cada vídeo entregado al importador es la referencia de imagen y voz. La copia subtitulada mantiene resolución, encuadre y cadencia; quemar los subtítulos requiere recodificar la imagen (H.264, CRF 18), por lo que no se promete identidad de píxeles ni mejora del original. La pista de audio se copia sin volver a comprimirla: no se sustituye por una voz sintetizada. La copia mono 16 kHz usada para reconocer voz solo se envía al transcriptor y nunca se usa como audio del vídeo final. Si el audio original no es compatible con el MP4 de salida, la generación informa del fallo en lugar de degradarlo silenciosamente.

Pruebas locales (sin servicios de IA reales ni escrituras en Stock):

```sh
node --test test/admira-studio-importer.test.mjs test/capsula-traduce.test.mjs test/stock-subtitles.test.mjs test/etiquetas-funcionales.test.mjs test/capsula-alterna.test.mjs
```

La corrección web propia de Studio se identifica en `.source-patches/importer-auto-subtitles-web.json` y se publicó separada del paquete de extensión. PR139 integró la 1.0.2 y sus herramientas de prueba; PR142/143 añadieron correcciones web posteriores. Al portar la fuente hay que conservar estos cambios; no regenerar el espejo antiguo sobre las mejoras publicadas.

### Resultado de la prueba real (26-oct-2026)

El vídeo ya importado `1793037808156-6vymvy` permitió reproducir un fallo `media` al cargar los metadatos con el reproductor nativo. La corrección publicada lee duración y dimensiones mediante FFprobe del mismo motor FFmpeg que extrae el audio. La prueba real en navegador obtuvo 320×240, 19.063583s y 115276bytes de audio con una sola descarga. La cola del motor es común a cápsulas alternas y subtítulos. También se repinta el estado tras finalizar para evitar una insignia «en curso» después de fallar.

La prueba REST aislada (`scripts/test-importer-subtitles-real.mjs`) devolvió HTTP401/código10000. La auditoría de lectura del run40403239960 confirmó un token activo con acceso a Pages (200), pero sin acceso al catálogo de Workers AI (403/código10000). Esta credencial de CI es distinta del binding AI de producción: no se cambiaron permisos ni credenciales. El workflow manual arranca por defecto en modo `audit`, sin inferencias ni escrituras; `render` debe seleccionarse expresamente y requiere una credencial autorizada para esa API.

Se completó una alternativa local con reconocimiento real de Whisper medium.en y traducción revisada en el chat. La copia está en [Stock #1898](https://www.admira.studio/stock.html?highlight=1793048061800-nnxzdn): 19,063583 s, 320×240, 15 fps, cinco bloques ES. Se comprobó que el bitstream de audio es idéntico al original y que el archivo publicado coincide con el generado. Esto demuestra la entrega local y su publicación, sin dar por aprobada la integración automática. La extensión instalada no se modificó y se restauraron las etiquetas temporales del original.

## Publicar

Cada release debe actualizar **antes de preparar el ZIP**:

1. `CHANGELOG.md`, con una entrada nueva por versión, novedades para el usuario, límites y dependencias de la web.
2. `support.html#novedades`, con el mismo resumen visible desde la ayuda. Actualizar la fecha de comprobación y el estado al enviar, aprobar o publicar; una aprobación diferida no cuenta como publicación.
3. Esta guía y los textos de la ficha que hayan quedado desfasados. Mantener las entradas de versiones anteriores.

Las notas de una versión deben describir su paquete exacto. Las mejoras web y las propuestas todavía sin desplegar se registran por separado. La fecha de aprobación solo se da como exacta si consta en la evidencia; en otro caso se indica cuándo se observó el estado.

### Actualizaciones y `release.json` (desde 1.0.13)

- Las instalaciones desde la Web Store se actualizan solas: la extensión llama a `chrome.runtime.requestUpdateCheck()` al arrancar, al abrir el panel y cada 3 h (`chrome.alarms`), y aplica la versión descargada (`onUpdateAvailable` → `chrome.runtime.reload()`) cuando el panel está cerrado y no hay una importación saliendo del panel.
- `release.json` (servido en `https://admira.studio/extensions/admira-studio-importer/release.json`, público en `functions/_middleware.js`) indica la versión **publicada** en la Web Store. Si es mayor que la instalada, el panel muestra «Nueva versión X disponible» y el botón **Actualizar** (aplica la actualización o abre la ficha). **Cámbiala solo cuando la ficha pública muestre la versión nueva**, no al enviarla a revisión.
- Las copias «descomprimida» (modo desarrollador o ZIP del repo) no se actualizan nunca; el aviso pide instalar la de la Web Store.
- Para ver la versión que sirve Google: `curl -s "https://clients2.google.com/service/update2/crx?response=updatecheck&prodversion=131.0&acceptformat=crx3&x=id%3Dempmdckpifcmhnlalcmkpceanaehedhl%26uc"`.

Pasos de una versión nueva: subir `version` en `manifest.json` y en la comprobación de `scripts/package-importer.py`; CHANGELOG y `support.html#novedades`; generar el ZIP; subirlo en el Developer Dashboard y, si se usa publicación diferida, pulsar **Publicar** tras la aprobación; cuando la ficha muestre la versión, actualizar `release.json` y desplegar la web.

Prepara el ZIP con `scripts/package-importer.py`: incluye los archivos de ejecución y los iconos, con `manifest.json` en la raíz. La documentación y la ayuda web no se añaden al paquete. Para cada versión futura, actualiza la versión y la comprobación del empaquetador; conserva intacto cualquier ZIP ya enviado a Google. Después se sube el nuevo paquete al Chrome Web Store Developer Dashboard.

Los textos, justificaciones y recursos gráficos preparados para la ficha están en `extensions/admira-studio-importer-store/`.

### Verificación automática en producción

Tras PR140 y el despliegue 40404111096, el vídeo importado `1792770584397-znilej` generó automáticamente con el binding AI real una [versión con 23 frases ES](https://www.admira.studio/stock.html?highlight=1793050177742-l99iqd). Original y copia conservan 720×1280, 30fps y 59.015011s; el hash de la pista de audio es idéntico. Se restauraron las etiquetas temporales del original y del clip de robótica sin voz utilizado para la comprobación negativa. La transcripción automática todavía requiere revisión editorial: esta muestra incluye una hora mal reconocida y dos frases muy breves al final. No se presenta como transcripción revisada.
