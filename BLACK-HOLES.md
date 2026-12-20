# Reading the black hole close views

Open Sagittarius A\* in Explore and tilt the view towards the plane of the gas. Part of the far side remains visible above and below the centre. Then open Gaia BH1 and follow the companion. Its light can split into two images, stretch into arcs or pass across the dark centre. A complete Einstein ring requires close alignment.

These are interactive models of external reference objects. They add no detections to the dip catalogue.

## What the observations show

**Sagittarius A\*.** The Event Horizon Telescope observed at a wavelength of 1.3 mm in April 2017. Its analysis found a broad ring of radio emission with a diameter of 51.8 ± 2.3 microarcseconds at 68% credibility. The ring measures the distribution of light from the gas. The event horizon itself emits no such light. See [EHT results I](https://eventhorizontelescope.org/publications/first-sagittarius-event-horizon-telescope-results-i-shadow-supermassive-black-hole) and [IV](https://eventhorizontelescope.org/publications/first-sagittarius-event-horizon-telescope-results-iv-variability-morphology-and).

The mass of about 4.3 million solar masses agrees with [GRAVITY observations of several stellar orbits](https://arxiv.org/abs/2112.07478). The approximate distance of 26,670 light-years agrees with the earlier [S2 orbit fit](https://arxiv.org/abs/1904.05721) of 8,178 parsecs. The fits differ slightly. Neither value sets the magnification of this close view.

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
