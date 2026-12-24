# Galaxy light during the opening flight

The Story camera crosses the existing survey field. Galaxy positions, aperture sizes and draw ranges come from the same buffers as Explore. The camera moves through a compressed map, so distances between galaxies on screen do not give physical separations. [The survey projection](CLUSTERS.md) and [the shape table](2MRS-SHAPES.md) explain the two scales and their limitations.

## Identifying the galaxies

The [2MRS table at NASA HEASARC](https://heasarc.gsfc.nasa.gov/W3Browse/catalog/twomassrsc.html) gives positions and velocities. Applying the same projection and bounded Virgo correction as `scripts/build-2mrs-shapes.mjs` reproduced the three packed coordinate words for each row below. These are identification checks. The precise screen positions change with the camera, so some examples can lie outside the frame.

| RGAL row | 2MASS designation | Velocity in km/s | Packed X, Y, Z |
| --- | --- | ---: | --- |
| 72726 | J12301743+1219428 | 1349 | -218, 3376, -917 |
| 72682 | J12320619+1110351 | 1342 | -277, 3353, -959 |
| 72468 | J12324558+0006541 | 1128 | -590, 2945, -1407 |
| 72915 | J12362080+2559146 | 1230 | 144, 3659, -176 |
| 72566 | J12215494+0428249 | 1566 | -370, 3394, -1445 |
| 72318 | J12395949-1137230 | 1024 | -934, 2433, -1723 |

NGC 4478, row 72726, has a compact stellar disc inside its elliptical body. [The Hubble analysis, Table 1](https://pure.port.ac.uk/ws/portalfiles/portal/2024638/753.full.pdf#page=5) fitted a scale length of 40.5 pc at an assumed 12.6 Mpc. This corresponds to about 0.66 arcsec. Its scale length is less than one pixel at the profile resolution used here. The model keeps its compact light within the central profile.

[NGC 4503](https://simbad.cds.unistra.fr/simbad/sim-id?Ident=NGC4503), row 72682, has numerical type 1 in 2MRS. [ATLAS3D, Paper I](https://uhra.herts.ac.uk/id/eprint/2595/1/905392.pdf#page=11) and [the Spitzer S4G atlas, galaxy 820](https://www.oulu.fi/astronomy/S4G_STRUCTURES/atlas_8.html) classify it as lenticular. Story uses the lenticular light profile when both the row and packed coordinates match. The published 2MRS record remains unchanged.

## How light is represented

The existing 2MASS Ks aperture sets the projected size. The JHK fit gives the apparent axis ratio and position angle. A single projected ellipse leaves the intrinsic thickness and the near side uncertain. Warm central populations, cooler outer discs and dust absorption are visual models. The [Hubble view of NGC 4517](https://esahubble.org/images/potw1330a/) and [detail of the disc of NGC 4565](https://esahubble.org/images/potw1228a/) illustrate dust seen through an inclined disc. No telescope pixels are used.

Above a projected Ks semimajor axis of one pixel, the shader blends a smoother central profile and a broader envelope into eligible 2MRS galaxies. The transition completes at 3.2 pixels. Broad variations along a spiral disc and its dust lane fade in between three and ten pixels. Their shapes and colours are illustrative. Unclassified objects, active nuclei, rows with missing axes and Measured galaxies only retain their previous treatment. Existing Virgo measurements continue to replace overlapping survey light as they resolve.

## Navigation in Explore

Small 2MRS galaxies with both projected axes and a usable classification become visible as galaxies earlier in the Cosmic Web. Their catalogue positions stay fixed. A smooth transition based on the projected Ks aperture and apparent brightness gradually enlarges the light profile. The navigation symbol has a maximum width of 48 CSS pixels, capped at 124 drawing buffer pixels. A sufficiently close galaxy can exceed that limit as the spatial model takes over. The most prominent galaxies show [real photographs](GALAXY-PHOTOS.md) in the interactive map. Their symbols are larger, with a cap at 168 drawing buffer pixels. The apparent size of a symbol cannot be used to measure diameter or distance.

The picker gives priority to the core under the pointer. Within the visible outskirts of a resolved symbol it also considers the projected ellipse. This lets a visitor aim at a disc and still select a nearby core. The outline, brightness profile and dust are illustrative. No new positions or shapes enter the catalogue. Measured galaxies only and the Story flight keep their own scales.

Run `node --test scripts/test-survey-guide.mjs scripts/test-survey-detail.mjs scripts/test-chart-ray.mjs` to check the profile, selection and view modes. Check a mouse, a trackpad and a touch screen at more than one pixel density when changing the transition.

Run `node --test scripts/test-flyby-galaxies.mjs` from the application directory to check the six catalogue rows, the camera approach and the return to normal survey rendering. The CPU test cannot assess final shader output. Check the Virgo passage in both screen orientations after changing the flight.
