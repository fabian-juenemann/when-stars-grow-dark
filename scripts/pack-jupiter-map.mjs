#!/usr/bin/env node
// Pack the Cassini and Juno map of Jupiter as WebP, 4096 px for the desktop and 2048 px for small devices.
//   node scripts/pack-jupiter-map.mjs SOURCE      build assets/planets/jupiter-cassini-4k.webp and -2k.webp
//   node scripts/pack-jupiter-map.mjs --check [SOURCE]   read only: verify the files, with SOURCE also the pixels
//   node scripts/pack-jupiter-map.mjs --master ORIGINAL OUT.png   lossless 4096 px reduction of the publisher's file
// SOURCE is the publisher's 14400 x 7200 PNG or that master. Both are hash-locked. No network, no colour
// change, no sharpening, nothing painted. The only steps are one Lanczos reduction and the WebP encoder.
import { readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';

// Sharp is a tool for this script and no dependency of the app.
const sharp = await import('sharp').then(m => m.default, error => {
  if (error.code !== 'ERR_MODULE_NOT_FOUND') throw error;
  console.error('This script needs the package sharp, version 0.34.5, and could not find it. Nothing was written.');
  process.exit(1);
});
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');

const ORIGINAL = '76908726a37d46db5bcc7620b2fef688f44b6e15784773215d4e72cee37c2dc6';
const MASTER = 'ca443696b1cbd4257fe6ea4b358d2bf58bef1fb6799323ede42d3ea4e08f4580';
export const FILES = {
  'jupiter-cassini-4k.webp': { width: 4096, height: 2048, quality: 90, sha256: '6b3fa9883315e76223c980c6880f5d47dfb791ad64766dac6be1b8d19b06b159' },
  'jupiter-cassini-2k.webp': { width: 2048, height: 1024, quality: 88, sha256: '87bcd626151f1ff8ca41e48a8c48e90a96935fe26cf607beee2a482dd0759a6e' }
};
const LIMIT = 1.5e6;
// Centre of the Great Red Spot in this map, in turns from the left edge and degrees north (planetographic).
export const SPOT = { u: .8505, latitude: -22.4 };
const credit = 'NASA/JPL-Caltech/SSI/SwRI/MSSS/ASI/INAF/JIRAM/Björn Jónsson';
const page = 'https://www.planetary.org/space-images/merged-cassini-and-juno';
const licence = 'https://creativecommons.org/licenses/by/3.0/';
const xmp = `<x:xmpmeta xmlns:x="adobe:ns:meta/">
  <rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">
    <rdf:Description rdf:about="" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:cc="http://creativecommons.org/ns#">
      <dc:title><rdf:Alt><rdf:li xml:lang="x-default">Jupiter, merged Cassini (December 2000) and Juno map</rdf:li></rdf:Alt></dc:title>
      <dc:source>${page}</dc:source>
      <dc:rights><rdf:Alt><rdf:li xml:lang="x-default">${credit}. CC BY 3.0.</rdf:li></rdf:Alt></dc:rights>
      <dc:description><rdf:Alt><rdf:li xml:lang="x-default">Changed: reduced from 14400 by 7200 pixels and encoded as WebP. Colours unchanged.</rdf:li></rdf:Alt></dc:description>
      <cc:license rdf:resource="${licence}"/>
    </rdf:Description>
  </rdf:RDF>
</x:xmpmeta>`;

// Repeat the longitude past both edges before filtering, then trim. 225 source pixels are 64 pixels at 4096.
async function reduce(input, options, from, to) {
  const pad = from.width === 14400 ? 225 : 64, trim = pad * to.width / from.width;
  const wide = await sharp(input, options).removeAlpha()
    .extend({ left: pad, right: pad, top: 0, bottom: 0, extendWith: 'repeat' }).raw().toBuffer({ resolveWithObject: true });
  return sharp(wide.data, { raw: wide.info, limitInputPixels: false })
    .resize(to.width + 2 * trim, to.height, { fit: 'fill', kernel: 'lanczos3' })
    .extract({ left: trim, top: 0, width: to.width, height: to.height }).raw().toBuffer();
}

async function reference(path) {
  const bytes = await readFile(path), hash = sha256(bytes);
  if (hash !== ORIGINAL && hash !== MASTER) throw Error('Not the credited Jupiter map. Check its provenance first.');
  const meta = await sharp(bytes, { limitInputPixels: false }).metadata();
  const size = { width: 4096, height: 2048 };
  if (hash === MASTER) return sharp(bytes).raw().toBuffer();
  if (meta.width !== 14400 || meta.height !== 7200 || meta.space !== 'srgb') throw Error('Unexpected source raster');
  return reduce(bytes, { limitInputPixels: false }, meta, size);
}

const encode = (rgb, { width, height, quality }) => sharp(rgb, { raw: { width, height, channels: 3 } })
  .withXmp(xmp).webp({ quality, effort: 6, smartSubsample: true }).toBuffer();

async function build(path) {
  const full = await reference(path), out = {};
  for (const [name, spec] of Object.entries(FILES)) {
    const rgb = spec.width === 4096 ? full
      : await reduce(full, { raw: { width: 4096, height: 2048, channels: 3 } }, { width: 4096 }, spec);
    out[name] = { bytes: await encode(rgb, spec), rgb };
  }
  return out;
}

// Everything that can be verified without the source.
export async function inspect(name, bytes) {
  const spec = FILES[name], meta = await sharp(bytes).metadata(), tags = meta.xmp?.toString('utf8') ?? '';
  if (meta.format !== 'webp' || meta.width !== spec.width || meta.height !== spec.height || meta.hasAlpha) throw Error(name + ': unexpected format');
  if (bytes.length > LIMIT) throw Error(name + ': larger than 1.5 MB');
  if (![credit, page, licence].every(tag => tags.includes(tag))) throw Error(name + ': the credit is missing');
  if (sha256(bytes) !== spec.sha256) throw Error(name + ': SHA-256 differs');
  return { file: name, bytes: bytes.length, sha256: spec.sha256, width: meta.width, height: meta.height };
}

const direct = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
if (direct) {
  const args = process.argv.slice(2), at = name => new URL('../assets/planets/' + name, import.meta.url);
  if (args[0] === '--master') {
    const rgb = await reference(args[1]);
    const png = await sharp(rgb, { raw: { width: 4096, height: 2048, channels: 3 } }).png({ compressionLevel: 9 }).toBuffer();
    await writeFile(args[2], png, { flag: 'wx' });
    console.log('master', png.length, sha256(png));
  } else {
    const check = args[0] === '--check', path = check ? args[1] : args[0];
    if (!check && !path) throw Error('Run node scripts/pack-jupiter-map.mjs SOURCE, or --check [SOURCE]');
    const made = path ? await build(path) : null;
    for (const name of Object.keys(FILES)) {
      if (!check) await writeFile(at(name), made[name].bytes, { flag: 'wx' }).catch(e => { if (e.code !== 'EEXIST') throw e; });
      const bytes = await readFile(at(name));
      if (made && !bytes.equals(made[name].bytes)) throw Error(name + ' differs from the regenerated bytes and was left untouched');
      const report = await inspect(name, bytes);
      console.log(JSON.stringify(report));
    }
  }
}
