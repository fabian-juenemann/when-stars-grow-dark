# Judge for yourself

This part belongs to the first catalogue (version 1.0). The stars of release 2.0 bring a report with their most likely cause, so the site no
longer offers it. The code and its three entries stay in this repository.

A voluntary part on the cards of a few stars of the study. The visitor looks at the measured dots, says what may have dimmed the star, sees
two more pieces of evidence and then reads what the study records. The cause of each of these dips is open, so there is no right or wrong
answer. The choice lives in the memory of the page. It is not sent, counted or stored.

The stars, their texts and their number are data. No code names a star.

| Part | File |
| --- | --- |
| Everything said about a star, with the source of every sentence | `data/judge-for-yourself.json` |
| Valid stars, so that a card knows without a further request whether it has the button | `judge` in `data/manifest.json`, written by the script |
| Check of the entries against the data of the study | `scripts/judge-entries.mjs`, run by `scripts/test-judge.mjs` |
| Button and panel, values and drawing, release check | `src/judge.js`, `src/judge-chart.js`, `src/judge-data.js`, `judge.css` |

The data file belongs to the app, it is not part of the released study. It is requested only when the button is pressed.

## Add or swap a star

1. Copy an entry under `stars` in `data/judge-for-yourself.json`, or change one. Take out a star by deleting its entry.
2. Set `gaia` (as text), `dataset` (name and DOI of the version of the study the words were written for) and `telescope` (`"ztf"`, or `null`
   when the study holds no measurements from the ground).
3. Write the sentences of `look`, `colour`, `earth` and `study`. Under `ideas` stand all explanations that the study names in
   `competing_models`, each with reasons for (`pro`) and against (`con`). `answer` ties an explanation to one of the visitor's answers
   (`dust`, `companion`, `star`), or to none with `null`. `notes` holds other words for an answer that the study does not list.
4. Give each sentence its source in `from`: `file: field`, `file: field = value` when the sentence depends on one value, or
   `computed: name` for a value of the table below. Say only what the source says. Leave a star out if its record is thin.
5. Run `node scripts/judge-entries.mjs`. It says in plain words what is missing. A draft can be checked first with `--file=PATH`.
6. Run `node scripts/judge-entries.mjs --write`. It renews the list in the manifest and the table at the end of this document.
7. Run the tests and look at the four steps of the star.

**A new release of the study.** Put its files into `data/`. The button is gone at once from every star, because the words belong to another
Zenodo record. The script then lists for each entry which numbers, explanations or measurements no longer hold. It cannot tell whether a
reason was reworded without a number, so read each sentence against its source before changing `dataset`. With no valid entry the app shows
nothing of this part.

## What the script checks

The version of the study, the star and its light curve, at least 3 marked visits, a dip that can be seen (at least 2% deep and 4 times the
usual scatter), blue and red light in at least 3 marked visits, the telescope, at least 2 explanations with reasons on both sides, exactly
the explanations of the study, a source for every sentence, every digit of a sentence in its source, and the wording (no first person, no
U+2014, no verdict on the visitor, no life elsewhere). Numbers written as words are not compared. The limits of 2%, 4 times and 3 visits are
choices of this app, not of the study.

## Values worked out for this view

| Name in `from` | Rule |
| --- | --- |
| loss of G, BP or RP, marked | 100 times 1 minus the median of the band over the marked visits, in whole per cent. Missing values are left out. |
| loss of G, BP or RP, lowest | The same for the lowest value of the record. |
| loss of G, BP or RP, day N | The same for the visit closest to day N of the study. |
| spread of the colours | The median distance of the unmarked visits from their median is larger in BP and in RP than in G. |
| usual level | 100%, the median of the unmarked visits of each band, as the study sets it. |
| days of a median | 30. Median of the nights in fixed bins of 30 days for each band, from 3 nights on, drawn at their mean time. |

ZTF gives differences in magnitudes from a usual level that the study sets for each band. For one star the study writes down which nights
count for it (`_meta.baseline_note`), for the others it does not. The chart shows them as 100 times 10 to the power of minus 0.4 times the difference, in per cent. The
number of marked visits in the last step is counted from the light curve when the panel opens.

## Data and limits

