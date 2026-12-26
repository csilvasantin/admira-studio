# AdmiraStudioImporter · Chrome Web Store

## Ficha

- Nombre: `AdmiraStudioImporter`
- Resumen: `Importa contenido público al Stock de Admira Studio y abre la web para publicar tus creaciones en YouTube y LinkedIn.`
- Categoría conservada en la ficha al enviar la 1.0.20: `Comunicación`
- Idioma principal: `Español`
- Precio: `Gratis`
- Visibilidad: `Pública`
- Regiones: `Todas las regiones`
- Sitio web: `https://www.admira.studio/extensions/admira-studio-importer/support`
- Soporte: `https://www.admira.studio/extensions/admira-studio-importer/support`
- Privacidad: `https://www.admira.studio/extensions/admira-studio-importer/privacy`

## Descripción detallada

AdmiraStudioImporter importa imágenes, vídeos y audios desde enlaces públicos al Stock de Admira Studio. Pega un enlace, elige un resultado de YouTube o utiliza el menú contextual de Chrome.

Funciones principales:
- Busca vídeos de YouTube desde el panel y detecta vídeos, Shorts y directos abiertos.
- Importa vídeo MP4 o extrae audio MP3. También admite enlaces públicos de LinkedIn y otras páginas con contenido multimedia accesible.
- Conserva comentarios, etiquetas y el proyecto autorizado para tu cuenta.
- Ofrece subtítulos visibles en castellano o inglés y copias verticales 9:16, horizontales 16:9 o ambos formatos. Conserva el original y evita repetir versiones ya generadas.
- Permite elegir todos los formatos del proyecto o un formato personalizado, incluidos montajes multipantalla. Los formatos personalizados se revisan y exportan desde el Adaptador.
- Muestra el formulario, el progreso y los errores de importación en el panel lateral; al terminar abre la ficha del contenido en Stock.
- Interfaz en español o inglés con ENG/ES junto a la versión.
- Botón dentro de YouTube, icono de extensión, menú contextual y atajo Alt+Shift+A.
- Importación automática opcional: puedes desactivarla para revisar el formulario antes de empezar.

Novedades de la versión 1.0.19:
- Botón «Exportar a redes» que abre la web de Admira Studio para publicar tus creaciones en YouTube o LinkedIn, para los clientes habilitados. La extensión solo abre esa página: la conexión de cuentas y la publicación ocurren en la web. El contenido importado de otras redes no se puede volver a publicar mediante ese exportador.
- Incluye la interfaz ES/EN, el logo oficial, la recuperación del panel y la importación de enlaces de LinkedIn dentro del panel.
- Explica qué falta cuando el botón Importar está desactivado: iniciar sesión, elegir proyecto o seleccionar un formato.

Para completar la importación necesitas una cuenta autorizada de Admira Studio. El acceso a los proyectos depende de los permisos de esa cuenta. El origen debe permitir acceder al contenido multimedia. Los subtítulos y las adaptaciones automáticas admiten vídeos de hasta tres minutos; revisa la transcripción antes de usarla.

La extensión es gratuita y no incluye publicidad ni analítica propia. El procesamiento y la importación se realizan en Admira Studio. La extensión no solicita permisos nuevos en esta actualización.

## Única finalidad

Importar contenido multimedia público seleccionado por el usuario al Stock de Admira Studio, con sus etiquetas, comentarios y proyecto autorizado. El acceso Exportar a redes abre la web de Admira Studio para gestionar creaciones propias: la extensión no conecta cuentas sociales ni realiza publicaciones.

## Justificación de permisos

- `sidePanel`: muestra el formulario de importación junto al vídeo sin abandonar YouTube.
- `storage`: conserva temporalmente el vídeo detectado, sincroniza el formato y el inicio automático, y recuerda localmente el idioma y el estado de actualización. Las etiquetas del contenido no se guardan como preferencias.
- `contextMenus`: añade la acción “Importar en Admira Studio” sobre páginas, enlaces y contenido multimedia público, incluidos YouTube, LinkedIn y otras páginas compatibles.
- `alarms`: comprueba periódicamente las actualizaciones de la extensión.
- `declarativeNetRequestWithHostAccess`: configura el referente HTTPS del reproductor incrustado de YouTube para que la vista previa funcione.
- Hosts de YouTube: detecta la URL y los metadatos visibles del vídeo actual, busca vídeos y muestra la vista previa.
- Host `admira.studio`: verifica la sesión y los proyectos autorizados, consulta la versión publicada y muestra el formulario y el resultado de importación en el panel.

## Privacidad · respuestas del panel

- ¿Usa código remoto? `No`.
- Datos tratados: `información de identificación personal de la cuenta autorizada`, `historial web limitado al contenido seleccionado`, `contenido del sitio web (título, canal y miniatura)` y `contenido aportado por el usuario (comentario y etiquetas)`.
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

## Envío 1.0.20 · 26-dic-2026

Novedades 1.0.20: marca la entrada y la salida de un fragmento con sus tiempos y ve el intervalo resaltado sobre la barra de YouTube, tanto en el vídeo de origen como en el reproductor incrustado del importador. Las marcas se actualizan al escribir los tiempos o utilizar los botones y deslizadores del formulario. La selección no modifica el vídeo original.

Google confirmó el envío a revisión de la 1.0.20. Publicación automática tras la aprobación; gratuita, pública y todas las regiones. Se canceló la revisión 1.0.19 para incorporar las marcas. Recibo: `submission-1.0.20.json`.
