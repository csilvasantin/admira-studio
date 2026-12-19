/* Ventana «Publicar en redes» (/publicar/?pieza=<id>&cliente=<id>&lang=es|en).
 *
 * El fichero tiene dos mitades:
 *   1. Lógica pura exportada (textos, validación, estados, esperas y seguimiento). Se prueba con node:test.
 *   2. arrancar(): el DOM. Solo se ejecuta en la página, donde existe <main id="publicar">.
 *
 * Reglas: todo lo que llega del servidor se pinta con textContent; nada en línea (la CSP lo bloquea); y la
 * última palabra la tiene siempre el servidor. Lo que se valida aquí solo evita esperas y errores tontos.
 */

// =============================================================================================
// Textos. Español e inglés con las mismas claves: la prueba lo comprueba.

export const TEXTOS = {
  es: {
    'titulo-pagina': 'Publicar en redes',
    intro: 'Publica una pieza del Stock en las cuentas de YouTube y LinkedIn de tu cliente.',
    saltar: 'Ir al contenido',
    pasos: 'Pasos',
    'paso-pieza': 'Pieza y cliente',
    'paso-cuentas': 'Cuentas',
    'paso-texto': 'Texto y publicar',
    paso: 'Paso {n}: {nombre}. {dato}',
    hecho: 'Completado',
    sesion: 'Sesión de {email}',
    cargando: 'Cargando…',
    'reintentar-carga': 'Volver a cargar',
    cliente: 'Cliente',
    'elige-cliente': 'Elige un cliente',
    'cliente-nota-elegir': 'Solo aparecen los clientes para los que puedes publicar.',
    'cliente-nota-generica': 'Esta pieza no tiene cliente: se trata como genérica de Admira. Comprueba que sea la que quieres publicar.',
    'sin-clientes': 'Tu cuenta no tiene ningún cliente en el que pueda publicar. Pide a Admira que te dé permiso de editor en el proyecto del cliente.',
    'buscar-pieza': 'Busca una pieza del Stock',
    buscar: 'Buscar',
    'buscar-elige-cliente': 'Elige un cliente para ver las piezas que puedes publicar.',
    'cliente-bloqueado': 'Podrás cambiar de cliente y de pieza cuando terminen las subidas.',
    buscando: 'Buscando…',
    'piezas-total': '{n} piezas que puedes publicar',
    'piezas-una': '1 pieza que puedes publicar',
    'piezas-mas': 'Se muestran {n} piezas. Busca por título o número para ver otras.',
    'piezas-ninguna': 'No hay piezas que puedas publicar con esa búsqueda. Las importadas de otras webs no aparecen aquí.',
    'pieza-revisar': 'Comprueba la pieza y su texto: el Stock no registra quién los subió.',
    'cambiar-pieza': 'Elegir otra pieza',
    'sin-pieza': 'Sin pieza',
    'sin-imagen': 'Sin imagen',
    'vista-previa': 'Vista previa de {titulo}',
    'ver-stock': 'Ver en el Stock',
    video: 'Vídeo',
    imagen: 'Imagen',
    'cuentas-elige-cliente': 'Elige un cliente en el paso 1 para ver sus cuentas.',
    'cuentas-ninguna': 'Ninguna marcada',
    'cuentas-una': '1 cuenta marcada',
    'cuentas-varias': '{n} cuentas marcadas',
    'red-vacia': '{cliente} todavía no tiene ninguna cuenta de {red} conectada.',
    'conectar-red': 'Conectar {red}',
    'conectar-otra': 'Conectar otra cuenta de {red}',
    proximamente: 'Próximamente',
    'proximamente-pagina': 'Las páginas de empresa de LinkedIn llegarán más adelante. De momento se publica en el perfil personal.',
    'tipo-canal': 'Canal de YouTube',
    'tipo-persona': 'Perfil personal. Solo lo usas tú.',
    'tipo-pagina': 'Página de LinkedIn',
    reconectar: 'Reconectar',
    desconectar: 'Desconectar',
    'desconectar-cuenta': 'Desconectar {cuenta}',
    'reconectar-cuenta': 'Reconectar {cuenta}',
    'cuenta-reconectar': 'Hay que reconectar',
    'cuenta-caduca': 'Caduca el {fecha}',
    'cuenta-caducada': 'Permiso caducado',
    'ajenas-titulo': 'Tus cuentas en otros clientes',
    'ajenas-ayuda': 'Las conectaste tú en clientes que ya no gestionas. No puedes publicar en ellas desde aquí, pero sí desconectarlas.',
    'administrar-titulo': 'Cuentas conectadas por otras personas ({n})',
    'administrar-ayuda': 'Las ves porque eres superusuario. Solo puedes desconectarlas.',
    'conectada-por': '{red} · La conectó {persona}',
    'conectar-titulo': 'Antes de conectar {red} a {cliente}',
    'conectar-permiso-youtube': 'Admira Studio podrá ver el nombre de tu canal y subir vídeos cuando alguien lo pida aquí. No puede borrar ni cambiar lo que ya tienes.',
    'conectar-permiso-linkedin': 'Admira Studio podrá ver tu nombre y tu foto, y publicar en tu perfil cuando tú lo pidas aquí.',
    'conectar-quien-youtube': 'Podrán publicar en el canal las personas que gestionan {cliente} en Admira Studio.',
    'conectar-quien-linkedin': 'Se conecta tu perfil personal. Nadie más podrá publicar en él. Los administradores de Admira Studio solo pueden ver que está conectado y desconectarlo.',
    'conectar-propietario': 'Debe autorizar el propietario del canal. Los invitados de YouTube Studio no pueden.',
    'conectar-volver': 'Irás a {sitio} y volverás aquí. Lo que hayas escrito se conserva.',
    'acepto-antes': 'He leído y acepto los',
    'acepto-terminos': 'términos',
    'acepto-y': 'y la',
    'acepto-privacidad': 'política de privacidad',
    'acepto-youtube': 'de Admira Studio, y los',
    'terminos-youtube': 'Términos del Servicio de YouTube',
    'acepto-linkedin': 'de Admira Studio.',
    'falta-aceptar': 'Marca la casilla para continuar.',
    'continuar-en': 'Continuar en {sitio}',
    conectando: 'Abriendo {sitio}…',
    cancelar: 'Cancelar',
    'confirmar-canal': 'Vas a asociar el canal «{cuenta}» a {cliente}',
    'confirmar-persona': 'Vas a asociar el perfil de «{cuenta}» a {cliente}',
    'confirmar-canal-detalle': 'Si lo confirmas, las personas que gestionan {cliente} podrán publicar en este canal. Hasta entonces nadie puede usarlo.',
    'confirmar-persona-detalle': 'Si lo confirmas, podrás publicar en tu perfil desde {cliente}. Nadie más podrá usarlo.',
    'confirmar-si': 'Sí, asociar a {cliente}',
    'confirmar-no': 'No es esta cuenta',
    'confirmar-forzar': 'Asociar también a {cliente}',
    confirmada: '«{cuenta}» ya está asociada a {cliente}.',
    reconectada: 'La cuenta de {red} vuelve a estar conectada.',
    'desconectar-titulo': '¿Desconectar «{cuenta}»?',
    'desconectar-texto': 'Admira Studio borrará el permiso y los textos guardados, y parará las subidas a medias. Lo que ya está publicado en {red} no se borra.',
    'desconectar-otra': 'La conectó {persona}. Si la desconectas, no se podrá publicar en ella hasta que alguien la vuelva a conectar.',
    'desconectada-revocada': '«{cuenta}» está desconectada y el permiso en {sitio} se ha retirado.',
    'desconectada-otras': '«{cuenta}» está desconectada de {cliente}. El permiso en {sitio} sigue activo porque la misma cuenta está conectada en otro sitio de Admira Studio. Si lo retiras en {sitio}, dejará de funcionar también allí.',
    'desconectada-manual': '«{cuenta}» está desconectada. Para retirar también el permiso en {sitio}, hazlo desde tu cuenta.',
    'desconectada-titular': '«{cuenta}» está desconectada. El permiso en {sitio} solo puede retirarlo quien la conectó, desde su propia cuenta. Este es el enlace para enviárselo: {enlace}',
    'retirar-permiso': 'Retirar el permiso en {sitio}',
    titulo: 'Título',
    texto: 'Texto',
    'texto-sin-pieza': 'Elige antes una pieza en el paso 1',
    'usar-descripcion': 'Usar la descripción de la ficha',
    'contador-titulo': '{red}: {n} de {max} caracteres',
    'contador-texto-youtube': '{red}: {n} de {max} bytes (las tildes y los emojis ocupan más de uno)',
    'contador-texto-linkedin': '{red}: {n} de {max} caracteres',
    'marca-cuenta': 'Marca al menos una cuenta en el paso 2 y aquí aparecerán sus opciones.',
    version: 'Versión que se publica',
    'version-no': '{formato} (no se puede publicar)',
    'personalizar-para': 'Personalizar el texto para {red}',
    'personalizar-ayuda': 'Esta cuenta usará estos textos en lugar de los comunes.',
    'volver-comun': 'Volver al texto común',
    'titulo-red': 'Título en {red}',
    'titulo-alternativo': 'LinkedIn no enseña título en las imágenes: se usará como texto alternativo, para quien no pueda verla.',
    'texto-red': 'Texto en {red}',
    privacidad: 'Quién puede verlo',
    'elige-privacidad': 'Elige una opción',
    'priv-public': 'Público: cualquiera',
    'priv-unlisted': 'Oculto: quien tenga el enlace',
    'priv-private': 'Privado: solo tú y quien invites',
    'priv-PUBLIC': 'Público: cualquiera',
    'priv-CONNECTIONS': 'Contactos: solo tu red',
    infantil: '¿Es contenido creado para niños?',
    si: 'Sí',
    no: 'No',
    sintetico: 'Incluye imágenes o voces realistas hechas o alteradas con IA',
    'sera-short': 'YouTube lo publicará como Short: es vertical o cuadrado y dura 3 minutos o menos.',
    'ya-publicado': 'Esta versión ya se publicó aquí el {fecha}.',
    'publicar-otra-vez': 'Publicar otra vez, aunque salga duplicada',
    'legal-youtube': 'Al hacer clic en «Subir», certificas que el contenido que vas a subir cumple los Términos del Servicio de YouTube (incluidas las Normas de la Comunidad de YouTube), que puedes consultar en {url}. Asegúrate de no infringir los derechos de autor ni de privacidad de otras personas.',
    certifico: 'Certifico que tengo los derechos de este contenido y permiso para publicarlo en las cuentas marcadas.',
    resumen: 'Irá a: {destinos}',
    subir: 'Subir',
    subiendo: 'Subiendo…',
    'para-subir-falta': 'Para subir falta:',
    'todo-listo': 'Todo listo',
    'falta-cliente': 'elegir el cliente',
    'falta-pieza': 'elegir una pieza',
    'falta-pieza-valida': 'elegir una pieza que se pueda publicar',
    'falta-cuenta': 'marcar una cuenta',
    'falta-campo': '{cuenta}: {error}',
    'falta-certifico': 'certificar que tienes los derechos',
    'campo-titulo-obligatorio': 'escribir un título',
    'campo-titulo-demasiado-largo': 'acortar el título',
    'campo-titulo-caracteres-no-admitidos': 'quitar los signos < y > del título',
    'campo-texto-demasiado-largo': 'acortar el texto',
    'campo-texto-caracteres-no-admitidos': 'quitar los signos < y > del texto',
    'campo-privacidad-obligatorio': 'elegir quién puede verlo',
    'campo-infantil-obligatorio': 'decir si es contenido para niños',
    'campo-repetir-obligatorio': 'confirmar que quieres publicarlo otra vez',
    'campo-version-no-valido': 'elegir una versión que se pueda publicar',
    'campo-otro': 'revisar los datos',
    actividad: 'Subidas',
    'no-cierres': 'No cierres esta pestaña hasta que termine. Si se cierra, podrás continuar después.',
    'otras-publicaciones': 'Otras subidas de {cliente} ({n})',
    'fase-abrir': 'Preparando la subida',
    'fase-subir': 'Subiendo: {porcentaje} % ({enviados} de {total})',
    'fase-finalizar': 'Cerrando la subida',
    'fase-procesar': '{red} está procesando el vídeo. Suele tardar unos minutos.',
    'fase-crear': 'Creando la publicación en {red}',
    'estado-publicado': 'Publicado',
    'estado-ya-publicado': 'Ya estaba publicado',
    'estado-a-medias': 'La subida se quedó a medias. Puedes continuarla.',
    'estado-dudoso': '{red} no ha confirmado si se publicó. Míralo en tu cuenta: ¿aparece?',
    'dudoso-si': 'Sí, está publicado',
    'dudoso-no': 'No aparece, descartar',
    'abrir-red': 'Abrir {red}',
    'ver-en': 'Ver en {red}',
    'copiar-enlace': 'Copiar enlace',
    copiado: 'Enlace copiado',
    'no-copiado': 'No se ha podido copiar. Este es el enlace: {url}',
    continuar: 'Continuar',
    'iniciar-sesion': 'Iniciar sesión en otra pestaña',
    'volver-a-intentar': 'Volver a intentarlo',
    'intentar-ayuda': 'Revisa el texto y pulsa «Subir».',
    'abrir-pieza': 'Abrir esta pieza',
    'pausa-sesion': 'Tu sesión ha caducado. Inicia sesión en otra pestaña y pulsa Continuar. La subida no se ha perdido.',
    'pausa-sin-avance': 'La subida no avanza. No se ha perdido nada: pulsa Continuar para seguir.',
    'pausa-red': 'No hay conexión con Admira Studio. No se ha perdido nada: pulsa Continuar para seguir.',
    'espera-limite': '{red} ha llegado a su límite diario. Lo volvemos a intentar a las {hora}. Puedes cerrar la pestaña y continuar más tarde.',
    'aviso-limite-diario': '{red} ha llegado a su límite diario. Pulsa Continuar más tarde: lo subido se conserva.',
    'aviso-sigue-procesando': 'El vídeo ya está en YouTube, pero sigue procesándose. Compruébalo dentro de un rato.',
    'aviso-sin-enlace': 'Publicado. {red} no ha dado el enlace: búscalo en tu cuenta.',
    'subiendo-ahora': 'Espera a que terminen las subidas antes de salir de esta página.',
    'privacidad-web': 'Privacidad',
    'terminos-web': 'Términos',
    anuncio: '{cuenta}: {estado}',
  },
  en: {
    'titulo-pagina': 'Publish to social media',
    intro: 'Publish a Stock item to your client’s YouTube and LinkedIn accounts.',
    saltar: 'Skip to content',
    pasos: 'Steps',
    'paso-pieza': 'Item and client',
    'paso-cuentas': 'Accounts',
    'paso-texto': 'Text and publish',
    paso: 'Step {n}: {nombre}. {dato}',
    hecho: 'Done',
    sesion: 'Signed in as {email}',
    cargando: 'Loading…',
    'reintentar-carga': 'Reload',
    cliente: 'Client',
    'elige-cliente': 'Choose a client',
    'cliente-nota-elegir': 'Only the clients you can publish for are listed.',
    'cliente-nota-generica': 'This item has no client, so it is treated as a generic Admira item. Check that it is the one you want to publish.',
    'sin-clientes': 'Your account has no client it can publish for. Ask Admira for editor permission on the client’s project.',
    'buscar-pieza': 'Search the Stock',
    buscar: 'Search',
    'buscar-elige-cliente': 'Choose a client to see the items you can publish.',
    'cliente-bloqueado': 'You can change the client and the item when the uploads finish.',
    buscando: 'Searching…',
    'piezas-total': '{n} items you can publish',
    'piezas-una': '1 item you can publish',
    'piezas-mas': '{n} items shown. Search by title or number to see others.',
    'piezas-ninguna': 'No items you can publish match that search. Items imported from other sites are not listed here.',
    'pieza-revisar': 'Check the item and its text: the Stock does not record who uploaded them.',
    'cambiar-pieza': 'Choose another item',
    'sin-pieza': 'No item',
    'sin-imagen': 'No image',
    'vista-previa': 'Preview of {titulo}',
    'ver-stock': 'View in Stock',
    video: 'Video',
    imagen: 'Image',
    'cuentas-elige-cliente': 'Choose a client in step 1 to see its accounts.',
    'cuentas-ninguna': 'None selected',
    'cuentas-una': '1 account selected',
    'cuentas-varias': '{n} accounts selected',
    'red-vacia': '{cliente} has no {red} account connected yet.',
    'conectar-red': 'Connect {red}',
    'conectar-otra': 'Connect another {red} account',
    proximamente: 'Coming soon',
    'proximamente-pagina': 'LinkedIn company pages will come later. For now, posts go to your personal profile.',
    'tipo-canal': 'YouTube channel',
    'tipo-persona': 'Personal profile. Only you can use it.',
    'tipo-pagina': 'LinkedIn page',
    reconectar: 'Reconnect',
    desconectar: 'Disconnect',
    'desconectar-cuenta': 'Disconnect {cuenta}',
    'reconectar-cuenta': 'Reconnect {cuenta}',
    'cuenta-reconectar': 'Needs reconnecting',
    'cuenta-caduca': 'Expires on {fecha}',
    'cuenta-caducada': 'Permission expired',
    'ajenas-titulo': 'Your accounts on other clients',
    'ajenas-ayuda': 'You connected them for clients you no longer manage. You cannot publish to them from here, but you can disconnect them.',
    'administrar-titulo': 'Accounts connected by other people ({n})',
    'administrar-ayuda': 'You can see them because you are a superuser. You can only disconnect them.',
    'conectada-por': '{red} · Connected by {persona}',
    'conectar-titulo': 'Before you connect {red} to {cliente}',
    'conectar-permiso-youtube': 'Admira Studio will be able to see your channel name and upload videos when someone asks for it here. It cannot delete or change what you already have.',
    'conectar-permiso-linkedin': 'Admira Studio will be able to see your name and photo, and post to your profile when you ask for it here.',
    'conectar-quien-youtube': 'The people who manage {cliente} in Admira Studio will be able to publish to the channel.',
    'conectar-quien-linkedin': 'This connects your personal profile. Nobody else will be able to post to it. Admira Studio administrators can only see that it is connected and disconnect it.',
    'conectar-propietario': 'The channel owner must authorise it. People invited through YouTube Studio cannot.',
    'conectar-volver': 'You will go to {sitio} and come back here. What you have written is kept.',
    'acepto-antes': 'I have read and accept the Admira Studio',
    'acepto-terminos': 'terms',
    'acepto-y': 'and',
    'acepto-privacidad': 'privacy policy',
    'acepto-youtube': ', and the',
    'terminos-youtube': 'YouTube Terms of Service',
    'acepto-linkedin': '.',
    'falta-aceptar': 'Tick the box to continue.',
    'continuar-en': 'Continue to {sitio}',
    conectando: 'Opening {sitio}…',
    cancelar: 'Cancel',
    'confirmar-canal': 'You are about to link the channel “{cuenta}” to {cliente}',
    'confirmar-persona': 'You are about to link the profile of “{cuenta}” to {cliente}',
    'confirmar-canal-detalle': 'If you confirm, the people who manage {cliente} will be able to publish to this channel. Until then nobody can use it.',
    'confirmar-persona-detalle': 'If you confirm, you will be able to post to your profile from {cliente}. Nobody else can use it.',
    'confirmar-si': 'Yes, link to {cliente}',
    'confirmar-no': 'This is not the right account',
    'confirmar-forzar': 'Link to {cliente} as well',
    confirmada: '“{cuenta}” is now linked to {cliente}.',
    reconectada: 'The {red} account is connected again.',
    'desconectar-titulo': 'Disconnect “{cuenta}”?',
    'desconectar-texto': 'Admira Studio will delete the permission and the saved texts, and stop any unfinished uploads. What is already published on {red} is not deleted.',
    'desconectar-otra': 'It was connected by {persona}. If you disconnect it, nobody can publish to it until someone connects it again.',
    'desconectada-revocada': '“{cuenta}” is disconnected and the permission at {sitio} has been removed.',
    'desconectada-otras': '“{cuenta}” is disconnected from {cliente}. The permission at {sitio} is still active because the same account is connected elsewhere in Admira Studio. If you remove it at {sitio}, it will stop working there too.',
    'desconectada-manual': '“{cuenta}” is disconnected. To remove the permission at {sitio} as well, do it from your account.',
    'desconectada-titular': '“{cuenta}” is disconnected. Only the person who connected it can remove the permission at {sitio}, from their own account. This is the link to send them: {enlace}',
    'retirar-permiso': 'Remove the permission at {sitio}',
    titulo: 'Title',
    texto: 'Text',
    'texto-sin-pieza': 'Choose an item in step 1 first',
    'usar-descripcion': 'Use the item’s description',
    'contador-titulo': '{red}: {n} of {max} characters',
    'contador-texto-youtube': '{red}: {n} of {max} bytes (accents and emojis take more than one)',
    'contador-texto-linkedin': '{red}: {n} of {max} characters',
    'marca-cuenta': 'Select at least one account in step 2 and its options will appear here.',
    version: 'Version to publish',
    'version-no': '{formato} (cannot be published)',
    'personalizar-para': 'Customise the text for {red}',
    'personalizar-ayuda': 'This account will use these texts instead of the shared ones.',
    'volver-comun': 'Go back to the shared text',
    'titulo-red': 'Title on {red}',
    'titulo-alternativo': 'LinkedIn shows no title on images: it will be used as alternative text, for people who cannot see it.',
    'texto-red': 'Text on {red}',
    privacidad: 'Who can see it',
    'elige-privacidad': 'Choose an option',
    'priv-public': 'Public: anyone',
    'priv-unlisted': 'Unlisted: anyone with the link',
    'priv-private': 'Private: only you and people you invite',
    'priv-PUBLIC': 'Public: anyone',
    'priv-CONNECTIONS': 'Connections: only your network',
    infantil: 'Is this content made for kids?',
    si: 'Yes',
    no: 'No',
    sintetico: 'It includes realistic images or voices made or altered with AI',
    'sera-short': 'YouTube will publish it as a Short: it is vertical or square and 3 minutes or less.',
    'ya-publicado': 'This version was already published here on {fecha}.',
    'publicar-otra-vez': 'Publish it again, even if it is a duplicate',
    'legal-youtube': 'By clicking \'upload,\' you certify that the content you are uploading complies with the YouTube Terms of Service (including the YouTube Community Guidelines) at {url}. Please be sure not to violate others\' copyright or privacy rights.',
    certifico: 'I certify that I hold the rights to this content and have permission to publish it to the selected accounts.',
    resumen: 'Goes to: {destinos}',
    subir: 'Upload',
    subiendo: 'Uploading…',
    'para-subir-falta': 'Before uploading you need to:',
    'todo-listo': 'Ready',
    'falta-cliente': 'choose the client',
    'falta-pieza': 'choose an item',
    'falta-pieza-valida': 'choose an item that can be published',
    'falta-cuenta': 'select an account',
    'falta-campo': '{cuenta}: {error}',
    'falta-certifico': 'certify that you hold the rights',
    'campo-titulo-obligatorio': 'write a title',
    'campo-titulo-demasiado-largo': 'shorten the title',
    'campo-titulo-caracteres-no-admitidos': 'remove the < and > signs from the title',
    'campo-texto-demasiado-largo': 'shorten the text',
    'campo-texto-caracteres-no-admitidos': 'remove the < and > signs from the text',
    'campo-privacidad-obligatorio': 'choose who can see it',
    'campo-infantil-obligatorio': 'say whether it is made for kids',
    'campo-repetir-obligatorio': 'confirm that you want to publish it again',
    'campo-version-no-valido': 'choose a version that can be published',
    'campo-otro': 'check the details',
    actividad: 'Uploads',
    'no-cierres': 'Keep this tab open until it finishes. If it closes, you can continue later.',
    'otras-publicaciones': 'Other uploads for {cliente} ({n})',
    'fase-abrir': 'Preparing the upload',
    'fase-subir': 'Uploading: {porcentaje}% ({enviados} of {total})',
    'fase-finalizar': 'Finishing the upload',
    'fase-procesar': '{red} is processing the video. It usually takes a few minutes.',
    'fase-crear': 'Creating the {red} post',
    'estado-publicado': 'Published',
    'estado-ya-publicado': 'It was already published',
    'estado-a-medias': 'This upload was left unfinished. You can continue it.',
    'estado-dudoso': '{red} has not confirmed whether it was published. Check your account: is it there?',
    'dudoso-si': 'Yes, it is published',
    'dudoso-no': 'It is not there, discard',
    'abrir-red': 'Open {red}',
    'ver-en': 'View on {red}',
    'copiar-enlace': 'Copy link',
    copiado: 'Link copied',
    'no-copiado': 'Could not copy it. This is the link: {url}',
    continuar: 'Continue',
    'iniciar-sesion': 'Sign in in another tab',
    'volver-a-intentar': 'Try again',
    'intentar-ayuda': 'Check the text and press “Upload”.',
    'abrir-pieza': 'Open this item',
    'pausa-sesion': 'Your session has expired. Sign in in another tab and press Continue. The upload has not been lost.',
    'pausa-sin-avance': 'The upload is not moving. Nothing has been lost: press Continue to carry on.',
    'pausa-red': 'Admira Studio cannot be reached. Nothing has been lost: press Continue to carry on.',
    'espera-limite': '{red} has reached its daily limit. We will try again at {hora}. You can close the tab and continue later.',
    'aviso-limite-diario': '{red} has reached its daily limit. Press Continue later: what was uploaded is kept.',
    'aviso-sigue-procesando': 'The video is on YouTube but still being processed. Check it in a while.',
    'aviso-sin-enlace': 'Published. {red} did not give the link: look for it in your account.',
    'subiendo-ahora': 'Wait until the uploads finish before leaving this page.',
    'privacidad-web': 'Privacy',
    'terminos-web': 'Terms',
    anuncio: '{cuenta}: {estado}',
  },
};

