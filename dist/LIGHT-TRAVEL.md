# How long has the light been travelling?

The clock describes the light arriving at Earth today. Moving the Explore camera does not change it. For example, light from Pandora's Cluster has travelled for about 3.6 billion years. As space expanded, the separation grew. In the model the cluster is now about 4.11 billion light-years away.

## Use in Explore

Call `lightTravel(id)` when a visitor selects a named destination. It returns a card with `heading`, `text`, `time`, `distance`, `method`, `redshift` and `sources`. Each source has a label and URL. Unknown targets, empty regions and geometric midpoints return `null`. Only cards based on a published redshift return a numeric `redshift`.

* **Local** uses a rounded published distance. One light-year corresponds to roughly one year of travel here. Stellar distances are especially useful where a galaxy's own motion overwhelms the expansion signal. Examples include [Andromeda](https://arxiv.org/abs/1211.2638), [Triangulum](https://arxiv.org/abs/2304.00037) and [Local Group dwarfs](https://arxiv.org/abs/1204.1562). The [Virgo](https://arxiv.org/abs/astro-ph/0702510) and [Fornax](https://arxiv.org/abs/0901.1138) clocks use Hubble surface brightness fluctuations. Their redshift based map positions can differ.
* **Redshift** uses a named source, often a cluster in [MCXC](https://heasarc.gsfc.nasa.gov/W3Browse/rosat/mcxc.html). Abell 1750 represents one part of the Sloan Great Wall. [RXCJ0454.8−1806](https://www.aanda.org/articles/aa/pdf/2025/03/aa53582-24.pdf#page=14) represents one cluster in Quipu. The clock for GRB 090902B applies only to the burst. It gives no evidence for a proposed wall. [Euclid](https://arxiv.org/html/2502.06505v1) measured the foreground lens NGC 6505 at z = 0.04243. Its map position comes from an earlier survey. The background source has a different redshift.
* **Estimate** uses `estimateTravel(row.distanceMly)` only when `row.distanceKind === 'comoving'`. The compact galaxy map retains rounded positions, including tracers from [DESI DR1](https://data.desi.lbl.gov/doc/releases/dr1/#large-scale-structure-catalogs). This calculation cannot recover an observed spectrum or redshift. Never pass scene coordinates, camera ranges or distance moduli. The supported range extends from 1,000 light-years to the model distance at z = 6. The microwave background lies outside its scope.

## Calculation

Follow [Hogg's radial comoving distance](https://ned.ipac.caltech.edu/level5/Hogg/Hogg4.html) and [lookback time](https://ned.ipac.caltech.edu/level5/Hogg/Hogg10.html) with the survey's flat [Planck](https://arxiv.org/abs/1807.06209) approximation. H₀ is 67.4 km s⁻¹ Mpc⁻¹, Ωm is 0.315 and ΩΛ is 0.685. Radiation is neglected. Today's separation is the radial comoving distance at scale factor one. The time integral includes an extra factor of 1 / (1 + z).

The module integrates over the square root of the scale factor with 32 Simpson intervals. For a selected catalogue row it inverts the distance with up to five Newton steps. Results are rounded for display. Local motion, catalogue precision and model choices limit their accuracy.

Run `node scripts/test-light-travel.mjs` offline to compare against direct integration in redshift and the analytic age difference in the same model.