Gaia: `data/showcase_lightcurves.json`. ZTF data release 24 (NASA/IPAC IRSA, DOI [10.26131/IRSA598](https://doi.org/10.26131/IRSA598)):
`data/ztf_showcase_lc.json`. Study catalogue v1.0.1, DOI [10.5281/zenodo.25384688](https://doi.org/10.5281/zenodo.25384688). No other source.

- The sentences are shortened. The full wording of the study stays on the card and in its data files.
- Two AI models read the same picture of each light curve. Their agreement is a filter, not a measurement.
- `be-star-envelope` belongs to no answer, because the study does not say whether such a disc covers the star or shines less.
- Without a second telescope, the step "From Earth" says so and leaves the six years after the last Gaia visit empty.

## Source of every sentence

Written by the script. `file: field` means the record of the star in that file, or the file itself when it has no record for a star.

<!-- sentences -->
| Where | Sentence | Source |
| --- | --- | --- |
| every star, below the chart | 100% is the middle value (median) of all visits that the study did not mark. | lightcurves_1914.json: _meta.normalization; computed: usual level |
| every star, below the colours | The percentages in the text are the median of the visits that the study marked, worked out for this view. | computed: loss of BP, marked; computed: loss of RP, marked |
| telescope ztf | 100% is the usual level in the ZTF data, set by the study for each colour. It is not the 100% of Gaia. | computed: usual level; ztf_showcase_lc.json: _meta.tuple_format; ztf_showcase_lc.json: _meta.baseline_note |
| telescope ztf | Small dots: one night. Large dots: median of 30 days, worked out for this view. | computed: days of a median |
| 2202637663822785792, look | Every dot is one visit by the Gaia spacecraft. | methods.json: sections[0].body |
| 2202637663822785792, look | The star was steady for four years. | showcase_50_meta.json: lay_hook_en |
| 2202637663822785792, look | In 2019 it dimmed and lost about 7% of its light. | showcase_50_meta.json: lay_hook_en; computed: loss of G, marked |
| 2202637663822785792, colour | Gaia also measures blue and red light. | methods.json: sections[0].body |
| 2202637663822785792, colour | During the dip about 11% of the blue light was missing, but only about 4% of the red. | computed: loss of BP, marked; computed: loss of RP, marked |
| 2202637663822785792, colour | Single blue and red dots scatter more than the white ones before. | computed: spread of the colours |
| 2202637663822785792, earth | ZTF, a telescope on the ground, recorded the same dip independently. | showcase_50_meta.json: lay_hook_en; ztf_showcase_lc.json: summary |
| 2202637663822785792, earth | The star recovered in 2020 to 2021. | showcase_50_meta.json: lay_hook_en |
| 2202637663822785792, earth | No second dip of this size came up to 2025, but from 2022 to 2025 the star stayed slightly fainter than before. | showcase_50_meta.json: lay_hook_en |
| 2202637663822785792, earth | The 100% level leaves out the dip and the years from 2022 on. | computed: usual level; ztf_showcase_lc.json: _meta.baseline_note |
| 2202637663822785792, study | The study lists the star as Tier B: a candidate, not an established object. | walkable_1914_public.json: candidate_class = TIER_B; methods.json: sections[0].body |
| 2202637663822785792, study | Two AI models looked at the same picture of this light curve, and both answered “worth a closer look”. | walkable_1914_public.json: neon_verdict = worth_closer_look; walkable_1914_public.json: opus_verdict = worth_closer_look; methods.json: sections[2].body |
| 2202637663822785792, study | That is a first filter, not a measurement. | methods.json: sections[2].body |
| 2202637663822785792, dust-disk, for | The dip lasted about 300 days, with a flat floor of 150 days, and the light turned redder. | showcase_50_meta.json: competing_models[dust-disk].pro_en |
| 2202637663822785792, dust-disk, for | A dusty disc or a broad cloud crossing the star fits that. | showcase_50_meta.json: competing_models[dust-disk].pro_en |
| 2202637663822785792, dust-disk, against | On the magnitude scale of astronomers, ZTF saw blue-green light fade 2.44 times as much as red light. Usual dust between the stars gives about 1.44. | showcase_50_meta.json: competing_models[dust-disk].contra_en |
| 2202637663822785792, dust-disk, against | The grains would have to be smaller than usual. | showcase_50_meta.json: competing_models[dust-disk].contra_en |
| 2202637663822785792, dust-cloud, for | One passing cloud explains the 1,600 calm days before the dip and the recovery in 2020 to 2021. | showcase_50_meta.json: competing_models[dust-cloud].pro_en |
| 2202637663822785792, dust-cloud, against | It does not explain why Gaia measures an acceleration in the motion of the star. | showcase_50_meta.json: competing_models[dust-cloud].contra_en |
| 2202637663822785792, eclipsing-binary, for | Gaia measures an acceleration in the motion of the star across the sky. | showcase_50_meta.json: competing_models[eclipsing-binary].pro_en |
| 2202637663822785792, eclipsing-binary, for | If a hotter, bluer companion is the one that gets covered, blue light naturally fades much more. | showcase_50_meta.json: competing_models[eclipsing-binary].pro_en |
| 2202637663822785792, eclipsing-binary, against | No second dip of this size came between 2019 and late 2025. | showcase_50_meta.json: competing_models[eclipsing-binary].contra_en |
| 2202637663822785792, eclipsing-binary, against | One orbit would have to take more than about 6 years, or later dips fell into gaps between observing seasons. | showcase_50_meta.json: competing_models[eclipsing-binary].contra_en |
| 2202637663822785792, overturn | A spectrum during a future dip that shows no change of colour, or an image that reveals a bright star close beside it. | showcase_50_meta.json: falsification_en |
| 2202637663822785792, overturn | Either would overturn the idea of fine dust or of a blue companion. | showcase_50_meta.json: falsification_en |
| 2036041311249996160, look | Every dot is one visit by the Gaia spacecraft. | methods.json: sections[0].body |
| 2036041311249996160, look | The star lost about 3% of its light in 2017 and again in 2018, each time for four to five months. | showcase_50_meta.json: lay_hook_en |
| 2036041311249996160, look | The two dips came 455 days apart. | showcase_50_meta.json: lay_hook_en |
| 2036041311249996160, colour | Gaia also measures blue and red light. | methods.json: sections[0].body |
| 2036041311249996160, colour | During the first dip about 3% of the blue light was missing and about 2% of the red. | computed: loss of BP, marked; computed: loss of RP, marked |
| 2036041311249996160, colour | Single blue and red dots scatter more than the white ones before. | computed: spread of the colours |
| 2036041311249996160, earth | ZTF, a telescope on the ground, caught the second dip in 2018. | ztf_showcase_lc.json: summary |
| 2036041311249996160, earth | After that the star stayed flat: 1,360 measurements from 2019 to 2025 show no third dip. | showcase_50_meta.json: competing_models[ringed-companion].contra_en |
| 2036041311249996160, earth | A steady repeat every 455 days is ruled out. | showcase_50_meta.json: falsification_en |
| 2036041311249996160, study | The study lists the star as Tier B: a candidate, not an established object. | walkable_1914_public.json: candidate_class = TIER_B; methods.json: sections[0].body |
| 2036041311249996160, study | Two AI models looked at the same picture of this light curve, and both answered “worth a closer look”. | walkable_1914_public.json: neon_verdict = worth_closer_look; walkable_1914_public.json: opus_verdict = worth_closer_look; methods.json: sections[2].body |
| 2036041311249996160, study | That is a first filter, not a measurement. | methods.json: sections[2].body |
| 2036041311249996160, dust-cloud, for | Two similar, reddened dips without a strict rhythm fit two clumps or streams of dust on a much longer or irregular path. | showcase_50_meta.json: competing_models[dust-cloud].pro_en |
| 2036041311249996160, dust-cloud, against | The dips are strikingly alike: about 3% deep and about 120 to 150 days long. | showcase_50_meta.json: competing_models[dust-cloud].contra_en |
| 2036041311249996160, dust-cloud, against | For unrelated clouds that is an unusual coincidence. | showcase_50_meta.json: competing_models[dust-cloud].contra_en |
| 2036041311249996160, ringed-companion, for | The flat floors and the matching colours fit something wide that lets some light through. | showcase_50_meta.json: competing_models[ringed-companion].pro_en |
| 2036041311249996160, ringed-companion, for | On a very stretched orbit it could stay away for more than 6 years. | showcase_50_meta.json: competing_models[ringed-companion].pro_en |
| 2036041311249996160, ringed-companion, against | No third dip came in 1,360 ZTF measurements from 2019 to 2025. | showcase_50_meta.json: competing_models[ringed-companion].contra_en |
| 2036041311249996160, ringed-companion, against | Gaia also saw normal light at two moments when a 455-day clock would need a dip. | showcase_50_meta.json: competing_models[ringed-companion].contra_en; showcase_50_meta.json: repeat_window.note |
| 2036041311249996160, dust-disk, for | Clumps in a warped inner disc can cause a burst of dips, followed by quiet years. | showcase_50_meta.json: competing_models[dust-disk].pro_en |
| 2036041311249996160, dust-disk, against | Two signs of such a disc still have to be looked for: extra infrared light, and light from gas falling onto the star. | showcase_50_meta.json: competing_models[dust-disk].contra_en |
| 2036041311249996160, overturn | Light from another star mixed into the measurement, or a slow cycle of spots on the star. | showcase_50_meta.json: falsification_en |
| 2036041311249996160, overturn | Either would rule out passing clouds. | showcase_50_meta.json: falsification_en |
| 2036041311249996160, answer "star" | The study does not list a change in the star itself among its explanations. | showcase_50_meta.json: competing_models |
| 2036041311249996160, answer "star" | It only says that a slow cycle of spots would rule out passing clouds. | showcase_50_meta.json: falsification_en |
| 4468485284733308032, look | Every dot is one visit by the Gaia spacecraft. | methods.json: sections[0].body |
| 4468485284733308032, look | The star lost about 12% of its light over five years, and 8% of its light went in the final 550 days alone. | showcase_50_meta.json: lay_hook_en |
| 4468485284733308032, look | It had not recovered when the measurements ended in early 2020. | showcase_50_meta.json: lay_hook_en |
| 4468485284733308032, colour | Gaia also measures blue and red light. | methods.json: sections[0].body |
| 4468485284733308032, colour | Near the end about 9% of the blue light was missing, but only about 5% of the red. | computed: loss of BP, marked; computed: loss of RP, marked |
| 4468485284733308032, colour | Single blue and red dots scatter more than the white ones before. | computed: spread of the colours |
| 4468485284733308032, earth | The study has not compared this star with ZTF, a telescope on the ground. | walkable_1914_public.json: ztf_status = not_staged_ztf; showcase_50_meta.json: falsification_en |
| 4468485284733308032, earth | That matters, because fades late in the mission cluster across the whole data set. | showcase_50_meta.json: competing_models[dust-disk].contra_en |
| 4468485284733308032, earth | The star stays on a waiting list until ZTF data are checked. | showcase_50_meta.json: competing_models[dust-disk].contra_en |
| 4468485284733308032, study | The study lists the star as Tier B: a candidate, not an established object. | walkable_1914_public.json: candidate_class = TIER_B; methods.json: sections[0].body |
| 4468485284733308032, study | Two AI models looked at the same picture of this light curve, and both answered “worth a closer look”. | walkable_1914_public.json: neon_verdict = worth_closer_look; walkable_1914_public.json: opus_verdict = worth_closer_look; methods.json: sections[2].body |
| 4468485284733308032, study | That is a first filter, not a measurement. | methods.json: sections[2].body |
| 4468485284733308032, dust-disk, for | The drop speeds up and the light turns redder. | showcase_50_meta.json: competing_models[dust-disk].pro_en |
| 4468485284733308032, dust-disk, for | That fits a star going behind a huge cloud of dust, or a long eclipse by a disc. | showcase_50_meta.json: competing_models[dust-disk].pro_en |
| 4468485284733308032, dust-disk, against | The fade lies at the very end of the record, where many fades in this data set cluster. | showcase_50_meta.json: competing_models[dust-disk].contra_en |
| 4468485284733308032, dust-disk, against | A check with ZTF is still missing. | showcase_50_meta.json: competing_models[dust-disk].contra_en |
| 4468485284733308032, pulsating-star, for | A very slow magnetic cycle, or a star that varies slowly and irregularly, can drift fainter over five years. | showcase_50_meta.json: competing_models[pulsating-star].pro_en |
| 4468485284733308032, pulsating-star, against | The fade clearly speeds up in the final 550 days, and the light turns redder at the same time. | showcase_50_meta.json: competing_models[pulsating-star].contra_en |
| 4468485284733308032, be-star-envelope, for | A disc around the star that builds up or fades away could slowly dim it over several years. | showcase_50_meta.json: competing_models[be-star-envelope].pro_en |
| 4468485284733308032, be-star-envelope, against | No catalogue classes it as a star with bright emission lines, and ZTF data after 2020 still have to be checked. | showcase_50_meta.json: competing_models[be-star-envelope].contra_en |
| 4468485284733308032, overturn | ZTF measurements from 2020 to 2025. | showcase_50_meta.json: falsification_en |
| 4468485284733308032, overturn | They would separate an eclipse that lasts for years from a slow drift at the edge of the record. | showcase_50_meta.json: falsification_en |
<!-- end -->
