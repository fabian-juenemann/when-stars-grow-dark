// A few reliable parallaxes with distinct light curves make the study visible
// before the visitor opens the full list. Indices are the public showcase keys.
// These are reading cues, not spectral classifications or star names.
const featured = new Map([
  [6,  { label: 'Dips a month apart', order: 0 }],
  [10, { label: 'A storm of dips', order: 1 }],
  [37, { label: 'Flickering in the dip', order: 2 }],
  [32, { label: 'Three slow swells', order: 3 }]
]);
// Newer data name their own few stars for the map, so nothing here depends on a number.
export const discoveryPick = star => !star?.isShowcase ? undefined : star.map_label ? { label: star.map_label, order: star.map_order } : star.plain_en ? undefined : featured.get(star.showcase_index);

// Keep the two Clouds out of the foreground disc. The film pull-out and
// the gate use the same end pose, including when a phone is held upright.
const portrait = Object.freeze([1.32,-1.38,2.1,.12,-.70,-.34]);
const wide = Object.freeze([1.93,1.08,.27,.27,-.23,-.33]);
export const discoveryView = aspect => aspect < .93 ? portrait : wide;
