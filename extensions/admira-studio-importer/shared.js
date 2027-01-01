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

  // Match a topic only when its vocabulary is present. No n-grams from prose or
  // fallback made of title words. Explicit names, works and hashtags stay intact.
  const concepts = [
    ['programacion', /\b(?:programmers?|programming|coding|write code|programacion|programador(?:a|es|as)?|escribir codigo)\b/],
    ['inteligencia-artificial', /\b(?:ai|ia|artificial intelligence|inteligencia artificial|generative ai|genai)\b/],
    ['ciberseguridad', /\b(?:cyber ?security|ciberseguridad|seguridad informatica)\b/],
    ['aprendizaje-automatico', /\b(?:machine learning|aprendizaje automatico)\b/],
    ['robotica', /\b(?:robotics|robotica|humanoid robots?|robots? humanoides?)\b/],
    ['robot-electrico', /\b(?:electric (?:\w+ ){0,2}robots?|robot(?:s)? electricos?)\b/],
    ['realidad-aumentada', /\b(?:augmented reality|realidad aumentada)\b/],
    ['realidad-virtual', /\b(?:virtual reality|realidad virtual)\b/],
    ['carteleria-digital', /\b(?:digital signage|carteleria digital)\b/],
    ['videojuegos', /\b(?:video ?games?|videojuegos?|retro ?gaming)\b/],
    ['fotografia', /\b(?:photography|fotografia)\b/],
    ['arquitectura', /\b(?:architecture|arquitectura)\b/],
    ['animacion', /\b(?:animated films?|animation|animacion)\b/],
    ['cine', /\b(?:film making|filmmaking|cinema|cine|peliculas?)\b/],
    ['musica', /\b(?:musica|music|cancion|videoclip|album|vevo)\b|℗/],
    ['baloncesto', /\b(?:basketball|baloncesto)\b/],
    ['futbol', /\b(?:soccer|futbol)\b/],
    ['gastronomia', /\b(?:gastronomia|cooking|recetas?|recipes?)\b/],
    ['energia-solar', /\b(?:solar (?:power|energy|panels?)|energia solar|paneles solares)\b/]
  ];
  const aliases = new Map([
    ['ai','inteligencia-artificial'],['ia','inteligencia-artificial'],['artificial-intelligence','inteligencia-artificial'],
    ['programming','programacion'],['coding','programacion'],['programmer','programacion'],['programmers','programacion'],
    ['cyber-security','ciberseguridad'],['cybersecurity','ciberseguridad'],['future-of-technology','futuro-de-la-tecnologia'],
    ['application','app'],['aplicacion','app'],['apps','app'],['machine-learning','aprendizaje-automatico'],['digital-signage','carteleria-digital'],['music','musica']
  ]);
  const expandWords = value => String(value).replace(/([a-záéíóúñ0-9])([A-ZÁÉÍÓÚÑ])/g,'$1 $2').replace(/([A-Z])([A-Z][a-z])/g,'$1 $2');
  const filler = /^(?:and|the|this|that|your|you|are|has|was|were|have|had|can|will|been|born|last|already|just|how|what|when|who|why|our|here|more|here-is|watch|for-you|must-watch|follow|comparte|shorts-feed|sigueme|trending-shorts|shorts-viral|videos-virales|para|con|del|las|los|que|como|una|por|esto|este|todos|solo|mas|nuevo|shorts-video|sin-titulo)$/;
  function topicIdeas(context) {
    if (!videoId(context?.url)) return [];
    const title = String(context.title || '').slice(0,200).replace(/^\(\d+\)\s*/, '');
    const description = String(context.description || '').slice(0,5000);
    const captions = String(context.captions || '').slice(0,1000);
    const keywords = String(context.keywords || '').slice(0,2400).split(/[,;|]/);
    const withoutLinks = value => value.replace(/https?:\/\/\S+|@[\w.-]+/gi,' ');
    const sources = [['Título',title,14],['Subtítulos',captions,13],['Descripción',description,11]];
    const text = fold(withoutLinks([title,description,captions].join(' ')));
    const ranked = new Map();
    const compact = value => fold(value).replace(/[^a-z0-9]/g,'');
    const heading = compact(withoutLinks(title).replace(/#\S+/g,''));
    const body = compact(withoutLinks([description,captions].join(' ')).replace(/#\S+/g,''));
    const publisher = compact(context.channel || '');
    function add(label,score,source,detail=label) {
      const key = cleanTopic(label, String(context.channel || ''));
      const tag = aliases.get(key) || key;
      if (!tag || filler.test(tag) || /\b(?:has-been|have-been|already-been|this-is|how-to|you-wont|no-te-pierdas|como-hacer|dale-like)\b/.test(tag)) return;
      if (!ranked.has(tag) || score > ranked.get(tag).score) ranked.set(tag,{tag,score,source,detail:String(detail).trim().slice(0,65)});
    }
    for (const tag of context.visualTags || []) add(tag,16,'Fotogramas');
    for (const [source,raw,score] of sources) {
      const words = fold(withoutLinks(raw).replace(/#\S+/g,' '));
      for (const [tag,pattern] of concepts) {
        const match = words.match(pattern);
        if (match) add(tag,score,source,match[0]);
      }
    }
    // Attribution is valuable only with an explicit label. Ignore generic prompts and links.
    for (const m of description.matchAll(/^(?:[^\p{L}\d\n]*)(speaker|ponente|orador|invitad[oa]|guest|presenter|artista|artist|director|source|fuente)\s*[:：]\s*([^\n|#]{2,64})$/gimu)) {
      const isSource=/^(source|fuente)$/i.test(m[1]);
      const name=m[2].trim();
      if (/^[\p{L}\d][\p{L}\d.’' &-]*$/u.test(name) && name.split(/\s+/).length<=4) add(name,isSource?10:12,isSource?'Fuente':'Créditos');
    }
    for (const keyword of keywords) {
      const phrase = fold(keyword).trim();
      const key = compact(phrase);
      if (!key || (publisher.length>=5 && key.includes(publisher)) || /^(meet |watch |all new |facil y rapido$)/.test(phrase)) continue;
      const supported = phrase.split(/\s+/).some(word => word.length >= 4 && text.includes(word));
      if (!body.includes(key) && !heading.includes(key) &&
          (/\b(?:whats new|gets? a|picks? |do you|are you|all new)\b/.test(phrase) || (!supported && phrase.split(/\s+/).length>2))) continue;
      const score = heading.includes(key) ? 12 : body.includes(key) ? 10 : supported ? 7 : 5;
      add(keyword, score,'Palabras clave');
    }
    for (const m of withoutLinks([title,description].join(' ')).matchAll(/(?:^|[\s.,!?])#([\p{L}\p{N}-]+)/gu)) {
      const key=compact(m[1]);
      // A compound hashtag present in the title is particularly useful for search.
      const extended=expandWords(m[1]);
      // Avoid multiple descriptions of the same dish, product or subject in the preview.
      const linked=/^[a-záéíóúñ]{4,}(?:con|para|de)[a-záéíóúñ]{4,}$/i.test(m[1]);
      const score=heading.includes(key) ? (key.length>=9 ? 13 : 10) : key.length>=9 && !linked ? 10 : 7;
      add(extended,score,'Etiqueta original','#'+m[1]);
    }
    const name = title.replace(/#\S+/g,'').replace(/\s*(?:\[[^\]]+\]|\((?:video|audio|oficial|official|live|tve|hd|4k|remaster)[^)]*\))\s*$/gi,'').trim();
    const parts = name.match(/^(.+?)\s+["“]([^"”]+)["”]$/)?.slice(1) || name.split(/\s+[-–—·]\s+/);
    const mix = name.match(/\b(radio (?:edit|mix)|extended (?:mix|version)|album version)\b/i)?.[1];
    if (parts.length >= 2 && !functional.test(topicKey(name))) {
      for (const part of parts.slice(0,2)) add(part.replace(mix || '', '').replace(/\s+(?:HQ|HD|4K)\s*$/i,''),8,'Título');
      if (mix) { add(mix,7,'Título'); add('musica',6,'Título',mix); }
    }
    const decade = text.match(/\b(?:anos|los|decada (?:de )?(?:los )?)\s*([2-9]0)\b|\b(?:19)?([2-9]0)'?s\b/);
    if (decade) add('años '+(decade[1] || decade[2]),9,'Época',decade[0]);
    for (const year of new Set(withoutLinks(title).match(/\b(?:19|20)\d{2}\b/g) || [])) add(year,6,'Título');
    // Keep multiword names like "Teatro Real", without treating an all-caps sentence as a name.
    for (const [source,raw] of sources.slice(0,2)) {
      if (raw===raw.toUpperCase() || functional.test(topicKey(raw))) continue;
      for (const m of withoutLinks(raw).matchAll(/\b[A-ZÁÉÍÓÚÑ][\p{L}\d]+(?:\s+(?:[A-ZÁÉÍÓÚÑ][\p{L}\d]+|\d{1,4})){1,2}\b/gu)) {
        const first=topicKey(m[0].split(/\s+/)[0]);
        if (!filler.test(first) && !/^(?:el|la|un|una|en|de|es|este|esta|new|from|with|not|artificial)$/.test(first)) add(m[0],8,source);
      }
    }
    // Rank independent evidence first. Keep related terms available below the fold.
    const pool = [...ranked.values()].sort((a,b)=>b.score-a.score);
    const result = [], seen = new Set(), used = new Set();
    function forms(tag) {
      return tag.split('-').map(t=>t.length>=5 ? t.replace(/s$/,'') : t);
    }
    function weight(idea) {
      const key=compact(idea.tag);
      const overlaps=result.some(t=>key.length>=4 && compact(t.tag).includes(key));
      return idea.score - (overlaps?5:0) - 2*forms(idea.tag).filter(t=>used.has(t)).length;
    }
    while (pool.length && result.length<32) {
      const idea = result.length<4 ? pool.reduce((a,b)=>weight(b)>weight(a)?b:a) : pool[0];
      pool.splice(pool.indexOf(idea),1);
      const terms=forms(idea.tag);
      const id=terms.join('');
      if (seen.has(id)) continue;
      seen.add(id);
      terms.forEach(t=>used.add(t));
      result.push(idea);
    }
    return result;
  }

  function suggestTags(context) {
    return topicIdeas(context).map(idea=>idea.tag);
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

  // Stock accepts 48 tags. Keep the requested action ahead of optional labels,
  // and reject overflow rather than silently losing a client or the subtitle request.
  // Ventiladores de AdmiraNeXT05 (Carlos, 1-dic-2026): «#ventilador 3», «ventilador-3» o «#ventilador #3» es UNA
  // etiqueta, ventilador3. Antes el espacio la partía en «ventilador» y «3» y el número se perdía al enrutar.
  function joinFanTags(text) {
    return String(text || '').replace(/(#?)ventilador\s*[-_]?\s*#?(\d{1,2})(?!\d)/gi, (_, h, n) => `${h}ventilador${n}`);
  }
  const FAN_TAG = /(?:^|[\s,#])(?:admiramediaplayer|ventilador\d{1,2})(?=$|[\s,])/i;
  const wantsFans = text => FAN_TAG.test(joinFanTags(text));

  function tagsForImport(data) {
    const raw = joinFanTags(String((data && data.tags) || '').trim());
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
    if (tags.length > 48 || result.length > 2400) {
      throw new Error(translateImport('Reduce las etiquetas para incluir el proyecto, los subtítulos y el formato elegidos. El máximo es 48 etiquetas y 2400 caracteres.'));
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

  global.AdmiraImporter = Object.freeze({ videoId, canonicalUrl, thumbnailUrl, topicKey, cleanTopic, topicIdeas, suggestTags, suggestedFormat, projectTag, tagsForImport, handoffUrl, joinFanTags, wantsFans });
})(globalThis);
