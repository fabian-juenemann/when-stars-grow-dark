// Editorial subjects, not classifications of an object's physical nature.
// An entry may discuss an unconfirmed candidate. Its evidence label still applies.
// The three rank lists refer to Landmarks, Images and Findings and ideas, in that order.
// No new index or network work until the reader opens Field notes.
let subjects;
export function fieldTopics() {
  if (subjects) return subjects;
  subjects = [];
  function topic(id, name, aliases, landmarks, images, ideas) {
    const terms = [name.toLowerCase(), ...aliases.split('|')];
    subjects.push({ id, name, group, terms, landmarks, images, ideas });
  }
  let group;

  group = 'Stars and their light';
  topic('stars', 'Stars', 'star|stern|sterne',
    [1,2,3,4,5,6,7,8,9,10,11,14,15,16,17,18,19,20,21,22,23,25,26,27,28,30,35,36,37,41,42,89,97],
    [1,2,3,4,5,6,8,9,10,11,13,14,16,17,34,39,41,43,49,51,52,55,57,71,73],
    [1,2,3,4,5,6,7,8,11,12,14,16,19,20,23,24,26,27,28,29,30,31,32,33,37,38,46,47,49,50,51,52,62,63,64,65,68,70,77,78,91,94]);
  topic('dimming', 'Dimming stars', 'dimming|dips|dimming star|fading stars|vanishing stars|verblassende sterne',
    [1,2,3,4,5,6,7,8,9,10,11,18,35],
    [1,2],
    [1,3,4,6,7,8,12,23,26]);
  topic('eclipses', 'Eclipses and transits', 'eclipse|eclipses|transit|transits|occultation|occultations|finsternisse',
    [3,9,12],
    [],
    [2,6,7,8,9,10,12,13,15,17,18,21,23,41,54,55]);
  topic('changing', 'Changing stars', 'variable stars|variable star|variables|changing star|stellar variability',
    [1,2,3,4,5,6,7,8,9,10,11,18,19,20,22,23,35,36,80],
    [1,2,3,4,6,10,11],
    [1,3,4,7,8,12,14,16,20,23,24,26,27,28,29,49,63,64,65,78]);
  topic('birth', 'Newborn stars', 'newborn star|young stars|star formation|stellar nurseries|star birth|forming stars|sternentstehung',
    [13,16,26,27,28,29,30,31,34,56,57,58,59,62,68,70,72,75,76],
    [8,17,20,21,31,33,40,46,55,62,63,68,70,72,76,78,80,94],
    [46,47,49,50,51,52,53]);
  topic('supernovae', 'Supernovae', 'supernova|supernovas|exploding stars',
    [39,40,51,52,55,80,86,87,95],
    [12,19,22,28,92,95,96],
    [25,39,79]);
  topic('white-dwarfs', 'White dwarfs', 'white dwarf',
    [5,9,20,47,49],
    [41,71],
    [2,4,30,31,33]);
  topic('neutron-stars', 'Neutron stars', 'neutron star|neutronensterne',
    [24,40,50],
    [22,54,90,93],
    [40,41,42,44,45,67]);
  topic('star-clusters', 'Star clusters', 'star cluster|stellar clusters|sternhaufen',
    [44,45,47,48,54,58,59,66,67,70,72,75,90,91],
    [20,30,41,68,83,87,94],
    [36,75,91]);
  topic('nebulae', 'Nebulae', 'nebula|nebulas|nebel',
    [28,29,31,32,33,34,36,38,40,49,52,56,57,58,59,62],
    [11,17,20,22,23,27,31,33,35,37,40,44,47,54,55,57,60,62,63,66,70,71,76,80,87],
    [46,52,53,76]);
  topic('dust', 'Gas and dust', 'cosmic dust and gas|interstellar matter',
    [2,3,4,5,13,14,15,17,18,19,21,22,23,24,25,26,27,28,29,30,32,33,34,35,36,37,38,39,40,49,52,57,62,68,69,71,72,73,74,79],
    [2,3,5,7,8,9,11,14,17,20,21,23,26,27,28,31,32,33,35,37,39,40,44,47,48,49,52,53,55,57,60,63,66,67,70,72,74,76,79,80,86,87,88,96,98],
    [1,3,4,6,7,21,23,24,26,38,46,47,48,49,50,51,52,53,64,74,85]);

  group = 'Planets and moons';
  topic('planets', 'Planets', 'planet|planeten',
    [6,12,16,26],
    [45,50,59,85,89],
    [7,9,10,13,17,18,21,23,48,54,57,76]);
  topic('other-worlds', 'Exoplanets', 'exoplanet|extrasolar planets|planets around other stars|exoplaneten',
    [6,12,16,26],
    [45,50,59],
    [7,9,10,13,17,18,21,23,48,76]);
  topic('moons', 'Moons', 'moon|monde',
    [],
    [89],
    [54,58,59,60]);
  topic('solar', 'Solar System', 'solar system objects|our solar system|sonnensystem',
    [],
    [29,85,89],
    [15,54,55,56,57,58,59,60,61,98]);
  topic('discs', 'Dusty discs', 'dusty disc|dusty disk|dusty disks|dust disc|dust discs|dust disk|dust disks',
    [3,13,14,15,16,17,25,26,27],
    [8,21,39,45,49,59,72,73],
    [12,46,47,49,50,51,53]);

  group = 'Galaxies and black holes';
  topic('galaxies', 'Galaxies', 'galaxy|galaxie|galaxien',
    [53,60,61,63,64,65,68,69,70,71,72,73,74,75,76,77,79,80,81,88,90,91,96,97,98,99],
    [7,15,18,26,36,38,42,43,48,53,58,64,65,67,69,74,75,78,81,82,86,88,94,97,98],
    [34,35,74,75,80,81,83,89,90,91,92,97]);
  topic('milky-way', 'The Milky Way', 'milky way|milchstrasse|milchstraße',
    [43,45,46,53,65],
    [7,13,14,18,25,32,35,77,90,93,96],
    [34,35,36,37,63,70,71,72]);
  topic('galaxy-clusters', 'Galaxy clusters', 'galaxy cluster|clusters of galaxies|galaxienhaufen',
    [79,82,83,84,85],
    [24,61,75,84,91,100],
    [75,92]);
  topic('black-holes', 'Black holes', 'black hole|blackhole|blackholes|schwarzes loch|schwarze locher',
    [41,42,43,44,78,83],
    [1,13,14,25,56,77],
    [22,26,32,45,66,68,69,70,71,72,73,93]);
  topic('quasars', 'Quasars', 'quasar|qso|qsos|quasare',
    [92,94],
    [],
    [74,85,88]);
  topic('radio', 'Radio bursts', 'radio burst|fast radio bursts|fast radio burst|frbs|frb',
    [50,67,88],
    [64],
    [42,43,82]);

  group = 'The wider Universe';
  topic('lensing', 'Gravitational lenses', 'gravitational lensing|gravitational lens|lensing|lenses|gravitationslinsen',
    [81,82,85,86,87,89,90,91,92],
    [19,51,58,84,100],
    [2,11,22,25,33,77,80,81,92,96]);
  topic('waves', 'Gravitational waves', 'gravity waves|gravitational wave|gravitationswellen',
    [],
    [],
    [45,66,67]);
  topic('cosmic-web', 'Cosmic web', 'the cosmic web|cosmic filaments|large scale structure|kosmisches netz',
    [93,94],
    [61],
    [83,84,85]);
  topic('early', 'Early Universe', 'the early universe|cosmic dawn|fruhes universum',
    [89,90,91,94,95,96,97,98,99,100],
    [43,51,67,99],
    [77,87,88,89,90,91,92,93,94,95,96]);
  topic('cosmos', 'The Universe', 'cosmology|universe|cosmos|kosmos',
    [80,82,87,93,100],
    [61,82,99,100],
    [78,79,81,82,83,84,85,86,94,95,96,97,99,100]);
  topic('measure', 'Measuring the sky', 'observing|measurements|observing the sky',
    [23,24,53,80,86,87],
    [4,6,7,32,82,93],
    [5,11,15,19,22,25,27,28,29,33,37,54,62,63,71,78,79,82,83,84,97,99,100]);
  return subjects;
}
