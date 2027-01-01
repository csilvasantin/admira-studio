# Novedades de AdmiraStudioImporter

## 1.0.24 · Etiquetas prioritarias

- Se muestran cuatro sugerencias por vídeo. «Ver más» despliega hasta 32 temas respaldados por el contenido.
- Las etiquetas elegidas se conservan al plegar. Stock admite hasta 48, incluidas las de proyecto, formato y subtítulos.

## 1.0.23 · Etiquetas con contexto

- El panel reconoce temas en español e inglés y agrupa equivalencias. Descarta las palabras sueltas de las frases del título.
- Las descripciones públicas completas permiten identificar ponentes, fuentes y hashtags cuando YouTube recorta la vista previa.
- Abre **Por qué estas etiquetas** para consultar la pista que respalda cada propuesta. Se incluyen las mejoras de la candidata 1.0.22.

## 1.0.22 · Etiquetas por tema

- Revisa las sugerencias junto al vídeo. Selecciona una o varias, quita las que sobren y añade las tuyas con Intro o coma.
- Se consideran las palabras clave, el título, la descripción y los subtítulos visibles. El canal y las etiquetas genéricas dejan de rellenar el campo.
- **Analizar vídeo** usa hasta tres fotogramas locales con la IA de Chrome en equipos compatibles. Si el vídeo está en pausa se usa la imagen actual. El panel indica cuándo solo hay texto.
- Sin permisos nuevos. Las sugerencias se descartan al cambiar de vídeo.

## 1.0.21 · Recortar y unir

- Arrastra las marcas de entrada y salida. Mantén Alt (⌥) y arrastra en un hueco para añadir otro tramo. También puedes pulsar + Tramo. El botón Corte / Fundido elige cómo unirlos. Abre ⛶ junto a Salida para trabajar a pantalla completa.
- El vídeo conserva las pistas WebVTT disponibles de YouTube. En Stock puedes activar o apagar los subtítulos desde el reproductor. El inglés añade #subtitles y el castellano #subtitulos. Los textos ya grabados en la imagen forman parte del vídeo.
- Ayuda plegable y acceso directo desde el panel, incluso si está activa la importación automática. Mismos permisos.

## 1.0.20 · Marcas de recorte en YouTube

- Entrada verde, salida ámbar y franja del tramo elegido sobre la barra de YouTube y del vídeo incrustado del importador.
- Sincronización con tiempos escritos, marcas y deslizadores; pista resumida en la web para ver la selección sin la extensión.
- Las marcas no capturan clics de reproducción. Se ocultan durante anuncios, al desactivar el recorte, cerrar el panel o cambiar de vídeo.
- ES/EN, anchuras móviles y escritorio; mensajes limitados al formulario y al vídeo correspondientes. Sin permisos nuevos.
- Publicada en Chrome Web Store, comprobado el 27-dic-2026 en la ficha pública (1.0.20) y en el panel de Google («Publicado - público»). Gratuita y disponible en todas las regiones. Se envió el 26-dic-2026 con publicación automática; sustituye la revisión 1.0.19 cancelada. Se conservan ambos ZIP y los recibos originales.

## 1.0.19 · Exportar a redes

Preparada el 19-dic-2026 · enviada a revisión el 26-dic-2026, con el OK de Carlos y publicación automática tras la aprobación. Google mostraba la 1.0.16 como publicada al confirmar el envío. El paquete incluye los cambios de las candidatas 1.0.17 y 1.0.18.

- Botón **Exportar a redes** en el panel, debajo de la cabecera. Abre `https://admira.studio/publicar/` en una pestaña nueva, en el idioma del panel (ES/ENG). Allí eliges una pieza de Stock, conectas el canal de YouTube o el perfil de LinkedIn del cliente y publicas.
- Sin permisos nuevos. La extensión solo abre la página: no ve las cuentas, los permisos ni lo que publicas.
- Lo importado de otras redes, y lo adaptado a partir de ello, no se puede publicar. La ventana lo explica.
- La descripción de la ficha y la privacidad mencionan también la publicación.

Necesita que la ventana `/publicar/` esté desplegada en la web. Publicar requiere una cuenta autorizada para el cliente; mientras dure el piloto, solo está abierto para algunos.

## 1.0.18 · LinkedIn en el panel y el botón dice qué falta

Incluye todo lo de la 1.0.17 (candidata del 6-dic-2026: ES/ENG, logo oficial y recuperación del panel). Salta a 1.0.18 porque ese número ya se envió a la Chrome Web Store.

