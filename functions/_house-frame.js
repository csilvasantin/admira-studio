/** Dominios nuestros que pueden incrustar admira.studio (CSP frame-ancestors). */
export const HOUSE_FRAME_ORIGINS = Object.freeze([
  'https://admira.live',
  'https://www.admira.live',
  'https://admiranext.com',
  'https://www.admiranext.com',
  'https://admira.store',
  'https://www.admira.store',
  'https://admira.tv',
  'https://www.admira.tv',
  'https://admira.app',
  'https://www.admira.app',
  'https://admira.biz',
  'https://www.admira.biz',
  'https://admira.studio',
  'https://www.admira.studio',
  'https://pixeria.com',
  'https://www.pixeria.com',
  'https://ainimation.studio',
  'https://www.ainimation.studio',
  'https://portaventuranext.com',
  'https://www.portaventuranext.com',
  'https://yokup.com',
  'https://www.yokup.com',
]);

export function houseFrameAncestors() {
  return "'self' " + HOUSE_FRAME_ORIGINS.join(' ');
}

export function houseFrameAncestorsDirective() {
  return 'frame-ancestors ' + houseFrameAncestors();
}

export function loginContentSecurityPolicy(nonce = '') {
  const nonceSrc = nonce ? `'nonce-${nonce}' ` : '';
  return [
    "default-src 'none'",
    `script-src ${nonceSrc}https://accounts.google.com/gsi/client`,
    'frame-src https://accounts.google.com/gsi/',
    "style-src 'unsafe-inline' https://accounts.google.com/gsi/style",
    'img-src data: https://*.googleusercontent.com',
    'connect-src https://accounts.google.com/gsi/',
    "form-action 'self' https://accounts.google.com",
    houseFrameAncestorsDirective(),
    "base-uri 'none'",
  ].join('; ');
}

export function continuationContentSecurityPolicy() {
  return `default-src 'none'; style-src 'unsafe-inline'; ${houseFrameAncestorsDirective()}; base-uri 'none'`;
}

export function agentContentSecurityPolicy() {
  return `default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; ${houseFrameAncestorsDirective()}; base-uri 'none'`;
}

/** Aviso al Netscape: esta página de acceso está dentro de un iframe. */
export const FRAMED_LOGIN_SCRIPT = '(function(){try{if(window.top===window)return;}catch(e){}try{window.parent.postMessage({source:\'admira-house\',type:\'framed-login\',url:location.href},\'*\');}catch(e){}})();';

/** En la portada, si estamos en un iframe, avisamos y el clic de Iniciar sesión pide pestaña real. */
export const GUEST_HOME_FRAME_SCRIPT = '(function(){function framed(){try{return window.top!==window;}catch(e){return true;}}function ping(type,url){try{window.parent.postMessage({source:\'admira-house\',type:type,url:url||location.href},\'*\');}catch(e){}}if(!framed())return;ping(\'ready\',location.href);document.addEventListener(\'click\',function(ev){var a=ev.target&&ev.target.closest&&ev.target.closest(\'a\');if(!a)return;var href=a.getAttribute(\'href\')||\'\';var abs;try{abs=new URL(href,location.href).href;}catch(e){return;}if(/\\/auth\\/login(?:[?#]|$)/.test(abs)){ev.preventDefault();ev.stopPropagation();ping(\'open-external\',abs);}},true);})();';