/* Un mensaje por código de error del servidor. El texto del proveedor nunca llega aquí: solo códigos. */
export const ERRORES = {
  es: {
    // Sesión, permisos y servicio
    'sesion-requerida': 'Tu sesión ha caducado. Vuelve a entrar en Admira Studio.',
    sesion: 'Tu sesión caducó mientras conectabas la cuenta. Vuelve a intentarlo.',
    'sin-permiso': 'No tienes permiso para publicar en nombre de este cliente.',
    'permisos-no-disponibles': 'No se han podido comprobar tus permisos. Espera un momento y vuelve a intentarlo.',
    'host-no-admitido': 'Abre esta página desde https://admira.studio.',
    'origen-no-valido': 'La petición no venía de Admira Studio. Vuelve a cargar la página.',
    'tipo-no-admitido': 'Admira Studio no ha entendido la petición. Vuelve a cargar la página.',
    'json-no-valido': 'Admira Studio no ha entendido la petición. Vuelve a cargar la página.',
    'peticion-no-valida': 'Admira Studio no ha entendido la petición. Vuelve a cargar la página.',
    'metodo-no-admitido': 'Admira Studio no ha entendido la petición. Vuelve a cargar la página.',
    'cuerpo-demasiado-grande': 'El texto es demasiado largo para enviarlo.',
    'base-no-disponible': 'El servicio no está disponible ahora mismo. Espera un momento y vuelve a intentarlo.',
    'error-interno': 'Ha habido un fallo en Admira Studio. Vuelve a intentarlo.',
    'fase-desconocida': 'Ha habido un fallo en Admira Studio. Vuelve a intentarlo.',
    'sin-conexion': 'No hay conexión con Admira Studio. Comprueba tu red.',
    'respuesta-no-valida': 'Admira Studio ha respondido algo inesperado. Vuelve a intentarlo.',
    'cifrado-no-configurado': 'Falta configurar la seguridad de las conexiones. Avisa a Admira.',
    'red-no-configurada': 'Esta red todavía no está configurada en Admira Studio.',
    'red-no-admitida': 'Esta red todavía no está disponible en Admira Studio.',
    'version-retirada': 'La conexión con LinkedIn necesita una actualización. Avisa a Admira.',
    'piloto-cerrado': 'Esta red todavía no está abierta para este cliente.',
    'cliente-sin-mapear': 'Este cliente aún no está preparado para publicar. Avisa a Admira.',
    'no-existe': 'Ya no existe o no tienes acceso.',
    'accion-no-valida': 'Esa acción ya no es posible. Vuelve a cargar la página.',
    // La red no responde
    red: 'No se ha podido hablar con la red. Vuelve a intentarlo.',
    'redireccion-inesperada': 'La red ha respondido algo inesperado. Vuelve a intentarlo.',
    'respuesta-inesperada': 'La red ha respondido algo inesperado. Vuelve a intentarlo.',
    'destino-no-admitido': 'La red ha respondido algo inesperado. Vuelve a intentarlo.',
    'rango-no-valido': 'La red ha respondido algo inesperado. Vuelve a intentarlo.',
    'youtube-no-disponible': 'YouTube no responde ahora mismo. Vuelve a intentarlo.',
    'linkedin-no-disponible': 'LinkedIn no responde ahora mismo. Vuelve a intentarlo.',
    // Conexión
    'falta-cliente': 'Elige primero un cliente.',
    'falta-aceptar': 'Tienes que aceptar los términos para conectar la cuenta.',
    estado: 'La conexión caducó o se abrió en otra sesión. Vuelve a pulsar «Conectar».',
    cancelado: 'Cancelaste la conexión. No se ha guardado nada.',
    'permisos-incompletos': 'Faltó algún permiso. Vuelve a conectar y deja marcadas todas las casillas.',
    'otra-cuenta': 'Has elegido una cuenta distinta de la que había que reconectar. Vuelve a intentarlo con la misma.',
    'sin-canal': 'Esa cuenta de Google no tiene canal de YouTube. Entra con la del propietario del canal.',
    'canal-suspendido': 'YouTube tiene suspendido este canal. Revísalo en YouTube Studio.',
    'canal-no-autorizado': 'YouTube no deja subir vídeos a este canal. Revísalo en YouTube Studio.',
    'autorizacion-rechazada': 'La red ha rechazado la conexión. Vuelve a conectar la cuenta.',
    'cuenta-no-identificada': 'No se ha podido saber qué cuenta era. Vuelve a conectarla.',
    'cuenta-en-otro-cliente': 'Esta cuenta ya está asociada a otro cliente. Habla con Admira si tiene que estar en los dos.',
    'conexion-caducada': 'El permiso de esta cuenta ha caducado. Reconéctala en el paso 2.',
    'cuenta-desconectada': 'La cuenta se desconectó mientras se subía.',
    'destino-inactivo': 'Esta cuenta no está confirmada. Confírmala en el paso 2.',
    'destino-no-valido': 'Esta cuenta no sirve para publicar. Vuelve a conectarla en el paso 2.',
    // Pieza
    'pieza-no-existe': 'Esta pieza ya no está en el Stock.',
    'pieza-no-admitida': 'Esta pieza no se puede publicar porque su fichero no está en el Stock de Admira.',
    'pieza-cambiada': 'La pieza ha cambiado en el Stock. Vuelve a subirla desde el principio.',
    'pieza-importada': 'Esta pieza viene de un contenido importado de otra web y no se puede publicar. Elige una creación propia.',
    'origen-desconocido': 'No se sabe de dónde sale esta pieza: su original ya no está en el Stock. Elige otra.',
    'pieza-de-otro-cliente': 'Esta pieza es de otro cliente. Cambia de cliente o elige otra pieza.',
    'formato-no-admitido': 'La red no admite este formato. Usa vídeo MP4, o imagen JPG, PNG o GIF en LinkedIn.',
    'stock-no-disponible': 'El Stock no responde ahora mismo. Espera un momento y vuelve a intentarlo.',
    'solo-video': 'YouTube solo admite vídeos.',
    'video-no-mp4': 'LinkedIn solo admite vídeos MP4.',
    'imagen-no-admitida': 'LinkedIn solo admite imágenes JPG, PNG o GIF.',
    'duracion-no-admitida': 'LinkedIn admite vídeos de 3 segundos a 30 minutos.',
    'dimensiones-no-admitidas': 'La imagen tiene demasiados píxeles para LinkedIn.',
    // Publicar
    'falta-certificar': 'Tienes que certificar que tienes los derechos de la pieza.',
    campos: 'Hay datos que revisar en esta cuenta.',
    'titulo-no-admitido': 'YouTube no admite este título. Cámbialo y vuelve a subir la pieza.',
    'texto-no-admitido': 'YouTube no admite este texto. Cámbialo y vuelve a subir la pieza.',
    'privacidad-no-admitida': 'YouTube no admite esa opción de «Quién puede verlo» en este canal.',
    'tope-diario': 'Se ha llegado al máximo de publicaciones de hoy. Vuelve a intentarlo mañana.',
    'limite-diario': 'La red ha llegado a su límite diario. Vuelve a intentarlo mañana.',
    'cuota-youtube': 'YouTube ha llegado a su límite diario para Admira Studio. Vuelve a intentarlo mañana.',
    'limite-canal': 'Este canal ha llegado a su límite de subidas en YouTube. Vuelve a intentarlo mañana.',
    'subida-caducada': 'La subida caducó antes de terminar. Vuelve a subir la pieza.',
    'demasiados-intentos': 'La subida ha fallado demasiadas veces. Vuelve a subir la pieza.',
    'resultado-desconocido': 'La red no ha confirmado si se publicó.',
    descartada: 'Descartada: no llegó a publicarse. Puedes volver a subirla.',
    'permiso-denegado': 'LinkedIn no permite publicar con esta cuenta. Vuelve a conectarla en el paso 2.',
    'publicacion-duplicada': 'LinkedIn la ha rechazado porque ya hay una publicación igual. Cambia el texto.',
    'tamano-no-admitido': 'La red no admite un fichero de este tamaño. En LinkedIn, los vídeos van de 75 KB a 500 MB.',
    'sin-renovacion': 'Google no ha dado un permiso duradero. Vuelve a conectar la cuenta y acepta todos los permisos.',
    'identidad-no-disponible': 'LinkedIn no ha dicho de quién es la cuenta. Vuelve a conectarla.',
    'contenido-rechazado': 'LinkedIn ha rechazado la publicación. Revisa el texto y la pieza.',
    'proceso-fallido': 'LinkedIn no ha podido procesar el fichero. Prueba con otra versión.',
    'proceso-sin-terminar': 'LinkedIn ha tardado demasiado en procesar el fichero. Vuelve a subirlo.',
    'rechazado-por-youtube': 'YouTube no ha aceptado la subida. Revisa el texto y la pieza.',
    'procesado-fallido': 'YouTube no ha podido procesar el vídeo. Prueba con otra versión.',
    'video-borrado': 'El vídeo se borró en YouTube.',
    'video-rechazado': 'YouTube ha rechazado el vídeo. Mira el motivo en YouTube Studio.',
    'video-duplicado': 'YouTube lo ha rechazado porque ese vídeo ya está subido.',
    'video-largo': 'YouTube lo ha rechazado porque dura demasiado para ese canal. Verifica el canal en YouTube.',
    'video-rechazado-derechos': 'YouTube lo ha rechazado por derechos de autor o de marca. Míralo en YouTube Studio.',
    'video-rechazado-normas': 'YouTube lo ha rechazado porque incumple sus normas. Míralo en YouTube Studio.',
    otro: 'No se ha podido completar. Código: {codigo}.',
  },
  en: {
    'sesion-requerida': 'Your session has expired. Sign in to Admira Studio again.',
    sesion: 'Your session expired while you were connecting the account. Try again.',
    'sin-permiso': 'You do not have permission to publish for this client.',
    'permisos-no-disponibles': 'Your permissions could not be checked. Wait a moment and try again.',
    'host-no-admitido': 'Open this page from https://admira.studio.',
    'origen-no-valido': 'The request did not come from Admira Studio. Reload the page.',
    'tipo-no-admitido': 'Admira Studio did not understand the request. Reload the page.',
    'json-no-valido': 'Admira Studio did not understand the request. Reload the page.',
    'peticion-no-valida': 'Admira Studio did not understand the request. Reload the page.',
    'metodo-no-admitido': 'Admira Studio did not understand the request. Reload the page.',
    'cuerpo-demasiado-grande': 'The text is too long to send.',
    'base-no-disponible': 'The service is not available right now. Wait a moment and try again.',
    'error-interno': 'Something failed in Admira Studio. Try again.',
    'fase-desconocida': 'Something failed in Admira Studio. Try again.',
    'sin-conexion': 'Admira Studio cannot be reached. Check your network.',
    'respuesta-no-valida': 'Admira Studio gave an unexpected answer. Try again.',
    'cifrado-no-configurado': 'Connection security is not configured yet. Tell Admira.',
    'red-no-configurada': 'This network is not configured in Admira Studio yet.',
    'red-no-admitida': 'This network is not available in Admira Studio yet.',
    'version-retirada': 'The LinkedIn connection needs an update. Tell Admira.',
    'piloto-cerrado': 'This network is not open for this client yet.',
    'cliente-sin-mapear': 'This client is not ready for publishing yet. Tell Admira.',
    'no-existe': 'It no longer exists or you do not have access.',
    'accion-no-valida': 'That action is no longer possible. Reload the page.',
    red: 'The network could not be reached. Try again.',
    'redireccion-inesperada': 'The network gave an unexpected answer. Try again.',
    'respuesta-inesperada': 'The network gave an unexpected answer. Try again.',
    'destino-no-admitido': 'The network gave an unexpected answer. Try again.',
    'rango-no-valido': 'The network gave an unexpected answer. Try again.',
    'youtube-no-disponible': 'YouTube is not responding right now. Try again.',
    'linkedin-no-disponible': 'LinkedIn is not responding right now. Try again.',
    'falta-cliente': 'Choose a client first.',
    'falta-aceptar': 'You must accept the terms to connect the account.',
    estado: 'The connection expired or was opened in another session. Press “Connect” again.',
    cancelado: 'You cancelled the connection. Nothing was saved.',
    'permisos-incompletos': 'A permission was missing. Connect again and leave every box ticked.',
    'otra-cuenta': 'You chose a different account from the one that needed reconnecting. Try again with the same one.',
    'sin-canal': 'That Google account has no YouTube channel. Sign in as the channel owner.',
    'canal-suspendido': 'YouTube has suspended this channel. Check it in YouTube Studio.',
    'canal-no-autorizado': 'YouTube does not allow uploads to this channel. Check it in YouTube Studio.',
    'autorizacion-rechazada': 'The network rejected the connection. Connect the account again.',
    'cuenta-no-identificada': 'The account could not be identified. Connect it again.',
    'cuenta-en-otro-cliente': 'This account is already linked to another client. Talk to Admira if it must be in both.',
    'conexion-caducada': 'The permission for this account has expired. Reconnect it in step 2.',
    'cuenta-desconectada': 'The account was disconnected during the upload.',
    'destino-inactivo': 'This account is not confirmed. Confirm it in step 2.',
    'destino-no-valido': 'This account cannot be used for publishing. Connect it again in step 2.',
    'pieza-no-existe': 'This item is no longer in the Stock.',
    'pieza-no-admitida': 'This item cannot be published because its file is not in the Admira Stock.',
    'pieza-cambiada': 'The item has changed in the Stock. Upload it again from the start.',
    'pieza-importada': 'This item comes from content imported from another site and cannot be published. Choose one of your own creations.',
    'origen-desconocido': 'The source of this item is unknown: its original is no longer in the Stock. Choose another.',
    'pieza-de-otro-cliente': 'This item belongs to another client. Change the client or choose another item.',
    'formato-no-admitido': 'The network does not accept this format. Use MP4 video, or a JPG, PNG or GIF image on LinkedIn.',
    'stock-no-disponible': 'The Stock is not responding right now. Wait a moment and try again.',
    'solo-video': 'YouTube only accepts videos.',
    'video-no-mp4': 'LinkedIn only accepts MP4 videos.',
    'imagen-no-admitida': 'LinkedIn only accepts JPG, PNG or GIF images.',
    'duracion-no-admitida': 'LinkedIn accepts videos from 3 seconds to 30 minutes.',
    'dimensiones-no-admitidas': 'The image has too many pixels for LinkedIn.',
    'falta-certificar': 'You must certify that you hold the rights to the item.',
    campos: 'Some details need checking for this account.',
    'titulo-no-admitido': 'YouTube does not accept this title. Change it and upload the item again.',
    'texto-no-admitido': 'YouTube does not accept this text. Change it and upload the item again.',
    'privacidad-no-admitida': 'YouTube does not accept that “Who can see it” option on this channel.',
    'tope-diario': 'Today’s publishing limit has been reached. Try again tomorrow.',
    'limite-diario': 'The network has reached its daily limit. Try again tomorrow.',
    'cuota-youtube': 'YouTube has reached its daily limit for Admira Studio. Try again tomorrow.',
    'limite-canal': 'This channel has reached its YouTube upload limit. Try again tomorrow.',
    'subida-caducada': 'The upload expired before it finished. Upload the item again.',
    'demasiados-intentos': 'The upload has failed too many times. Upload the item again.',
    'resultado-desconocido': 'The network has not confirmed whether it was published.',
    descartada: 'Discarded: it was never published. You can upload it again.',
    'permiso-denegado': 'LinkedIn does not allow posting with this account. Connect it again in step 2.',
    'publicacion-duplicada': 'LinkedIn rejected it because there is already an identical post. Change the text.',
    'tamano-no-admitido': 'The network does not accept a file of this size. On LinkedIn, videos go from 75 KB to 500 MB.',
    'sin-renovacion': 'Google did not grant a lasting permission. Connect the account again and accept every permission.',
    'identidad-no-disponible': 'LinkedIn did not say whose account it is. Connect it again.',
    'contenido-rechazado': 'LinkedIn rejected the post. Check the text and the item.',
    'proceso-fallido': 'LinkedIn could not process the file. Try another version.',
    'proceso-sin-terminar': 'LinkedIn took too long to process the file. Upload it again.',
    'rechazado-por-youtube': 'YouTube did not accept the upload. Check the text and the item.',
    'procesado-fallido': 'YouTube could not process the video. Try another version.',
    'video-borrado': 'The video was deleted on YouTube.',
    'video-rechazado': 'YouTube rejected the video. See the reason in YouTube Studio.',
    'video-duplicado': 'YouTube rejected it because that video is already uploaded.',
    'video-largo': 'YouTube rejected it because it is too long for that channel. Verify the channel on YouTube.',
    'video-rechazado-derechos': 'YouTube rejected it for copyright or trademark reasons. See it in YouTube Studio.',
    'video-rechazado-normas': 'YouTube rejected it because it breaks its rules. See it in YouTube Studio.',
    otro: 'It could not be completed. Code: {codigo}.',
  },
};

