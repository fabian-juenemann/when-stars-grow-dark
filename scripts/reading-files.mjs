import { GALAXY_FIELDS } from '../src/galaxy-observation.js';
import { LENS_FIELDS } from '../src/lens-observation.js';
import { TELESCOPE_FIELDS, imageChanges } from '../src/telescope-fields.js';
import { CLOUDS, GAIA, HEIGHTS, SOURCES } from '../src/picture-caption.js';
import { JUPITER_VIEWS, VENUS_VIEWS } from '../src/planet-views.js';
import { RING_CREDIT } from '../src/saturn-rings.js';

export const readingFiles = [
  'SCORE.md', 'SOUND.md', 'SONIFICATION.md', 'DESI.md', '2MRS-SHAPES.md', 'GALAXY-PHOTOS.md',
  'CLUSTERS.md', 'GALAXY-OBSERVATION.md', 'FLYBY-GALAXIES.md', 'LOCAL-GROUP.md', 'LIGHT-TRAVEL.md',
  'PLANCK-FIELD.md', 'Solar-Passage.md', 'SOLAR-LIGHT.md', 'PLANETS.md', 'PLANET-IMAGERY.md', 'GAIA-SPACECRAFT.md',
  'GIANTS.md', 'BLACK-HOLES.md', 'ALPHA-CENTAURI.md', 'NEBULAE.md',
  'ODDITIES.md', 'STAR-POSITIONS.md', 'STELLAR-SURFACES.md', 'STAGE-LIGHTING.md'
];

const internal = /^##[ \t]+(?:Checks|Verification|Reproducing|Reproduction|Volume rendering and checks)\b/;
const credits = new Map([
  ['DESI.md', ['## Licence and credit', '### Official DESI acknowledgements', '10.3847/1538-3881/ae4c43', 'listed funding agencies.']],
  ['2MRS-SHAPES.md', ['## Credits and terms', '10.26131/IRSA97', 'IRSA acknowledgement', 'HEASARC permits free use']],
  ['GALAXY-PHOTOS.md', ['## Credit and licence', '### Official Legacy Surveys acknowledgement', 'Legacy Surveys / D. Lang (Perimeter Institute)', 'under Contract No. AST-0950945 to NOAO.']]
]);

export function readerNotes(text) {
  // Hide only the developer section. A subsequent heading at the same
  // level can contain essential attribution or other reading material.
  let omit = false, fence = '';
  const lines = [];
  for (const line of text.replace(/\r/g, '').split('\n')) {
    if (fence) {
      const end = line.match(/^ {0,3}(`{3,}|~{3,})\s*$/);
      if (end?.[1].startsWith(fence)) fence = '';
    } else {
      fence = line.match(/^ {0,3}(`{3,}|~{3,})/)?.[1] || '';
      if (/^#{1,2}[ \t]/.test(line)) omit = internal.test(line);
    }
    if (!omit) lines.push(line);
  }
  return lines.join('\n')
    .replace(/\[([^\]]+)\]\((?:\.\/)?(?:scripts|src|vendor-media)\/[^)]+\)/g, '$1')
    .trimEnd() + '\n';
}

