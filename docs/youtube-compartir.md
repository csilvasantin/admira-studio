# Compartir ▸ YouTube (Stock)

Sube un vídeo del Stock al **canal de Admira**. Para publicar en las cuentas de un cliente está el
[exportador a redes](exportador-redes.md), con otros secretos y otro proyecto de Google.

Botón **Subir a YouTube** en la tarjeta de los vídeos del Stock (`data-act="compartir"`).
Abre un modal con título, descripción y privacidad (por defecto *Oculto/unlisted*) y llama a
`POST /api/youtube/upload` (Pages Function). También ofrece **🔗 Compartir enlace** (Web Share API o copiar al portapapeles).

## Endpoint
- `GET /api/youtube/upload` → `{conectado: true|false}`.
- `POST /api/youtube/upload {id, title?, description?, privacyStatus?}` → `{ok, id, url}`.
- Requiere sesión de Pixeria de **superusuario** (o la sesión de agente) y mismo origen.
- Busca el asset en `https://stock.admira.store/stock/index.json`, solo acepta vídeos servidos desde `stock.admira.store`,
  y hace `videos.insert` con subida reanudable, pasando el MP4 en streaming (sin cargarlo en memoria).
  La descripción incluye `Fuente: <url del asset>`; los tags del asset pasan a tags de YouTube.
- Sin secretos responde `503 {"error":"youtube-no-conectado","mensaje":"YouTube no conectado"}` y el botón queda desactivado.

## Configuración única (Carlos)
1. Google Cloud Console → proyecto (p. ej. `admira-youtube`) → *APIs y servicios* → habilitar **YouTube Data API v3**.
2. *Pantalla de consentimiento OAuth*: tipo Externo (o Interno si es Workspace), añadir el scope
   `https://www.googleapis.com/auth/youtube.upload`, y añadir tu cuenta como *usuario de prueba*.
   **Importante:** en modo «Testing» el refresh token caduca a los 7 días → publicar la app («In production»).
   Los vídeos de apps sin auditar **ya no quedan bloqueados en privado**: YouTube retiró esa restricción el
   2-nov-2026 ([historial de la API](https://developers.google.com/youtube/v3/revision_history)). Se puede subir en
   oculto o en público sin pedir la auditoría. Hay que enviar siempre `privacyStatus`: si falta, YouTube usa *público*.
3. *Credenciales* → crear **ID de cliente OAuth** tipo *Aplicación web*, URI de redirección
   `https://developers.google.com/oauthplayground`.
4. Obtener el refresh token en <https://developers.google.com/oauthplayground>: ⚙ → «Use your own OAuth credentials»
   (client id/secret) → scope `https://www.googleapis.com/auth/youtube.upload` → *Authorize* con la cuenta
   **dueña o gestora del canal** de Admira (elegir el canal/cuenta de marca correcto) → *Exchange authorization code for tokens*
   → copiar `refresh_token`.
5. Guardar como secretos del proyecto Pages `pixeria` (Production y Preview):
   ```
   npx wrangler pages secret put YOUTUBE_CLIENT_ID --project-name pixeria
   npx wrangler pages secret put YOUTUBE_CLIENT_SECRET --project-name pixeria
   npx wrangler pages secret put YOUTUBE_REFRESH_TOKEN --project-name pixeria
   ```
   (Y lo mismo en el proyecto de admira.studio si el espejo debe poder publicar.)

## Cuota
`videos.insert` tiene un cupo propio: **100 subidas al día por proyecto**, 1 por llamada. Ya no cuesta 1.600 unidades.
El resto de llamadas comparte 10.000 unidades al día. Las peticiones no válidas también gastan. El cupo se renueva a
medianoche del Pacífico (09:00 en Madrid). Ampliarlo exige pasar una auditoría de YouTube.
Fuente: [cuotas de la YouTube Data API](https://developers.google.com/youtube/v3/determine_quota_cost), comprobado el
19-dic-2026. Al agotarse, el endpoint responde `429 youtube-cuota`.

## Automatización (diseño, no implementado)
Solo para el canal propio de Admira. En canales de clientes, YouTube exige el consentimiento expreso de su dueño
antes de automatizar subidas.

- **Opción A (preferida): hook en la subida.** Cuando el Worker de `api.admira.store` publique un asset `type=capsula`
  (o vídeo con tag `capsula`), encola `{id}` en una Cloudflare Queue; un consumidor llama a la misma lógica
  (`functions/_youtube.js`) y guarda `youtubeId` en el asset (para no subirlo dos veces).
- **Opción B: cron.** Un Worker con *Cron Trigger* (p. ej. cada hora) lee `stock/index.json`, filtra cápsulas
  con vídeo y sin `youtubeId`, y sube hasta N por ejecución, sin pasar de las 100 subidas diarias del proyecto.
- En ambos casos: privacidad por defecto `unlisted`, idempotencia por `youtubeId`, reintento al día siguiente si `quotaExceeded`,
  y un registro (KV/D1) de lo publicado.