const rellenar = (texto, vars) => texto.replace(/\{(\w+)\}/g, (entero, clave) => (clave in vars ? String(vars[clave]) : entero));

/** Texto de la interfaz. Una clave que falta es un fallo de programación: se lanza en vez de disimularlo. */
export function t(idioma, clave, vars = {}) {
  const texto = TEXTOS[idioma]?.[clave];
  if (texto === undefined) throw new Error(`publicar-redes: falta el texto ${idioma}/${clave}`);
  return rellenar(texto, vars);
}

/** Mensaje de un código de error. Los códigos desconocidos se enseñan limpios, para poder buscarlos. */
export function mensajeError(idioma, codigo) {
  const limpio = /^[a-z0-9-]{1,60}$/.test(String(codigo)) ? String(codigo) : 'desconocido';
  const tabla = ERRORES[idioma];
  return Object.hasOwn(tabla, limpio) && limpio !== 'otro' ? tabla[limpio] : rellenar(tabla.otro, {codigo: limpio});
}

/** Frase corta de un error de campo, venga de aquí o de un 422 del servidor. */
export function mensajeCampo(idioma, {campo, error}) {
  const clave = `campo-${campo}-${error}`;
  if (Object.hasOwn(TEXTOS[idioma], clave)) return t(idioma, clave);
  return Object.hasOwn(ERRORES[idioma], error) ? mensajeError(idioma, error) : t(idioma, 'campo-otro');
}

// =============================================================================================
// Redes y reglas. Los límites son los de cada proveedor (functions/_redes-youtube.js y _redes-linkedin.js).

