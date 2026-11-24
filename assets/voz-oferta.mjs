export const validStockId = value => typeof value === 'string' && /^[a-zA-Z0-9_-]{1,100}$/.test(value);
export function priceCents(raw) {
  const match = /^(\d{1,7})(?:[.,](\d{1,2}))?$/.exec(String(raw).trim());
  return match ? Number(match[1]) * 100 + Number((match[2] || '').padEnd(2, '0')) : null;
}
export function offerLabel(offer, lang) {
  return new Intl.NumberFormat(lang === 'en' ? 'en-IE' : 'es-ES', {style:'currency', currency:'EUR'}).format(offer.cents / 100);
}
// Campo opcional de esquina: unidades restantes (p. ej. «Número de vehículos»).
// Sin `units` la oferta se comporta exactamente como antes.
export const hasUnits = offer => !!offer && Number.isSafeInteger(offer.units);
export const soldOut = offer => hasUnits(offer) && offer.units === 0;
export function unitsText(offer, lang) {
  return new Intl.NumberFormat(lang === 'en' ? 'en-IE' : 'es-ES', {useGrouping: 'always'}).format(offer.units);
}
export function unitsName(offer, lang) {
  return (typeof offer.unitsLabel === 'string' && offer.unitsLabel.trim()) || (lang === 'en' ? 'Units' : 'Unidades');
}
export function priceText(offer, lang) {
  return soldOut(offer) ? (lang === 'en' ? 'Sold out' : 'Agotado') : offerLabel(offer, lang);
}
export function narration(script, offer, lang) {
  if (!offer) return script.trim();
  let line = offer.name + ', ' + (soldOut(offer) ? priceText(offer, lang).toLowerCase() : offerLabel(offer, lang)) + '.';
  if (hasUnits(offer)) line += ' ' + unitsName(offer, lang) + ': ' + unitsText(offer, lang) + '.';
  return [script.trim(), line].filter(Boolean).join(' ');
}
export function validOffer(o) {
  return o && typeof o.name === 'string' && o.name.trim().length > 0 && o.name.length <= 80 &&
    Number.isSafeInteger(o.cents) && o.cents >= 0 && o.cents <= 999999999 && validStockId(o.videoId) &&
    typeof o.videoTitle === 'string' && o.videoTitle.length <= 180 && typeof o.script === 'string' &&
    o.script.length <= 5000 && ['es','en'].includes(o.lang) &&
    (o.units === undefined || o.units === null || (Number.isSafeInteger(o.units) && o.units >= 0 && o.units <= 999999999)) &&
    (o.unitsLabel === undefined || o.unitsLabel === null || (typeof o.unitsLabel === 'string' && o.unitsLabel.length <= 40)) && narration(o.script,o,o.lang).length <= 5000;
}
export function paintOffer(ctx, w, h, offer, lang) {
  if (!offer) return;
  const unit = Math.min(w,h), pad = unit * .035;
  ctx.save();
  ctx.fillStyle = 'rgba(7,16,14,.92)';
  const box = unit * .19;
  ctx.fillRect(pad, h-box-pad, w-2*pad, box);
  ctx.fillStyle = '#ffffff';
  ctx.textBaseline = 'middle';
  const units = hasUnits(offer), half = units ? (w-4*pad)*.56 : w-4*pad;
  ctx.font = '500 ' + unit*.043 + 'px sans-serif';
  ctx.fillText(offer.name, 2*pad, h-box-pad+box*.28, half);
  ctx.font = 'bold ' + unit*.083 + 'px sans-serif';
  ctx.fillText(priceText(offer,lang), 2*pad, h-box-pad+box*.70, half);
  if (units) {
    // Esquina opuesta, misma fila y mismo estilo que producto / precio.
    const right = w-2*pad, rest = (w-4*pad)*.40;
    ctx.textAlign = 'right';
    ctx.font = '500 ' + unit*.043 + 'px sans-serif';
    ctx.fillText(unitsName(offer,lang), right, h-box-pad+box*.28, rest);
    ctx.font = 'bold ' + unit*.083 + 'px sans-serif';
    ctx.fillText(unitsText(offer,lang), right, h-box-pad+box*.70, rest);
  }
  ctx.restore();
}
