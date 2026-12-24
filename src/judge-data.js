// Which stars may show "Judge for yourself". Shared by the page and by scripts/judge-entries.mjs.

/** Whether words written for one version of the study belong to the data that are loaded. Both are Zenodo records. */
const record = doi => String(doi ?? '').match(/\d+$/)?.[0] ?? '';
export const sameRelease = (written, manifest) => !!record(written) && record(written) === record(manifest?.doi);
/** The stars of this release that may show the button. */
export const offeredStars = manifest => new Set((Array.isArray(manifest?.judge?.stars) ? manifest.judge.stars : [])
  .filter(row => sameRelease(row?.record, manifest)).map(row => String(row.gaia)));