export const REDES = {
  youtube: {
    nombre: 'YouTube', sitio: 'Google', logo: 'logo-youtube', hosts: ['accounts.google.com'], cuenta: 'https://studio.youtube.com/',
    titulo: {max: 100, obligatorio: true}, texto: {max: 5000, bytes: true}, sinSignos: true,
    privacidad: ['public', 'unlisted', 'private'], infantil: true,
  },
  linkedin: {
    nombre: 'LinkedIn', sitio: 'LinkedIn', logo: 'logo-linkedin', hosts: ['www.linkedin.com'], cuenta: 'https://www.linkedin.com/in/me/recent-activity/all/',
    titulo: {max: 200, obligatorio: false}, texto: {max: 3000, bytes: false}, sinSignos: false,
    privacidad: ['PUBLIC', 'CONNECTIONS'], infantil: false,
  },
  'linkedin-pagina': {nombre: 'LinkedIn', sitio: 'LinkedIn', logo: 'logo-linkedin', hosts: []},
};

// Lo que el Adaptador añade al final del título: una proporción conocida o «Personalizado 1080×1920». Solo eso: con
// cualquier N:N se perdería la hora de «Cata de café · 18:30» o un resultado.
const FORMATO_DEL_TITULO = /\s*[·|-]\s*(?:16:9|9:16|1:1|4:5|5:4|4:3|3:4|21:9|(?:Personalizado|Custom)\s+\d{2,4}×\d{2,4})\s*$/i;

/** Título y texto iniciales. El texto empieza vacío: el Stock no sabe quién escribió la descripción de la ficha, así
 *  que solo entra si la persona la pide. Nunca salen de `prompt`, que es una nota técnica (E14). */
export function textoInicial(pieza) {
  return {titulo: String(pieza?.titulo || '').replace(FORMATO_DEL_TITULO, '').trim(), texto: ''};
}

export const bytesUtf8 = texto => new TextEncoder().encode(texto).length;

/** Cuánto ocupa cada campo en una red: [{campo, n, max, excede}]. Se mide lo que se envía: sin espacios en
 *  los extremos y con `length`, igual que los proveedores. */
export function medir(red, {titulo, texto}) {
  const reglas = REDES[red];
  return [
    {campo: 'titulo', n: titulo.trim().length, max: reglas.titulo.max},
    {campo: 'texto', n: reglas.texto.bytes ? bytesUtf8(texto.trim()) : texto.trim().length, max: reglas.texto.max},
  ].map(m => ({...m, excede: m.n > m.max}));
}

/** Por qué una pieza no cabe en una red ('' si cabe). La duración puede no conocerse todavía. */
export function motivoIncompatible(red, pieza) {
  if (!pieza) return '';
  const {tipo, mime = '', duracion} = pieza;
  if (red === 'youtube') {
    if (tipo !== 'video') return 'solo-video';
    return !mime || ['video/mp4', 'video/webm', 'video/quicktime'].includes(mime) ? '' : 'formato-no-admitido';
  }
  if (tipo === 'video') {
    if (mime && mime !== 'video/mp4') return 'video-no-mp4';
    return duracion && (duracion < 3 || duracion > 1800) ? 'duracion-no-admitida' : '';
  }
  return mime && !['image/jpeg', 'image/png', 'image/gif'].includes(mime) ? 'imagen-no-admitida' : '';
}

/** Lo que falta o sobra en los campos de un destino: [{campo, error}], con los mismos códigos que el
 *  servidor. Nada se recorta en silencio y la privacidad no tiene valor por defecto. */
export function validarCampos(red, {titulo, texto, privacidad, infantil}) {
  const reglas = REDES[red], errores = [];
  if (reglas.titulo.obligatorio && !titulo.trim()) errores.push({campo: 'titulo', error: 'obligatorio'});
  for (const {campo, excede} of medir(red, {titulo, texto})) {
    if (excede) errores.push({campo, error: 'demasiado-largo'});
    if (reglas.sinSignos && /[<>]/.test(campo === 'titulo' ? titulo : texto)) errores.push({campo, error: 'caracteres-no-admitidos'});
  }
  if (!reglas.privacidad.includes(privacidad)) errores.push({campo: 'privacidad', error: 'obligatorio'});
  if (reglas.infantil && typeof infantil !== 'boolean') errores.push({campo: 'infantil', error: 'obligatorio'});
  return errores;
}

const proporcion = ({formato, ancho, alto}) => {
  if (ancho > 0 && alto > 0) return ancho / alto;
  const m = /^(\d{1,4})\s*[:x×]\s*(\d{1,4})$/.exec(String(formato || ''));
  return m ? Number(m[1]) / Number(m[2]) : null;
};

/** true si YouTube lo publicará como Short (vertical o cuadrado, hasta 3 minutos); null si no se sabe. */
export function esShort(version, duracion) {
  const forma = proporcion(version || {});
  if (forma === null || !(duracion > 0)) return null;
  return forma <= 1 && duracion <= 180;
}

/** Cómo se llama una versión: «16:9 · 1920×1080 · #2490», con lo que se sepa. */
export function nombreVersion({id, num, formato, ancho, alto}) {
  const partes = [formato, ancho > 0 && alto > 0 ? `${ancho}×${alto}` : '', num ? `#${num}` : ''].filter(Boolean);
  return partes.join(' · ') || String(id);
}

const DIA = 24 * 60 * 60 * 1000;
export const AVISO_CADUCIDAD = 10 * DIA;

/** '' | 'pronto' | 'caducada'. `caduca` vacío o 0 = la conexión se renueva sola o no se sabe. */
export function caducidad(caduca, ahora = Date.now()) {
  if (!caduca) return '';
  return caduca <= ahora ? 'caducada' : caduca - ahora <= AVISO_CADUCIDAD ? 'pronto' : '';
}

export function idiomaInicial({pedido, guardado, navegador}) {
  const valido = v => (v === 'es' || v === 'en' ? v : '');
  return valido(pedido) || valido(guardado) || (/^en\b/i.test(navegador || '') ? 'en' : 'es');
}

/** Última publicación de una versión en un destino: es la que decide si se puede volver a subir. */
export function ultimaPublicacion(publicaciones, destino, pieza) {
  return publicaciones.filter(p => p.destino === destino && p.pieza === pieza)
    .reduce((ultima, p) => (!ultima || p.creada > ultima.creada ? p : ultima), null);
}

/** Todo lo que falta para subir, en el orden de la pantalla: [{clave, cuenta?, campo?, error?, foco}]. */
export function pendientes({cliente, pieza, destinos, certifico}) {
  const faltan = [];
  if (!cliente) faltan.push({clave: 'falta-cliente', foco: 'cliente'});
  if (!pieza) faltan.push({clave: 'falta-pieza', foco: cliente ? 'q' : 'cliente'});
  else if (cliente && !pieza.publicable) faltan.push({clave: 'falta-pieza-valida', foco: 'cambiar-pieza'});
  if (!destinos.length) faltan.push({clave: 'falta-cuenta', foco: 'paso-cuentas'});
  for (const d of destinos) for (const e of d.errores) {
    faltan.push({clave: 'falta-campo', cuenta: d.nombre, campo: e.campo, error: e.error, foco: d.foco(e.campo)});
  }
  if (!certifico) faltan.push({clave: 'falta-certifico', foco: 'certifico'});
  return faltan;
}

export function tamano(bytes, idioma) {
  const mb = bytes / 1e6;
  const numero = new Intl.NumberFormat(idioma, {maximumFractionDigits: mb < 10 ? 1 : 0}).format(mb);
  return `${numero} MB`;
}

/* Cómo se enseña una publicación. `local` es lo que sabe esta pestaña: {siguiendo, pausa, existente, hora}.
 * Devuelve {tono, texto, vars, barra: número | 'indefinida' | null, acciones}. `texto` es clave de TEXTOS,
 * salvo `error`, que es un código de ERRORES. */
export function presentar(p, local = {}) {
  const red = REDES[p.red]?.nombre || p.red;
  const porcentaje = p.total > 0 ? Math.min(100, Math.floor(p.enviados / p.total * 100)) : 0;
  if (p.estado === 'publicado') {
    const texto = ['sigue-procesando', 'sin-enlace'].includes(p.aviso) ? `aviso-${p.aviso}` : local.existente ? 'estado-ya-publicado' : 'estado-publicado';
    return {tono: p.aviso ? 'aviso' : 'bien', texto, vars: {red}, barra: null, acciones: p.url ? ['ver', 'copiar'] : []};
  }
  if (p.estado === 'fallido') return {tono: 'mal', error: p.error || 'error-interno', vars: {red}, barra: null, acciones: ['reintentar']};
  if (p.estado === 'dudoso') return {tono: 'aviso', texto: 'estado-dudoso', vars: {red}, barra: null, acciones: ['abrir-red', 'dudoso-si', 'dudoso-no']};

  // en_curso
  const barra = p.fase === 'subir' ? porcentaje : 'indefinida';
  if (!local.siguiendo) {
    const quieta = p.fase === 'abrir' ? null : porcentaje;
    // En YouTube el vídeo ya está publicado mientras se procesa: no es una subida a medias.
    const enYoutube = p.red === 'youtube' && p.fase === 'procesar' && p.url;
    if (local.pausa === 'sesion-requerida') return {tono: 'aviso', texto: 'pausa-sesion', vars: {red}, barra: quieta, acciones: ['entrar', 'continuar']};
    if (local.pausa === 'sin-avance') return {tono: 'aviso', texto: 'pausa-sin-avance', vars: {red}, barra: quieta, acciones: ['continuar']};
    if (local.pausa === 'sin-conexion') return {tono: 'aviso', texto: 'pausa-red', vars: {red}, barra: quieta, acciones: ['continuar']};
    if (local.pausa) return {tono: 'mal', error: local.pausa, vars: {red}, barra: quieta, acciones: ['continuar']};
    if (enYoutube) return {tono: 'aviso', texto: 'aviso-sigue-procesando', vars: {red}, barra: null, acciones: ['ver', 'continuar']};
    const texto = p.aviso === 'limite-diario' ? 'aviso-limite-diario' : 'estado-a-medias';
    return {tono: 'aviso', texto, vars: {red}, barra: quieta, acciones: ['continuar']};
  }
  if (p.aviso === 'limite-diario') return {tono: 'aviso', texto: 'espera-limite', vars: {red, hora: local.hora || ''}, barra: porcentaje, acciones: []};
  const texto = {abrir: 'fase-abrir', subir: 'fase-subir', finalizar: 'fase-finalizar', procesar: 'fase-procesar'}[p.fase] || 'fase-crear';
  return {tono: 'curso', texto, vars: {red, porcentaje}, barra, acciones: p.url ? ['ver'] : []};
}

// =============================================================================================
// Direcciones que llegan del servidor. Solo se usan si son https y, donde se sabe, del sitio esperado.

export function direccionSegura(valor, hosts = null) {
  let u;
  try { u = new URL(valor); } catch { return ''; }
  if (u.protocol !== 'https:' || u.username || u.password) return '';
  return !hosts || hosts.includes(u.host) ? u.href : '';
}

// Los mismos que admite la CSP de la página: pedir otros solo daría un hueco roto.
const HOSTS_IMAGEN = ['stock.admira.store', 'yt3.ggpht.com', 'yt3.googleusercontent.com', 'media.licdn.com'];
export const imagenSegura = valor => direccionSegura(valor, HOSTS_IMAGEN);

/** La dirección que pide la cláusula 9.1 de las condiciones de la API de YouTube: una para móvil y otra no. */
export const terminosYoutube = movil => (movil ? 'http://m.youtube.com/terms' : 'https://www.youtube.com/t/terms');

// =============================================================================================
// API propia y esperas

export class ErrorApi extends Error {
  /** codigo: clave de ERRORES · estado: HTTP (0 = no hubo respuesta) · campos: [{campo, error}] en un 422. */
  constructor(codigo, estado, campos = []) {
    super(codigo);
    this.name = 'ErrorApi';
    this.codigo = codigo;
    this.estado = estado;
    this.campos = campos;
  }
  /** Merece la pena repetir lo mismo: sin red, 408, 429 y 5xx que no sean un corte deliberado. */
  get pasajero() {
    if (['piloto-cerrado', 'cifrado-no-configurado', 'red-no-configurada', 'tope-diario'].includes(this.codigo)) return false;
    return this.estado === 0 || this.estado === 408 || this.estado === 429 || this.estado >= 500;
  }
}

export const MAX_REINTENTOS_SESION = 3;
export const MAX_FALLOS = 6;
/** Vueltas seguidas sin avanzar antes de parar. Son más que los fallos porque un turno que se quedó sin soltar en el
 *  servidor dura 2 minutos: las esperas tienen que sumar más que eso para que la subida se recupere sola. */
export const MAX_QUIETOS = 8;
/** 2, 4, 8, 16, 32… s. `n` empieza en 1. */
export const esperaReintento = n => Math.min(2 ** n, 60) * 1000;

/** llamar(ruta, {cuerpo?, reintentosSesion?}) → JSON del servidor. Un 401 se reintenta: puede ser un fallo pasajero del
 *  control de acceso y no una sesión perdida (E16). */
export function crearApi({fetch, dormir}) {
  async function intento(ruta, cuerpo) {
    let r;
    try {
      r = await fetch(`/api/redes/${ruta}`, {
        method: cuerpo ? 'POST' : 'GET',
        credentials: 'same-origin',
        cache: 'no-store',
        // Una redirección aquí solo puede ser la pantalla de entrada: no hay que seguirla.
        redirect: 'manual',
        headers: cuerpo ? {Accept: 'application/json', 'Content-Type': 'application/json'} : {Accept: 'application/json'},
        body: cuerpo ? JSON.stringify(cuerpo) : undefined,
      });
    } catch { throw new ErrorApi('sin-conexion', 0); }
    if (r.type === 'opaqueredirect' || (r.status >= 300 && r.status < 400)) throw new ErrorApi('sesion-requerida', 401);
    const datos = await r.json().catch(() => null);
    if (r.status === 401) throw new ErrorApi('sesion-requerida', 401);
    if (!datos || typeof datos !== 'object') throw new ErrorApi('respuesta-no-valida', r.ok ? 502 : r.status);
    if (!r.ok || datos.ok !== true) throw new ErrorApi(datos.error || 'error-interno', r.ok ? 500 : r.status, Array.isArray(datos.campos) ? datos.campos : []);
    return datos;
  }
  return async function llamar(ruta, {cuerpo, reintentosSesion = MAX_REINTENTOS_SESION} = {}) {
    for (let n = 1; ; n++) {
      try { return await intento(ruta, cuerpo); } catch (e) {
        if (e.estado !== 401 || n > reintentosSesion) throw e;
        await dormir(esperaReintento(n));
      }
    }
  };
}

/* Repite `avanzar` hasta que la publicación termina o deja de avanzar. El servidor decide cada paso y
 * cuánto hay que esperar; aquí solo se respeta ese ritmo.
 *   alCambiar(publicacion, {hastaMs}) se llama con cada respuesta.
 * Devuelve {publicacion, pausa}: pausa '' = terminó; si no, el motivo por el que hay que pulsar «Continuar».
 * Nunca da por fallida una publicación: eso solo lo dice el servidor. */
