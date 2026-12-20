// RGAL and DESI row numbers belong to these catalogue editions. A reference
// distinguishes rows even when two sky directions round to the same value.
// The packed positions preserve direction, not a measured nuclear redshift.
import { galaxyRecord, isGalaxyRecord } from './galaxy-record.js';

const categories = {
  quasars: ['Quasar', 63735],
  active: ['Active nucleus', 2522],
  spirals: ['Spiral', 1198],
  ellipticals: ['Elliptical', 1768],
  lenticulars: ['Lenticular', 1818],
  irregulars: ['Irregular', 874],
  other: ['Galaxy', 0],
  desi: ['Galaxy', 120800]
};

// Transpose of the ICRS rotation in config.js with map axes (-Xg, Zg, Yg).
// The sign of world Y alone would select the Galactic hemispheres.
const pole = (x, y, z) => .483835015549*x + .455983776175*y + .746982244497*z;
const pad = n => String(n).padStart(2, '0');
function direction({ x, y, z }) {
  const u = .054875560416*x - .867666149019*y + .494109427876*z;
  const v = .873437090235*x - .198076373431*y - .444829629960*z;
  const b = pole(x, y, z);
  const dec = Math.round(Math.atan2(Math.abs(b), Math.hypot(u, v)) * 180 / Math.PI);
  const ra = (Math.round(Math.atan2(v, u) * 720 / Math.PI) + 1440) % 1440;
  return (dec || '<1') + '\u00b0 ' + (b < 0 ? 'south' : 'north') +
    ' \u00b7 ' + pad(Math.floor(ra / 60)) + 'h ' + pad(ra % 60) + 'm';
}

// Match galaxyRecord without constructing a model for each candidate.
// In particular the 2MRS early-type flag alone cannot identify a nucleus.
function group(i, data, shapes) {
  const offset = i * 4, kind = data[offset + 3] & 255;
  if (kind === 4) return 'quasars';
  if (kind !== 1 && kind !== 129) return kind < 4 ? 'other' : null;
  if ((kind === 129 || shapes?.[offset+3] === 247) && !isGalaxyRecord('RGAL', i, data, shapes)) return 'active';
  if (!shapes) return 'other';
  const type = (shapes[offset + 3] << 24) >> 24;
  if (type === -1 && shapes[offset] === 255 && shapes[offset+1] === 255 && shapes[offset+2] === 255) return 'other';
  if (type >= -7 && type <= 0) return type <= -5 ? 'ellipticals' : 'lenticulars';
  if ((type >= 1 && type <= 9) || type === 20) return 'spirals';
  if (type === 10 || type === 11 || type === 16) return 'irregulars';
  return 'other';
}

// A coprime stride spreads each page across the catalogue. It visits every
// row exactly once, starting at an existing example when in the selection.
function strideFor(n) {
  let stride = Math.max(1, Math.floor(n * .61803398875));
  for (;;) {
    let a = n, b = stride;
    while (b) { const t = a % b; a = b; b = t; }
    if (a === 1) return stride;
    stride--;
  }
}

// Only a request from the open catalogue touches this index. Reuse a single
// work array per position table and never retain records or model objects.
const cache = new WeakMap();
function select(data, shapes, category) {
  const desi = category === 'desi', stride = desi ? 3 : 4;
  let list = cache.get(data);
  if (!list) {
    list = { ids: new Uint32Array(data.length / stride) };
    cache.set(data, list);
  }
  if (list.category === category && list.shapes === shapes) return list;
  const first = categories[category][1];
  // Fill from opposite ends so hemisphere changes need no second scan.
  const ids = list.ids;
  let north = 0, tail = ids.length, chosen = -1;
  for (let i = 0, j = 0; j < data.length; i++, j += stride) {
    if (!desi && (category === 'quasars' ? (data[j+3] & 255) !== 4 : group(i, data, shapes) !== category)) continue;
    const x = data[j], y = data[j+1], z = data[j+2];
    if (!(x | y | z) || x*x + y*y + z*z > 32767 * 32767) continue;
    const at = pole(x, y, z) < 0 ? --tail : north++;
    ids[at] = i;
    if (i === first) chosen = at;
  }
  return Object.assign(list, { category, shapes, north, tail, chosen });
}

export function browseGalaxies(tables, category, page = 0, pageSize = 8, sky = 'all') {
  const desi = category === 'desi';
  const data = desi ? tables?.desi : tables?.rgal;
  const shapes = !desi && tables?.shapes instanceof Uint8Array && tables.shapes.length === data?.length
    ? tables.shapes : null;
  const rows = [];
  if (!Object.hasOwn(categories, category) || !['all', 'north', 'south'].includes(sky) ||
      !(data instanceof Int16Array) || !data.length || data.length % (desi ? 3 : 4) ||
      (!shapes && !desi && !['quasars', 'active', 'other'].includes(category))) {
    return { ready: false, total: 0, page: 0, rows };
  }
  const list = select(data, shapes, category);
  const { ids, chosen } = list;
  const north = sky === 'south' ? 0 : list.north;
  const tail = sky === 'north' ? ids.length : list.tail;
  const gap = tail - north;
  const total = ids.length - gap;
  const start = chosen >= tail ? chosen - gap : chosen >= 0 && chosen < north ? chosen : 0;
  const stride = strideFor(total);
  const size = Number.isSafeInteger(pageSize) ? Math.min(64, Math.max(1, pageSize)) : 8;
  page = Math.max(0, Math.min(Number.isSafeInteger(page) ? page : 0, Math.ceil(total / size) - 1));
  const stop = Math.min(total, (page + 1) * size);
  for (let i = page * size; i < stop; i++) {
    const rank = (start + i * stride) % total;
    const index = ids[rank < north ? rank : rank + gap];
    const row = galaxyRecord(desi ? 'DESI' : 'RGAL', index, data, shapes, tables.ks);
    row.label = categories[category][0] + ' \u00b7 ' + row.id;
    row.direction = direction(row);
    rows.push(row);
  }
  return { ready: true, total, page, rows };
}
