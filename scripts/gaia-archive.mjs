// The way to ESA's public Gaia archive for pack-gaia-stars.mjs and pack-study-stars.mjs: one anonymous query at a time, no login.
import { readFileSync } from 'node:fs';

const TAP = 'https://gea.esac.esa.int/tap-server/tap/async';
const pause = s => new Promise(r => setTimeout(r, s * 1000));
const plain = t => t.replace(/<style[\s\S]*?<\/style>/g, ' ').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();

async function call(url, options = {}) {
  for (let k = 0; ; k++) {
    let wait = 15 + 15 * k;
    try {
      const r = await fetch(url, { ...options, signal: AbortSignal.timeout(280000) });
      if (r.ok || r.status === 303) return r;
      const text = plain(await r.text()).slice(-500);
      // The archive answers 503 while it is overloaded. Everything else is a real refusal.
      if (r.status !== 503 || k > 9) throw Object.assign(Error(r.status + ' ' + text), { final: true });
    } catch (e) { if (e.final || k > 9) throw e; }
    await pause(wait);
  }
}

/** Runs one query and gives its rows as CSV text. Throws with the reason of the archive. upload: { name, table }, a VOTable. */
export async function ask(query, upload) {
  const fields = { REQUEST: 'doQuery', LANG: 'ADQL', FORMAT: 'csv', PHASE: 'RUN', QUERY: query };
  let body = new URLSearchParams(fields);
  if (upload) {
    // A small table travels with the query and can be read there as tap_upload.NAME.
    body = new FormData();
    for (const k in fields) body.append(k, fields[k]);
    body.append('UPLOAD', `${upload.name},param:${upload.name}`);
    body.append(upload.name, new Blob([upload.table], { type: 'application/x-votable+xml' }), upload.name + '.vot');
  }
  const start = await call(TAP, { method: 'POST', redirect: 'manual', body });
  const job = start.headers.get('location');
  if (!job) throw Error('No job: ' + plain(await start.text()).slice(0, 500));
  for (let k = 0; ; k++) {
    await pause(k < 3 ? 3 : 8);
    const phase = (await (await call(job + '/phase')).text()).trim();
    if (phase === 'COMPLETED') return (await call(job + '/results/result')).text();
    if (!/QUEUED|EXECUTING|PENDING/.test(phase)) throw Error(phase + ' ' + plain(await (await call(job + '/error')).text()).slice(-500));
  }
}

/** Rows of a CSV file as objects. Understands quoted cells with commas, not with line breaks. */
export function csv(file) {
  const cells = line => {
    if (!line.includes('"')) return line.split(',');
    const out = []; let cell = '', quoted = false;
    for (const c of line) { if (c === '"') quoted = !quoted; else if (c === ',' && !quoted) { out.push(cell); cell = ''; } else cell += c; }
    return out.push(cell), out;
  };
  const [head, ...rows] = readFileSync(file, 'utf8').trim().split(/\r?\n/).map(cells);
  return rows.map((r, i) => {
    if (r.length !== head.length) throw Error(`${file}, row ${i + 2}: ${r.length} cells instead of ${head.length}`);
    return Object.fromEntries(head.map((k, j) => [k, r[j]]));
  });
}
