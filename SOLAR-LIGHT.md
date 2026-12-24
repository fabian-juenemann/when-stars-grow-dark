# Solar lighting and shadows

A crescent appears when only a sliver of the sunlit side faces the camera. An eclipse occurs when another body blocks sunlight. [NASA illustrates the umbra and penumbra](https://science.nasa.gov/moon/eclipses/). The film compresses distances and stages orbital phases, so its shadows cannot predict an eclipse on a calendar.

## What the camera shows

* Direct light follows the direction to the Sun as the camera moves, a planet tilts or a surface map rotates. Clouds and terrain affect local brightness.
* A moon can shade its planet and rings. The planet can shade the moon and rings. The main rings of Saturn and Uranus also attenuate sunlight reaching the planet and its moons. One radial profile controls both bands and shadows. [Cassini saw shadows through Saturn's C ring and the Cassini Division](https://science.nasa.gov/missions/cassini/strings-of-shadowy-rings-drape-saturn/).
* Orbiting moons keep one face towards their parent. [Triton follows a retrograde orbit](https://science.nasa.gov/neptune/moons/triton/). Pluto and Charon turn together. See [the image sources](PLANETS.md) for map coverage and artistic treatments.
* Night lights, aurorae, volcanic glow and reflected light can remain visible in shadow. Spacecraft and asteroids receive a little fill light. The model omits shadows between planetary systems, between pairs of moons and across the parts of a spacecraft. Only [Gaia](GAIA-SPACECRAFT.md) shades its own parts. The [size comparisons](GIANTS.md) have separate lighting.

## Story moons and Jupiter

The [outward flight](Solar-Passage.md) models 19 moons of Mars and the four giant planets. [The local model](src/solar-moons.js) expresses each moon's radius and orbital semimajor axis in units of its host's equatorial radius. Inputs come from JPL's [planet radii](https://ssd.jpl.nasa.gov/planets/phys_par.html), [satellite radii](https://ssd.jpl.nasa.gov/sats/phys_par/sep.html) and [mean elements](https://ssd.jpl.nasa.gov/sats/elem/sep.html). For shadows, each system uses its distance from the Sun on 3 December 2018 and the [nominal solar radius of 695,700 km](https://arxiv.org/pdf/1510.07674#page=3).

The orbits are circular. Starting angles separate the moons in the picture. The chosen orbital planes keep Iapetus and Triton in view. For barely resolved moons, a soft point adds light according to apparent area, phase and shadow. The moon's silhouette and shadow retain their local size.

Jupiter's Great Red Spot faces the camera in sunlight at 03:05.433. The primary map comes from [Hubble's observations on 27 June 2019](https://esahubble.org/images/heic1914b/). The [cloud model](src/solar-clouds.js) sets the storm's longitude for the shot, between the meridians facing the camera and the Sun. It moves nearby cloud bands at different rates and keeps the oval intact.

## Time and the daylight control

**Story** uses seconds within each flight to set the phases of the 19 moons. Each second advances orbital motion by `0.41354 / 500` days, about 71.5 seconds. Jupiter's map uses the same rate during the outward shot, so seeking restores the moons and storm together. Earth's Moon has a fixed illustrative phase.

**Deep Dive and Explore** use elapsed simulation time for moving moons and spacecraft. Each update adds at most 0.25 seconds. Seeking in the film leaves this clock in place. Pausing holds the orbits. Explore has a separate orbit control. Surface effects can continue while orbits are paused.

In Explore the eclipse card appears when the host blocks more than 5% of the sunlight reaching the selected moon's disc as seen from the Sun. The camera can see a different proportion in shadow. Ring shadows alone never trigger the notice.

During totality the countdown estimates when sunlight will first reach the limb, in model seconds. **Jump to daylight** advances the shared orbits until the whole moon clears the planet's shadow. This can take longer. Rotation and cloud motion advance by the same offset. The camera stays with the moon. The film position and both pause settings stay fixed. A camera on the night side can still see darkness.

## Shadow geometry

The calculation transforms the Sun into each planet's frame, accounting for flattening. Phobos and Deimos use rotated ellipsoids. A bounding test discards moons that cannot block sunlight reaching the planet or rings.

For a spherical blocker of radius `R` at distance `d` from the receiver, let `b` be the shortest distance from its centre to the ray through the centre of the Sun. Let `a` be the Sun's apparent angular radius. For a blocker between receiver and Sun, the tangent limits are

```text
h = R cos(a)
k = sqrt(d² − R²) sin(a)
```

| Condition | Direct light |
| --- | --- |
| `b ≥ h + k` | Full solar disc |
| `b ≤ h − k` | Total eclipse |
| `b ≤ k − h` | Annular eclipse |
| Between contacts | Partial eclipse |

Partial light uses projected circle overlap with a uniformly bright Sun. The calculation ignores small variations in the silhouette and multiplies the light fractions for simultaneous shadows. Ring shadows use one filtered opacity sample at the ring plane to approximate the finite solar disc.

For the selected moon, `getMoonLight` reports the projected area average as `visibility` and the centre sample as `centreVisibility`. It samples the sunward hemisphere along parallel rays, resolving Charon's narrow penumbra more finely. The eclipse card and daylight control use this average. The shader evaluates each surface point.

## Earth, the Moon and Gaia

Europe already faces the incoming Story camera. The Moon stays fully opaque. Parallax can carry it out of a narrow portrait frame while it remains visible on a wider screen. At 01:38.311 the camera and local frame turn together. The Moon keeps its orientation and its compressed distance in Earth radii across the cut. The direction of sunlight also matches. The close view treats sunlight as parallel.

[Gaia orbited L2](https://esoc.esa.int/content/gaia), about 1.5 million kilometres beyond Earth in the direction away from the Sun. The model places the enlarged spacecraft on a schematic Lissajous loop clear of Earth's shadow. It preserves [the 45° solar aspect angle and 106.5° separation of the viewing directions](https://www.esa.int/media/gaia-scanning-the-sky-en-338906) and accelerates the scan. [The Gaia spacecraft](GAIA-SPACECRAFT.md) lists the size of its parts and their sources.

[Observations ended on 15 January 2025](https://www.esa.int/media/esa-s-gaia-spacecraft-leaves-for-retirement-orbit). [ESA switched off Gaia on 27 March 2025](https://www.esa.int/ga/articles/about-us/directorates/operations/farewell-gaia-spacecraft-operations-come-to-an-end) after placing it in a retirement orbit around the Sun.

## Map loading and checks

The Jupiter flyby uses 512 by 256 pixel previews of Io, Europa, Ganymede and Callisto. Explore retains each preview until a larger image is ready. The lean profile keeps the previews. Visiting Pluto or Charon loads the pair together.

Run the checks from the application directory. They cover orbital phases, the Great Red Spot, shadow contacts, daylight controls, map loading and the transfer from Earth to Gaia.

```sh
node --test scripts/test-solar-light.mjs scripts/test-gaia-craft.mjs scripts/test-jupiter-spot.mjs
```