// The makers that the caption of a saved picture names, each in its own words.
export const makersOf = credit => credit.split(/ · |, |\/| and | \(/).map(maker => maker.replace(/^(?:Poles|Heights): |\)$/g, ''));
const makers = [...Object.values(SOURCES), ...[VENUS_VIEWS, JUPITER_VIEWS].flatMap(Object.values).map(view => view.credit), ...Object.values(HEIGHTS), RING_CREDIT, GAIA].flatMap(makersOf).concat(makersOf(CLOUDS)[0]);
// The entry of every other file and catalogue that the site ships or shows.
export const entries = [
  'assets/sun/photosphere-4k.webp', 'assets/sun/corona-4k.webp', 'by Carolin Liefke', 'assets/proxima/climate.bin', 'jupiter-4k.webp', 'mars-4k.webp', 'saturn-4k.webp', 'mercury-4k.webp',
  'assets/planets/uranus-opal-1k.webp', 'neptune-opal-1k.webp', 'earth-clouds-20260320.webp', 'assets/planets/venus-uvi-1k.webp', 'assets/planets/venus-magellan-4k.webp', 'assets/planets/moons/*.webp',
  'assets/planets/saturn-rings.bin', 'assets/planets/jupiter-cassini-4k.webp', 'jupiter-cassini-2k.webp', 'assets/planets/mars-relief.webp', 'assets/planets/moon-relief.webp', 'Changes to seven moon maps',
  'assets/spacecraft/*.glb',
  'assets/sky/{px,nx,py,ny,pz,nz}.webp', 'assets/giants/', 'weic2212a', 'PIA16613', 'assets/cosmos/galaxy-photos.webp', '(https://www.legacysurvey.org/acknowledgment/)',
  '(https://data.desi.lbl.gov/doc/releases/dr1/)', '[Brown ', '(https://arxiv.org/abs/2209.11238)', '/w3browse/all/sixdfgs.html)', '(https://www.sdss.org/dr18/data_access/)',
  '/W3Browse/catalog/twomassrsc.html)', '/W3Browse/rosat/mcxc.html)', '(https://groups.physics.ox.ac.uk/atlas3d/tables.html)', 'Böhringer et al. 2025',
  '[Planck 2018 all-sky map]', '[Native Planck SMICA temperature field]', '`src/star-colours.js`', 'media/materials/acg_granite001a*',
  'data/gaia-luminous.bin', 'data/study-stars.bin',
  'https://arxiv.org/abs/2409.12261', 'https://arxiv.org/abs/2607.12664', 'https://arxiv.org/abs/2205.07595',
  'assets/galaxies/lmc.bin`, `smc.bin`, `m31.bin` and `m33.bin`', '`gaiadr3.gaia_source_lite`', 'Gaia data are distributed under the CC BY-NC 3.0 IGO license.',
  'data products from the Wide-field Infrared Survey Explorer, which is a joint project', 'NASA/JPL-Caltech/GALEX, MAST at STScI'
];

// The list of licences must hold every image that the code credits, word for word, every
// maker and entry above and the notices given here. An empty notice counts as missing,
// because its file is.
export function checkLicences(source, notices = []) {
  const list = source.replace(/\r/g, '');
  const image = x => '- [' + x.publicId + '](' + x.source + '). ' + x.credit.replace(/\.$/, '') + '. [' + x.licence + '](' + x.licenceUrl + '). [Image policy](' + x.rightsUrl + '). ';
  for (const part of [imageChanges, ...makers, ...entries, ...notices,
    ...TELESCOPE_FIELDS.map(x => image(x) + '[Filter information](' + (x.bandSource || x.source) + ').'),
    ...GALAXY_FIELDS.map(x => image(x) + x.changes),
    ...LENS_FIELDS.map(x => image(x) + x.changes + ' [' + x.study + '](' + x.studyUrl + ').')]) {
    const words = part.replace(/\r/g, '').trim();
    if (!words || !list.includes(words)) throw Error('THIRD_PARTY_LICENSES.md lacks ' + (words.slice(0, 120) || 'a notice'));
  }
}

// Check the actual distribution, including the end of each notice.
// Refuse to ship a shortened notice even if its heading survives.
export function checkReaderCredits(readSource, readDistribution) {
  for (const [file, markers] of credits) {
    const source = readSource(file).replace(/\r/g, '');
    const site = readDistribution(file);
    const start = source.indexOf(markers[0]);
    const notice = source.slice(start).split(/\n#{1,2} /, 1)[0].trimEnd();
    if (start < 0 || !markers.every(marker => notice.includes(marker)) || !site.includes(notice)) {
      throw Error('Incomplete acknowledgement in ' + file);
    }
  }
}
