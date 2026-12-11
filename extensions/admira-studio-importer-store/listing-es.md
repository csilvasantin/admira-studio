# AdmiraStudioImporter · Chrome Web Store

## Ficha

- Nombre: `AdmiraStudioImporter`
- Resumen: `Importa imágenes, vídeos y audios desde enlaces públicos directamente al Stock de Admira Studio.`
- Categoría: `Productividad`
- Idioma principal: `Español`
- Precio: `Gratis`
- Visibilidad: `Pública`
- Regiones: `Todas las regiones`
- Sitio web: `https://www.admira.studio/extensions/admira-studio-importer/support`
- Soporte: `https://www.admira.studio/extensions/admira-studio-importer/support`
- Privacidad: `https://www.admira.studio/extensions/admira-studio-importer/privacy`

## Descripción detallada

Pega un enlace público, incluido un post de LinkedIn, para importar su imagen, vídeo o audio al Stock de Admira Studio. Elimina el paso intermedio por Telegram y mantiene visible el contexto de la importación.

Funciones principales:

- Detecta vídeos, Shorts y directos de YouTube.
- Importa vídeo MP4 o extrae audio MP3.
- Permite añadir comentarios y etiquetas antes de importar.
- Subtítulos visibles en castellano o inglés, con detección del idioma original y sin cambiar la voz.
- Copias verticales 9:16, horizontales 16:9 o ambas, conservando la imagen completa sobre fondo desenfocado.
- Mantiene el original y evita repetir copias ya generadas.
- Abre un panel lateral persistente con miniatura, título y canal.
- Interfaz en español o inglés: pulsa ENG/ES junto a la versión. Recuerda el idioma y conserva tus datos y selecciones.
- Utiliza el logo oficial de Admira y permite recuperar el panel cuando no carga el formulario o falta la navegación final después de guardar.
- Ofrece botón dentro de YouTube, icono de extensión, menú contextual y atajo Alt+Shift+A.
- Inicia automáticamente la importación o la deja preparada para confirmarla.
- Muestra el formulario y el progreso en el panel y abre la ficha de Stock al terminar.

Los subtítulos y las adaptaciones se procesan en Admira Studio para vídeos de hasta tres minutos. Mantén Stock abierto y revisa la transcripción automática antes de utilizarla. Las opciones se eligen para cada vídeo y se desactivan al importar solo audio.

La extensión es gratuita, no contiene anuncios, no incorpora analítica y no descarga el contenido por su cuenta. Para completar la importación se necesita una cuenta autorizada de Admira Studio.

## Única finalidad

Preparar, bajo una acción explícita del usuario, la importación de un contenido multimedia seleccionado hacia el Stock de Admira Studio.

## Justificación de permisos

- `sidePanel`: muestra el formulario de importación junto al vídeo sin abandonar YouTube.
- `storage`: conserva temporalmente el vídeo detectado, sincroniza el formato y el inicio automático, y recuerda localmente el idioma y el estado de actualización. Las etiquetas del contenido no se guardan como preferencias.
- `contextMenus`: añade la acción “Importar en Admira Studio” sobre páginas, enlaces y contenido multimedia.
- `alarms`: comprueba periódicamente las actualizaciones de la extensión.
- `declarativeNetRequestWithHostAccess`: configura el referente HTTPS del reproductor incrustado de YouTube para que la vista previa funcione.
- Hosts de YouTube: detecta la URL y los metadatos visibles del vídeo actual, busca vídeos y muestra la vista previa.
- Host `admira.studio`: verifica la sesión y los proyectos autorizados, consulta la versión publicada y muestra el formulario y el resultado de importación en el panel.

## Privacidad · respuestas del panel

- ¿Usa código remoto? `No`.
- Datos tratados: `actividad de navegación limitada al vídeo actual`, `contenido del sitio web (título, canal y miniatura)` y `contenido aportado por el usuario (comentario y etiquetas)`.
- Finalidad: `funcionalidad de la aplicación`.
- Venta o transferencia para publicidad: `No`.
- Uso para crédito o préstamos: `No`.
- Lectura humana de datos: `No`, salvo solicitud concreta del usuario, seguridad o exigencia legal conforme a la política.
- Transmisión: el panel consulta la sesión, los proyectos y los metadatos del contenido seleccionado mediante HTTPS. Pulsar Importar envía la URL y las opciones a Admira Studio para iniciar la importación.
- Certificación de Uso Limitado: `Sí`.

## Instrucciones de revisión

1. Instalar la extensión y abrir cualquier vídeo público de YouTube.
2. Comprobar el botón `IMPORTAR EN ADMIRA` y el panel lateral.
3. Elegir vídeo o audio, añadir etiquetas y pulsar `IMPORTAR EN ADMIRA STUDIO`.
4. El formulario de Admira Studio se muestra dentro del panel; al completar la importación se abre la ficha del contenido en Stock.
5. Pulsar ENG junto a la versión para comprobar los textos en inglés y ES para volver al español. El idioma se conserva al volver a abrir el panel.
6. La detección de YouTube y el idioma pueden comprobarse sin credenciales. La importación final en Stock requiere una cuenta autorizada de Admira Studio; si Google exige acceso completo, proporcionar en el campo privado del revisor una cuenta temporal, nunca en la descripción pública.
