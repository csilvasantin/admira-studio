# Vídeos para el player de iPhone y iPad

El flujo stock-ios.yml consulta el índice de Stock cada 15 minutos. También recoge los vídeos del importador de Studio. Primero revisa los más recientes, hasta 10 fuentes o 3 conversiones nuevas por tanda. La hora de inicio depende de la cola de GitHub Actions. Se puede ejecutar manualmente con el ID de una pieza de Stock.

El proceso valida el tamaño y el hash de la fuente si consta en Stock. FFmpeg trabaja sin claves de publicación y solo abre ficheros locales. Si el vídeo ya es compatible se registra la revisión. Para VP9, AV1, WebM o audio incompatible se genera un MP4 H.264 con audio AAC si lo había. Comprueba duración, presencia de audio y decodificación completa antes de publicar. Las piezas de hasta 1 GiB se procesan con un presupuesto de salida de 300 MiB. Las que no se puedan convertir aparecen como errores y se reintentan tras seis horas.

La segunda tarea vuelve a comprobar la fuente antes de escribir en pixer-stock. No sustituye el asset original ni edita el índice general, las etiquetas o las playlists. Publica asset-h264.mp4 junto al original, comprueba los bytes y ETag y entonces actualiza stock/ios-h264-v1.json para admira.tv. El registro stock/ios-scan-v1.json guarda la revisión por huella y los próximos reintentos. Se conservan las variantes existentes. Si una pieza se sustituye manteniendo su ID y existe otra variante se requiere revisión.

Para detener la generación se puede desactivar el flujo de Studio. Los originales y las variantes publicadas se conservan. Para aislar un problema de selección, el player sigue usando la fuente habitual si el manifiesto deja de estar disponible.

Prueba local sin publicar, con Python 3.11 o posterior, FFmpeg y ffprobe instalados

    python3 -m unittest discover -s scripts -p test_stock_ios.py
    STUDIO_VIDEO_OUTPUT="$(mktemp -d)" python3 scripts/stock_ios.py prepare --id ID_DE_STOCK

La publicación usa un token efímero de GitHub Actions. El Worker de .github/stock-ios solo acepta este flujo en main y limita las escrituras a las variantes y sus dos índices. Para actualizarlo se ejecutan npm ci, node --test worker.test.mjs y wrangler deploy desde esa carpeta. No se requieren claves de Cloudflare en los trabajos programados.
