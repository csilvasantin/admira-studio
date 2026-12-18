# Recrear vídeo con GOOD local

GOOD usa Wan 2.1 VACE 1.3B mediante el flujo nativo de outpainting de ComfyUI. Genera vídeo en las zonas enmascaradas de todos los fotogramas; no usa una imagen fija como fondo. La recreación de imagen conserva su motor separado.

Primera etapa: primeros 3 segundos, 854 × 480 px horizontal o 480 × 854 px vertical. Muestreo temporal de 49 fotogramas a 16 fps, 20 pasos; exportación a 25 fps, original central superpuesto y audio original copiado sin generar ni cambiar la música. El lienzo interno de la IA es 864 × 480 (o 480 × 864); se recortan 5 píxeles por cada extremo externo para entregar 480p. No se recorta el original.

## Instalación validada

- ComfyUI oficial: `6607f36b53c7b695b160ac5b52d595e9e3752a2d`.
- Python 3.12, PyTorch con MPS; entorno virtual separado. Consultar el manifiesto local para versiones exactas.
- Pesos oficiales Comfy-Org / Wan 2.1: `wan2.1_vace_1.3B_fp16.safetensors`, `umt5_xxl_fp16.safetensors`, `wan_2.1_vae.safetensors` (unos 16 GB en total). No se suben al repositorio.
- ComfyUI escucha en `127.0.0.1:8189`, sin nodos de pago ni extensiones; el puente escucha en `127.0.0.1:6385`.
- `tools/creativo-good/install-local.py <directorio GOOD>` instala los lanzadores del usuario actual después de instalar el entorno y los pesos. Para detenerlos se utiliza `launchctl bootout` sobre sus dos plist de `~/Library/LaunchAgents`.

El Creativo solicita `/health` para enlazar con el puente. Chrome puede pedir permiso para acceder al servicio local. La pareja permanece en memoria, no se publica una clave en JavaScript. El puente valida Host, Origin y cabecera de sesión; solo admite Studio y los dos puertos locales de verificación. No acepta URLs ni rutas de archivo del cliente. No se expone a la red ni abre túneles.

## Recuperación

El identificador incluye hash de los bytes originales, motor/version, orientación y ajustes de la prueba. La petición se reclama una sola vez, se guarda antes de enviarla a ComfyUI y no se reenvía ante una respuesta incierta. Al recargar, el Creativo consulta el mismo identificador. Una desconexión deja la observación pendiente y conserva el original. No vuelve a generar ni a publicar en Stock automáticamente.

Las pruebas anteriores de fondo fijo conservan sus resultados y se identifican como tales. Las nuevas órdenes `/recrear video horizontal|vertical` tienen otro identificador y nunca utilizan la API de imagen.

GOOD necesita este Mac encendido. No hay consumo de créditos de un proveedor; el cálculo utiliza el equipo local. BETTER y BEST quedan pendientes y no existe sustitución automática por un motor de pago.

## Duración completa (Adaptador · Creativo vídeo, 18-dic-2026)

El Adaptador (`/adaptaciones/`) usa GOOD para el modo Creativo de las fuentes de vídeo: la IA inventa los márgenes del formato **con movimiento durante todo el vídeo**, en este Mac y sin coste. Es una ruta nueva del mismo puente (`/v2/jobs`, motor `wan-vace-1.3b-completo-v1`); la prueba de 3 s de `/recrear` no cambia.

- **Troceo:** pasadas de 49 fotogramas a 16 fps que se solapan 9 (avance de 2,5 s). Cada pasada recibe como contexto fijo (máscara 0) el final de la anterior, con el original real en el centro, para que el fondo continúe sin saltos; al coser, los 9 fotogramas de solape se funden linealmente.
- **Resolución:** el modelo trabaja a ~480p con la proporción del formato (864×480, 480×864, 480×480…; máximo ~560 000 px). El fondo se escala al tamaño del formato (p. ej. 1920×1080) y encima va el original a su resolución con un fundido de 1,5 % del lado corto (4–48 px) solo en los bordes que tocan lo generado. Sale a 25 fps con el audio de la fuente.
- **Tiempo:** unos 340 s por pasada a 864×480 en este Mac Studio (se mide y se ajusta solo). Un vídeo de 3 min son ~71 pasadas, unas 6–7 h. Máximo 10 min por vídeo.
- **Recuperación:** el trabajo se identifica por los bytes, el formato, el ambiente y los ajustes. Cerrar la página no lo para; volver a pulsar Generar lo recupera. Si se cancela o se detiene, las pasadas hechas se conservan y `resume` sigue desde la primera que falte (es local y gratis, así que reintentar una pasada no cuesta nada).
- **Rutas:** `POST /v2/jobs?w=&h=&ambiente=` (cuerpo: el vídeo, hasta 2 GB), `GET /v2/jobs/{id}`, `GET /v2/jobs/{id}/result`, `POST /v2/jobs/{id}/cancel`, `POST /v2/jobs/{id}/resume`. `/health` añade `motivo` (`modelos` o `motor`) y `completo`.
- **Código:** `tools/creativo-good/completo.py` (cálculo puro, con pruebas en `test/creativo-good-completo.test.py`), `workflow.py` (`workflow_completo`), `server.py` (v2). Cliente: `adaptaciones/creativo-video.mjs`.
- **Actualizar el puente instalado:** copiar `server.py`, `workflow.py` y `completo.py` a `<GOOD>/app/` y `launchctl kickstart -k gui/$(id -u)/com.admira.creativo-good.bridge`.
