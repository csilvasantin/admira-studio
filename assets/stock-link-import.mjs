import {youtubeVideoId} from './import-clip.mjs?v=21';

// Keep time markers and other query parameters intact for the import dialog.
const supported = /(^|\.)(youtube\.com|youtu\.be|vimeo\.com|twitter\.com|x\.com|tiktok\.com|instagram\.com|facebook\.com|fb\.watch|linkedin\.com|lnkd\.in|suno\.com|t\.me)$/i;
export function importLinks(text) {
  const values = text.trim().split(/\s+|[,;](?=https?:\/\/)/i);
  const links = [];
  for (const raw of values) {
    const value = raw.replace(/^<(.+)>$/, '$1');
    if (!/^(?:https?:\/\/|(?:[\w-]+\.)+[a-z]{2,}\/)/i.test(value)) return [];
    const href = /^https?:\/\//i.test(value) ? value : 'https://' + value;
    let url;
    try { url = new URL(href); } catch { return []; }
    if (url.username || url.password || url.port || !supported.test(url.hostname)) return [];
    links.push(href);
  }
  return [...new Set(links)];
}

export function sourceMatcher(text) {
  const links = importLinks(text);
  if (links.length !== 1) return null;
  const [link] = links, videoId = youtubeVideoId(link);
  return item => {
    const source = item.prompt?.trim?.();
    if (!source || !/^https?:\/\/\S+$/i.test(source)) return false;
    return source === link || (!!videoId && youtubeVideoId(source) === videoId);
  };
}

export function bindStockLinkImport({search, items, showItem, en}) {
  const dialog = document.getElementById('importModal');
  const field = document.getElementById('import-url');
  const button = document.getElementById('stockImportFromSearch');
  const existing = document.createElement('button');
  existing.type = 'button';
  existing.className = 'btn';
  existing.hidden = true;
  existing.id = 'stockExistingImport';
  field.closest('.field').after(existing);
  const match = () => {
    const matches = sourceMatcher(field.value);
    return matches && items().find(it => it.num && it.type === 'video' && !it.clip && matches(it));
  };
  function updateExisting() {
    const item = match();
    existing.hidden = !item;
    existing.textContent = item ? (en ? 'Already in Stock · View #' : 'Ya está en Stock · Ver #') + item.num : '';
  }
  existing.addEventListener('click', () => {
    const item = match();
    if (!item) return updateExisting();
    dialog.close();
    showItem(item);
  });
  field.addEventListener('input', updateExisting);
  const refresh = () => { if (dialog.open) updateExisting(); };
  document.addEventListener('pixeria:cliente', refresh);
  document.addEventListener('stock:index-ready', refresh);

  function open(links) {
    dialog.dispatchEvent(new CustomEvent('stock:open-import', {detail:links.join('\n')}));
    if (!dialog.open) return;
    if (!links.length) updateExisting();
    if (links.length && field.value === links.join('\n')) {
      search.value = '';
      search.dispatchEvent(new Event('input', {bubbles:true}));
    }
  }
  button.addEventListener('click', () => {
    const text = search.value.trim();
    const links = importLinks(text);
    if (!links.length && /^https?:\/\//i.test(text)) links.push(text);
    open(links);
  });
  search.addEventListener('keydown', event => {
    if (event.key !== 'Enter' || event.isComposing || event.repeat) return;
    const links = importLinks(search.value);
    if (!links.length) return;
    event.preventDefault();
    open(links);
  });
  search.addEventListener('paste', event => {
    const links = importLinks(event.clipboardData?.getData('text/plain') || '');
    if (!links.length) return;
    event.preventDefault();
    open(links);
  });
}
