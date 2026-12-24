// Small HDF5 reader for the NetCDF-4 files of the Akatsuki archive, used by
// pack-venus.mjs. It covers version 2 object headers, dense and compact links,
// the version 1 chunk index, shuffle and deflate, and stops at anything else.
import { inflateSync } from 'node:zlib';
export function readHdf5(buf) {
  const u = (o, n) => { let v = 0; for (let i = n - 1; i >= 0; i--) v = v * 256 + buf[o + i]; return v; };
  const u64 = o => u(o, 8), sig = (o, s) => { if (buf.toString('latin1', o, o + 4) !== s) throw Error(`${s} expected at ${o}`); };
  if (buf.toString('latin1', 1, 4) !== 'HDF') throw Error('This is not an HDF5 file');
  function messages(at) {
    sig(at, 'OHDR');
    const flags = buf[at + 5], out = [], step = 4 + (flags & 4 ? 2 : 0);
    let p = at + 6 + (flags & 32 ? 16 : 0) + (flags & 16 ? 4 : 0);
    const w = 1 << (flags & 3), blocks = [[p + w, p + w + u(p, w)]];
    for (const [from, end] of blocks) for (let q = from; q + step <= end;) {
      const type = buf[q], length = u(q + 1, 2); q += step;
      if (type === 16) blocks.push([u64(q) + 4, u64(q) + u64(q + 8) - 4]);
      else if (type) out.push({ type, at: q, length });
      q += length;
    }
    return out;
  }
  const links = {}, datasets = {};
  function link(p) {
    const flags = buf[p + 1]; let q = p + 2;
    if (flags & 8) q++; if (flags & 4) q += 8; if (flags & 16) q++;
    const w = 1 << (flags & 3), n = u(q, w), name = buf.toString('utf8', q + w, q + w + n);
    links[name] = u64(q + w + n); return q + w + n + 8;
  }
  function heap(at, item, last) {
    sig(at, 'FRHP');
    const bytes = Math.ceil(u(at + 128, 2) / 8), sum = buf[at + 9] & 2 ? 4 : 0, first = u64(at + 112), width = u(at + 110, 2);
    const block = (p, size) => { sig(p, 'FHDB'); for (let q = p + 13 + bytes + sum; q < p + size && buf[q] && buf[q] <= last;) q = item(q); };
    const root = u64(at + 132), rows = u(at + 140, 2);
    if (!rows) return block(root, first);
    sig(root, 'FHIB');
    for (let r = 0; r < rows; r++) for (let c = 0; c < width; c++) {
      const child = u64(root + 13 + bytes + (r * width + c) * 8);
      if (child < buf.length) block(child, first * 2 ** Math.max(0, r - 1));
    }
  }
  const root = buf[8] < 2 ? u64(64) : u64(36);
  for (const m of messages(root)) {
    if (m.type === 2) { const h = u64(m.at + 2 + (buf[m.at + 1] & 1 ? 8 : 0)); if (h < buf.length) heap(h, link, 1); }
    if (m.type === 6) link(m.at);
  }
  const typeOf = p => {
    const kind = buf[p] & 15, size = u(p + 4, 4), signed = buf[p + 1] & 8, big = kind < 2 && !!(buf[p + 1] & 1);
    const t = kind === 1 ? { size, Type: size === 8 ? Float64Array : Float32Array }
      : kind === 0 ? { size, Type: { 1: signed ? Int8Array : Uint8Array, 2: signed ? Int16Array : Uint16Array, 4: signed ? Int32Array : Uint32Array }[size] } : { size, kind };
    return { ...t, big };
  };
  const values = (bytes, { size, Type, big }) => {
    const own = Uint8Array.from(bytes);
    if (big) for (let i = 0; i < own.length; i += size) own.subarray(i, i + size).reverse();
    return new Type(own.buffer);
  };
  for (const [name, at] of Object.entries(links)) {
    const d = { attributes: {} };
    const attribute = p => {
      const v = buf[p], pad = n => v === 1 ? Math.ceil(n / 8) * 8 : n;
      const nn = u(p + 2, 2), o = p + (v === 3 ? 9 : 8), kind = o + pad(nn), space = kind + pad(u(p + 4, 2)), at = space + pad(u(p + 6, 2));
      const key = buf.toString('utf8', o, o + nn - 1), t = typeOf(kind), dims = space + (buf[space] === 1 ? 8 : 4);
      const n = Array.from({ length: buf[space + 1] }, (_, i) => u64(dims + 8 * i)).reduce((a, b) => a * b, 1);
      if (t.kind === 3) d.attributes[key] = buf.toString('utf8', at, at + t.size).replace(/\0+$/, '');
      else if (t.Type) d.attributes[key] = values(buf.subarray(at, at + t.size), t)[0];
      return at + n * t.size;
    };
    for (const m of messages(at)) {
      const p = m.at;
      if (m.type === 1) { const v = buf[p], n = buf[p + 1], o = p + (v === 1 ? 8 : 4); d.shape = Array.from({ length: n }, (_, i) => u64(o + 8 * i)); }
      else if (m.type === 3) d.type = typeOf(p);
      else if (m.type === 8) d.layout = p;
      else if (m.type === 11) d.filters = p;
      else if (m.type === 12) attribute(p);
      else if (m.type === 21) { const h = u64(p + 2 + (buf[p + 1] & 1 ? 2 : 0)); if (h < buf.length) heap(h, attribute, 3); }
    }
    datasets[name] = d;
  }
  function read(name) {
    const { type, shape, layout: p, filters } = datasets[name], count = shape.reduce((a, b) => a * b, 1);
    if (buf[p] !== 3) throw Error('layout version ' + buf[p]);
    const cls = buf[p + 1];
    if (cls === 1) { const a = u64(p + 2); return values(buf.subarray(a, a + count * type.size), type); }
    if (cls !== 2) throw Error('layout class ' + cls);
    const n = buf[p + 2], tree = u64(p + 3), chunk = Array.from({ length: n - 1 }, (_, i) => u(p + 11 + 4 * i, 4));
    const ids = []; // filter ids in the order applied
    if (filters !== undefined) { const v = buf[filters]; let q = filters + (v === 1 ? 8 : 2);
      for (let i = 0; i < buf[filters + 1]; i++) { const id = u(q, 2); let nl = 0; if (v === 1 || id >= 256) { nl = u(q + 2, 2); q += 2; } const nc = u(q + 4, 2); q += 6 + nl + nc * 4 + (v === 1 && nc % 2 ? 4 : 0); ids.push(id); } }
    const out = new Uint8Array(count * type.size), stride = shape.map((_, i) => shape.slice(i + 1).reduce((a, b) => a * b, 1));
    const size = chunk.reduce((a, b) => a * b, 1), last = chunk.at(-1);
    const place = (raw, origin) => {
      for (let i = 0; i < size; i += last) {
        let rest = i / last, at = 0, inside = true;
        for (let k = chunk.length - 2; k >= 0; k--) { const x = origin[k] + rest % chunk[k]; rest = Math.floor(rest / chunk[k]); if (x >= shape[k]) inside = false; at += x * stride[k]; }
        const w = Math.min(last, shape.at(-1) - origin.at(-1));
        if (inside && w > 0) out.set(raw.subarray(i * type.size, (i + w) * type.size), (at + origin.at(-1)) * type.size);
      }
    };
    const node = at => {
      sig(at, 'TREE');
      const level = buf[at + 5], used = u(at + 6, 2), key = 8 + 8 * n;
      for (let i = 0; i < used; i++) {
        const k = at + 24 + i * (key + 8), child = u64(k + key);
        if (level) { node(child); continue; }
        let raw = buf.subarray(child, child + u(k, 4)); const skip = u(k + 4, 4);
        for (let f = ids.length - 1; f >= 0; f--) {
          if (skip >> f & 1) continue;
          if (ids[f] === 1) raw = inflateSync(raw);
          else if (ids[f] === 2) { const s = type.size, m = raw.length / s, r = Buffer.alloc(raw.length); for (let b = 0; b < s; b++) for (let j = 0; j < m; j++) r[j * s + b] = raw[b * m + j]; raw = r; }
          else if (ids[f] === 3) raw = raw.subarray(0, raw.length - 4);
          else throw Error('filter ' + ids[f]);
        }
        place(raw, chunk.map((_, j) => u64(k + 8 + 8 * j)));
      }
    };
    node(tree);
    return values(out, type);
  }
  return { datasets, read };
}
