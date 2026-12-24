# Listening to a Gaia light curve

Each note starts at the time of a measured Gaia G observation on a compressed time axis. Brighter measurements reach higher pitches. Close observations share one note. A pause between notes can mean that Gaia did not observe the star during that interval. It says nothing about the star's brightness in the gap.

The pitches are a listening aid. A star with a constant measured brightness can produce a repeated note at quite irregular intervals. The rhythm reflects the observing times. Neither rhythm nor pitch identifies a physical cause.

## What goes into a note

The player reads the same full epoch arrays as the chart, using `showcase_lightcurves.json` where available and the unpacked `lightcurves_1914.json` elsewhere. These files belong to release 2.0 of the Gaia DR4 dip candidate catalogue, DOI `10.5281/zenodo.25581101`. See [the data credits](THIRD_PARTY_LICENSES.md) for the catalogue licence CC BY-NC 4.0 and the ESA/Gaia/DPAC credit under CC BY-NC 3.0 IGO.

- Only finite pairs of `t_day` and `flux_g` within the selected window qualify. Context objects and partial lists containing only marked observations are excluded. The other bands, ground observations, model predictions and interpolated chart values contribute no notes.
- The catalogue gives time in days as BJD(TDB) minus 2455197.5. The full chart runs from day 1660 to 3675 for this release. The player maps that interval linearly onto 7.2 seconds, retaining the margins and gaps. Each note can ring for up to 0.4 seconds.
- The catalogue divides G flux by the median of unmarked G measurements, falling back to the median of all G measurements. A relative flux of 1 sounds at 440 Hz. The same scale applies to every star.

| Distance from the baseline | Dimmer | Brighter |
| --- | --- | --- |
| Below 0.3% | A4 | A4 |
| From 0.3% to below 1% | G4 | C5 |
| From 1% to below 3% | E4 | D5 |
| From 3% to below 10% | D4 | E5 |
| From 10% to below 30% | C4 | G5 |
| At least 30% | A3 | A5 |

These notes form the A minor pentatonic scale. The thresholds are listening choices. They express neither measurement uncertainties nor detection significance.

## How close observations share a note

The player considers catalogue marks first, then larger absolute departures from the baseline within each set. Ties use the earlier observation and then the original row order. A measurement already within 40 milliseconds of a selected onset shares a note. The comparison uses the nearest audio frame at 24 kHz. Each retained note keeps its measured time and flux. The displayed group counts, where used, assign every observation to its nearest retained note.

This selection favours marked and extreme values, including possible artefacts. A few transits can therefore represent a large group. Consult the chart for individual measurements and uncertainties.

## Playback and checks

`planSonification(real)` uses the full Gaia interval. An optional second argument `[fromDay, toDay]` selects an inclusive chart window. A missing or unsuitable curve returns `null`. The plan exposes the number of observations in `pointCount`, the selected `notes` and whether observations were grouped in `condensed`.

On a listener's request, `playSonification(plan, audio.getSonificationOutput(), onEnd)` creates one mono buffer and plays it through the existing effects route. It returns `null` if playback is unavailable. A generated tone combines five decaying modes, with the upper partials fading first. No additional recordings or downloads are required. The buffer lasts 7.6 seconds and occupies 729,600 bytes. Before the effects bus, the peak limit is 0.125 and the target root mean square level over sounding intervals is 0.024.

The caller can read `phase()` for the chart cursor. It follows the audio clock and holds at the end during the final decay. Call `stop()` when leaving the chart, changing the window or losing the effects route, including when narration begins. A manual stop fades over 30 milliseconds on a running context. Only a natural end calls `onEnd`.

Run `node --test scripts/test-sonification.mjs` to check the catalogue, generated samples, timing and transport with a simulated audio graph. Device playback, speaker response and output latency need separate checks.
