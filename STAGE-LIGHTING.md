# Light and line of sight in a star study

The viewing controls move the observer. The recorded light curve stays on its original line of sight. A companion may cross the host in the reference view and appear beside it or behind it after a turn. In the neutral study the translucent guide represents a possible blocked area. It does not identify a planet. Records marked as active galactic nuclei omit that guide and the stellar brightening shell.

## What the model computes

[The stage](src/scene-hypotheses.js) uses the reference camera direction, including the offset for the reading panel, to place a crossing. The orbit stays fixed as the user turns the camera. A single illustrated planetary passage shows an open arc. Periodic models show a complete orbit.

The solid surfaces use depth testing. For two spherical bounds, each apparent angular radius is `asin(radius / distance)`. The angle between the two rays from the eye gives the separation of the centres. First contact occurs at the sum of the angular radii. One disc fits inside the other at their absolute difference. Between those limits a smooth weight adjusts the diffuse glow. It is an approximation for the atmosphere and corona. It is never used as a measured flux or a fitted eclipse depth.

The planet, its atmosphere, the rings, the debris and the dust use the host's world position. The planet's transition from daylight to darkness accounts for the apparent size of the star. [The ring material](src/star-assets.js) uses the same source position and radius for both directions of shadowing. In close binaries the warmer facing regions follow the line joining the two stars. Synchronously rotating stars keep the same face towards each other.

The ring illustration mixes 76 per cent of the photosphere colour with 24 per cent of the chosen dust tint. The automatic camera fits the angular extent of the host and the outer ring at the closest automatic zoom. It adjusts the aim and, if necessary, moves the eye along the existing sightline to the host. In a portrait study with a panel below the star, [the interface](src/hud.js) supplies the free height. The camera fits each edge of the tilted ring within that space using the final field of view and the scale applied by [the engine](src/engine.js). A manual close view can still crop the system.

A freely rotating host keeps the same rotation rate when the illustration changes. Rotation follows the event phase for the spotted star, the local flare and the synchronously rotating binaries.

Orbital scales, inclinations, velocities, colours, scattering and dust coverage are illustrative. The transit model adjusts the displayed planetary radius for perspective and the depth of the dip. That radius is unsuitable for estimating a physical size. The apparent dark area comes from material between the observer and the luminous star. No transit shadow is painted onto an emitting photosphere. Where a supplied colour channel is absent, the dust model uses neutral attenuation from G.

## Reproducible checks

Run `node --test scripts/test-stage-lighting.mjs` from the application directory. [The tests](scripts/test-stage-lighting.mjs) use Three.js objects without creating a graphics context. They compare apparent contact using tangents, test the two camera directions, exercise the three filters, move the scene origin and check each study with a frozen sample of its flux. They check the ring framing and manual zoom at five screen sizes, free rotation across nine illustrations, one complete turn of the spotted star and the position of the outburst at a fixed time.

For visual inspection, disable automatic tracking and compare the same instant at camera yaw 0, a quarter turn and a half turn. Repeat in portrait orientation.

| Model | Phase | Reference view |
| --- | --- | --- |
| White dwarf debris | 0.49 | The leading fragment crosses the white dwarf. |
| Planetary transit | 0.50 | The planet is in front. At phase 0 or 1 of a full orbit it is behind. |
| Ringed companion | 0.50 | The companion and inclined rings cross the star. |
| Plateau eclipse | 0.55 to 1 | The giant hides the hot companion. Turning around reveals the companion and restores its corona. |
| Close binary | 0.25 and 0.75 | The stars illuminate their facing hemispheres. |

These are geometry checks. They do not measure graphics performance or the accuracy of radiative transfer.
