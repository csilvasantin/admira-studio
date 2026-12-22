# Cómo se identifica Admira Studio ante el Stock

El Stock (`api.admira.store`) guarda quién sube y quién cambia cada pieza. Admira Studio le manda el token de quien tiene la sesión: el mismo que firma `/auth/api-token`, que dura 15 minutos. No hay claves nuevas. La parte del Stock se explica en `docs/stock-identidad.md` de `pixer-worker`.

## Qué usar al escribir en el Stock

| Desde | Cómo |
|---|---|
| Una página, por el propio dominio (`/stock-publish`, `/stock-upload/*`) | Con `fetch` basta: va la cookie y la función añade el token |
| Una página, directa a `api.admira.store` | `stockFetch` de `assets/stock-credencial.mjs`, o `paidFetch` en `app.js` |
| Una función de Pages | `cabeceras({..., ...await credencial(request, env)})`, de `functions/_stock-proxy.js` |
| Un script o un agente | `X-Fleet-Key` con su clave de flota. `lanzamiento` la lee de `ADMIRA_FLEET_KEY` |

Si no hay sesión, se envía sin token y es el Stock quien decide. Si el token ha caducado, `stockFetch` pide otro y lo intenta una vez más.

Una subida por partes solo necesita el token al empezar (`/stock-upload/start`) y en el `/stock-publish` del final.

## Previews

Los previews (`*.admira-studio.pages.dev`) firman con otra clave, así que producción no reconoce sus tokens. Para probar una subida desde un preview, usa `STOCK_API_BASE` con un `wrangler dev` del Worker.
