(function initAdmiraImporter(global) {
  'use strict';

  const translateImport = (text, vars) => global.AdmiraI18n?.t?.(text, vars)
    ?? text.replace(/\{(\w+)\}/g, (match, key) => vars?.[key] ?? match);

  const YOUTUBE_HOSTS = new Set([
    'youtube.com',
    'www.youtube.com',
    'm.youtube.com',
    'music.youtube.com',
    'youtu.be',
  ]);

  function videoId(rawUrl) {
    try {
      const url = new URL(String(rawUrl || ''));
      if (!YOUTUBE_HOSTS.has(url.hostname.toLowerCase())) return '';
      let id = '';
      if (url.hostname.toLowerCase() === 'youtu.be') id = url.pathname.split('/').filter(Boolean)[0] || '';
      else if (url.pathname === '/watch') id = url.searchParams.get('v') || '';
      else {
        const match = url.pathname.match(/^\/(?:shorts|embed|live)\/([A-Za-z0-9_-]{11})(?:\/|$)/);
        id = match ? match[1] : '';
      }
      return /^[A-Za-z0-9_-]{11}$/.test(id) ? id : '';
    } catch {
      return '';
    }
  }

  function canonicalUrl(rawUrl) {
    const id = videoId(rawUrl);
    return id ? `https://www.youtube.com/watch?v=${id}` : '';
  }

  function thumbnailUrl(rawUrl) {
    const id = videoId(rawUrl);
    return id ? `https://i.ytimg.com/vi/${id}/hqdefault.jpg` : '';
  }

  const fold = value => String(value || '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
  const topicKey = value => String(value || '').normalize('NFC').toLowerCase().split('ñ').map(fold).join('ñ').replace(/['’]/g, '').replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-+|-+$/g, '');
  // Suggestions are never destinations or commands. Manual tags keep their own rules below.
  const functional = /^(?:admira.*|ventilador\w*|proyecto|cliente|centro|pantalla\w*|playlist|adaptar|adaptacion|formato|winamp|capsula|subtitul\w*|subtitles?|sin-subtitulos|translate|traduce|priority|prioridad|horizontal|vertical|landscape|portrait|orientacion|duracion|content-language|cuadrado|publicar|enviar|iot)(?:-|$)/;
  const noise = /^(?:shorts?|ytshorts|youtubeshorts|youtube(?:-shorts?)?|video(?:s)?(?:-oficial)?|music-video|official(?:-video)?|viral(?:es)?|trending|fyp|parati|para-ti|reels?|explore|tiktok|instagram|facebook|hd|4k|channel|canal|share|like|suscribete|subscribe|free|gratis|live|directo|none|null|tags?|etiquetas?|unknown|desconocido|upload|compartir|camera-phone|video-phone|free-upload|social-media|telefono-con-camara|telefono-con-video|gratuito|subir|subida|video-gratis|mi-canal|my-channel|youtube-video|videos-cortos|cc|short-video|full-hd)$/;
  const fluff = /\b(?:suscrib\w*|subscribe|giveaway|comenta|link|enlace|descuento|compra-ya|sígueme|sigueme|clic-aqui|follow-me|dale-like|whatsapp|www|http\w*|gmail)\b/;
  function cleanTopic(value, channel = '') {
    if (typeof value !== 'string' || /[<>{}@/\\:=_]|https?|www\.|\d{6}/i.test(value)) return '';
    const key = topicKey(value);
    const publisher = topicKey(String(channel).replace(/\s*-\s*Topic$/i, '')).replace(/-/g,'');
    if (!key || key.length > 48 || key.split('-').length > 5 || noise.test(key) ||
        functional.test(key) || fluff.test(key) || key.replace(/-/g,'') === publisher ||
        (/^\d+$/.test(key) && !/^(?:19|20)\d{2}$/.test(key)) ||
        (key.length < 3 && !/^(ia|ai|tv|ar|vr|3d|2d|f1|xr)$/.test(key))) return '';
    return key;
  }

  function suggestTags(context) {
    if (!videoId(context?.url)) return [];
    const title = String(context.title || '').slice(0,200).replace(/^\(\d+\)\s*/, '');
    const description = String(context.description || '').slice(0,1500);
    const captions = String(context.captions || '').slice(0,1000);
    const keywords = String(context.keywords || '').slice(0,1000).split(/[,;|]/);
    const text = fold([title,description,captions].join(' ')).replace(/https?:\/\/\S+/g, ' ');
    const ranked = new Map();
    function add(label, score) {
      const tag = cleanTopic(label, String(context.channel || ''));
      if (tag) ranked.set(tag,Math.max(score,ranked.get(tag) || 0));
    }
    for (const tag of context.visualTags || []) add(tag,12);
    for (const keyword of keywords) {
      const phrase = fold(keyword).trim();
      const supported = phrase.split(/\s+/).some(word => word.length >= 4 && text.includes(word));
      add(keyword, supported ? 9 : 6);
    }
    for (const match of [title,description].join(' ').matchAll(/(?:^|\s)#([\p{L}\p{N}-]+)/gu)) add(match[1],7);
    // Keep named works, artists and release dates. Avoid turning a sentence into a slug.
    const name = title.replace(/#\S+/g,'').replace(/\s*(?:\[[^\]]+\]|\((?:video|audio|oficial|official|live|tve|hd|4k|remaster)[^)]*\))\s*$/gi,'').trim();
    const parts = name.match(/^(.+?)\s+["“]([^"”]+)["”]$/)?.slice(1) || name.split(/\s+[-–—·]\s+/);
    const mix = name.match(/\b(radio (?:edit|mix)|extended (?:mix|version)|album version)\b/i)?.[1];
    if (parts.length >= 2) {
      for (const part of parts.slice(0,2)) add(part.replace(mix || '', '').replace(/\s+(?:HQ|HD|4K)\s*$/i,''),8);
      if (mix) add(mix,7);
    }
    for (const year of new Set(text.match(/\b(?:19|20)\d{2}\b/g) || [])) add(year,6);
    const decade = text.match(/\b(?:anos|los|decada (?:de )?(?:los )?)\s*([2-9]0)\b|\b(?:19)?([2-9]0)'?s\b/);
    if (decade) add('años '+(decade[1] || decade[2]),9);
    if (/\b(?:musica|music|cancion|videoclip|album|vevo)\b|℗/.test(text) || mix) add('musica',6);
    if (/\b(?:en|idioma) (?:castellano|espanol)\b/.test(text)) add('castellano',5);
    // For sparse pages, promote recurring words and proper names, not generic title fragments.
    for (const match of captions.matchAll(/\b[A-ZÁÉÍÓÚÑ][\p{L}\d]+(?:\s+(?:[A-ZÁÉÍÓÚÑ][\p{L}\d]+|\d{1,4})){1,2}\b/gu)) add(match[0],8);
    const words = fold([name.replace(/#\S+/g,''),captions].join(' ')).replace(/https?:\/\/\S+/g,' ').match(/[\p{L}]{4,}/gu) || [];
    const stop = /^(fuimos|hemos|esos|dicho|tenemos|tener|should|hasta|este|esta|estas|estos|esto|todo|todos|para|porque|desde|como|pero|sobre|cuando|donde|tiene|entre|that|with|this|from|what|your|more|have|were|ellos|antes|ahora|algo|cada|nunca|siempre|parte|aqui|mundo|mejor|mejores|otro|otra|puedes|hacer|tienes|nuestro|muy|solo|mira|sabes|nuevo|nueva|primer|primera|puede|quieres|todas|tambien|unos|unas|mas|hace|dice|real|gran|oficial|official|today|will|about|their|they|most|there|then|original|otros|podcast)$/;
    const counts = new Map();
    for (const word of words) if (!stop.test(word)) counts.set(word,(counts.get(word) || 0)+1);
    for (const [word,count] of counts) if (count > 1 || fold(description).includes(word)) add(word,4);
    if (ranked.size < 3 && !functional.test(topicKey(name))) {
      for (const match of name.matchAll(/\b[A-ZÁÉÍÓÚÑ][\p{L}\d]+(?:\s+[A-ZÁÉÍÓÚÑ][\p{L}\d]+){1,2}\b/gu)) add(match[0],5);
      // Do not split publisher names or routing instructions into stray suggestions.
      if (counts.size <= 5 && cleanTopic(name, context.channel) && !/[?!…]|\.{2,}/.test(name)) {
        for (const word of counts.keys()) add(word,2);
      }
    }
    const result = [];
    for (const [tag] of [...ranked].sort((a,b)=>b[1]-a[1])) {
      if (!tag.includes('-') && result.some(t=>t.split('-').includes(tag))) continue;
      result.push(tag);
      if (result.length === 12) break;
    }
    return result;
  }

  // Adaptación básica (Carlos, 11-dic-2026): siempre las dos versiones, horizontal y vertical, para players
  // landscape y portrait. «both» solo genera la orientación que falta (fondo difuminado), así que vale
  // aunque aún no se conozcan las medidas del original.
  function suggestedFormat(context) {
    return context?.url ? 'both' : 'original';
  }

  function projectTag(id, name) {
    if (!id) return '';
    return String(name || id).normalize('NFD').replace(/\p{M}/gu, '')
      .toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '').slice(0, 80).replace(/-$/, '') || id;
  }

  // Stock accepts 22 tags. Keep the requested action ahead of optional labels,
  // and reject overflow rather than silently losing a client or the subtitle request.
  // Ventiladores de AdmiraNeXT05 (Carlos, 1-dic-2026): «#ventilador 3», «ventilador-3» o «#ventilador #3» es UNA
  // etiqueta, ventilador3. Antes el espacio la partía en «ventilador» y «3» y el número se perdía al enrutar.
  function joinFanTags(text) {
    return String(text || '').replace(/(#?)ventilador\s*[-_]?\s*#?(\d{1,2})(?!\d)/gi, (_, h, n) => `${h}ventilador${n}`);
  }
  const FAN_TAG = /(?:^|[\s,#])(?:admiramediaplayer|ventilador\d{1,2})(?=$|[\s,])/i;
  const wantsFans = text => FAN_TAG.test(joinFanTags(text));

  function tagsForImport(data) {
    const raw = joinFanTags(String((data && data.tags) || '').trim()).slice(0, 900);
    if (!data) return raw;
    const scoped = data.projectId !== undefined;
    const projectId = data.projectId || '';
    if (projectId && !/^[a-z0-9][a-z0-9-]{0,70}$/.test(projectId)) throw new Error(translateImport('Proyecto no válido.'));
    const language = data.format === 'audio' ? '' : data.subtitleLanguage;
    const customFormat = data.targetFormat === 'all' && !!data.projectId || /^(project|layout):[a-z0-9][a-z0-9:-]{0,79}$/.test(data.targetFormat || '');
    const targetFormat = data.format === 'audio' ? '' : customFormat ? 'original' : data.targetFormat === 'all' ? 'both' : data.targetFormat;
    if (language && !['none', 'es', 'en'].includes(language)) throw new Error(translateImport('Selecciona un idioma de subtítulos válido.'));
    if (targetFormat && !['original', 'vertical', 'horizontal', 'both'].includes(targetFormat)) throw new Error(translateImport('Selecciona un formato válido.'));
    if (data.format !== 'audio' && !language && !targetFormat && !scoped && !/sin-subt[ií]tulos/i.test(raw)) return raw;
    const text = raw.replace(/[\n;]+/g, ',');
    const parts = (text.includes(',') ? text.split(',') : text.split(/\s+/)).flatMap(p => p.split('#'));
    const formatTags = {original: 'formato-original', vertical: 'adaptar-vertical', horizontal: 'adaptar-horizontal', both: 'adaptar-ambos'};
    const tags = [projectTag(projectId, data.projectName), data.format === 'audio' ? 'winamp' : null, projectId ? `proyecto-${projectId}` : null,
      language === 'es' || language === 'en' || ['vertical', 'horizontal', 'both'].includes(targetFormat) ? 'capsula' : null,
      language === 'es' ? 'subtitulos-es' : language === 'en' ? 'subtitles-en' : null,
      formatTags[targetFormat]].filter(Boolean);
    const key = t => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    const superseded = ['sin-subtitulos', ...(language ? ['subtitulos-es', 'subtitular-es', 'subtitles-en', 'subtitle-en'] : []),
      ...(targetFormat ? Object.values(formatTags) : [])];
    for (const part of parts) {
      const tag = part.trim().replace(/^[#·.\s]+|[#·.\s]+$/g, '').slice(0, 80);
      if (tag && !(scoped && /^proyecto-[a-z0-9][a-z0-9-]*$/.test(key(tag))) && !superseded.includes(key(tag)) && !tags.some(t => key(t) === key(tag))) tags.push(tag);
    }
    const result = tags.join(', ');
    if (tags.length > 22 || result.length > 900) {
      throw new Error(translateImport('Reduce las etiquetas para incluir el proyecto, los subtítulos y el formato elegidos. El máximo es 22 etiquetas y 900 caracteres.'));
    }
    return result;
  }

  function handoffUrl(data) {
    const youtube = canonicalUrl(data?.url);
    const sourceUrl = youtube || global.AdmiraMediaLink?.publicURL(data?.url);
    if (!sourceUrl) return '';
    const target = new URL('https://www.admira.studio/stock.html');
    target.searchParams.set('importSource', 'chrome');
    target.searchParams.set('importUrl', sourceUrl);
    target.searchParams.set('importFormat', !youtube ? 'auto' : ['audio', 'both'].includes(data?.format) ? data.format : 'video');
    target.searchParams.set('importAutostart', data && data.autostart === false ? '0' : '1');
    if(youtube && data?.trim===true){
      target.searchParams.set('importTrim','1');
      target.searchParams.set('importAutostart','0');
    }
    const priority=data?.priority===undefined ? 2 : data.priority;
    if(![0,1,2].includes(priority))throw new Error(translateImport('Prioridad no válida.'));
    if(priority!==2 || data.queue===true){
      target.searchParams.set('importDelivery','1');
      target.searchParams.set('importPriority',String(priority));
      if(data.projectId)target.searchParams.set('deliveryProject',data.projectId);
    }
    const title = String((data && data.title) || '').trim().slice(0, 180);
    const comment = String((data && data.comment) || '').trim().slice(0, 500);
    // Los enlaces (LinkedIn y otras webs) no llevan subtítulos, pero sí la adaptación de formato.
    const tags = tagsForImport(youtube ? data : {...data, format:'auto', subtitleLanguage:''});
    if((!youtube || data.format !== 'audio') && (data.targetFormat === 'all' && !!data.projectId || /^(project|layout):[a-z0-9][a-z0-9:-]{0,79}$/.test(data.targetFormat || ''))) {
      if(!/^[a-z0-9][a-z0-9-]{0,79}$/.test(data.formatProject || data.projectId || ''))throw new Error(translateImport('El formato necesita un proyecto.'));
      target.searchParams.set('importProject',data.formatProject || data.projectId);
      target.searchParams.set('importCustomFormat',data.targetFormat);
    }
    if (title) target.searchParams.set('importTitle', title);
    if (comment) target.searchParams.set('importComment', comment);
    if (tags) target.searchParams.set('importTags', tags);
    return target.toString();
  }

  global.AdmiraImporter = Object.freeze({ videoId, canonicalUrl, thumbnailUrl, topicKey, cleanTopic, suggestTags, suggestedFormat, projectTag, tagsForImport, handoffUrl, joinFanTags, wantsFans });
})(globalThis);
