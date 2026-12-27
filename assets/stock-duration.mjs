import {clipPlan, formatClipTime, parseClipTime} from './import-clip.mjs?v=21';
import {movieTimes} from './stock-movie-times.mjs?v=20261227-r8';

// Keep the exact, positive playback time in seconds. costEst records job time.
function seconds(value) {
  if (typeof value === 'string') {
    const s = value.trim();
    if (!/^[\d:.,hms]+$/i.test(s)) return null;
    value = parseClipTime(s);
  }
  return Number.isFinite(value) && value > 0 ? value : null;
}

function capsuleSeconds(item) {
  const marker = item.tags?.find?.(tag => /^#?(duraci[oó]n|duration):/i.test(tag));
  const duration = marker && seconds(marker.slice(marker.indexOf(':') + 1));
  if (duration) return duration;
  if (typeof item.comment === 'string' && item.comment.trimStart().startsWith('{')) {
    try { return seconds(JSON.parse(item.comment)?.duracionSeg); } catch {}
  }
  return null;
}

export function contentSeconds(item) {
  const measured = seconds(item.validacion?.duracion) ?? seconds(item.duration)
    ?? seconds(item.durationSeconds) ?? seconds(item.duracion) ?? seconds(item.metadata?.duration)
    ?? seconds(item.metadata?.duration_formatted);
  if (measured) return measured;
  if (item.clip) {
    try { return seconds(clipPlan(item.clip).duration); } catch { /* malformed legacy selection */ }
  }
  if (item.type === 'capsula' || item.type === 'guion') return capsuleSeconds(item);
  if (item.type === 'video' || item.sourceMediaType === 'video') {
    // Older imports lack duration in the catalogue. Never reuse a measurement
    // after a file replacement under the same Stock number.
    const row = movieTimes[item.num];
    if (row && item.size === row[0]) return seconds(row[1] / 1000);
  }
  return null;
}

export function durationOrder(items, direction, getSeconds = contentSeconds) {
  const times = new Map(items.map(item => [item, seconds(getSeconds(item))]));
  const sign = direction === 'duration-desc' ? -1 : 1;
  return items.slice().sort((a,b) => {
    const left = times.get(a), right = times.get(b);
    if ((left === null) !== (right === null)) return left === null ? 1 : -1;
    return (left === null ? 0 : sign * (left - right)) ||
      String(b.createdAt || '').localeCompare(String(a.createdAt || ''));
  });
}

export function durationLabel(duration) {
  const value = seconds(duration);
  return value === null ? '' : formatClipTime(value);
}

export function displayCost(item) {
  if (item.motor !== 'yt-dlp' || typeof item.costEst !== 'string') return item.costEst;
  return item.costEst.replace(/(MB)\s*·\s*\d+(?:[.,]\d+)?\s*s$/i, '$1');
}
