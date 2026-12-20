# Sound in Story and Explore

The score, the sound of flight and the ambience around stars are artistic choices. The two bass loops illustrate a visit to a celestial object. The optional light curve sonification draws its notes from measured Gaia G observations in the selected time window.

## What to listen for

Story, the extended edition and Explore use the [three original piano and string recordings](SCORE.md). Two recordings crossfade over nine seconds. A seek shortens the fade to 2.8 seconds.

In Explore, the music gradually widens above 330 Hz as the view opens. The added signal cancels when summed to mono. A change of scale must last 2.5 seconds before the music switches pieces. In the Star Map a quieter passage begins after 190 seconds, recovers over the following minute and repeats every 250 seconds without restarting the recording.

The flight effect follows local speed and the direction of a turn in free flight. Its low register stays central. Movement, arrival sounds, stellar ambience and optional sonification share the effects control.

## Speech priority

Story starts lowering the music up to 0.45 seconds before a line. The mixer holds the lower level for 1.6 seconds after speech and bridges short gaps between sentences. It also makes room for consonants by reducing the music around 2.3 kHz. The reduction there is 5.4 dB during speech and 6.2 dB in Act 3. Music recovers gradually after the last line.

During speech, transition effects fall to 36% of their usual gain, stellar ambience to 44% and the flight sound to 25%. A spoken description fades out the arrival phrase and its accompanying recording. A delayed focus chime stays silent if narration is loading or playing. The score and effects share a volume adjustment that accounts for whether narration plays through the Web Audio mixer or directly through a media element. At normal speed on an iPhone, buffered narration uses the same audio clock as the music.

A hidden tab, a stopped audio clock, muted effects or a pending or playing voice prevent a new sonification from starting. During sonification the music recedes, the arrival and flight sounds stop, stellar ambience fades out and the other effects fall silent. The rehearsal behind the loading screen is silent.

## Arrivals and changes of brightness

The arrival phrase moves from E to D and settles on A. The star sounds an octave above the planet. A galaxy has a longer, wider version of the planet phrase. The final A rises at the horizon and drops into the bass at a black hole. Each note combines two locally synthesised timbres with different attacks and decays.

The camera calls `audio.prepareArrival(kind)` at the start of a flight and `audio.arrive(kind, intensity)` once at the destination. The mixer spaces arrivals at least five seconds apart, fades any preceding approach effect and prevents a second focus chime. At full intensity, the score eases to 82% of its previous level and starts to recover after 0.85 seconds.

The star and planet use the phrase alone. Three destinations can each add one quiet stereo recording. The table gives the gain at full intensity before the effects control. Each recording fades in and out within the stated length.

| Destination | Recording | Playback rate | Gain | Filters | Length | Fade in | Fade out |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Galaxy | `sfx-parallax-a.mp3` | 1 | 0.70 | High-pass at 100 Hz and low-pass at 5 kHz | 3.5 s | 0.16 s | 1.00 s |
| Horizon | `sfx-umbra-a.mp3` | 1 | 0.68 | Low-pass at 4.4 kHz | 4.3 s | 0.20 s | 1.55 s |
| Black hole | `sfx-veil-b.mp3` | 1.5 | 0.07 | High-pass at 58 Hz | 3.1 s | 0.25 s | 0.70 s |

Only the selected recording loads during the approach. Story loads none of the three. The phrase plays alone if the recording is unavailable at arrival or if another transition began less than 0.95 seconds earlier. A late download cannot start a second sound. The mixer keeps the prepared recording for up to nine seconds. A new destination, `audio.cancelArrival()`, speech, sonification, muted effects or hiding the tab releases it.

Short changes of focus can still use the original glass chime. In the 48 kHz recording, the right channel was 9.48 dB louder than the left. The mixer transfers 43.4% of the right signal to the left once on decoding. The channel levels then differ by 0.01 dB and the sample peak falls from -12.47 to -17.42 dBFS. The mono level stays at -34.39 dBFS RMS. These values precede the chime gain and effects control.

