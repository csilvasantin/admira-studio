# Exportador a redes (YouTube y LinkedIn)

Cada cliente conecta su canal de YouTube o su perfil de LinkedIn y publica allí piezas del Stock desde
`https://admira.studio/publicar/`. No tiene relación con el botón «Subir a YouTube», que sube al canal de
Admira con otros secretos ([youtube-compartir.md](youtube-compartir.md)).

> Este fichero se sirve en público, como todo el repositorio. No escribas aquí claves, valores de secretos,
> correos ni qué clientes están en el piloto.

## Cómo funciona

1. Se abre la ventana desde Stock (tarjeta y visor), desde la cola del Adaptador («Publicar #1234») o desde el
   botón «Exportar a redes» de la extensión. Siempre en pestaña propia: Google y LinkedIn no se dejan enmarcar.
   La dirección es `https://admira.studio/publicar/?pieza=<id>&lang=es|en`.
2. La persona elige el cliente, entre los que tiene permitidos, y la versión de la pieza (16:9, 9:16…).
3. Conecta la cuenta. Al volver de Google o LinkedIn tiene que **confirmar** que esa cuenta es la de ese
   cliente. Hasta entonces nadie puede publicar en ella.
4. Escribe el texto, elige quién podrá verlo, certifica los derechos y publica. El texto empieza vacío: la descripción
   de la ficha del Stock solo entra con «Usar la descripción de la ficha», porque no se sabe quién la escribió. Al
   cambiar de pieza hay que contestar y certificar otra vez.
5. El navegador pide al servidor que avance paso a paso. El vídeo va del Stock a la red sin pasar por el
   navegador. Si se cierra la pestaña, la publicación se retoma al volver.

| Pieza | Dónde está |
|---|---|
| Ventana | `publicar/index.html`, `assets/publicar-redes.mjs`, `assets/publicar-redes.css` |
| Rutas | `functions/api/redes/[[ruta]].js` |
| Redes | `functions/_redes-youtube.js`, `functions/_redes-linkedin.js` |
| Datos y cifrado | `functions/_redes.js` (tablas `redes_*` de `AUTH_DB`, se crean solas), `functions/_redes-cifrado.js` |
| Permisos y piloto | `functions/_redes-permisos.js` |
| De quién es la pieza | `functions/_pieza-cliente.js` |

## Quién puede publicar

| Persona | Clientes |
|---|---|
| Superusuario o rol `admin` | Todos |
| Rol `editor` con el proyecto `commercial:<id>` | Solo ese cliente |
| `editor` con `*` o `commercial-projects` | Ninguno, salvo que tenga además `commercial:<id>` |
| `viewer`, suspendido, caducado, fuera del directorio o sesión de agente | Ninguno |

- **Canal de YouTube**: lo usan todas las personas autorizadas del cliente. Si quien lo conectó pierde el acceso
  a ese cliente, el canal deja de funcionar hasta que otra persona lo vuelva a conectar.
- **Perfil de LinkedIn**: solo lo usa quien lo conectó. Los demás no lo ven, salvo los superusuarios, que ven que
  existe y pueden desconectarlo, pero no publicar en él.
- Una misma cuenta no puede estar activa en dos clientes. Solo un superusuario puede forzarlo.

## Altas que hace Carlos

Se pueden desplegar los ficheros antes de hacer nada de esto: sin secretos y sin piloto, las dos redes salen
como no disponibles y nadie puede conectar ni publicar.

### 1. Google (YouTube)

1. En <https://console.cloud.google.com> crea un proyecto **nuevo**, distinto del que da el acceso con Google a la
   web. Una app sin verificar admite 100 usuarios en toda su vida; si se agotan, no debe afectar al acceso.
2. **APIs y servicios → Biblioteca**: activa **YouTube Data API v3**.
3. **Google Auth Platform → Branding** (pantalla de consentimiento):
   - Nombre: `Admira Studio`. Correo de asistencia y de contacto: los de Admira.
   - Página principal: `https://admira.studio/`
   - Privacidad: `https://admira.studio/privacidad.html`
   - Condiciones: `https://admira.studio/terminos.html`
   - Dominio autorizado: `admira.studio`
4. **Audience**: tipo **Externo**. Pulsa **Publicar aplicación** para dejarla en **In production**. En «Testing»
   todas las conexiones caducan a los 7 días.
5. **Data Access**: añade exactamente estos permisos:
   - `openid`
   - `https://www.googleapis.com/auth/youtube.upload`
   - `https://www.googleapis.com/auth/youtube.readonly`
6. **Clients → Crear cliente → Aplicación web**. En **URI de redirección autorizados**, copia sin cambiar nada (sin
   `www` y sin barra final):

   ```
   https://admira.studio/api/redes/youtube/callback
   ```

7. Guarda el ID y el secreto en la bóveda y ponlos como secretos (paso 3).

**Verificación de Google.** No hace falta para el piloto: cada persona verá un aviso de «app no verificada» y
podrá continuar. Pídela antes de acercarte a los 100 usuarios. Necesitas:

- `admira.studio` verificado en Search Console con la misma cuenta que administra el proyecto;
- portada, privacidad y términos abiertos sin iniciar sesión, con los textos legales ya revisados;
- un vídeo sin listar que enseñe, en inglés, la conexión completa con la barra de direcciones visible y el uso
  de cada permiso;
- la justificación de cada permiso. Borrador:
  - `youtube.upload`: «Users publish videos they created in Admira Studio to their own channel. Each upload is
    started and confirmed by the user. No narrower scope allows uploading.»
  - `youtube.readonly`: «We show the user which channel is connected before uploading, and check whether YouTube
    finished processing the uploaded video. The upload scope does not allow either.»

### 2. LinkedIn

1. En <https://www.linkedin.com/developers/apps> crea una app asociada a la **página de empresa de Admira**, nunca a
   la de un cliente. La asociación no se puede cambiar después. Un superadministrador de la página debe aprobarla.
2. Privacidad: `https://admira.studio/privacidad.html`. El nombre y el logo no pueden contener partes de «LinkedIn».
3. **Products**: pide **Share on LinkedIn** y **Sign In with LinkedIn using OpenID Connect**. Se conceden sin revisión.
4. **Auth → OAuth 2.0 settings → Authorized redirect URLs**, sin cambiar nada:

   ```
   https://admira.studio/api/redes/linkedin/callback
   ```

5. En **OAuth 2.0 scopes** deben aparecer `openid`, `profile` y `w_member_social`. No los cambies después: pedir un
   conjunto distinto invalida las conexiones anteriores.
6. Guarda el Client ID y el Client Secret en la bóveda y ponlos como secretos (paso 3).

Esta app publica en **perfiles personales**. Las páginas de empresa («Próximamente» en la ventana) necesitan otra app,
solo con **Community Management API**, que pasa una revisión con datos de la empresa.

### 3. Secretos en Cloudflare Pages

Proyecto `admira-studio`, entorno Production. Cada orden pide el valor por teclado; no lo pongas en la misma línea.

```sh
npx wrangler pages secret put REDES_CLAVE_V1 --project-name admira-studio
npx wrangler pages secret put REDES_YOUTUBE_CLIENT_ID --project-name admira-studio
npx wrangler pages secret put REDES_YOUTUBE_CLIENT_SECRET --project-name admira-studio
npx wrangler pages secret put REDES_LINKEDIN_CLIENT_ID --project-name admira-studio
npx wrangler pages secret put REDES_LINKEDIN_CLIENT_SECRET --project-name admira-studio
npx wrangler pages secret put REDES_PILOTO --project-name admira-studio
```

| Nombre | Qué es |
|---|---|
| `REDES_CLAVE_V1` | Clave que cifra los permisos guardados: 32 bytes en base64. Se genera con `openssl rand -base64 32`. Guarda copia en la bóveda: si se pierde o se cambia, todos los clientes tienen que volver a conectar |
| `REDES_YOUTUBE_CLIENT_ID`, `REDES_YOUTUBE_CLIENT_SECRET` | Cliente OAuth del paso 1 |
| `REDES_LINKEDIN_CLIENT_ID`, `REDES_LINKEDIN_CLIENT_SECRET` | App del paso 2 |
| `REDES_PILOTO` | Qué clientes pueden usar cada red (apartado siguiente) |

**Los cambios de secretos no valen hasta el siguiente despliegue.** Después de ponerlos, ejecuta `./deploy.sh`.

No hay que ponerlos en Preview: esos despliegues usan la misma base de datos que producción, y las rutas solo
responden en `https://admira.studio`.

## Piloto y corte de emergencia

`REDES_PILOTO` es un JSON con los ids de cliente admitidos en cada red:

```json
{"youtube":["id-cliente"],"linkedin":["id-cliente","otro-cliente"]}
```

- `"*"` admite a todos los clientes: `{"youtube":["*"],"linkedin":["*"]}`.
- Si falta la variable, el JSON está mal o una red no aparece, esa red queda **cerrada para todos**, también para
  los superusuarios. El código es `piloto-cerrado`; la ventana dice «Esta red todavía no está abierta para este cliente».
- Para cortar una red, quítala del JSON y vuelve a desplegar. Las conexiones se conservan. Se comprueba también en
  cada paso de una subida, así que las que estén a medias se paran.
- Si no puedes esperar al despliegue, borra el cliente OAuth en Google o desactiva la app en LinkedIn.

### Antes de abrir a clientes: requisito previo del Stock

**No pongas en `REDES_PILOTO` a ningún cliente de fuera de Admira hasta que Carlos dé por cerrada la revisión de acceso al
Stock.** Los detalles no van aquí, porque este fichero es público. Mientras tanto, el piloto es solo con cuentas de Admira.

Las piezas nuevas del Stock ya guardan quién las subió (`subidoPor`; ver [docs/stock-identidad.md](stock-identidad.md)).
Al cerrar esa revisión, `origenVerificado` en `functions/_pieza-cliente.js` podrá usarlo.

La ventana no da por buena la ficha de una pieza: avisa de que hay que comprobarla y no copia su descripción sin que se
le pida.

### Pruebas con cuentas de Admira

- [ ] Un vídeo de más de 150 MB en YouTube, en privado, cerrando la pestaña a mitad y continuando después.
- [ ] Un vídeo corto en YouTube en público.
- [ ] Un vídeo y una imagen en LinkedIn, visibles solo para contactos. Es la prueba decisiva: la documentación de
      LinkedIn no dice expresamente que esta app pueda subir vídeos e imágenes.
- [ ] Desconectar y comprobar que la app desaparece de <https://myaccount.google.com/connections>.

### Qué mirar en el piloto

Son dudas que la documentación no resuelve y que las pruebas simuladas no pueden contestar. Solo se ven con una cuenta
real. Apunta el resultado de cada una.

- [ ] **Dirección de subida de YouTube.** Google la devuelve en la cabecera `Location`. Se admiten
      `www.googleapis.com` y `youtube.googleapis.com`. Si la primera subida falla con `destino-no-admitido`, Google usa
      otro dominio: compruébalo y añádelo a `HOSTS_SUBIDA` en `functions/_redes-youtube.js`.
- [ ] **`openid` en la lista de permisos concedidos.** Al conectar se exige que la red devuelva todos los permisos
      pedidos. Si sale `permisos-incompletos` con todas las casillas marcadas, es que no nombra alguno, seguramente
      `openid`, y hay que dejar de exigirlo. Míralo en Google y en LinkedIn.
- [ ] **Visibilidad con la que queda el vídeo.** Sube uno en público, otro oculto y otro privado, y compáralos en
      YouTube Studio. La ventana dice «Publicado» sin comprobar la visibilidad. Si alguno queda más cerrado de lo
      pedido, hay que añadir un aviso.
- [ ] **LinkedIn sin texto.** Publica un vídeo con el texto vacío. La ventana lo permite, porque la documentación no lo
      prohíbe con claridad. Si LinkedIn responde con un 400 (`contenido-rechazado`), hay que hacer obligatorio el texto.
- [ ] **Consulta del estado de un vídeo en LinkedIn.** Puede que `w_member_social` solo sirva para escribir y la consulta
      dé 403. Entonces se esperan unos 30 segundos y se publica sin saber si el fichero estaba listo. Si ocurre, mira en
      el perfil que el vídeo se reproduce; la ventana debería avisar en ese caso.
- [ ] **Vídeos e imágenes con la app de autoservicio.** Comprueba que «Share on LinkedIn» deja subir ficheros, no solo
      texto y enlaces. Si sale `permiso-denegado` al preparar la subida, hace falta otro producto de LinkedIn y esa red
      no puede abrirse.
- [ ] **Safari.** Conecta, publica y desconecta desde Safari en Mac y en iPhone. El servidor exige la cabecera `Origin`
      y la página no envía `Referer`. Si todo falla con `origen-no-valido`, Safari no la está mandando bien. Las pruebas
      automáticas solo usan Chrome.

## Alta de un cliente

1. El cliente debe estar en `data/clientes-mapeo.json`. Sin eso no se sabe qué piezas son suyas: no sale en la lista de
   la ventana y las rutas responden `cliente-sin-mapear`. Además tiene que existir como **proyecto comercial en
   admiranext.com con el mismo id**: si no, tampoco sale en la ventana, ni se puede dar `commercial:<id>` en `/usuarios`.
   Compruébalo también con `admira` antes de las pruebas: está en el mapeo, pero puede no estar dado de alta con ese id.
2. Añade su id a `REDES_PILOTO` y despliega.
3. Por cada persona que vaya a publicar: casilla `pixeria` en la lista de acceso y, en `/usuarios` de
   admiranext.com, rol **`editor`** y proyecto **`commercial:<id>`**. Ojo: el alta crea el usuario como `viewer` si no
   se indica otro rol, y un `viewer` no puede publicar.
4. Esa persona entra en `https://admira.studio/publicar/`, elige su cliente y conecta la cuenta.
   - El canal de YouTube debe conectarlo su **propietario**, o alguien con acceso a la cuenta de marca. Las personas
     invitadas desde YouTube Studio no pueden: es una limitación de Google.
   - En Google hay que dejar marcadas todas las casillas. Si falta una, la ventana pide repetir.
5. Al volver, comprueba el nombre de la cuenta y la confirma.

### Baja de una persona

1. Lo mejor es que antes desconecte ella misma sus cuentas.
2. En `/usuarios` de admiranext.com, quítale el rol o el proyecto `commercial:<id>`. **Quitar solo la casilla `pixeria`
   de la lista de acceso no basta**: la persona deja de entrar, pero los demás siguen publicando en el canal de YouTube
   con su autorización. La suspensión en Admira Studio sí corta las dos cosas.
3. Si quedó algo conectado:
   - ella lo ve en la ventana, en «Tus cuentas en otros clientes», aunque ya no gestione ninguno, mientras pueda entrar
     en Admira Studio;
   - un superusuario elige el cliente y lo ve en «Cuentas conectadas por otras personas». Es también la forma de atender
     una petición de borrado por correo.

Al desconectar LinkedIn, el permiso solo puede retirarlo su titular, desde su cuenta. La ventana da el enlace.

## Límites

| | YouTube | LinkedIn (perfil personal) |
|---|---|---|
| Piezas | Vídeo MP4, WebM o MOV | Vídeo MP4 de 75 KB a 500 MB y de 3 s a 30 min. Imagen JPG, PNG o GIF |
| Título | Obligatorio, 100 caracteres, sin `<` ni `>` | Opcional, 200 caracteres. En una imagen va como texto alternativo |
| Texto | 5.000 bytes, sin `<` ni `>` | 3.000 caracteres |
| Quién lo ve | Privado, oculto o público | Todo el mundo o contactos |
| Tope nuestro en 24 h | 20 por cliente y 90 entre todos | 20 por cliente y 10 por persona |
| Límite de la red | 100 subidas al día para todo el proyecto. Se renueva a las 09:00 de Madrid | 150 peticiones por persona y día |
| Duración de la conexión | Indefinida, salvo 6 meses sin uso o si se retira el permiso | 60 días. Hay que volver a conectar |

- La privacidad no tiene valor por defecto: hay que elegirla siempre.
- Un vídeo vertical o cuadrado de hasta 3 minutos sale en YouTube como Short.
- Si la red avisa de que se ha llegado al límite diario, la publicación no se pierde: espera y se puede continuar.
- «Dudoso» significa que la red no confirmó si llegó a publicar. Pasa sobre todo en LinkedIn, si se corta justo al crear
  la publicación; en YouTube, solo si la subida caduca tras enviar el último trozo. No se reintenta solo, para no
  duplicar: hay que mirar la cuenta y responder en la ventana.
- Una subida se puede volver a empezar hasta 3 veces. Después falla con `demasiados-intentos`.

**Qué no se puede publicar:** lo importado de otras redes, lo adaptado a partir de ello, y las piezas de otro cliente.
Tampoco las imágenes exportadas en el Adaptador, porque hoy no se guardan en el Stock. Las piezas de los paquetes por
estanco no llevan enlace directo, pero se pueden buscar en la ventana.

**No está hecho:** páginas de empresa de LinkedIn, Instagram, TikTok, X, programar publicaciones y publicar con la
pestaña cerrada.

## Qué se guarda y qué se borra

- Los permisos de acceso y las direcciones de subida se guardan cifrados (AES-256-GCM) y atados a su fila: copiados a
  otro cliente no sirven. Nunca llegan al navegador, a la extensión ni a los registros.
- **Desconectar** borra la conexión y sus datos, para las publicaciones en curso y vacía el texto y el enlace de las
  anteriores. Queda el registro de qué pieza, quién, cuándo y con qué resultado. Lo ya publicado sigue en la red.
- En YouTube también se retira el permiso en Google, salvo que la misma cuenta de Google siga conectada para otro
  cliente: Google lo retira para toda la app a la vez y dejaría sin servicio al otro. LinkedIn no deja retirarlo desde
  aquí. Siempre que el permiso siga vivo, la ventana dice cómo quitarlo.
- La política pública promete borrar los datos en un máximo de **7 días** cuando alguien lo pide por correo. Es lo que
  exige YouTube: hay que atender esas peticiones.

## Riesgos y tareas pendientes

- **Textos legales.** `terminos.html` y `en/terms.html` son un borrador y lo dicen en pantalla. Hay que revisarlos con
  asesoramiento legal, igual que el apartado de redes de la privacidad, y quitar entonces la línea «Borrador».
- **Material importado.** Que no se pueda publicar es una decisión provisional; está aislada en `origenPublicable()`
  (`functions/_pieza-cliente.js`). Hay que confirmarla antes de pedir la verificación de Google.
- **Adaptaciones antiguas de vídeos importados.** Desde este cambio, lo que se adapta a partir de la caja 2 del Adaptador
  o de un enlace pegado se guarda con «origen <dirección>», y no se puede publicar. Las anteriores dicen «origen archivo
  local» y no se distinguen de un fichero propio: hay que fijarse.
- **Datos de la ficha.** Título, descripción, cliente y origen ayudan a evitar errores, pero no garantizan de quién es una
  pieza: quien publica tiene que mirarla. Ver [el requisito previo](#antes-de-abrir-a-clientes-requisito-previo-del-stock).
- **Permisos retirados desde Google o LinkedIn.** Solo se detectan al intentar publicar. YouTube pide comprobarlos de
  forma periódica, borrar los datos de quien lo haya retirado y refrescar el nombre del canal cada 30 días. Falta esa
  tarea programada y debe existir antes de pedir la verificación.
- **LinkedIn.** Sus términos prohíben automatizar publicaciones: cada envío tiene que salir de una acción expresa de la
  persona, como ahora. La versión de su API (`LINKEDIN_VERSION`, en `functions/_redes-linkedin.js`) caduca el 16 de
  noviembre de 2027 y hay que actualizarla antes.
- **Si se pierde `REDES_CLAVE_V1`**, nadie puede publicar hasta volver a conectar su cuenta. No hay rotación de clave.

## Si algo falla

| Código | Qué hacer |
|---|---|
| `red-no-configurada`, `cifrado-no-configurado` | Falta un secreto o no se ha desplegado después de ponerlo |
| `piloto-cerrado` | El cliente no está en `REDES_PILOTO` para esa red |
| `sin-permiso` | Revisar rol y proyecto en `/usuarios` |
| `cliente-sin-mapear` | Añadir el cliente a `data/clientes-mapeo.json` |
| `conexion-caducada` | Volver a conectar la cuenta |
| `permisos-incompletos` | Repetir la conexión con todas las casillas de Google marcadas |
| `sin-canal` | Esa cuenta de Google no tiene canal de YouTube |
| `sin-renovacion` | Google no dio un permiso duradero: repetir la conexión |
| `otra-cuenta` | Al reconectar se eligió una cuenta distinta de la que había |
| `estado` (al volver de la red) | Pasaron más de 10 minutos, se usó el enlace dos veces o es otra sesión: empezar de nuevo |
| `host-no-admitido` | Solo funciona en `https://admira.studio`, sin `www` ni direcciones de prueba |
| `destino-no-admitido` | La red ha dado una dirección de subida que no está en la lista (`HOSTS_SUBIDA` de cada proveedor) |
| `cuenta-en-otro-cliente` | Desconectarla en el otro cliente, o que un superusuario la fuerce |
| `tope-diario`, aviso `limite-diario` | Esperar; no hace falta empezar de cero si ya estaba en curso |
| `origen-no-valido` | Recargar la página. Si pasa siempre en un navegador, no envía la cabecera `Origin` |
| `pieza-importada`, `origen-desconocido` | La pieza no se puede publicar |
| Google dice `redirect_uri_mismatch` | La URI registrada no coincide letra a letra con la de arriba |

## Extensión (AdmiraStudioImporter 1.0.19)

Añade al panel el botón «Exportar a redes», que abre la ventana en una pestaña nueva. Sin permisos nuevos. Envíala
a la Chrome Web Store cuando `/publicar/` esté en producción y después de la 1.0.18.

La ficha dice hoy que su única finalidad es importar. Al enviar la 1.0.19, actualiza en la ficha y en
`extensions/admira-studio-importer-store/listing-es.md`:

- **Resumen**: el texto de `description` del `manifest.json`.
- **Única finalidad**: «Llevar contenido entre la web y el Stock de Admira Studio, siempre por una acción del usuario:
  importar al Stock un contenido público seleccionado y abrir la ventana de Admira Studio para publicar las creaciones
  propias.»
- **Funciones**: «Botón Exportar a redes: abre Admira Studio en una pestaña nueva para publicar en YouTube o LinkedIn.
  La extensión no conecta cuentas ni recibe sus permisos.»

## Pruebas

```sh
node --test test/redes-*.test.mjs
```

Usan una base SQLite en memoria y respuestas simuladas: no llaman a Google, a LinkedIn ni al Stock.
`test/redes-flujo.test.mjs` recorre todo, de conectar a desconectar, también con cortes.

La ventana se prueba en un navegador con Playwright; sin él, esa prueba se salta:

```sh
PLAYWRIGHT_MODULE=/ruta/a/playwright PLAYWRIGHT_CHANNEL=chrome node --test test/redes-ventana.e2e.test.mjs
```

**En local.** Las rutas solo admiten `http://localhost:<puerto>` (no `127.0.0.1`) si la variable
`REDES_DESARROLLO` vale `1`, y entonces las direcciones de vuelta son las de ese origen. No la pongas nunca en Cloudflare.
