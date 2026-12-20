export const readingFiles = [
  'SCORE.md', 'SOUND.md', 'SONIFICATION.md', 'DESI.md', '2MRS-SHAPES.md',
  'CLUSTERS.md', 'GALAXY-OBSERVATION.md', 'FLYBY-GALAXIES.md', 'LOCAL-GROUP.md', 'LIGHT-TRAVEL.md',
  'PLANCK-FIELD.md', 'Solar-Passage.md', 'SOLAR-LIGHT.md', 'PLANETS.md',
  'GIANTS.md', 'BLACK-HOLES.md', 'ALPHA-CENTAURI.md', 'NEBULAE.md',
  'ODDITIES.md', 'STAR-POSITIONS.md', 'STELLAR-SURFACES.md', 'STAGE-LIGHTING.md'
];

const internal = /^##[ \t]+(?:Checks|Verification|Reproducing|Reproduction|Volume rendering and checks)\b/;
const credits = new Map([
  ['DESI.md', ['## Licence and credit', '### Official DESI acknowledgements', '10.3847/1538-3881/ae4c43', 'listed funding agencies.']],
  ['2MRS-SHAPES.md', ['## Credits and terms', '10.26131/IRSA97', 'IRSA acknowledgement', 'HEASARC permits free use']]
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
