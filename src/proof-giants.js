// How the subjects of the size comparison are known. GIANTS.md holds the sizes, the
// sources and the limits of each. Jupiter, Earth and the Sun speak through their maps.
import { FROM, drawn, measured, supposed } from './proof-sources.js';

const page = (label, url) => ({ label, url });
const SIZE = { note: 'The size is measured, the look is drawn.' };
const MODEL = { note: 'Light paths are calculated. The colours and the gas are chosen.' };

export const GIANTS = {
  hatp67b: drawn('HAT-P-67 b', page('Wang et al. 2025', 'https://doi.org/10.3847/1538-3881/adcec9'), SIZE),
  rigel: drawn('Rigel', page('Moravveji et al. 2012', 'https://arxiv.org/pdf/1202.1836#page=2'), SIZE),
  antares: drawn('Antares', page('Ohnaka et al. 2013', 'https://www.aanda.org/articles/aa/pdf/2013/07/aa21063-13.pdf#page=5'), SIZE),
  betelgeuse: drawn('Betelgeuse', page('Joyce et al. 2020', 'https://arxiv.org/abs/2006.09837'), SIZE),
  vycma: drawn('VY Canis Majoris', page('Wittkowski et al. 2012', 'https://arxiv.org/abs/1203.5194'), SIZE),
  stephenson2_18: drawn('Stephenson 2-18', page('Fok et al. 2012', 'https://arxiv.org/pdf/1209.6427'), { note: 'The size is an uncertain estimate, the look is drawn.' }),
  sgra: drawn('Sagittarius A*', [FROM.eht, page('GRAVITY stellar orbits', 'https://arxiv.org/abs/2112.07478')], MODEL),
  m87: drawn('M87*', page('EHT results 2019', 'https://www.eso.org/public/news/eso1907/'), MODEL),
  ton618: drawn('TON 618', page('Ge et al. 2019', 'https://arxiv.org/pdf/1903.08830'), MODEL),
  phoenixa: supposed('Phoenix A*', page('Brockamp et al. 2016', 'https://arxiv.org/pdf/1509.04782'), { note: 'This is an extreme case from a model. The mass has not been measured.' }),
  tarantula: measured('the Tarantula Nebula in infrared light', page('Webb NIRCam mosaic', 'https://esawebb.org/images/weic2212a/')),
  condor: measured('the Condor Galaxy', page('NASA composite', 'https://science.nasa.gov/photojournal/dwarf-galaxy-spotted/'), { note: 'Ultraviolet and infrared light have colours that the eye cannot see.' }),
  ic1101: drawn('IC 1101', page('Uson, Boughn and Kuhn 1991', 'https://adsabs.harvard.edu/pdf/1991ApJ...369...46U'), SIZE),
  alcyoneus: drawn('the radio jets of Alcyoneus', page('Oei et al. 2022', 'https://www.aanda.org/articles/aa/pdf/2022/04/aa42778-21.pdf'), SIZE),
  porphyrion: drawn('the radio jets of Porphyrion', page('Oei et al. 2024', 'https://doi.org/10.1038/s41586-024-07879-y'), SIZE),
  quipu: measured('the galaxies and clusters of Quipu', [page('Böhringer et al. 2025', 'https://doi.org/10.1051/0004-6361/202453582'), FROM.twoMrs], { note: 'Which of them belong together is uncertain.' }),
  sloan: measured('the galaxies and clusters of the Sloan Great Wall', [page('Einasto et al. 2010', 'https://www.aanda.org/articles/aa/pdf/2010/14/aa15165-10.pdf#page=4'), FROM.desi], { note: 'Which of them belong together is uncertain.' }),
  hercrb: supposed('a wall of galaxies in Hercules', page('Horváth et al. 2014', 'https://arxiv.org/abs/1401.0533'), { note: 'Tests disagree on whether this structure exists.' })
};

export const REFERENCES = {
  guides: drawn('the lines and dots for comparison'),
  orion: measured('the Orion Nebula in infrared light', page('NASA Spitzer', 'https://science.nasa.gov/photojournal/the-sword-of-orion/')),
  mw: drawn('the Milky Way', page('Width of the Milky Way, NASA', 'https://science.nasa.gov/photojournal/dwarf-galaxy-spotted/')),
  m31: drawn('Andromeda', page('Width of Andromeda, NASA', 'https://science.nasa.gov/missions/hubble/hubble-zooms-into-the-rosy-tendrils-of-andromeda/')),
  lg: drawn('the Local Group', page('Local Group guide, NASA', 'https://imagine.gsfc.nasa.gov/features/cosmic/local_group_info.html')),
  obs: measured('the first light of the Universe', FROM.planck, { note: 'The first light is shown in false colours.' })
};
