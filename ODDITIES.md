# What the three stars show

All three cases come from the [released study, v1.0.1](https://doi.org/10.5281/zenodo.25384688). The film follows the order in [the cue sheet](data/narration.json). In the Stars panel, choose a film star and open its measured light curve. A gap between points means the instrument did not measure the star at those times. A smooth path through that gap belongs to the model.

## One dip in Gaia, a pattern with ZTF

Gaia DR4 `2198108637988867072` was at 52.79% of its usual G brightness at the deeper of two marked visits. Both visits sampled one event. The Zwicky Transient Facility (ZTF) found eclipses deeper than 0.10 magnitude on 18 separate nights. Adding Gaia gives the 19 events in the film. Their timing fits a provisional cycle of 92.9029 days, with two unequal intervals between dips in each cycle. An eccentric eclipsing binary is one explanation. The period is not a measurement from Gaia alone.

See section 1b of `docs/HIGHLIGHTS.md` in the study, line 27.

## A second dip without a regular repeat

Gaia DR4 `2036041311249996160` faded twice, about 455 days apart. Only the first interval was marked by the screening process. Gaia also sampled a second dip in 2018. ZTF recorded it independently in both the g and r filters. The 1,360 later ZTF observations from 2019 to 2025 ruled out a strict repeat at that interval. They cannot exclude every event in an observational gap. The rings shown in the film are a hypothesis.

See section 1a of `docs/HIGHLIGHTS.md`, line 18. The study distinguishes the marked interval on days 2564 to 2682 from the unmarked interval on days 3002 to 3158.

## A blue star fades and recovers

Gaia DR4 `5300890113229345280` faded, reddened and returned to its earlier brightness. The whole change lasted about 570 days. The marked visits cover only part of it. There is no matching ZTF series for this source in the study. A gas disc and dust around a companion are possible explanations, neither established by this curve.

See section 2c of `docs/HIGHLIGHTS.md`, line 58.

## Read the measurements

Search by the full source identifier as text in the [Gaia visits](data/showcase_lightcurves.json), the [ground observations](data/ztf_showcase_lc.json) and the [featured source descriptions](data/showcase_50_meta.json). In the Gaia series, smaller relative flux means fainter. In the [ZTF DR24](https://doi.org/10.26131/IRSA598) comparison, positive changes in magnitude mean fainter. Ground data are binned. The final field counts the original observations within each bin. The time scales and filters differ, so compare intervals rather than requiring identical timestamps or depths.

The [exploratory shortlist](https://github.com/fabian-juenemann/gaia-dr4-dip-candidates/releases/download/v1.0.0/17_exploratory_shortlist_575_v1.csv) also gives the three source records in its `pixel_audit_note` column. Look up each source identifier as text.

The [data manifest](data/manifest.json) records the version DOI and the SHA256SUMS digest. The [study document archive](https://github.com/fabian-juenemann/gaia-dr4-dip-candidates/releases/download/v1.0.0/documents_v1.zip) is a mirror of the corresponding study file. Its SHA256 is `d5515363963a8714b82dcf9fc2f095045ca9402b02cfedb7fa1ff3ae7e35d929`, as listed in the [checksums](https://github.com/fabian-juenemann/gaia-dr4-dip-candidates/releases/download/v1.0.0/SHA256SUMS) with SHA256 `8020266ed44f7e7d4351b364447f22358b0ad9dc868e9dd9dbd4143d7a323561`. The mirror uses the catalogue package version in its URL. The version DOI above identifies the published study.

Credit ESA/Gaia/DPAC and ZTF via NASA/IPAC IRSA. See the [data credits and terms](THIRD_PARTY_LICENSES.md).
