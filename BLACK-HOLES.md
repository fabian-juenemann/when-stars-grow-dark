# Reading the black hole close views

Open Sagittarius A\* in Explore and tilt the view towards the plane of the gas. Part of the far side remains visible above and below the centre. Then open Gaia BH1 and follow the companion. Its light can split into two images, stretch into arcs or pass across the dark centre. A complete Einstein ring requires close alignment.

These are interactive models of external reference objects. They add no detections to the dip catalogue.

## What the observations show

**Sagittarius A\*.** The Event Horizon Telescope observed at a wavelength of 1.3 mm in April 2017. Its analysis found a broad ring of radio emission with a diameter of 51.8 ± 2.3 microarcseconds at 68% credibility. The ring measures the distribution of light from the gas. The event horizon itself emits no such light. See [EHT results I](https://eventhorizontelescope.org/publications/first-sagittarius-event-horizon-telescope-results-i-shadow-supermassive-black-hole) and [IV](https://eventhorizontelescope.org/publications/first-sagittarius-event-horizon-telescope-results-iv-variability-morphology-and).

The adopted mass of 4.2996 million solar masses (about 4.3 million) and distance of 8,275.9 parsecs (about 27,000 light-years) come from the [GRAVITY Collaboration (2024) orbit fit](https://arxiv.org/abs/2409.12261), matching the stellar orbits below. Neither value sets the magnification of this close view.

**Gaia BH1 to BH26.** Gaia followed the motion of the visible stars. The high-confidence sample includes binaries with giants, hot subdwarfs and a white dwarf. The selection favours systems with measurable orbital motion and a massive unseen secondary. See [ESA Gaia DR4 section 24.7](https://gea.esac.esa.int/archive/documentation/GDR4/Gaia_archive/chap_cu9pvp/sec_cu9pvp_dpacp225/) and [Gaia Collaboration, table 1 and section 4.3](https://arxiv.org/pdf/2612.04279). A possible X-ray counterpart of BH10 has an uncertain origin. The model omits a luminous accretion disc in all 26 systems.

The existing context rows in [esa-context.js](src/esa-context.js) represent the `confidence_level = 1` selection of [gaiadr4.bh_two_body_orbit](https://gea.esac.esa.int/archive/documentation/GDR4/Gaia_archive/chap_datamodel/sec_dm_performance_verification/ssec_dm_bh_two_body_orbit.html). Credit ESA/Gaia/DPAC. The [archive record](https://gaia.aip.de/metadata/gaiadr4/bh_two_body_orbit/) gives [DOI 10.17876/gaia/dr.4/126](https://doi.org/10.17876/gaia/dr.4/126) and [CC BY-NC 3.0 IGO](https://creativecommons.org/licenses/by-nc/3.0/igo/). The renderer imports no new catalogue rows, images or external shader code.

## What is rescaled

The catalogue supplies ICRS right ascension and declination in degrees at the Gaia reference epoch. The app converts these directions to Galactic longitude and latitude. They orient an illustrative background in the neutral view. The distant stars and dust are procedural. The camera can turn independently. The lens calculation uses no parallax distances. Distances from direct parallax inversion can differ from those obtained using the bias correction in the Gaia paper.

In the binaries, the published period in days guides the display speed and separation. The estimated mass in solar masses and the extent of the orbit guide framing. The star's colour and radius illustrate its class. The model solves Kepler's equation using 46% of the tabulated eccentricity to keep the enlarged star clear of the black hole. Its orbital plane and phase are illustrative. No conjunction or transit time is predicted.

For example, the relative orbit of Gaia BH1 has a semi-major axis of about 1.35 au from a period of 185.425 days and masses of 8.69 and 0.93 solar masses. The Schwarzschild radius of the dark component is about 25.7 km. That places the real semi-major axis near 7.9 million Schwarzschild radii. The display compresses it to about 6.1. The calculation uses Kepler's third law and [JPL constants](https://ssd.jpl.nasa.gov/astro_par.html).

## What is calculated

[The renderer](src/black-hole-stage.js) uses a static observer at 24 Schwarzschild radii and an optical zoom. With the Schwarzschild radius as the unit length, the event horizon is at 1, the photon sphere at 1.5 and the innermost stable circular orbit at 3. The critical impact parameter is `sqrt(27) / 2`. Foreground light can reach the observer even along a direction that would otherwise end at the horizon. See [Gralla, Holz and Wald](https://arxiv.org/abs/1906.00873) on the distinction between the shadow and emission features.

For impact parameter `b`, radius `r` and angle `phi` around the centre, each light path obeys

```
y = b / r
d²y / dphi² = 1.5 y² / b - y
b = 24 sin(view angle) / sqrt(1 - 1/24)
```

The app integrates this equation once by fourth-order Runge-Kutta, with 24 steps per radian and 385 sample directions concentrated around the capture boundary. The close view and the scale comparison share the resulting path texture. Precomputation follows the general approach of [Bruneton](https://arxiv.org/abs/2010.08735). The close view also stores the exit directions and gas samples. Total texture payload including noise is 227,578 bytes in the standard profile and 215,258 bytes in the lean profile, excluding driver overhead and CPU copies.

The stellar image uses a local approximation to the ray's distance from the companion. Only the background and companion supply light in dormant systems. The path texture for stellar images and equatorial crossings covers eight radians. The sky and gas tables can follow longer paths. On the escaping side, the last unresolved winding is clamped within 0.000005 radians of the critical viewing angle.

For Sagittarius A\*, the model combines a translucent gas volume with finer structure at equatorial crossings. It uses five or seven samples per radial branch, a fading inner flow, approximate gravitational redshift and Doppler brightening. The warm colours, viewing angle, texture, opacity and time scale are illustrative. [NASA's visualisation](https://svs.gsfc.nasa.gov/13326/) explains the change of appearance with viewing angle. The [EHT model comparison](https://arxiv.org/abs/2311.08680) disfavours zero spin. The spherical approximation here omits spin, magnetic evolution, light travel delays and full radiative transfer.

## The stars around Sagittarius A\*

Choose **Star orbits** or scroll outwards. The view pulls back without a cut from the gas to the orbits of 25 stars. In the close view, half the height of the picture spans about 0.7 times the distance from Earth to the Sun. Among the stars it spans about 2,150 times that distance. The widest orbits reach beyond the edge at first. Zooming out brings all 25 stars into the free part of the window beside or above the card. The picture shrinks further than the zoom alone where that part is narrow, and the bar states the height that results. Going further out leaves for the Milky Way. The scale of the dive changes evenly in its logarithm. The observer distance of the lens model stays fixed, so its picture shrinks as a whole. The gas fades into a point once it is about 45 times smaller. The empty space between the black hole and the nearest orbit is real.

| Source | Stars | Licence |
|---|---|---|
| GRAVITY Collaboration 2024, "Improving constraints on the extended mass distribution in the Galactic Center with stellar orbits", [arXiv:2409.12261](https://arxiv.org/abs/2409.12261) | S2, S29, S38, S55, mass and distance of the black hole | CC BY 4.0 |
| Abd El Dayem and colleagues 2026, on the star S301 and the spin of Sgr A\*, [arXiv:2607.12664](https://arxiv.org/abs/2607.12664) | S301, both solutions | CC BY 4.0 |
| von Fellenberg and colleagues 2022, "The young stars in the Galactic Center", [arXiv:2205.07595](https://arxiv.org/abs/2205.07595) | S1, S4, S5, S6, S8, S9, S12, S13, S14, S18, S19, S22, S31, S33, S42, S60, S67, S71, S83, S175 | CC BY 4.0 |

[The orbit module](src/galactic-centre-orbits.js) holds the published elements: size in milliarcseconds or period in years, eccentricity, three angles in degrees and the time of closest passage in decimal years. The black hole has 4.2996 million solar masses at 8,275.9 parsecs. Sizes of the 20 young stars follow from their periods, because the printed sizes are rounded to 0.01 arcseconds. The selection covers the stars in that table with periods under about 470 years.

Positions solve Kepler's equation in double precision. North is up, east is on the left and the camera starts on the line of sight from Earth. [The tests](scripts/test-galactic-centre-orbits.mjs) compare the extent of the orbits of S2, S38 and S55 with the vector paths in the published figure. They agree to 0.0003 arcseconds. S2 passes at about 120 times the distance from Earth to the Sun with about 7,750 km/s. Its velocity along the line of sight swings from about +4,000 to -1,900 km/s. S301 reaches about 25,600 km/s in this simple model. Its paper gives 25,000 km/s.

The clock runs from 1992 to 2060 and one second covers about seven months. It starts in 2015.9 during the last second of the pullback, so S2 passes the black hole about three seconds after the orbits fill the view. A year set by hand stays for a moment before the clock goes on. With reduced motion the stars stand still until the visitor presses play. The camera then holds still as well. Otherwise it sways slowly by up to 24 degrees, starting on the line of sight.

**Limits**

- The camera stands about 6,250 times the distance from Earth to the Sun away from the black hole instead of 27,000 light-years. Perspective therefore enlarges the near side of an orbit and shrinks its far side. A telescope sees no such difference.
- Orbits are closed ellipses. The orbit of S2 turns by 12.1 arcminutes per revolution in general relativity, which is too small to see here. Forces between the stars are left out.
- Every position shown is calculated from a fitted orbit, also for years with observations. The fit for S2 uses measurements from 1992 to 2022 and the bar marks later years as a forecast. Uncertainties grow for stars with long periods, of which only a short arc has been observed. S5, S6, S8, S22, S33 and S67 do not pass the black hole between 1992 and 2060.
- Observations of S301 allow two orbits that mirror each other along the line of sight. The dotted line shows the second one.
- Dots are far larger than the stars. Their size grows slowly with infrared brightness where the sources above list one. Other stars share one size. Blue-white stands for the spectral type B of the young stars. S301 matches a star of type F. S38 and S55 are drawn in a neutral tone. Dust hides all of them in visible light.
- Trails fade over a few years and are a drawing aid. The background sky is illustrative.

## Numerical check for a renderer port

A CPU check compared the exit direction in the half-precision texture with independent integration of the radial equation. It used linear interpolation of the stored sine and cosine and compared angles modulo a full turn. Errors below are in radians. They describe the sampled ray table before GPU filtering and say nothing about the accuracy of the gas model.

| Distance above the critical impact parameter in Schwarzschild radii | Rays | Median absolute error | 95th percentile | Largest error |
|---|---|---|---|---|
| 0.000125 to 0.01 | 700 | 0.000503 | 0.001855 | 0.002868 |
| 0.01 to 21.8 | 1,750 | 0.000062 | 0.000274 | 0.000443 |

For each interval between consecutive values in `[0.000125, 0.001, 0.01, 0.05, 0.5, 2, 8, 21.8]`, take 350 equally spaced midpoints and add the critical impact parameter. Find the turning inverse radius `q` by bisecting `q² (1 - q) = 1 / b²` on `[0, 2/3]`. Substitute `u = q (1 - t²)` to remove the singularity at the turn. Integrate the following expression from zero to one and from zero to `sqrt(1 - 1/(24 q))` using Simpson's rule with 1,024 subintervals each. The two integrals add to the exit angle.

```
2 sqrt(q) / sqrt(q + u - q² - q u - u²)
```