- **LinkedIn y otros enlaces públicos se importan dentro del panel**, igual que en Telegram: pega un enlace de LinkedIn (`lnkd.in` o `linkedin.com`) o usa el menú contextual. Stock primero lo pide al nodo de descarga y, si no lo consigue, busca la imagen, el vídeo o el audio en la propia página. Desde la 1.0.16 estos enlaces se quedaban con el panel en negro: Stock los envía a `/importar-enlace/`, donde la extensión no estaba conectada. Lo mismo pasaba con cualquier importación con destino a pantalla (prioridad 0/1 o «Añadir al final de una playlist»).
- Al guardar en Stock el panel se cierra solo y abre la ficha, como en YouTube; así Stock crea la otra orientación. En la 1.0.17 había que pulsar «Ver contenido en Stock». Si el envío a la pantalla queda pendiente, el panel espera a que lo reintentes o a que pulses ese botón.
- Sin permisos nuevos: la extensión no lee LinkedIn; lo hace Admira Studio.
- **Adaptación básica: siempre las dos versiones.** FORMATOS sale por defecto en «Vertical y horizontal», también en YouTube. Se guarda el original y Stock crea la otra orientación con fondo difuminado: un horizontal se ve en vertical y al revés, listo para players landscape y portrait. Antes YouTube elegía según las medidas y, si no las conocía, conservaba solo el original.
- Los enlaces de LinkedIn y otras webs muestran FORMATOS (original, vertical, horizontal, ambos o los formatos del proyecto). Vídeo/audio y subtítulos siguen siendo solo de YouTube.
- Con el botón **Importar** desactivado ya no aparece la rueda de espera. Esa rueda daba a entender que el panel estaba trabajando. Debajo del botón se explica qué falta: entrar con Google (sesión caducada), elegir un proyecto, marcar vídeo o audio, o reintentar la comprobación de la sesión. «Entrar con Google» se resalta cuando hace falta.
- La rueda solo aparece mientras se comprueba la sesión o hay una importación en curso.
- Si Admira Studio no responde en 45 s, el panel deja de esperar y ofrece «Reintentar».
- «Listo para importar» ya no aparece mientras el botón esté bloqueado.
- Los mensajes nuevos de esta versión también se traducen con el botón ENG/ES.

## 1.0.17 · Recuperación del panel · candidata del 6-dic-2026

Enviada a la Chrome Web Store (estado indicado el 11-dic-2026; publicación sin confirmar).

- Botón ENG/ES junto a la versión para cambiar toda la interfaz, el menú y los mensajes a inglés o español. Se recuerda la elección sin cambiar las etiquetas, los proyectos ni el contenido importado.
- La cabecera muestra el icono oficial de Admira en lugar de la letra A. Se incluye en el paquete y conserva sus proporciones en paneles estrechos.
- Si el formulario no carga en 20 segundos o falla su carga, el panel muestra un error y vuelve a permitir la importación conservando los datos. Comprueba tu sesión y Stock antes de reintentar: la falta de confirmación no demuestra que el contenido no se haya guardado.
- Si Stock confirma que ha guardado todo el lote pero no llega la ficha de resultado, se abre Stock después de 10 segundos sin repetir la importación.
- Los enlaces multimedia y las importaciones con destino o prioridad muestran también su formulario en el panel. Tras guardar, «Ver contenido en Stock» abre la ficha; los errores de envío a pantalla siguen visibles para poder reintentar ese envío.
- Las descargas largas que ya han cargado el formulario continúan con los controles de tiempo del servicio.
- La reconexión con el proceso de la extensión vuelve a comunicar si hay una importación activa.

No requiere cambios en el servicio de Stock ni añade permisos de Chrome.

## 1.0.16 · Importación en el panel lateral

Confirma, sigue el progreso y reintenta desde el panel. Mantén el panel abierto hasta que aparezca el resultado en Stock.

## 1.0.15 · Ventiladores de AdmiraNeXT05

- Atajo «VENTILADORES ADMIRANEXT05»: añade `#AdmiraMediaPlayer` (directo, rotación de los 7) o `#AdmiraNeXT05 #ventiladorN` (superdirecto: la pieza se queda fija en ese ventilador hasta que llegue otra).
- «#ventilador 3», «ventilador-3» o «#ventilador #3» se guardan como una sola etiqueta, `ventilador3`.
- Aviso si se importa como solo AUDIO con destino a los ventiladores: sus pantallas solo enseñan vídeo o imagen.

## 1.0.14 · Etiqueta automática de proyecto

El panel muestra la etiqueta del proyecto seleccionado y la envía a Stock junto con las etiquetas adicionales. «Todos los proyectos» permite importar sin etiqueta de proyecto.

## 1.0.13 · Aviso y actualización automática

- La extensión pide a Chrome que busque actualizaciones al arrancar, al abrir el panel y cada 3 horas. Cuando Chrome ha descargado la versión nueva, se aplica sola en cuanto el panel está cerrado y no hay una importación saliendo del panel.
- Si hay una versión publicada más reciente, el panel muestra «Nueva versión X disponible» con el botón **Actualizar**: aplica la actualización si Chrome ya la tiene o, si no, abre la ficha de la Chrome Web Store. El icono muestra «↑» mientras haya una actualización pendiente.
- Las copias cargadas como «descomprimida» (modo desarrollador) no se actualizan nunca: el aviso pide instalarla desde la Web Store.
- Las versiones se comparan número a número (1.0.12 es mayor que 1.0.9).
- La versión publicada se lee de `https://admira.studio/extensions/admira-studio-importer/release.json`, dentro del permiso de host ya existente. Permiso nuevo: `alarms` (sin aviso de permisos en Chrome).
- El empaquetador incluye `stock-size.js` (lo carga el manifest desde la 1.0.10) y comprueba que viajen todos los archivos que cargan el manifest, el service worker y el panel.