export async function seguirPublicacion({publicacion, llamar, dormir, alCambiar = () => {}, ahora = () => Date.now()}) {
  let actual = publicacion, fallos = 0, quietos = 0;
  while (actual.estado === 'en_curso') {
    let datos;
    try {
      datos = await llamar('avanzar', {cuerpo: {publicacion: actual.id}});
    } catch (e) {
      if (!(e instanceof ErrorApi)) throw e;
      if (!e.pasajero) return {publicacion: actual, pausa: e.codigo};
      if (++fallos >= MAX_FALLOS) return {publicacion: actual, pausa: e.codigo};
      await dormir(esperaReintento(fallos));
      continue;
    }
    fallos = 0;
    const nueva = datos.publicacion;
    // Procesar consiste en esperar. En las demás fases, seguir igual significa que el paso no salió
    // (o que lo lleva otra pestaña): se espera cada vez más y al final se para.
    const avanza = nueva.estado !== 'en_curso' || nueva.fase === 'procesar' || nueva.aviso === 'limite-diario'
      || nueva.fase !== actual.fase || nueva.enviados !== actual.enviados;
    quietos = avanza ? 0 : quietos + 1;
    actual = nueva;
    const pedida = Math.max(0, Number(nueva.esperar_ms ?? datos.esperar_ms) || 0);
    const espera = quietos ? Math.max(pedida, esperaReintento(quietos)) : pedida;
    alCambiar(actual, {hastaMs: ahora() + espera});
    if (actual.estado !== 'en_curso') break;
    if (quietos >= MAX_QUIETOS) return {publicacion: actual, pausa: 'sin-avance'};
    if (espera) await dormir(espera);
  }
  return {publicacion: actual, pausa: ''};
}

// =============================================================================================
// Borrador. Al ir a Google o LinkedIn se sale de la página: lo escrito se recupera al volver.

const claveBorrador = pieza => `publicar-redes:borrador:${pieza}`;
const CAMPOS_OPCION = {version: 'string', propio: 'boolean', titulo: 'string', texto: 'string', privacidad: 'string', infantil: 'boolean', sintetico: 'boolean'};

/** Guarda texto, cuentas marcadas y opciones. La certificación no: hay que darla cada vez. */
export function guardarBorrador(almacen, pieza, {titulo, texto, marcados, opciones}) {
  if (!pieza) return;
  // Sin almacenamiento (modo privado, cuota) la página funciona igual; solo se pierde la comodidad.
  try { almacen.setItem(claveBorrador(pieza), JSON.stringify({titulo, texto, marcados: [...marcados], opciones})); } catch { /* ver arriba */ }
}

export function leerBorrador(almacen, pieza) {
  let b;
  try { b = JSON.parse(almacen.getItem(claveBorrador(pieza))); } catch { return null; }
  if (!b || typeof b.titulo !== 'string' || typeof b.texto !== 'string') return null;
  const opciones = {};
  for (const [destino, o] of Object.entries(b.opciones || {})) {
    opciones[destino] = Object.fromEntries(Object.entries(CAMPOS_OPCION).filter(([c, tipo]) => typeof o?.[c] === tipo).map(([c]) => [c, o[c]]));
  }
  return {titulo: b.titulo, texto: b.texto, marcados: Array.isArray(b.marcados) ? b.marcados.filter(x => typeof x === 'string') : [], opciones};
}

// =============================================================================================
// La página

