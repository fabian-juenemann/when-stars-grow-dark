# Telescope fields in the Milky Way

The ten images in [the nebula layer](src/scene-nebulae.js) provide context for exploring the Milky Way. They are separate from the study stars. Each marker locates the centre of the square image in the app. A nebula can extend well beyond that square.

Explore uses the estimated width of the field at its adopted distance. Star Map and Story keep their enlarged views, artistic rotations and faint extra layer. The card reports the width of the field before the edges fade. A photograph cannot reveal the depth of a cloud, the view from behind it or the distances of stars within it.

## Image centres and scale

Right ascension and declination are in degrees in the J2000 equatorial frame. The angle spans the full width of the local image. Distances are measured from the Sun. The decimal places help reproduce the registration and do not imply astrometric accuracy.

| Field | Right ascension | Declination | Width in arcmin | Distance in ly | Width in ly |
| --- | ---: | ---: | ---: | ---: | ---: |
| Crab | 83.63555 | +22.01523 | 6.412 | 6,500 | 12.1 |
| Helix | 337.41587 | −20.83881 | 26.645 | 650 | 5.04 |
| Ring | 283.39666 | +33.03008 | 4.590 | 2,577 | 3.44 |
| Twin Jet | 256.40809 | −10.14239 | 0.687 | 4,240 | 0.85 |
| Orion | 83.74765 | −5.40478 | 46.254 | 1,267 | 17.0 |
| Cosmic Cliffs | 159.21304 | −58.62017 | 4.221 | 7,600 | 9.33 |
| Cat’s Eye | 269.63856 | +66.63281 | 1.125 | 4,400 | 1.44 |
| Hourglass | 204.89617 | −67.38102 | 0.374 | 8,000 | 0.87 |
| Bubble | 350.17339 | +61.18175 | 3.835 | 7,100 | 7.92 |
| Pillars | 274.71906 | −13.83499 | 3.657 | 5,564 | 5.92 |

The app converts the direction with `equToGal` and places it with `galToGalaxyUnits` in [config.js](src/config.js). For angular width θ in radians and distance d in light years, the width in scene units is `2 × d × tan(θ / 2) / GALAXY_RADIUS_LY`. The app uses the unrounded distance for placement and rounds the card to the nearest ten light years.

## Distance evidence

