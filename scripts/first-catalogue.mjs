// The stars of release 1.0.1 of the study, kept for the tests. The site itself ships the stars of release 2.0, see test-published-stars.mjs.
// Many checks were written against single stars of the first release, whose texts and curves have known answers. They go on using them.
const FIRST = ['manifest', 'walkable_1914_public', 'showcase_50_meta', 'lightcurves_1914', 'showcase_lightcurves'].map(name => name + '.json');
/** Where a data file lies for such a test. path: 'data/walkable_1914_public.json' or only the name of the file. */
export const firstData = path => {
  const name = String(path).replace(/^(?:\.\/)?data\//, '');
  return new URL((FIRST.includes(name) ? './first-catalogue/' : '../data/') + name, import.meta.url);
};