## 1.0.12 · Etiquetas del vídeo seleccionado y panel compacto

## 1.0.11 · Vídeo y audio en una sola importación

## 1.0.10 · Duración, peso y selección bajo 1 GB

## 1.0.9 · Botón de importación bajo Formatos

El botón Importar en Admira Studio ocupa el lugar del texto de ayuda, justo después de los formatos.

## 1.0.8 · Prioridad de emisión

Al importar se puede elegir una pantalla y añadir la pieza a la cola, darle paso inmediato o emitirla como aviso exclusivo. Por defecto se guarda en Stock.

## 1.0.7 · Enlaces multimedia

Importación de enlaces públicos y publicaciones de LinkedIn con detección del tipo en Stock. El menú contextual admite imágenes, vídeos y audio. Requiere la actualización web de importación multimedia.

## 1.0.6 · Formatos por proyecto (preparada; pendiente de envío)

- «Todos los formatos del proyecto»; sin formatos propios, vertical y horizontal.
- Catálogo de formatos custom y montajes, con recuento y orden V-H-V de pantallas.
- Verificación del proyecto y su catálogo antes de importar.
- Los formatos custom se trasladan desde Stock al Adaptador para revisión y exportación; no se anuncian como renders automáticos terminados.
- «Importación automática» debajo del botón de importar, marcada por defecto.
- Requiere desplegar la actualización web de formatos antes de publicar este paquete.


Historial de los cambios del paquete de Chrome. La ayuda pública ofrece este mismo apartado en [Novedades por versión](https://www.admira.studio/extensions/admira-studio-importer/support#novedades).

El estado indicado se comprobó el **27 de octubre de 2026**. Es una observación de ese día, no la fecha exacta de aprobación ni una garantía sobre la versión instalada. La [ficha oficial](https://chromewebstore.google.com/detail/admirastudioimporter/empmdckpifcmhnlalcmkpceanaehedhl) muestra la versión disponible para instalar.

## 1.0.2 · Subtítulos y formatos

**Estado observado:** aprobada por Google, lista para publicar con publicación diferida. Todavía no publicada; la versión pública seguía siendo la 1.0.1.

### Novedades

- Selector por vídeo de **Sin subtítulos, Castellano o English**.
- Selector de **formato original, vertical 9:16, horizontal 16:9 o ambos**, independiente del idioma.
- Las opciones se restablecen al cambiar de vídeo y se desactivan al elegir audio.
- Las elecciones actuales sustituyen etiquetas de subtítulos o formato incompatibles. El panel valida el máximo de diez etiquetas y 400 caracteres en total antes de importar.
- El panel muestra la versión 1.0.2 y confirma las opciones de procesamiento elegidas.

### Resultado y requisitos

Stock conserva el original y genera las copias solicitadas. Mantiene la pista de voz original; adapta la imagen completa sobre fondo desenfocado y coloca los subtítulos sobre cada formato final. La generación automática admite vídeos de hasta tres minutos y requiere mantener Stock abierto. Hay que revisar la transcripción y la traducción antes de usar el resultado.

El procesamiento depende de la actualización web de Stock, ya desplegada. Los permisos de Chrome y los dominios autorizados coinciden con los de la 1.0.1. La aprobación y la verificación del dominio no garantizan que desaparezca el aviso de Navegación segura mejorada.

## 1.0.1 · Importación a Stock

**Estado observado:** publicada en Chrome Web Store.

- Importación del vídeo de YouTube detectado al Stock de Admira Studio, sin pasar por Telegram.
- Vídeo MP4 con audio o extracción de audio MP3.
- Panel lateral con miniatura, título y canal; comentario, etiquetas e inicio automático opcional.
- Botón dentro de YouTube, icono de la extensión, menú contextual y atajo Alt+Shift+A.

Esta versión no incluye los selectores de subtítulos ni de orientación de la 1.0.2. La web actual permite solicitar una copia en castellano mediante la etiqueta `#capsula`.

## Mejoras de la web que acompañan a la 1.0.2

Se desplegaron por separado del paquete de Chrome:

- Carga de metadatos del vídeo compatible con el motor de procesamiento de Stock.
- Reconocimiento de voz y traducción automáticos mediante el servicio de IA de producción.
- Composición de subtítulos sobre la resolución final y adaptación vertical u horizontal conservando la voz original.
- Correcciones de fragmentos demasiado breves y de tiempos de reconocimiento; guardado seguro de etiquetas.

La prueba real completada el 27 de octubre generó nuevas copias ES vertical y horizontal de un vídeo de 102,957279 segundos. Ambas se decodificaron completas y conservaron la pista de audio original. No se reutilizaron subtítulos revisados como entrada de esa generación.

La descarga del SRT completo sigue siendo un parche local pendiente de integrar y desplegar. No forma parte del paquete 1.0.2 aprobado.
