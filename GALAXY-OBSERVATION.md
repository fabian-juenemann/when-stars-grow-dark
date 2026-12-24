# Galaxy photographs and reconstructions

The two square fields compare the Digitized Sky Survey 2 with the app’s [Local Group models](LOCAL-GROUP.md). These are ground-based photographs distributed by ESA/Hubble. Both views use the bearing from the Solar System. The reconstruction supplies the depth, the colours and the display brightness. Its old light, young stars, dust and glow follow maps from WISE and GALEX, and its single points are stars from Gaia DR3. While the map of a galaxy is on its way, or after it has failed to load, a painted model stands in. Its spiral arms, dust and points are illustrative, and the comparison says so under “How the views align”.

## Image credits

* [Andromeda, heic1502b](https://esahubble.org/images/heic1502b/). NASA, ESA, Digitized Sky Survey 2 (Acknowledgement: Davide De Martin).
* [Triangulum, heic1901f](https://esahubble.org/images/heic1901f/). ESO/Digitized Sky Survey 2. Acknowledgement: Davide De Martin.

The [ESA/Hubble image terms](https://esahubble.org/copyright/) specify [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The ten original JPEG files total 383526 bytes. The viewer crops both fields, turns M33 90° clockwise and adds optional position markers on a separate layer.

## Framing and orientation

The archive JPEGs contain ICRS tangent plane metadata. The centre of each crop and the direction of local north have been recomputed from its pixel coordinates. The camera looks from the Sun towards that centre. Its up vector is the sum of north times the cosine of the clockwise angle and east times its sine. In the app’s right handed coordinates north is the cross product of the sightline and east. East appears on the left in both fields.

| Field | Centre RA, Dec in degrees | North left of up | Vertical span | Approximate width at the model distance |
| --- | --- | ---: | ---: | ---: |
| M31 | 10.75207048, +41.26100758 | 1.8962° | 3.01534° | 41 kpc |
| M33 | 23.46265576, +30.66507483 | 0.1595° | 1.43269° | 21 kpc |

M31 uses the [1280 × 828 archive JPEG](https://cdn.esahubble.org/archives/images/screen/heic1502b.jpg) from (320, 94), measured from the top left. The native plate scale is 0.000283266682012° per pixel at 21299 × 13775. M33 uses the [level 3 archive tiles](https://cdn.esahubble.org/archives/images/zoomable/heic1901f/ImageProperties.xml) with columns and rows 1 to 3. Its crop starts at (333, 331) before rotation. Each tile pixel spans eight native pixels of 0.000279837517774° each. Both crops measure 640 × 640 pixels and include the bright inner disc. Some of the outer disc lies beyond the frame.

## Checks

The [M31 orientation](https://arxiv.org/pdf/1205.6865#page=37) uses 77.5° inclination and a 37.5° line of nodes. The [M33 convention](https://arxiv.org/pdf/2507.01158#page=2) uses 54° and 22°. These are galaxy properties, separate from the roll of the archive photographs.

* [McConnachie, Table 1](https://arxiv.org/pdf/1204.1562#page=90) places M32 and M110 near pixels (335, 404) and (422, 226). Their measured bright centres match the projection to within one pixel.
* The app’s [NGC 604 direction](https://simbad.cds.unistra.fr/simbad/sim-id?Ident=NGC604) places the region near (252, 267). Its bright pink emission sits within two pixels of this guide. Different wavelengths trace different parts of the cloud.

The slider clips only the displayed photograph. Each opening requests one rendering from the model. A map that is ready by then takes its place first, so the rendering never shows a fade. The same camera and pixel grid remain in use when the slider moves.