export function arrancar(ventana) {
  const {document, location, history, navigator} = ventana;
  // Con las cookies bloqueadas, solo leer la propiedad ya falla. Sin ella se pierde el borrador, nada más.
  const sessionStorage = (() => { try { return ventana.sessionStorage; } catch { return null; } })();
  const $ = id => document.getElementById(id);
  const dormir = ms => new Promise(listo => ventana.setTimeout(listo, ms));
  const llamar = crearApi({fetch: (...a) => ventana.fetch(...a), dormir});

  const entrada = new URLSearchParams(location.search);
  const CLAVE_IDIOMA = 'publicar-redes:idioma';
  // La vuelta de Google o LinkedIn no trae el idioma: se recuerda en esta pestaña.
  const recordado = () => { try { return sessionStorage.getItem(CLAVE_IDIOMA); } catch { return ''; } };

  const e = {
    idioma: idiomaInicial({pedido: entrada.get('lang'), guardado: recordado(), navegador: navigator.language}),
    pedido: {pieza: entrada.get('pieza') || '', cliente: entrada.get('cliente') || ''},
    vuelta: {conectado: entrada.get('conectado') || '', error: entrada.get('error') || ''},
    datos: null,          // última respuesta de GET estado
    cargando: true,
    pieza: '',            // id de la pieza a la que corresponde el texto escrito
    medidas: null,        // {duracion, ancho, alto} leídos del propio vídeo
    marcados: new Set(),  // destinos elegidos
    opciones: {},         // por destino: {version, propio, titulo, texto, privacidad, infantil, sintetico, repetir}
    rechazos: {},         // por destino: lo que dijo el servidor al publicar [{campo, error}]
    panel: null,          // panel «Antes de conectar» abierto: {red, conexion, error, ocupado}
    confirmacion: {},     // por destino: {error, forzar, ocupado} de la tarjeta de confirmación
    intentado: false,     // ya pulsó «Subir» con algo pendiente
    enviando: false,
    buscando: false,      // ha pedido cambiar de pieza
    piezas: null,
    locales: new Map(),   // por publicación: lo que sabe esta pestaña (ver presentar)
  };
  const T = (clave, vars) => t(e.idioma, clave, vars);
  const E = codigo => mensajeError(e.idioma, codigo);

  // ------------------------------------------------------------------------------------------- DOM

  /* h('button', {class: 'boton', on: {click}}, 'texto', nodo…). Los textos entran siempre como nodos de
   * texto: nada de lo que llega del servidor puede convertirse en HTML. */
  function h(etiqueta, props = {}, ...hijos) {
    const nodo = document.createElement(etiqueta);
    for (const [clave, valor] of Object.entries(props)) {
      if (valor === undefined || valor === null || valor === false) continue;
      if (clave === 'class') nodo.className = valor;
      else if (clave === 'on') for (const [evento, f] of Object.entries(valor)) nodo.addEventListener(evento, f);
      else if (['value', 'checked', 'selected', 'disabled', 'htmlFor'].includes(clave)) nodo[clave] = valor;
      else nodo.setAttribute(clave, valor === true ? '' : valor);
    }
    nodo.append(...hijos.flat().filter(x => x !== null && x !== undefined && x !== false));
    return nodo;
  }

  // Sustituye el contenido sin perder el foco de quien va con teclado.
  function pintar(contenedor, ...hijos) {
    const activo = contenedor.contains(document.activeElement) ? document.activeElement.id : '';
    contenedor.replaceChildren(...hijos.flat().filter(Boolean));
    if (activo) $(activo)?.focus({preventScroll: true});
  }

  function logo(red) {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('class', 'logo');
    svg.setAttribute('aria-hidden', 'true');
    const use = document.createElementNS('http://www.w3.org/2000/svg', 'use');
    use.setAttribute('href', `#${REDES[red]?.logo || 'logo-linkedin'}`);
    svg.append(use);
    return svg;
  }

  function avatar({avatar: direccion, nombre}) {
    const letra = () => h('span', {class: 'avatar', 'aria-hidden': 'true'}, [...(nombre || '?')][0].toUpperCase());
    const src = imagenSegura(direccion);
    if (!src) return letra();
    const img = h('img', {class: 'avatar', src, alt: '', referrerpolicy: 'no-referrer'});
    img.addEventListener('error', () => img.replaceWith(letra()), {once: true});
    return img;
  }

  // Texto con un nodo en el hueco de {clave}: «… puedes consultar en <a>».
  function conNodo(clave, hueco, nodo) {
    const [antes, despues = ''] = T(clave).split(`{${hueco}}`);
    return [antes, nodo, despues];
  }

  const enlace = (href, texto, props = {}) => h('a', {href, target: '_blank', rel: 'noopener noreferrer', ...props}, texto);
  const fecha = ms => new Intl.DateTimeFormat(e.idioma, {dateStyle: 'medium'}).format(ms);
  const fechaHora = ms => new Intl.DateTimeFormat(e.idioma, {dateStyle: 'medium', timeStyle: 'short'}).format(ms);
  const hora = ms => new Intl.DateTimeFormat(e.idioma, {timeStyle: 'short'}).format(ms);
  const legal = que => ({es: {privacidad: '/privacidad.html', terminos: '/terminos.html'}, en: {privacidad: '/en/privacy.html', terminos: '/en/terms.html'}})[e.idioma][que];

  const anunciar = texto => { $('anuncio').textContent = texto; };

  function avisar(texto, tono = 'error', acciones = []) {
    const caja = $('aviso');
    caja.className = `nota nota-${tono}`;
    caja.hidden = !texto;
    // El hueco de los botones solo si hay alguno.
    pintar(caja, texto && h('p', {}, texto), acciones.length && h('div', {class: 'botones'}, acciones));
  }

  function enfocar(id) {
    const nodo = $(id);
    if (!nodo) return;
    nodo.scrollIntoView({block: 'center', behavior: ventana.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth'});
    nodo.focus({preventScroll: true});
  }

  function confirmar({titulo, texto, si}) {
    const dialogo = $('dialogo');
    $('dialogo-titulo').textContent = titulo;
    $('dialogo-texto').textContent = texto;
    $('dialogo-si').textContent = si;
    return new Promise(resolver => {
      const cerrar = valor => { dialogo.close(valor); };
      $('dialogo-si').onclick = () => cerrar('si');
      $('dialogo-no').onclick = () => cerrar('no');
      dialogo.returnValue = 'no';
      dialogo.addEventListener('close', () => resolver(dialogo.returnValue === 'si'), {once: true});
      dialogo.showModal();
      $('dialogo-no').focus();
    });
  }

  // ------------------------------------------------------------------------------------------- Datos derivados

  const pieza = () => e.datos?.pieza || null;
  const clienteId = () => e.datos?.cliente || '';
  const clienteNombre = () => e.datos?.clientes.find(c => c.id === clienteId())?.nombre || clienteId();
  const siguiendo = () => [...e.locales.values()].some(l => l.siguiendo);
  const piezaMedida = () => pieza() && {...pieza(), duracion: pieza().duracion || e.medidas?.duracion || null};

  // Destinos confirmados, con su conexión y el motivo por el que no se pueden usar ('' si se puede).
  function cuentas() {
    if (!e.datos) return [];
    const redes = Object.fromEntries((e.datos.redes || []).map(r => [r.red, r]));
    return e.datos.conexiones.flatMap(conexion => conexion.destinos.filter(d => d.activo).map(destino => {
      const caduca = caducidad(conexion.caduca);
      const impide = !redes[conexion.red]?.disponible ? redes[conexion.red]?.motivo || 'red-no-configurada'
        : conexion.estado !== 'activa' || caduca === 'caducada' ? 'conexion-caducada'
        : motivoIncompatible(conexion.red, piezaMedida());
      return {id: destino.id, red: conexion.red, destino, conexion, caduca, impide};
    }));
  }

  const opcion = id => (e.opciones[id] ||= {version: '', propio: false, titulo: '', texto: '', privacidad: '', sintetico: false, repetir: false});
  const versiones = () => (e.datos?.versiones.length ? e.datos.versiones : pieza() ? [{...pieza(), formato: ''}] : []);
  const versionDe = o => versiones().find(v => v.id === o.version) || versiones().find(v => v.id === pieza()?.id) || null;

  function elegidos() {
    return cuentas().filter(c => e.marcados.has(c.id) && !c.impide).map(c => {
      const o = opcion(c.id), version = versionDe(o);
      const campos = {
        titulo: (o.propio ? o.titulo : $('titulo').value).trim(), texto: (o.propio ? o.texto : $('texto').value).trim(),
        privacidad: o.privacidad, infantil: o.infantil,
      };
      const errores = validarCampos(c.red, campos);
      if (version && !version.publicable) errores.unshift({campo: 'version', error: 'no-valido'});
      const ultima = version && ultimaPublicacion(e.datos.publicaciones, c.id, version.id);
      const yaPublicado = ultima?.estado === 'publicado' ? ultima : null;
      if (yaPublicado && !o.repetir) errores.push({campo: 'repetir', error: 'obligatorio'});
      const foco = campo => (['titulo', 'texto'].includes(campo) && !o.propio ? campo : `op-${c.id}-${campo}`);
      return {...c, nombre: c.destino.nombre, o, version, campos, errores, yaPublicado, foco};
    });
  }

  // ------------------------------------------------------------------------------------------- Carga

  let vez = 0;
  /* Pide el estado y pinta. Si entre tanto se pide otro (cambio de cliente rápido), el viejo se ignora. */
  async function cargar() {
    const esta = ++vez;
    e.cargando = true;
    pintarPaso1();
    const q = new URLSearchParams(Object.entries(e.pedido).filter(([, v]) => v));
    let datos;
    try {
      datos = await llamar(`estado?${q}`, {reintentosSesion: 1});
    } catch (error) {
      if (esta !== vez) return false;
      e.cargando = false;
      // Un cliente que no es suyo o que aún no está preparado: se suelta y se deja elegir otro.
      if (e.pedido.cliente && ['sin-permiso', 'cliente-sin-mapear'].includes(error.codigo)) {
        e.pedido.cliente = '';
        const cargado = await cargar();
        if (cargado) avisar(E(error.codigo));
        return cargado;
      }
      const sesion = error.codigo === 'sesion-requerida';
      avisar(error.codigo === 'sin-permiso' ? T('sin-clientes') : E(error.codigo), 'error', [
        sesion && enlace('/auth/login?return_to=/publicar/', T('iniciar-sesion'), {class: 'boton'}),
        h('button', {type: 'button', class: 'boton', on: {click: () => { avisar(''); cargar(); }}}, T('reintentar-carga')),
      ]);
      pintarTodo();
      return false;
    }
    if (esta !== vez) return false;
    // Sin ningún cliente llega lo mínimo: las cuentas propias que todavía se pueden desconectar.
    datos = {clientes: [], cliente: '', conexiones: [], publicaciones: [], versiones: [], ajenas: [], administrar: [], pieza: null, ...datos};
    e.cargando = false;
    // Lo que se está subiendo desde aquí es más reciente que lo que acaba de leer el servidor.
    const seguidas = new Map((e.datos?.publicaciones || []).filter(p => e.locales.get(p.id)?.siguiendo).map(p => [p.id, p]));
    datos.publicaciones = [...[...seguidas.values()].filter(p => !datos.publicaciones.some(x => x.id === p.id)),
      ...datos.publicaciones.map(p => seguidas.get(p.id) || p)];
    e.datos = datos;
    e.pedido.cliente = datos.cliente;
    if (datos.pieza && datos.pieza.id !== e.pieza) estrenarPieza(datos.pieza);
    if (!datos.clientes.length) avisar(T('sin-clientes'));
    ponerDireccion();
    pintarTodo();
    if (!datos.pieza && datos.cliente) buscar();
    return true;
  }

  /* Otra pieza empieza de cero: la certificación, quién puede verla y lo que se declara son de cada pieza y no se
   * heredan. Solo se recupera lo que se dejó escrito para ella. */
  function estrenarPieza(nueva) {
    e.pieza = nueva.id;
    e.opciones = {};
    $('certifico').checked = false;
    e.medidas = null;
    e.buscando = false;
    const borrador = leerBorrador(sessionStorage, nueva.id);
    const {titulo, texto} = borrador || textoInicial(nueva);
    $('titulo').value = titulo;
    $('texto').value = texto;
    if (borrador) {
      e.marcados = new Set(borrador.marcados);
      for (const [id, o] of Object.entries(borrador.opciones)) e.opciones[id] = {...opcion(id), ...o, repetir: false};
    }
    visorDe = null;
  }

  // Sin `conectado` ni `error`: al recargar no debe volver a salir el aviso de algo que ya pasó.
  function ponerDireccion() {
    const q = new URLSearchParams(Object.entries({...e.pedido, lang: e.idioma}).filter(([, v]) => v));
    history.replaceState(null, '', `${location.pathname}?${q}`);
  }

  const guardar = () => guardarBorrador(sessionStorage, e.pieza, {titulo: $('titulo').value, texto: $('texto').value, marcados: e.marcados, opciones: e.opciones});

  // ------------------------------------------------------------------------------------------- Textos fijos

  function pintarFijos() {
    document.documentElement.lang = e.idioma;
    document.title = `${T('titulo-pagina')} · Admira Studio`;
    for (const nodo of document.querySelectorAll('[data-t]')) nodo.textContent = T(nodo.dataset.t);
    for (const nodo of document.querySelectorAll('[data-t-aria]')) nodo.setAttribute('aria-label', T(nodo.dataset.tAria));
    const otro = e.idioma === 'es' ? 'en' : 'es';
    $('idioma').textContent = otro === 'en' ? 'English' : 'Español';
    $('idioma').lang = otro;
    $('marca').href = e.idioma === 'en' ? '/en/' : '/';
    $('enlace-stock').href = e.idioma === 'en' ? '/en/stock.html' : '/stock.html';
    $('pie-privacidad').href = legal('privacidad');
    $('pie-terminos').href = legal('terminos');
    $('sesion').textContent = e.datos?.email ? T('sesion', {email: e.datos.email}) : '';
    const movil = navigator.userAgentData?.mobile ?? /Mobi/i.test(navigator.userAgent);
    const url = terminosYoutube(movil);
    pintar($('legal-youtube'), ...conNodo('legal-youtube', 'url', enlace(url, url)));
  }

  // ------------------------------------------------------------------------------------------- Paso 1

  let visorDe = null;

  function pintarPaso1() {
    const {datos} = e, p = pieza(), ocupado = siguiendo();
    const lista = $('cliente');
    lista.disabled = !datos?.clientes.length || ocupado;
    lista.replaceChildren(h('option', {value: ''}, T('elige-cliente')), ...(datos?.clientes || []).map(c => h('option', {value: c.id}, c.nombre)));
    lista.value = e.cargando ? e.pedido.cliente : clienteId();
    $('cliente-nota').textContent = ocupado ? T('cliente-bloqueado')
      : datos && !datos.cliente ? T('cliente-nota-elegir')
      : p?.publicable && p.generica ? T('cliente-nota-generica') : '';

    // El vídeo no se vuelve a crear si la pieza es la misma: se cortaría al reproducirlo.
    const firma = `${p?.id || ''}|${e.idioma}|${p?.publicable}|${p?.motivo}|${datos?.piezaError || ''}|${e.cargando && !datos}|${ocupado}`;
    if (firma !== visorDe) {
      visorDe = firma;
      pintar($('pieza'), ...(p ? vistaPieza(p, ocupado) : [
        !datos && e.cargando && h('p', {class: 'cargando'}, T('cargando')),
        datos?.piezaError && h('p', {class: 'nota nota-error'}, E(datos.piezaError)),
      ]));
    }
    $('buscador').hidden = !datos?.clientes.length || Boolean(p && !e.buscando) || ocupado;
    $('buscar').hidden = !clienteId();
    pintarPiezas();
  }

  function vistaPieza(p, ocupado) {
    const url = direccionSegura(p.url, ['stock.admira.store']), poster = imagenSegura(p.poster);
    let visor = null;
    if (url && p.tipo === 'video') {
      visor = h('video', {width: p.ancho, height: p.alto, src: url, poster: poster || undefined, controls: true, playsinline: true, preload: 'metadata', 'aria-label': T('vista-previa', {titulo: p.titulo})});
      visor.addEventListener('loadedmetadata', () => {
        if (pieza()?.id !== p.id) return;
        e.medidas = {duracion: Number.isFinite(visor.duration) ? visor.duration : null, ancho: visor.videoWidth, alto: visor.videoHeight};
        $('pieza-datos').textContent = datosDe(p);
        pintarCuentas();
        pintarOpciones();
      });
    } else if (url && p.tipo === 'imagen') visor = h('img', {src: url, alt: T('vista-previa', {titulo: p.titulo})});

    // «falta-cliente» no es un problema de la pieza: ya lo dice el selector.
    const motivo = !p.publicable && p.motivo && p.motivo !== 'falta-cliente' ? p.motivo : '';
    return [
      visor && h('div', {class: 'visor'}, visor),
      h('h3', {class: 'pieza-titulo'}, p.titulo || p.id),
      h('p', {class: 'pieza-datos', id: 'pieza-datos'}, datosDe(p)),
      motivo && h('p', {class: 'nota nota-error'}, E(motivo)),
      !motivo && h('p', {class: 'nota', id: 'pieza-revisar'}, T('pieza-revisar')),
      h('div', {class: 'botones'},
        h('button', {type: 'button', class: 'boton', id: 'cambiar-pieza', disabled: ocupado, on: {click: () => {
          e.buscando = !e.buscando;
          pintarPaso1();
          if (e.buscando && clienteId()) { if (!e.piezas) buscar(); enfocar('q'); }
        }}}, T('cambiar-pieza')),
        enlace(`${e.idioma === 'en' ? '/en' : ''}/stock.html?highlight=${encodeURIComponent(p.id)}`, T('ver-stock'), {class: 'boton boton-llano'})),
    ];
  }

  function datosDe(p) {
    const ancho = p.ancho || e.medidas?.ancho, alto = p.alto || e.medidas?.alto, s = Math.round(p.duracion || e.medidas?.duracion || 0);
    const reloj = s ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` : '';
    return [T(p.tipo === 'imagen' ? 'imagen' : 'video'), p.num ? `#${p.num}` : '', ancho && alto ? `${ancho}×${alto}` : '', reloj].filter(Boolean).join(' · ');
  }

  let busqueda = 0;
  async function buscar() {
    if (!clienteId()) return;
    const esta = ++busqueda;
    e.piezas = {estado: T('buscando'), lista: []};
    pintarPiezas();
    try {
      const {piezas, hayMas} = await llamar(`piezas?${new URLSearchParams({cliente: clienteId(), q: $('q').value.trim()})}`, {reintentosSesion: 1});
      if (esta !== busqueda) return;
      const n = piezas.length;
      e.piezas = {lista: piezas, estado: hayMas ? T('piezas-mas', {n}) : !n ? T('piezas-ninguna') : n === 1 ? T('piezas-una') : T('piezas-total', {n})};
    } catch (error) {
      if (esta !== busqueda) return;
      e.piezas = {estado: E(error.codigo), lista: []};
    }
    pintarPiezas();
  }

  function pintarPiezas() {
    if ($('buscador').hidden) return;
    $('piezas-estado').textContent = clienteId() ? e.piezas?.estado || '' : T('buscar-elige-cliente');
    pintar($('piezas'), ...(clienteId() ? e.piezas?.lista || [] : []).map(p => {
      const src = imagenSegura(p.poster);
      const imagen = src && h('img', {src, alt: '', loading: 'lazy'});
      const mini = h('span', {class: 'mini'}, imagen || T('sin-imagen'));
      if (imagen) imagen.addEventListener('error', () => mini.replaceChildren(T('sin-imagen')), {once: true});
      return h('li', {}, h('button', {type: 'button', on: {click: () => elegirPieza(p.id)}}, mini,
        h('span', {class: 'mini-titulo'}, p.titulo || p.id),
        h('span', {class: 'mini-dato'}, `${T(p.tipo === 'imagen' ? 'imagen' : 'video')}${p.num ? ` · #${p.num}` : ''}`)));
    }));
  }

  async function elegirPieza(id) {
    e.pedido.pieza = id;
    e.rechazos = {};
    e.intentado = false;
    avisar('');
    if (await cargar()) enfocar('paso-pieza');
  }

  // ------------------------------------------------------------------------------------------- Paso 2

  function pintarCuentas() {
    const {datos} = e;
    pintarOtrasCuentas();
    const solo = (clase, texto) => { pintar($('confirmaciones')); pintar($('cuentas'), texto && h('p', {class: clase}, texto)); };
    if (!datos || !datos.redes) return solo('cargando', e.cargando ? T('cargando') : '');
    if (!clienteId()) return solo('ayuda', datos.clientes.length ? T('cuentas-elige-cliente') : '');

    const pendientesDe = datos.conexiones.filter(c => c.propia).flatMap(conexion => conexion.destinos.filter(d => !d.activo).map(destino => ({conexion, destino})));
    pintar($('confirmaciones'), ...pendientesDe.map(tarjetaConfirmar));

    const todas = cuentas();
    pintar($('cuentas'), ...datos.redes.map(r => {
      if (r.proximamente) {
        return h('div', {class: 'red'}, h('div', {class: 'red-cabeza'}, logo(r.red), h('h3', {}, T('tipo-pagina')), h('span', {class: 'chip'}, T('proximamente'))),
          h('p', {class: 'ayuda'}, T('proximamente-pagina')));
      }
      const deRed = todas.filter(c => c.red === r.red), esperando = pendientesDe.some(c => c.conexion.red === r.red);
      // Una conexión sin cuentas usables ni por confirmar también tiene que poder quitarse.
      const sueltas = datos.conexiones.filter(c => c.red === r.red && !c.destinos.some(d => d.activo || c.propia));
      const abierto = e.panel?.red === r.red;
      const hay = deRed.length > 0 || esperando;
      return h('div', {class: 'red'},
        h('div', {class: 'red-cabeza'}, logo(r.red), h('h3', {}, r.nombre),
          r.disponible && h('button', {type: 'button', class: 'boton', id: `conectar-${r.red}`, 'aria-expanded': String(abierto), on: {click: () => abrirPanel(abierto ? null : {red: r.red, conexion: null})}},
            T(hay ? 'conectar-otra' : 'conectar-red', {red: r.nombre}))),
        !r.disponible && h('p', {class: 'ayuda'}, E(r.motivo)),
        r.disponible && !hay && !abierto && h('p', {class: 'ayuda'}, T('red-vacia', {cliente: clienteNombre(), red: r.nombre})),
        abierto && panelConectar(r),
        (deRed.length > 0 || sueltas.length > 0) && h('ul', {class: 'cuentas'}, deRed.map(filaCuenta), sueltas.map(c => filaSuelta(c))));
    }));
  }

  function filaCuenta({id, red, destino, conexion, caduca, impide}) {
    const marcada = e.marcados.has(id) && !impide;
    const caja = h('input', {type: 'checkbox', id: `cuenta-${id}`, checked: marcada, disabled: Boolean(impide) || e.enviando,
      'aria-describedby': impide ? `cuenta-${id}-nota` : undefined,
      on: {change: ev => {
        if (ev.target.checked) e.marcados.add(id); else e.marcados.delete(id);
        guardar();
        pintarCuentas();
        pintarOpciones();
      }}});
    const caducada = impide === 'conexion-caducada';
    return h('li', {class: `cuenta${marcada ? ' marcada' : ''}`},
      h('label', {class: `cuenta-eleccion${impide ? ' inactiva' : ''}`, for: `cuenta-${id}`}, caja, avatar(destino),
        h('span', {}, h('span', {class: 'cuenta-nombre'}, destino.nombre), h('span', {class: 'cuenta-tipo'}, T(`tipo-${destino.tipo}`)))),
      caducada ? h('span', {class: 'chip chip-error'}, T(caduca === 'caducada' ? 'cuenta-caducada' : 'cuenta-reconectar'))
        : caduca === 'pronto' && h('span', {class: 'chip chip-aviso'}, T('cuenta-caduca', {fecha: fecha(conexion.caduca)})),
      (caducada || caduca === 'pronto') && h('button', {type: 'button', class: 'boton', id: `reconectar-${conexion.id}`, 'aria-label': T('reconectar-cuenta', {cuenta: destino.nombre}),
        on: {click: () => abrirPanel({red, conexion: conexion.id})}}, T('reconectar')),
      botonDesconectar(conexion, destino.nombre),
      impide && !caducada && h('p', {class: 'ayuda', id: `cuenta-${id}-nota`}, E(impide)));
  }

  // Una conexión que aquí solo se puede quitar.
  const filaSuelta = (conexion, detalle = '') => h('li', {class: 'cuenta'},
    h('span', {class: 'cuenta-eleccion inactiva'}, avatar({nombre: conexion.titular}), h('span', {},
      h('span', {class: 'cuenta-nombre'}, conexion.titular), detalle && h('span', {class: 'cuenta-tipo'}, detalle))),
    botonDesconectar(conexion, conexion.titular));

  /* Cuentas que no son del cliente elegido y no sirven para publicar, pero que alguien tiene que poder retirar:
   *   ajenas       las que conectó esta persona en clientes que ya no gestiona, aunque no le quede ninguno;
   *   administrar  solo para superusuarios: las que conectaron otras personas y no se ven en la lista normal. */
  function pintarOtrasCuentas() {
    const {ajenas = [], administrar = [], conexiones = []} = e.datos || {}, red = c => REDES[c.red]?.nombre || c.red;
    $('ajenas').hidden = !ajenas.length;
    pintar($('ajenas-lista'), ...ajenas.map(c => filaSuelta({...c, propia: true}, `${red(c)} · ${c.clienteNombre || c.cliente}`)));
    const vistas = new Set([...ajenas, ...conexiones].map(c => c.id)), otras = administrar.filter(c => !vistas.has(c.id));
    $('administrar').hidden = !otras.length;
    $('administrar-titulo').textContent = T('administrar-titulo', {n: otras.length});
    pintar($('administrar-lista'), ...otras.map(c => filaSuelta({...c, propia: false},
      T('conectada-por', {red: c.cliente ? `${red(c)} · ${c.cliente}` : red(c), persona: c.conectadaPor}))));
  }

  const botonDesconectar = (conexion, nombre) => h('button', {type: 'button', class: 'boton boton-llano', id: `desconectar-${conexion.id}`,
    'aria-label': T('desconectar-cuenta', {cuenta: nombre}), on: {click: () => desconectar(conexion, nombre)}}, T('desconectar'));

  function abrirPanel(panel) {
    if (panel && siguiendo()) { avisar(T('subiendo-ahora'), 'aviso'); return; }
    e.panel = panel && {...panel, error: '', ocupado: false};
    pintarCuentas();
    if (panel) enfocar('conectar-titulo');
  }

  function panelConectar(r) {
    const {sitio} = REDES[r.red], vars = {red: r.nombre, cliente: clienteNombre(), sitio};
    const textos = r.red === 'youtube'
      ? ['conectar-permiso-youtube', 'conectar-quien-youtube', 'conectar-propietario', 'conectar-volver']
      : ['conectar-permiso-linkedin', 'conectar-quien-linkedin', 'conectar-volver'];
    const acepto = h('input', {type: 'checkbox', id: 'acepto', checked: e.panel.acepto, on: {change: ev => { e.panel.acepto = ev.target.checked; }}});
    return h('div', {class: 'conectar'},
      h('h3', {class: 'pieza-titulo', id: 'conectar-titulo', tabindex: '-1'}, T('conectar-titulo', vars)),
      h('ul', {}, textos.map(clave => h('li', {}, T(clave, vars)))),
      h('label', {class: 'casilla', for: 'acepto'}, acepto, h('span', {},
        T('acepto-antes'), ' ', enlace(legal('terminos'), T('acepto-terminos')), ' ', T('acepto-y'), ' ', enlace(legal('privacidad'), T('acepto-privacidad')),
        ...(r.red === 'youtube'
          ? [e.idioma === 'en' ? '' : ' ', T('acepto-youtube'), ' ', enlace('https://www.youtube.com/t/terms', T('terminos-youtube')), '.']
          : [e.idioma === 'en' ? '' : ' ', T('acepto-linkedin')]))),
      e.panel.error && h('p', {class: 'error-campo', role: 'alert'}, e.panel.error),
      h('div', {class: 'botones'},
        h('button', {type: 'button', class: 'boton boton-principal', id: 'continuar-red', disabled: e.panel.ocupado, on: {click: conectar}},
          T(e.panel.ocupado ? 'conectando' : 'continuar-en', vars)),
        h('button', {type: 'button', class: 'boton boton-llano', id: 'cancelar-red', on: {click: () => {
          const {red} = e.panel;
          abrirPanel(null);
          $(`conectar-${red}`)?.focus();
        }}}, T('cancelar'))));
  }

  async function conectar() {
    const {panel} = e;
    if (!panel.acepto) { panel.error = T('falta-aceptar'); pintarCuentas(); $('acepto').focus(); return; }
    panel.error = '';
    panel.ocupado = true;
    pintarCuentas();
    try {
      const {url} = await llamar('conectar', {reintentosSesion: 1, cuerpo: {red: panel.red, cliente: clienteId(), pieza: e.pieza || undefined, conexion: panel.conexion || undefined, acepto: true}});
      // La dirección la da nuestro servidor; aun así, solo se sale hacia el sitio que se ha anunciado.
      const destino = direccionSegura(url, REDES[panel.red].hosts);
      if (!destino) throw new ErrorApi('respuesta-no-valida', 502);
      guardar();
      try { sessionStorage.setItem(CLAVE_IDIOMA, e.idioma); } catch { /* volverá en el idioma del navegador */ }
      location.assign(destino);
    } catch (error) {
      panel.ocupado = false;
      panel.error = E(error.codigo || 'error-interno');
      pintarCuentas();
    }
  }

  function tarjetaConfirmar({conexion, destino}) {
    const vars = {cuenta: destino.nombre, cliente: clienteNombre()}, estado = e.confirmacion[destino.id] || {};
    const persona = destino.tipo === 'persona';
    return h('div', {class: 'confirmar', role: 'group', id: `confirmar-${destino.id}`, tabindex: '-1', 'aria-labelledby': `confirmar-${destino.id}-titulo`},
      h('div', {class: 'confirmar-fila'}, avatar(destino), h('div', {},
        h('h3', {id: `confirmar-${destino.id}-titulo`}, T(persona ? 'confirmar-persona' : 'confirmar-canal', vars)),
        h('p', {class: 'ayuda'}, T(persona ? 'confirmar-persona-detalle' : 'confirmar-canal-detalle', vars)))),
      estado.error && h('p', {class: 'error-campo', role: 'alert'}, E(estado.error)),
      h('div', {class: 'botones'},
        h('button', {type: 'button', class: 'boton boton-principal', id: `si-${destino.id}`, disabled: estado.ocupado, on: {click: () => asociar(destino, false)}}, T('confirmar-si', vars)),
        estado.forzar && h('button', {type: 'button', class: 'boton', id: `forzar-${destino.id}`, disabled: estado.ocupado, on: {click: () => asociar(destino, true)}}, T('confirmar-forzar', vars)),
        h('button', {type: 'button', class: 'boton', id: `no-${destino.id}`, disabled: estado.ocupado, on: {click: () => desconectar(conexion, destino.nombre)}}, T('confirmar-no'))));
  }

  async function asociar(destino, forzar) {
    e.confirmacion[destino.id] = {ocupado: true, forzar};
    pintarCuentas();
    try {
      await llamar('destinos', {reintentosSesion: 1, cuerpo: {destino: destino.id, activo: true, ...(forzar ? {forzar: true} : {})}});
      delete e.confirmacion[destino.id];
      // Acaba de confirmar que es la buena: lo normal es que quiera publicar en ella.
      e.marcados.add(destino.id);
      guardar();
      const texto = T('confirmada', {cuenta: destino.nombre, cliente: clienteNombre()});
      await cargar();
      avisar(texto, 'bien');
      enfocar(`cuenta-${destino.id}`);
    } catch (error) {
      e.confirmacion[destino.id] = {error: error.codigo || 'error-interno'};
      // Solo un superusuario puede tener la misma cuenta en dos clientes. El servidor lo vuelve a comprobar.
      if (error.codigo === 'cuenta-en-otro-cliente') e.confirmacion[destino.id].forzar = await esSuperusuario();
      pintarCuentas();
    }
  }

  async function esSuperusuario() {
    try {
      const r = await ventana.fetch('/auth/session', {credentials: 'same-origin', cache: 'no-store', headers: {Accept: 'application/json'}});
      return r.ok && (await r.json()).superusuario === true;
    } catch { return false; } // sin respuesta no se ofrece la opción
  }

  async function desconectar(conexion, nombre) {
    const red = REDES[conexion.red];
    const texto = [conexion.conectadaPor && T('desconectar-otra', {persona: conexion.conectadaPor}), T('desconectar-texto', {red: red.nombre})].filter(Boolean).join(' ');
    const si = await confirmar({titulo: T('desconectar-titulo', {cuenta: nombre}), texto, si: T('desconectar')});
    if (!si) return;
    try {
      const r = await llamar('desconectar', {reintentosSesion: 1, cuerpo: {conexion: conexion.id}});
      const enlacePermisos = direccionSegura(r.enlace);
      const vars = {cuenta: nombre, cliente: conexion.clienteNombre || clienteNombre(), sitio: red.sitio, enlace: enlacePermisos};
      // Se quita ya de la lista: si la recarga falla (o no le queda ningún cliente), no debe seguir a la vista.
      for (const lista of ['conexiones', 'ajenas', 'administrar']) e.datos[lista] = e.datos[lista].filter(c => c.id !== conexion.id);
      for (const d of conexion.destinos || []) { e.marcados.delete(d.id); delete e.opciones[d.id]; delete e.confirmacion[d.id]; }
      guardar();
      await cargar();
      // Si la red no ha retirado el permiso, siempre se dice cómo hacerlo. Solo puede la persona dueña de la cuenta.
      if (r.revocado) avisar(T('desconectada-revocada', vars), 'bien');
      else if (conexion.propia === false) avisar(T('desconectada-titular', vars), 'bien');
      else avisar(T(r.motivo === 'otras-conexiones' ? 'desconectada-otras' : 'desconectada-manual', vars), 'bien',
        enlacePermisos ? [enlace(enlacePermisos, T('retirar-permiso', vars), {class: 'boton'})] : []);
    } catch (error) { avisar(E(error.codigo || 'error-interno')); }
    enfocar('paso-cuentas');
  }

  // ------------------------------------------------------------------------------------------- Paso 3

  function pintarOpciones() {
    const lista = elegidos();
    $('legal-youtube').hidden = !lista.some(d => d.red === 'youtube');
    pintar($('opciones'), ...(lista.length ? lista.map(tarjetaOpcion) : [h('p', {class: 'nota'}, T('marca-cuenta'))]));
    repasar();
  }

  // Al tocar un campo, lo que dijo el servidor de los datos anteriores ya no vale.
  function cambia(id, cambios, repintar = false) {
    Object.assign(opcion(id), cambios);
    delete e.rechazos[id];
    guardar();
    if (repintar) pintarOpciones(); else repasar();
  }

  function tarjetaOpcion(d) {
    const {id, red, o, version} = d, reglas = REDES[red], clave = campo => `op-${id}-${campo}`;
    const error = campo => h('p', {class: 'error-campo', id: `${clave(campo)}-error`, hidden: true});
    const campo = (nombre, etiqueta, control) => h('div', {class: 'campo'}, h('label', {for: clave(nombre)}, etiqueta), control,
      ['titulo', 'texto'].includes(nombre) && h('p', {class: 'contador', id: `${clave(nombre)}-contador`}), error(nombre));
    const dicho = nombre => ({id: clave(nombre), 'aria-describedby': `${clave(nombre)}-error`});

    const selectorVersion = versiones().length > 1 && campo('version', T('version'),
      h('select', {...dicho('version'), on: {change: ev => cambia(id, {version: ev.target.value, repetir: false}, true)}},
        versiones().map(v => h('option', {value: v.id, disabled: !v.publicable, selected: v.id === version?.id},
          v.publicable ? nombreVersion(v) : T('version-no', {formato: nombreVersion(v)})))));

    const privacidad = campo('privacidad', T('privacidad'),
      h('select', {...dicho('privacidad'), on: {change: ev => cambia(id, {privacidad: ev.target.value})}},
        h('option', {value: ''}, T('elige-privacidad')),
        reglas.privacidad.map(p => h('option', {value: p, selected: p === o.privacidad}, T(`priv-${p}`)))));

    const infantil = reglas.infantil && h('fieldset', {class: 'grupo', 'aria-describedby': `${clave('infantil')}-error`},
      h('legend', {}, T('infantil')),
      h('div', {class: 'radios'}, [[true, 'si'], [false, 'no']].map(([valor, texto], i) => h('label', {},
        h('input', {type: 'radio', name: clave('infantil'), id: i ? `${clave('infantil')}-no` : clave('infantil'), checked: o.infantil === valor, on: {change: () => cambia(id, {infantil: valor})}}), T(texto)))),
      error('infantil'));

    const medidas = version && {...version, ancho: version.ancho || (version.id === e.pieza && e.medidas?.ancho), alto: version.alto || (version.id === e.pieza && e.medidas?.alto)};
    const short = red === 'youtube' && esShort(medidas, piezaMedida()?.duracion);

    return h('div', {class: 'opcion', role: 'group', 'aria-labelledby': clave('nombre')},
      h('h3', {id: clave('nombre')}, logo(red), d.nombre),
      h('div', {class: 'opcion-campos'}, selectorVersion, privacidad, infantil),
      short && h('p', {class: 'nota'}, T('sera-short')),
      red === 'linkedin' && pieza()?.tipo === 'imagen' && h('p', {class: 'ayuda'}, T('titulo-alternativo')),
      red === 'youtube' && h('label', {class: 'casilla', for: clave('sintetico')},
        h('input', {type: 'checkbox', id: clave('sintetico'), checked: o.sintetico, on: {change: ev => cambia(id, {sintetico: ev.target.checked})}}), h('span', {}, T('sintetico'))),
      h('button', {type: 'button', class: 'boton boton-llano', id: clave('propio'), 'aria-expanded': String(o.propio), on: {click: () => {
        // Al abrirlo por primera vez parte del texto común; si ya había uno propio, se recupera.
        const base = !o.titulo && !o.texto ? {titulo: $('titulo').value, texto: $('texto').value} : {};
        cambia(id, o.propio ? {propio: false} : {propio: true, ...base}, true);
      }}}, o.propio ? T('volver-comun') : T('personalizar-para', {red: reglas.nombre})),
      o.propio && h('div', {class: 'propios'},
        h('p', {class: 'ayuda'}, T('personalizar-ayuda')),
        campo('titulo', T('titulo-red', {red: reglas.nombre}), h('input', {...dicho('titulo'), type: 'text', autocomplete: 'off', value: o.titulo, on: {input: ev => cambia(id, {titulo: ev.target.value})}})),
        campo('texto', T('texto-red', {red: reglas.nombre}), h('textarea', {...dicho('texto'), rows: '4', value: o.texto, on: {input: ev => cambia(id, {texto: ev.target.value})}}))),
      d.yaPublicado && h('div', {class: 'nota nota-aviso'},
        h('p', {}, T('ya-publicado', {fecha: fechaHora(d.yaPublicado.creada)}), ' ', enlaceVer(d.yaPublicado)),
        h('label', {class: 'casilla', for: clave('repetir')},
          h('input', {type: 'checkbox', id: clave('repetir'), checked: o.repetir, on: {change: ev => cambia(id, {repetir: ev.target.checked})}}), h('span', {}, T('publicar-otra-vez')))),
      h('p', {class: 'error-campo', id: clave('rechazo'), role: 'alert', hidden: true}));
  }

  const enlaceVer = p => {
    const url = direccionSegura(p.url);
    return url && enlace(url, T('ver-en', {red: REDES[p.red].nombre}));
  };

  function contador(red, {campo, n, max, excede}) {
    const numero = x => new Intl.NumberFormat(e.idioma).format(x);
    const clave = campo === 'titulo' ? 'contador-titulo' : `contador-texto-${red}`;
    return h('span', {class: excede ? 'excede' : ''}, T(clave, {red: REDES[red].nombre, n: numero(n), max: numero(max)}));
  }

  // Todo lo que cambia al escribir, sin volver a crear los campos.
  function repasar() {
    const lista = elegidos();
    const comunes = {titulo: $('titulo').value, texto: $('texto').value};
    // Lo escrito y su borrador son de una pieza: sin ella se perdería al conectar una cuenta o al elegirla.
    for (const campo of ['titulo', 'texto']) {
      $(campo).disabled = !pieza();
      $(campo).placeholder = pieza() ? '' : T('texto-sin-pieza');
    }
    // La descripción solo se ofrece con el texto vacío: nunca pisa lo que la persona ha escrito.
    $('usar-descripcion').hidden = !pieza()?.comentario || Boolean(comunes.texto.trim());
    const conComun = [...new Set(lista.filter(d => !d.o.propio).map(d => d.red))];
    for (const campo of ['titulo', 'texto']) {
      const medidas = conComun.map(red => [red, medir(red, comunes).find(m => m.campo === campo)]);
      pintar($(`cuenta-${campo}`), ...medidas.map(([red, m]) => contador(red, m)));
      const mal = lista.some(d => !d.o.propio && d.errores.some(x => x.campo === campo && (e.intentado || x.error !== 'obligatorio')));
      $(campo).setAttribute('aria-invalid', String(mal));
    }

    for (const d of lista) {
      if (!$(`op-${d.id}-nombre`)) continue; // tarjeta aún sin pintar: pintarOpciones vuelve a pasar por aquí
      const rechazos = e.rechazos[d.id] || [];
      for (const campo of ['version', 'privacidad', 'infantil', 'titulo', 'texto']) {
        const nodo = $(`op-${d.id}-${campo}-error`);
        if (!nodo) continue;
        // Lo que falta solo se señala cuando ya ha intentado subir; lo que sobra, en el momento.
        const fallo = d.errores.find(x => x.campo === campo && (e.intentado || x.error !== 'obligatorio')) || rechazos.find(x => x.campo === campo);
        nodo.hidden = !fallo;
        nodo.textContent = fallo ? mayuscula(mensajeCampo(e.idioma, fallo)) : '';
        $(`op-${d.id}-${campo}`)?.setAttribute('aria-invalid', String(Boolean(fallo)));
      }
      if (d.o.propio) for (const m of medir(d.red, d.campos)) pintar($(`op-${d.id}-${m.campo}-contador`), contador(d.red, m));
      // Lo que el servidor rechaza y no tiene un campo propio a la vista.
      const general = rechazos.filter(x => !$(`op-${d.id}-${x.campo}-error`)).map(x => mayuscula(mensajeCampo(e.idioma, x)));
      const caja = $(`op-${d.id}-rechazo`);
      caja.hidden = !general.length;
      caja.textContent = general.join(' ');
    }

    const faltan = pendientes({cliente: clienteId(), pieza: pieza(), destinos: lista, certifico: $('certifico').checked});
    const boton = $('subir');
    boton.textContent = T(e.enviando ? 'subiendo' : 'subir');
    boton.setAttribute('aria-disabled', String(Boolean(faltan.length) || e.enviando));
    $('faltan').className = `faltan${e.intentado ? ' intentado' : ''}`;
    pintar($('faltan'), ...(faltan.length && e.datos && !e.enviando ? [h('p', {}, T('para-subir-falta')), h('ul', {}, faltan.map(f => h('li', {},
      f.cuenta ? T('falta-campo', {cuenta: f.cuenta, error: mensajeCampo(e.idioma, f)}) : T(f.clave))))] : []));
    $('resumen').textContent = lista.length ? T('resumen', {destinos: lista.map(d => `${d.nombre} (${REDES[d.red].nombre}${d.o.privacidad ? `, ${T(`priv-${d.o.privacidad}`).split(':')[0]}` : ''})`).join(' · ')}) : '';
    pintarPasos(lista, faltan);
    return {lista, faltan};
  }

  const mayuscula = s => s.charAt(0).toUpperCase() + s.slice(1);

  function pintarPasos(lista, faltan) {
    const p = pieza(), n = lista.length;
    const pasos = [
      ['pieza', Boolean(p?.publicable && clienteId()), [clienteId() ? clienteNombre() : T('elige-cliente'), p ? (p.num ? `#${p.num}` : p.titulo) : T('sin-pieza')].join(' · ')],
      ['cuentas', n > 0, n === 0 ? T('cuentas-ninguna') : n === 1 ? T('cuentas-una') : T('cuentas-varias', {n})],
      ['texto', n > 0 && !faltan.length, n > 0 && !faltan.length ? T('todo-listo') : ''],
    ];
    pasos.forEach(([nombre, hecho, dato], i) => {
      const marca = $(`marca-${nombre}`);
      marca.textContent = hecho ? '✓' : String(i + 1);
      marca.closest('li').className = hecho ? 'hecho' : '';
      $(`dato-${nombre}`).textContent = e.datos ? dato : '';
      marca.closest('a').setAttribute('aria-label', T('paso', {n: i + 1, nombre: T(`paso-${nombre}`), dato: hecho ? `${T('hecho')}. ${dato}` : dato}));
    });
  }

  // ------------------------------------------------------------------------------------------- Subir

  async function subir() {
    if (e.enviando) return;
    const {lista, faltan} = repasar();
    if (faltan.length) {
      e.intentado = true;
      repasar();
      enfocar(faltan[0].foco);
      return;
    }
    e.enviando = true;
    avisar('');
    pintarCuentas();
    repasar();
    let aceptadas = 0;
    try {
      for (const d of lista) {
        try {
          const r = await llamar('publicar', {cuerpo: {
            pieza: d.version.id, destino: d.id, titulo: d.campos.titulo, texto: d.campos.texto, privacidad: d.campos.privacidad,
            ...(REDES[d.red].infantil ? {infantil: d.campos.infantil} : {}),
            // Sin marcar no se declara nada en nombre del cliente.
            ...(d.red === 'youtube' && d.o.sintetico ? {sintetico: true} : {}),
            ...(d.yaPublicado ? {repetir: d.yaPublicado.id} : {}),
            certifico: true,
          }});
          aceptadas++;
          anotar(r.publicacion);
          e.locales.set(r.publicacion.id, {existente: r.existente === true && r.publicacion.estado === 'publicado'});
          // Ya está en «Subidas»: se desmarca para que otro clic no la vuelva a pedir.
          e.marcados.delete(d.id);
          d.o.repetir = false;
          seguir(r.publicacion);
        } catch (error) {
          if (!(error instanceof ErrorApi)) throw error;
          e.rechazos[d.id] = error.campos.length ? error.campos : [{campo: 'envio', error: error.codigo}];
        }
      }
    } finally { e.enviando = false; }
    e.intentado = false;
    if (aceptadas === lista.length) $('certifico').checked = false;
    guardar();
    pintarTodo();
    enfocar(aceptadas === lista.length ? 'actividad' : `op-${lista.find(d => e.rechazos[d.id]).id}-privacidad`);
  }

  function anotar(publicacion) {
    const lista = e.datos.publicaciones, i = lista.findIndex(p => p.id === publicacion.id);
    if (i < 0) lista.unshift(publicacion); else lista[i] = publicacion;
  }

  async function seguir(publicacion) {
    if (publicacion.estado !== 'en_curso' || e.locales.get(publicacion.id)?.siguiendo) return;
    const {id} = publicacion;
    e.locales.set(id, {siguiendo: true});
    alternarOcupado();
    let pausa = 'error-interno';
    try {
      const fin = await seguirPublicacion({publicacion, llamar, dormir, alCambiar(p, {hastaMs}) {
        const antes = e.datos.publicaciones.find(x => x.id === id);
        e.locales.set(id, {siguiendo: true, hora: hora(hastaMs)});
        anotar(p);
        pintarActividad();
        if (antes?.fase !== p.fase && p.estado === 'en_curso') anunciarEstado(p);
      }});
      anotar(fin.publicacion);
      pausa = fin.pausa;
    } finally {
      // También si algo falla aquí: no debe quedarse «subiendo» para siempre.
      e.locales.set(id, {siguiendo: false, pausa});
      alternarOcupado();
      anunciarEstado(e.datos.publicaciones.find(p => p.id === id));
    }
    // La cuenta ha dejado de servir: que el paso 2 lo enseñe.
    if (['conexion-caducada', 'permisos-incompletos'].includes(e.datos.publicaciones.find(p => p.id === id)?.error) && !siguiendo()) cargar();
  }

  function alternarOcupado() {
    pintarPaso1();
    pintarActividad();
    repasar();
  }

  const nombreEnvio = p => p.destinoNombre || REDES[p.red]?.nombre || p.red;
  function frase(p) {
    const v = presentar(p, e.locales.get(p.id));
    if (v.error) return E(v.error);
    return T(v.texto, {...v.vars, enviados: tamano(p.enviados, e.idioma), total: tamano(p.total, e.idioma)});
  }
  const anunciarEstado = p => anunciar(T('anuncio', {cuenta: nombreEnvio(p), estado: p.fase === 'subir' && p.estado === 'en_curso' ? T('subiendo') : frase(p)}));

  function pintarActividad() {
    const todas = [...(e.datos?.publicaciones || [])].sort((a, b) => b.creada - a.creada);
    const ids = new Set(versiones().map(v => v.id));
    const propias = todas.filter(p => ids.has(p.pieza) || e.locales.has(p.id)), otras = todas.filter(p => !propias.includes(p));
    $('actividad').hidden = !todas.length;
    $('no-cierres').hidden = !siguiendo();
    pintar($('envios'), ...propias.map(p => tarjetaEnvio(p, true)));
    $('otras').hidden = !otras.length;
    $('otras-titulo').textContent = T('otras-publicaciones', {cliente: clienteNombre(), n: otras.length});
    pintar($('envios-otras'), ...otras.map(p => tarjetaEnvio(p, false)));
  }

  function tarjetaEnvio(p, deEstaPieza) {
    const vista = presentar(p, e.locales.get(p.id)), red = REDES[p.red], url = direccionSegura(p.url);
    const boton = (clave, texto, click, clase = '') => h('button', {type: 'button', class: `boton ${clase}`, id: `${clave}-${p.id}`, on: {click}}, texto);
    const acciones = {
      ver: () => url && enlace(url, T('ver-en', {red: red.nombre}), {class: 'boton'}),
      copiar: () => url && boton('copiar', T('copiar-enlace'), () => copiar(url), 'boton-llano'),
      continuar: () => boton('continuar', T('continuar'), () => seguir(p)),
      entrar: () => enlace('/auth/login?return_to=/publicar/', T('iniciar-sesion'), {class: 'boton'}),
      reintentar: () => deEstaPieza && boton('reintentar', T('volver-a-intentar'), () => preparar(p)),
      'abrir-red': () => enlace(red.cuenta, T('abrir-red', {red: red.nombre}), {class: 'boton boton-llano'}),
      'dudoso-si': () => boton('dudoso-si', T('dudoso-si'), () => resolver(p, 'publicado')),
      'dudoso-no': () => boton('dudoso-no', T('dudoso-no'), () => resolver(p, 'descartar')),
    };
    const version = versiones().find(v => v.id === p.pieza);
    return h('li', {class: `envio envio-${vista.tono}`},
      h('div', {class: 'envio-cabeza'}, logo(p.red), h('strong', {}, nombreEnvio(p)),
        deEstaPieza && versiones().length > 1 && version && h('span', {class: 'chip'}, version.formato || (version.num ? `#${version.num}` : version.id)),
        h('time', {datetime: new Date(p.creada).toISOString()}, fechaHora(p.creada))),
      h('p', {class: 'envio-estado'}, frase(p)),
      vista.barra !== null && h('progress', {max: '100', value: vista.barra === 'indefinida' ? undefined : vista.barra, 'aria-label': nombreEnvio(p)}),
      h('div', {class: 'botones'}, vista.acciones.map(a => acciones[a]()),
        !deEstaPieza && h('a', {class: 'boton boton-llano', href: `${location.pathname}?${new URLSearchParams({pieza: p.pieza, cliente: clienteId(), lang: e.idioma})}`}, T('abrir-pieza'))));
  }

  // Deja el formulario listo para volver a subir: quien decide es la persona, al pulsar «Subir».
  function preparar(p) {
    const cuenta = cuentas().find(c => c.id === p.destino);
    if (!cuenta || cuenta.impide) { avisar(E(cuenta?.impide || 'conexion-caducada')); enfocar('paso-cuentas'); return; }
    e.marcados.add(p.destino);
    cambia(p.destino, {version: p.pieza}, true);
    pintarCuentas();
    avisar(T('intentar-ayuda'), 'bien');
    enfocar('paso-texto');
  }

  async function resolver(p, accion) {
    try {
      const r = await llamar('resolver', {reintentosSesion: 1, cuerpo: {publicacion: p.id, accion}});
      anotar(r.publicacion);
      pintarActividad();
      pintarOpciones();
      anunciarEstado(r.publicacion);
      enfocar('actividad');
    } catch (error) { avisar(E(error.codigo || 'error-interno')); }
  }

  async function copiar(url) {
    try { await navigator.clipboard.writeText(url); anunciar(T('copiado')); avisar(T('copiado'), 'bien'); } catch { avisar(T('no-copiado', {url}), 'aviso'); }
  }

  // ------------------------------------------------------------------------------------------- Arranque

  function pintarTodo() {
    pintarFijos();
    pintarPaso1();
    pintarCuentas();
    pintarOpciones();
    pintarActividad();
  }

  $('cliente').addEventListener('change', ev => {
    e.pedido.cliente = ev.target.value;
    e.panel = null;
    e.piezas = null;
    e.rechazos = {};
    $('certifico').checked = false;
    avisar('');
    // Las cuentas del cliente anterior desaparecen ya: no se puede publicar en ellas mientras llega el nuevo.
    const {pieza: p} = e.datos, ajena = p?.motivo === 'pieza-de-otro-cliente';
    Object.assign(e.datos, {cliente: ev.target.value, conexiones: [], administrar: [], publicaciones: [], redes: ev.target.value ? null : e.datos.redes,
      pieza: p && {...p, publicable: false, motivo: ajena || p.publicable ? 'falta-cliente' : p.motivo}});
    ponerDireccion();
    pintarTodo();
    // Volver a «Elige un cliente» no se pregunta al servidor: él volvería a deducirlo.
    if (ev.target.value) cargar();
  });
  $('buscar').addEventListener('submit', ev => { ev.preventDefault(); buscar(); });
  for (const campo of ['titulo', 'texto']) $(campo).addEventListener('input', () => { e.rechazos = {}; guardar(); repasar(); });
  $('usar-descripcion').addEventListener('click', () => {
    $('texto').value = pieza().comentario;
    e.rechazos = {};
    guardar();
    repasar();
    $('texto').focus();
  });
  $('certifico').addEventListener('change', repasar);
  $('subir').addEventListener('click', subir);
  $('idioma').addEventListener('click', () => {
    e.idioma = e.idioma === 'es' ? 'en' : 'es';
    try { sessionStorage.setItem(CLAVE_IDIOMA, e.idioma); } catch { /* se puede volver a elegir */ }
    ponerDireccion();
    avisar('');
    visorDe = null;
    if (e.piezas) buscar();
    pintarTodo();
  });
  ventana.addEventListener('beforeunload', ev => { if (siguiendo() || e.enviando) ev.preventDefault(); });

  async function empezar() {
    pintarTodo();
    if (!await cargar()) return;
    const {conectado, error} = e.vuelta;
    if (error) avisar(E(error));
    if (conectado) {
      const tarjeta = document.querySelector('.confirmar');
      if (tarjeta) enfocar(tarjeta.id);
      else if (Object.hasOwn(REDES, conectado)) { avisar(T('reconectada', {red: REDES[conectado].nombre}), 'bien'); enfocar('paso-cuentas'); }
    }
  }
  return empezar();
}

if (typeof document !== 'undefined' && document.getElementById('publicar')) arrancar(window);
