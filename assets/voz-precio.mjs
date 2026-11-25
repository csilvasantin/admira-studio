import {priceCents} from './voz-oferta.mjs?v=20261124-1';

const words = new Map(Object.entries({
  cinco:5, diez:10, quince:15, veinte:20, veinticinco:25, treinta:30,
  cincuenta:50, five:5, ten:10, fifteen:15, twenty:20, fifty:50
}));

export function proposedCents(command, current) {
  if (!Number.isSafeInteger(current)) return null;
  const text = command.trim().toLowerCase().replace(/[.!]$/, '').normalize('NFD').replace(/\p{M}/gu, '');
  const delta = /^(sube|baja|suma|resta|add|raise|subtract|lower)\s+(\d{1,7}|[a-z]+)\s+(centimos?|cents?|euros?)$/.exec(text);
  if (!delta) return priceCents(text.replace(/^(?:pon(?: el precio)? a |set (?:price )?to )/, '').replace(/\s*(?:€|euros?)$/, ''));
  const amount = words.get(delta[2]) ?? Number(delta[2]);
  const sign = ['baja','resta','subtract','lower'].includes(delta[1]) ? -1 : 1;
  const cents = current + sign * amount * (delta[3].startsWith('euro') ? 100 : 1);
  return Number.isSafeInteger(cents) && cents >= 0 && cents <= 999999999 ? cents : null;
}
