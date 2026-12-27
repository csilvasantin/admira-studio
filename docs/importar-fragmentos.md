# Importar sólo un fragmento de vídeo

En Stock, pega el enlace en el buscador y pulsa Importar (📥). También funciona en el diálogo del importador y en Importar enlace.

1. Activa «Importar sólo un fragmento».
2. Define **Entrada** y **Salida**. Se admiten segundos, `mm:ss`, `hh:mm:ss` y enlaces de YouTube con `t=`.
3. La duración aparece debajo de las marcas. «Ver selección» abre la vista previa de YouTube; los botones ⟦ y ⟧ toman el instante actual y las dos barras permiten afinarlo.
4. Pulsa Importar. El archivo que llega a Stock contiene sólo el intervalo, con su origen y sus marcas. Reimportar ese mismo intervalo reutiliza su pieza; otros intervalos y el vídeo completo tienen identidades diferentes.

Ejemplo de Carlos: `https://youtu.be/ly7cXmnB1-Y?t=837`, entrada **13:57**, salida **14:27**, duración **30 s**. Puedes pegar `https://youtu.be/ly7cXmnB1-Y?t=867` en Salida. La vista previa se carga sólo al pulsar su botón.

Las marcas son opcionales. Desactivarlas conserva la importación completa y los lotes. Para un recorte se usa un solo vídeo; audio y vídeo pueden seleccionarse por separado. Sin soporte de recortes, con marcas inválidas o si el archivo final no tiene la duración pedida, se avisa: nunca se sustituye por el vídeo completo.

## Ver el recorte sobre YouTube

Con Admira Importer **1.0.20**, la barra de YouTube muestra la **entrada en verde**, la **salida en ámbar** y una **franja verde** entre ambas, con sus tiempos. Se actualiza al escribir las marcas o mover los deslizadores. Funciona en la página de YouTube de origen y en el reproductor incrustado del formulario. La web ofrece también una pista de selección junto al reproductor, aunque no esté instalada la extensión.

La **1.0.20 está publicada en [Chrome Web Store](https://chromewebstore.google.com/detail/admirastudioimporter/empmdckpifcmhnlalcmkpceanaehedhl)**, comprobado el 27-dic-2026: pública, gratuita y disponible en todas las regiones. Tras instalarla o actualizarla, recarga la pestaña de YouTube. Si utilizabas una copia de prueba descomprimida, desactívala antes de usar la de la tienda. Conserva los permisos de la 1.0.19. Se envió a revisión el 26-dic-2026 con publicación automática; para incorporar las marcas se canceló la revisión anterior de la 1.0.19. Ambos paquetes exactos y sus recibos quedan archivados. El contenido original no se modifica al marcarlo.

El script incrustado usa `all_frames` sólo para URLs `/embed/` de YouTube, con el mismo origen ya autorizado. Sólo acepta mensajes de su padre en Admira Studio; el panel sólo comunica marcas al vídeo de origen y elimina las marcas al cerrarse. La barra conserva sus clics y controles. Referencia: [scripts de contenido y marcos de Chrome](https://developer.chrome.com/docs/extensions/develop/concepts/content-scripts#specify_frames).

## Contrato y despliegue

- Campo `clip: {start, end}` en segundos, normalizado a milisegundos, validado en navegador, relay, Tube y Stock.
- Tube anuncia `capabilities.clip`, devuelve el intervalo en start/status y verifica el archivo final con ffprobe (tolerancia de 0,3 s). Se usa `--download-sections` con `--force-keyframes-at-cuts`.
- Instalar en el nodo Studio con `python3 scripts/install-tube-clip.py /ruta/tube-server.js --apply`, sólo sin descargas ni trabajos pendientes. Antes, ejecutar sin `--apply` para comprobar los anclajes. Conserva una copia del servidor y no modifica credenciales. Revisar y reiniciar el servicio por separado.
- Los nodos antiguos siguen sirviendo importaciones completas; se omiten cuando se solicita un recorte.
- Publicar primero Tube y el Worker de Stock; después Studio. La firma de cada release y el tag de retorno se conservan en GitHub/Webmaster.
- Retorno Tube: restaurar la copia `tube-server.js.pre-clip-20261226T195511Z` y reiniciar cuando esté libre. Dejar Studio sin un nodo capaz muestra un aviso y no importa el vídeo completo.
- Retorno Stock anterior: versión Worker `f12d0b01-b691-4eb8-bc23-ba6f5be3bce1`. Volver primero a Studio anterior si se quiere desactivar la función.

## Verificación

- Tests de marcas, validaciones, relay, continuidad de trabajos y rechazo de nodos antiguos.
- Prueba del importador real en navegador aislado, ES/EN, escritorio y móvil; sin cuentas ni escrituras reales en Stock.
- Corte real yt-dlp → FFmpeg sobre un vídeo local silencioso de 900 s: intervalo 837–867, resultado 30 s. No se descargó el vídeo de YouTube para las pruebas.
- Stock: original, dos intervalos y audio distintos, reintentos y publicaciones concurrentes del mismo intervalo.

Las pruebas generales de Studio tienen fallos previos ajenos a esta función; se contrastaron con el commit base. Las pruebas específicas del importador y las 428 pruebas de Stock pasan con sus dependencias disponibles.
