// A small reader for NetCDF classic files (CDF-1 and CDF-2), written from the public format specification.
// readNetcdf(bytes) gives the dimensions, the global attributes, the variables and read(name) as Float64Array. Missing values become NaN.
const SIZE = [0, 1, 1, 2, 4, 4, 8];

export function readNetcdf(b) {
  if (b.toString('latin1', 0, 3) !== 'CDF' || b[3] !== 1 && b[3] !== 2) throw Error('Not a NetCDF classic file');
  const wide = b[3] === 2;
  let p = 4;
  const int = () => { const v = b.readInt32BE(p); p += 4; return v; };
  const name = () => { const n = int(), s = b.toString('utf8', p, p + n); p += n + 3 & ~3; return s; };
  const get = (type, at) => type === 1 ? b.readInt8(at) : type === 3 ? b.readInt16BE(at) : type === 4 ? b.readInt32BE(at)
    : type === 5 ? b.readFloatBE(at) : type === 6 ? b.readDoubleBE(at) : b[at];
  const attributes = () => {
    const tag = int(), n = int(), out = {};
    if (tag !== 0 && tag !== 12) throw Error('Unexpected attribute tag ' + tag);
    for (let k = 0; k < n; k++) {
      const key = name(), type = int(), count = int();
      if (type === 2) out[key] = b.toString('utf8', p, p + count).replace(/\0+$/, '');
      else {
        const v = Array.from({ length: count }, (_, j) => get(type, p + j * SIZE[type]));
        out[key] = count === 1 ? v[0] : v;
      }
      p += count * SIZE[type] + 3 & ~3;
    }
    return out;
  };
  const records = int();
  int();
  const dims = Array.from({ length: int() }, () => ({ name: name(), size: int() }));
  const global = attributes();
  int();
  const vars = {};
  for (let k = int(); k > 0; k--) {
    const key = name(), ids = Array.from({ length: int() }, int), attrs = attributes(), type = int();
    int();
    const begin = wide ? Number(b.readBigInt64BE(p)) : b.readUInt32BE(p);
    p += wide ? 8 : 4;
    vars[key] = { attrs, type, begin, record: ids.length > 0 && dims[ids[0]].size === 0, shape: ids.map(i => dims[i].size || records) };
  }
  function read(key) {
    const v = vars[key];
    if (!v || v.record || v.type === 2) throw Error('No plain numbers under ' + key);
    const out = new Float64Array(v.shape.reduce((a, c) => a * c, 1)), missing = v.attrs.missing_value ?? v.attrs._FillValue;
    for (let i = 0; i < out.length; i++) {
      const x = get(v.type, v.begin + i * SIZE[v.type]);
      out[i] = missing !== undefined && Math.abs(x - missing) <= Math.abs(missing) * 1e-6 || Math.abs(x) > 1e29 ? NaN : x;
    }
    return out;
  }
  return { dims, global, vars, read };
}