In a star view the score can recede once per visit as the displayed brightness falls. This cue requires a recorded dip of at least 9% and a crossing from near the baseline. Its threshold is 65% of the recorded depth, limited to a range of 9% to 45% of baseline brightness. It briefly reduces the music to 68% of its previous level. It adds no sound to the light curve. Scrubbing, model curves, artefacts, narration and sonification cannot trigger it.

## Stellar ambience

The two original stereo loops have opposite polarity across most of the bass. In the prepared 5.6-second loops at 48 kHz, the stereo difference held 98.91% of the energy for the star and 98.31% for the black hole. This made the bass much louder in stereo than in mono.

During preparation, the mixer checks both channels before reversing the right channel if the difference energy exceeds nine times the centre energy. Both channels receive a gain of 0.625 to leave headroom for decoded peaks above full scale. These changes apply in memory. The resulting difference shares were 1.09% and 1.69% respectively, with sample peaks below -1.5 dBFS.

Six musical settings compensate for the different amounts of bass passed by the 75 Hz filter at each playback rate. A parallel branch takes upper harmonics from the same loop and filters them above 155 Hz. The settings describe the sound design and carry no classification of an object.

## Offline measurements

Chrome rendered each setting into a separate stereo `OfflineAudioContext` at 48 kHz for 14 seconds. The table covers seconds 6 to 14. The render used the actual ambience filters and an output gain of `0.65 * 0.94 * 10 ** ((4.82 + 3.06) / 20)` to represent the default effects level, master level, routed mix trim and nominal limiter gain. Each row compares the ambience alone with the same effect under speech attenuation. The test excluded the score, the voice signal and dynamic limiter action.

| Sound | Rate | RMS alone, dBFS | RMS under speech, dBFS | Sample peak alone, dBFS | Difference energy alone |
| --- | --- | --- | --- | --- | --- |
| Ordinary | 1 | -36.94 | -44.05 | -28.15 | 1.34% |
| Red | 8/9 | -37.11 | -44.23 | -27.66 | 1.59% |
| Giant | 3/4 | -37.10 | -44.23 | -27.19 | 2.04% |
| Blue | 4/3 | -37.03 | -44.09 | -28.02 | 1.12% |
| Faint | 3/2 | -37.02 | -44.05 | -28.06 | 1.12% |
| Black hole | 5/6 | -36.99 | -44.12 | -28.07 | 2.24% |

RMS uses mean power across the two channels. Difference energy is the power of `(left - right) / 2` divided by that mean power. The corresponding mono signal is `(left + right) / 2`. Its RMS was within 0.1 dB of stereo for all six settings.

The separate flight test measured the signal before the effects control at 44.1 and 48 kHz. Each scale setting of 0, 0.5 and 1 lasted three seconds at full motion. The final second of each hold measured between -41.17 and -41.02 dBFS RMS. Speech attenuation brought the distant flight to about -52.92 dBFS RMS. The highest sample peak over either run was -30.06 dBFS.

At the same two sample rates, the five synthesised arrival phrases alone measured between -38.58 and -37.92 dBFS RMS at full intensity before the effects control. The highest sample peak was -27.10 dBFS. These figures cover each complete phrase and exclude the optional stereo recordings.

To include the longer recording tails, Chrome rendered each of the following arrivals twice at 48 kHz. Both runs measured the first 4.5 seconds at full intensity before the effects control. Adding the recording changed the overall RMS by at most 0.26 dB.

| Destination | Phrase alone, dBFS RMS | With recording, dBFS RMS | With recording, sample peak in dBFS | With recording, difference energy |
| --- | --- | --- | --- | --- |
| Galaxy | -39.87 | -39.72 | -26.01 | 18.74% |
| Horizon | -39.48 | -39.22 | -26.20 | 23.62% |
| Black hole | -40.39 | -40.40 | -27.01 | 4.01% |

## Playback checks

Run `node --test scripts/test-narration.mjs scripts/test-sonification.mjs` from the application directory. For a listening check, pause during a musical transition, return from a hidden tab and compare a star with a black hole in stereo and mono. Test the effects control during flight and the start of a spoken description during sonification. Interrupt an approach to a galaxy, then fly to the horizon. Listen for a single arrival with a rising final note.

Offline renders cannot verify how a phone speaker reproduces the bass. Playback permission, the silent switch, interruptions and VoiceOver also need checks on the physical device.
