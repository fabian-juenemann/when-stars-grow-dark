# Two journeys through the Solar System

**Story** flies from the Sun past Mercury and Venus. As Earth comes into view, Europe already faces the camera and the Moon is visible beside it. After visiting Gaia, the camera heads out past Mars and the asteroid belt to the giant planets. Beyond Neptune it looks back at the Sun as the view opens onto the Milky Way.

**Deep Dive** approaches Earth from Neptune via Uranus, Saturn, Jupiter, the asteroid belt and Mars. After Europe and Gaia it cuts directly to the Galactic survey.

## Story at normal speed

The narrator names Mercury and describes Venus's clouds. The cue `s02_01` occupies 27.7 seconds from 01:08.800 to 01:36.500, within the 31 seconds of camera motion. The voice returns as Europe and the Moon come into view. “Earth. The little blue world we all call home.” After Gaia the narrator returns for the full 30 seconds of `s02_05`.

The [Story clock](src/story-score.js) converts saved positions to playback time. The planet times below mark the midpoints of the [planet labels](src/solar-clock.js). The spoken words can precede them.

| Story clock | View |
| --- | --- |
| 01:07.296 | Solar System |
| 01:13.800 | Sun |
| 01:20.900 | Mercury |
| 01:27.800 | Venus |
| 01:34.300 | Europe and the Moon |
| 01:38.311 | Close view of Europe |
| 02:10.119 | Lunar distance marker |
| 02:25.636 | Both viewing directions of Gaia |
| 02:56.733 | Departure from Gaia |
| 02:59.246 | Mars |
| 03:01.646 | Asteroid belt |
| 03:05.433 | Jupiter, its moons and the Great Red Spot |
| 03:10.646 | Saturn |
| 03:15.633 | Uranus |
| 03:20.471 | Neptune |
| 03:25.233 | Looking back at the Sun |
| 03:26.733 | Return to the Milky Way |

The homeward shot spans saved positions 28 to 44. Interpolation across the gaps around the cue gives 31.004 seconds on the Story clock. The outward shot spans positions 69.6 to 70. Deep Dive uses 28 to 44 for the approach and 44 to 70 for Earth and Gaia.

## Planetary data and orientation

[The planetary chart](src/solar-passage.js) uses two calculations from [JPL's approximate planetary positions, Table 1](https://ssd.jpl.nasa.gov/planets/approx_pos.html). Both dates are at noon in Barycentric Dynamical Time (TDB).

| Edition | Date | Julian date | Use |
| --- | --- | --- | --- |
| Story | 3 December 2018 | 2458456.0 | Homeward positions and outward distances from the Sun |
| Deep Dive | 19 January 1980 | 2444258.0 | Inward positions from Neptune to Earth |

For each planet, evaluate the six elements with their rates at `T = (JD_TDB − 2451545.0) / 36525`. Solve Kepler's equation and rotate into the J2000 ecliptic frame. Vectors are relative to the Sun in astronomical units (au). Earth denotes the Earth and Moon barycentre. JPL gives a nominal longitude error of 600 arcseconds for Saturn. For precise ephemerides use [JPL Horizons](https://ssd.jpl.nasa.gov/horizons/).

The dated charts put ecliptic north on the vertical axis by taking coordinates in the order `(Y, Z, X)`. A single rotation then aligns the barycentre with the Earth shot, preserving angles measured from the Sun. For planetary distance `r` in au, the display radius is `s × (36 + 115 × r^0.88)`. The Earth shot sets `s` to about 1.01031 in Story and 1.01158 in Deep Dive.

In Story, `galacticToChart` accounts for the Galactic scene's axes `(−X, Z, Y)`. It transposes [ESA Gaia's ICRS to Galactic matrix, equation 4.62](https://gea.esac.esa.int/archive/documentation/GDR3/Data_processing/chap_cu3ast/sec_cu3ast_intro/ssec_cu3ast_intro_tansforms.html) to recover equatorial directions. A rotation of −23.43928° about X reverses [JPL's J2000 obliquity correction](https://ssd.jpl.nasa.gov/planets/approx_pos.html). The sky then follows the chart's axis order and rotation.

## How the shots join

The [homeward camera](src/homeward.js) follows a cubic spline. Parallax carries the Moon towards the edge of the frame. The camera's position and motion match the start of the Europe shot. Both editions show [Gaia during its observing mission](SOLAR-LIGHT.md#earth-the-moon-and-gaia), independently of the planetary dates.

The [outward camera](src/outward.js) travels along a straight line. The film places Mars and each giant planet beside that line at its 2018 distance from the Sun. Their directions are staged. Saturn, for example, remains 10.04 au from the Sun. The asteroid belt is an illustrative strip of enlarged rocks. The camera keeps moving forwards as it turns past Neptune to centre the Sun at a chart distance of 128 au.

[Story times the moons and the Great Red Spot](SOLAR-LIGHT.md#story-moons-and-jupiter) to the camera. Explore restores its own layout around the nearby subject. Distant objects and the sky can shift.

The speed readout converts two camera positions back to au and divides their separation by the elapsed route time. The reading can exceed the speed of light. On both approaches to Earth, the readings blend into the close view between 78% and 96% of the route, reaching 4,800 km and 6.2 km/s at the cut. No spacecraft followed these routes.

## Checks

From the application directory, run the camera, timing and projection checks without a renderer.

```sh
node --test scripts/test-homeward.mjs scripts/test-homeward-projection.mjs scripts/test-mars-handoff.mjs
node --test scripts/test-outward.mjs scripts/test-solar-passage.mjs scripts/test-story-score.mjs
```