| Field | Adopted estimate and limits |
| --- | --- |
| Crab | [ESA/Hubble](https://esahubble.org/images/heic0515a/) gives about 6,500 light years. The 1054 date refers to the explosion as seen from Earth. |
| Helix | [ESA/Webb’s 2026 account](https://esawebb.org/news/weic2601/) gives 650 light years. The older Hubble image page has an inconsistent distance field. Its image and angular scale remain useful. |
| Ring | [Wesson et al.](https://arxiv.org/abs/2308.09027) adopt 790 ± 30 parsecs from the Gaia parallax of the central star. The combined Hubble and LBT image includes the faint outer halo. |
| Twin Jet | [Corradi et al.](https://arxiv.org/abs/1102.5634) infer 1.3 ± 0.2 kiloparsecs from the motions of the outer dust knots. This replaces the earlier 2,100 light year estimate. The cutout covers only the inner region. |
| Orion | [Dzib et al.](https://arxiv.org/abs/2602.22048) give a mean of 388.5 ± 1.7 parsecs for 21 Orion Nebula Cluster sources. This updates the earlier [414 ± 7 parsecs from Menten et al.](https://arxiv.org/abs/0709.0485). The surrounding Orion complex spans a range of distances. |
| Cosmic Cliffs | [ESA/Webb](https://esawebb.org/images/weic2205a/) gives about 7,600 light years for this part of NGC 3324. The square covers a section of the ridge. |
| Cat’s Eye | [NASA’s 2026 account of Gaia observations](https://science.nasa.gov/missions/hubble/two-observatories-one-cosmic-eye-hubble-and-euclid-view-cats-eye-nebula/) gives about 4,400 light years. The older [expansion estimate](https://arxiv.org/abs/astro-ph/9907313) was 1,001 ± 269 parsecs. |
| Hourglass | [NASA/Hubble](https://science.nasa.gov/asset/hubble/planetary-nebula-mycn18-an-hourglass-pattern-around-a-dying-star/) gives about 8,000 light years for MyCn 18. |
| Bubble | [NASA/Hubble](https://science.nasa.gov/asset/hubble/bubble-nebula-ngc-7635/) gives about 7,100 light years. The bright star lies away from the centre of the shell. |
| Pillars | [Stoop et al.](https://arxiv.org/abs/2207.08452) find 1,706 ± 7 parsecs for 137 members of NGC 6611 using Gaia EDR3. This cluster distance approximates the depth of the adjacent columns in M16. |

The quoted uncertainties refer to the measurements in the papers. They exclude the unknown depth of individual filaments along the line of sight. A change to the distance scales the width by the same fraction.

## Orientation in Explore

The sky seen from the Sun has Galactic north at the top of a centred view. The camera approaches each field along the original line of sight. The angle in the second column locates celestial north in the public image. A positive angle puts north to the left of the vertical. A negative angle puts it to the right. The third column is the rotation of the image in the centred Galactic view. Positive rotations turn the picture anticlockwise.

| Field | North in the image, degrees | Rotation in Explore, degrees |
| --- | ---: | ---: |
| Crab | 0 | −57.64 |
| Helix | +0.42 | +71.53 |
| Ring | +0.05 | +66.46 |
| Twin Jet | +92.9 | −35.96 |
| Orion | 0 | −63.11 |
| Cosmic Cliffs | −102.98 | +73.44 |
| Cat’s Eye | +144.64 | −54.24 |
| Hourglass | −155.44 | +166.18 |
| Bubble | +33.58 | −13.50 |
| Pillars | +35.06 | +26.72 |

The sign follows the orientation on each archive page below. The embedded image metadata supply the extra decimal places. The crop preserves the parent axes. The rotation is approximate over the extent of the field. In the source image, east lies to the left when celestial north points up.

The renderer projects the north celestial pole onto the tangent plane of the field and subtracts the archive angle. During a pan it retains the rotation about the viewing axis and keeps the image facing the camera. This preserves the shape of the field. Views from another position in the Galaxy still show the same photograph and are illustrative.

Explore draws a single image. The previous faint copy would shift by about 4.1% of the image width in a square view panned by 18° at the end of the approach. One layer avoids the offset and removes one draw per visible field. The opacity of the remaining layer approximates the previous central brightness. The shader and additive blending both weight light by opacity, so the estimate combines the squared contributions. The adjustment cannot reproduce the exact brightness of each pixel.

## Registering the existing cutouts

The comparison used the 640 × 640 WebP files in `assets/nebulae` and the public images linked below. Matching the central brightness gradients avoids the darkened edges. A search over translation and scale followed by a finer local fit identified the crop. No app image was replaced.

For the Hubble and Webb fields, the reference is the published image with its embedded [Astronomy Visualization Metadata](https://www.astropix.org/vamp/AVM_DRAFTVersion1.2_rlh02.pdf#page=34). The reference pixel can differ from the geometric centre. The following offsets are in pixels after scaling the **shorter** side of the reference to 640 pixels. Positive x points right and positive y points down. The width factor multiplies the angle of that shorter side.

| Field | Reference | Width factor | x | y |
| --- | --- | ---: | ---: | ---: |
| Crab | heic0515a | 1 | 0 | 0 |
| Helix | heic0307a | 1 | 0 | 0 |
| Ring | heic1310b | 1.0704 | −2.95 | −16.85 |
| Twin Jet | heic1518a | 1 | 0 | 0 |
| Orion | ssc2006-21a1 | 1.5418 | +54.50 | −11.30 |
| Cosmic Cliffs | weic2205a | 1 | 0 | 0 |
| Cat’s Eye | heic0414a | 0.9594 | −0.15 | 0 |
| Hourglass | opo9607a | 0.9222 | −0.25 | +14.50 |
| Bubble | heic1608a | 0.7780 | +47.00 | +57.35 |
| Pillars | heic1501b | 0.8996 | −14.15 | +12.25 |

For a reference of W × H pixels, set `k = min(W, H) / 640`. The centre in the original image is `((W + 1) / 2 + kx, (H + 1) / 2 − ky)` using the lower left pixel as (1, 1). Subtract the reference pixel, apply the signed pixel scales, rotate by the published angle and invert the tangent plane projection around the reference sky position. A factor greater than one means that the local frame reaches beyond the shorter span of the comparison image.

Orion needs a separate reference. The local image matches the central square of [Spitzer’s IRAC image](https://www.spitzer.caltech.edu/image/ssc2006-16a1-orion-in-the-infrared). The position printed there disagrees with the stars in the image. The alignment therefore uses the red channel of the [30 arcminute Hubble and Spitzer composite](https://www.spitzer.caltech.edu/image/ssc2006-21a1-orion-nebula). Its centre is 83.7904167°, −5.4136111°, with north up. The wider infrared field is estimated from the overlapping part. The composite contributes no additional pixels to the app.

## Image credits and reuse

The local files are square adaptations with softened edges, reduced resolution and WebP compression. The scene adjusts brightness and rotates the images. Story and Star Map add a faint second layer. The source pages preserve the original views. Keep the archive credits with the images.

| Local file and NASA record | Reference and credit |
| --- | --- |
| [`crab.webp`](https://images-assets.nasa.gov/image/PIA03606/metadata.json) | [Hubble, heic0515a](https://esahubble.org/images/heic0515a/). NASA, ESA and Allison Loll/Jeff Hester (Arizona State University). Acknowledgement: Davide De Martin (ESA/Hubble). NASA archive PIA03606 also credits JPL. |
| [`helix.webp`](https://images-assets.nasa.gov/image/PIA18164/metadata.json) | [Hubble and NOAO, heic0307a](https://esahubble.org/images/heic0307a/). NASA, NOAO, ESA, the Hubble Helix Nebula Team, M. Meixner (STScI), and T.A. Rector (NRAO). [NASA archive PIA18164](https://science.nasa.gov/photojournal/iridescent-glory-of-nearby-helix-nebula/). |
| [`ring.webp`](https://images-assets.nasa.gov/image/GSFC_20171208_Archive_e001464/metadata.json) | [Hubble and LBT, heic1310b](https://esahubble.org/images/heic1310b/). Credit for Hubble data: NASA, ESA, C. Robert O’Dell (Vanderbilt University), and David Thompson (LBTO). The NASA record also credits G. J. Ferland (University of Kentucky), W. J. Henney and M. Peimbert (National Autonomous University of Mexico). |
| [`twinjet.webp`](https://images-assets.nasa.gov/image/GSFC_20171208_Archive_e000637/metadata.json) | [Hubble, heic1518a](https://esahubble.org/images/heic1518a/). ESA/Hubble & NASA. Acknowledgement: Judy Schmidt. |
| [`orion.webp`](https://images-assets.nasa.gov/image/PIA08653/metadata.json) | [Spitzer, ssc2006-16a1](https://www.spitzer.caltech.edu/image/ssc2006-16a1-orion-in-the-infrared). NASA/JPL-Caltech/T. Megeath (University of Toledo, Ohio). [NASA archive PIA08653](https://science.nasa.gov/photojournal/the-sword-of-orion/). |
| [`carina.webp`](https://images-assets.nasa.gov/image/carina_nebula/metadata.json) | [Webb, weic2205a](https://esawebb.org/images/weic2205a/). NASA, ESA, CSA, and STScI. The NASA release also credits the Webb ERO Production Team. |
| [`cateye.webp`](https://images-assets.nasa.gov/image/GSFC_20171208_Archive_e002155/metadata.json) | [Hubble, heic0414a](https://esahubble.org/images/heic0414a/). ESA, NASA, HEIC and The Hubble Heritage Team (STScI/AURA). NASA also acknowledges R. Corradi (Isaac Newton Group of Telescopes, Spain) and Z. Tsvetanov (NASA). |
| [`hourglass.webp`](https://images-assets.nasa.gov/image/PIA14442/metadata.json) | [Hubble, opo9607a](https://esahubble.org/images/opo9607a/). Raghvendra Sahai and John Trauger (JPL), the WFPC2 science team, and NASA/ESA. NASA archive PIA14442 also credits JPL-Caltech and the Hubble Heritage Team (STScI/AURA). |
| [`bubble.webp`](https://images-assets.nasa.gov/image/GSFC_20171208_Archive_e000383/metadata.json) | [Hubble, heic1608a](https://esahubble.org/images/heic1608a/). NASA, ESA, Hubble Heritage Team. The team is based at STScI/AURA. |
| [`pillars.webp`](https://images-assets.nasa.gov/image/GSFC_20171208_Archive_e000842/metadata.json) | [Hubble, heic1501b](https://esahubble.org/images/heic1501b/). NASA, ESA/Hubble and the Hubble Heritage Team (STScI/AURA). |

The eight [ESA/Hubble](https://esahubble.org/copyright/) releases and the [ESA/Webb](https://esawebb.org/copyright/) view of the Cosmic Cliffs use [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Keep each full credit unchanged and readable beside the image, with active source and licence links. Describe the adaptations. Orion follows the [Spitzer image policy](https://www.spitzer.caltech.edu/page/image-use-policy), which requires the caption credit above. The [NASA guidelines](https://www.nasa.gov/nasa-brand-center/images-and-media/) preserve third party rights. No endorsement is implied.

### Archive checks and the surrounding sky

The ten WebP files contain no EXIF, IPTC or XMP attribution. The linked NASA records identify matching images. To repeat the check, crop NASA’s small previews to 640 × 640 using the offsets above for Bubble, Cat’s Eye, Hourglass and Pillars. Centre the other six squares on the shorter side. Reduce both sets to 160 × 160 greyscale, smooth with a one pixel Gaussian and compare horizontal and vertical brightness differences within 38 pixels of the centre. Pearson correlations ranged from 0.976 to 0.999. All horizontally mirrored controls fell below 0.580. The comparison cannot identify the exact original download or encoding.

The NASA filter lists identify the emission lines in the [Crab](https://science.nasa.gov/asset/hubble/crab-nebula-3/), [Cat’s Eye](https://science.nasa.gov/asset/hubble/cats-eye-nebula/) and [Bubble](https://science.nasa.gov/asset/hubble/bubble-nebula-ngc-7635/) fields. The [Pillars](https://science.nasa.gov/asset/webb/pillars-of-creation-in-visible-and-near-infrared-hubble/) use Hubble’s F110W and F160W infrared exposures.

For the Ring Nebula, the [NASA/STScI filter key](https://science.nasa.gov/asset/hubble/compass-and-scale-image-for-ring-nebula-hst-and-lbt/) and [composite](https://science.nasa.gov/asset/hubble/hubble-reveals-the-ring-nebulas-true-shape/) identify visible Hubble exposures and LBT emission from molecular hydrogen at 2.1 µm. We use this identification because the key maps the individual filters to the displayed colours. The ESA table lists ionised hydrogen at 1.65 µm instead.

[Deep Star Maps 2020](https://science.nasa.gov/svs/deep-star-maps-2020/) by Ernie Wright (USRA), NASA Goddard Scientific Visualization Studio, supplies the [public domain](https://science.nasa.gov/svs/svs-faq/) stellar background. The Galactic projection corrected on 4 January 2021 has longitude zero at the centre, increasing leftwards. The 8192 × 4096 map supplies six 2048 × 2048 cube faces. The 4096 × 2048 map supplies the 2048 × 1024 panorama. Both render Hipparcos-2, Tycho-2 and Gaia DR2 (ESA/Gaia/DPAC), with checks against the Yale Bright Star Catalogue and XHIP. UCAC3 fills two Gaia gaps. Display colours are estimates. This fixed sky provides directions from the Solar System and carries no stellar distances.

The faint galaxies added by the [Solar System scene](src/scene-solar.js) are illustrative. The separate [microwave sky](https://www.esa.int/media/planck-s-view-of-the-cosmic-microwave-background) is credited to ESA/Planck Collaboration under the [ESA Standard Licence](https://www.esa.int/terms-and-conditions/terms-and-conditions-for-images-and-videos). The app reprojects the 2018 map and changes its colours. The result shows the pattern of temperature variations without preserving calibrated temperatures.

## Local checks

Run `node --test scripts/test-nebulae.mjs scripts/test-sky-axes.mjs` from the app directory. The checks cover the ten media files, source identifiers, distances, direction from the Sun, angular sizes, original framing in Story and Star Map, upload queue, failure handling and disposal. They also project each field into portrait, tablet and landscape views using the engine’s field of view. The axis checks compare a centred view and a panned view against independent equatorial vectors. They check the shape during an orbit and the number of visible layers. A different image crop needs a fresh registration.

The checks need no network, browser or graphics context. With `sharp` available, a separate check measures the positions of 31 bright stars in the two sky textures. It skips pixel measurements if the decoder is unavailable. The tests do not measure the final appearance or GPU timing.
