// Written for the film of versions 1.0 and 1.1. It does not fit the film of version 2.0.
// A score clock for the normal speed Story edition.
// Import storyTiming() for the cue sheet or storyClock() for arbitrary cuts.
// start and end are elapsed seconds from Play. filmStart and filmEnd use the
// transport scale. Each voice starts after its trigger plus its own delay.
// Defaults model a clear local run. Absent observations remain unmeasured.

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { readStoryTake } from './story-takes.mjs';
import { DocAudio } from '../src/audio.js';
import { SOLAR_LINE, SOLAR_RATE, SOLAR_PEAKS, OUTWARD_LINE, OUTWARD_START, OUTWARD_RATE, OUTWARD_PEAKS, solarFrame, outwardFrame, isOutward } from '../src/solar-clock.js';
const get = path => JSON.parse(readFileSync(new URL(path,import.meta.url),'utf8'));
const story=get('../data/narration.json');
const { durations }=get('../audio/manifest.json');
const round = n => Number(n.toFixed(3));
const PULL = 3.2;
const OPENING = 47.2;

// Analysis of the local mono recordings, in their original order. Each row
// holds byte length, RMS, 90th percentile and highest 10 ms RMS in dBFS,
// first and last speech, then internal pauses. Times are centiseconds.
// 44.1 kHz PCM, every third sample in each 10 ms window, threshold -44 dBFS.
// Bridge gaps below 400 ms and ignore isolated regions shorter than 30 ms.
// The first 577 Media Foundation samples are decoding delay.
// The eight guided recordings use the decoded 44.1 kHz browser stream.
const levels = {
  s01_01: [755252,-29,-24.2,-17.4,13,4612,204,293,566,611,953,1034,1344,1397,1638,1679,1938,1996,2252,2303,2740,2850,3197,3248,3591,3657,4129,4235,4365,4423],
  c01_02: [118743,-28.5,-24.2,-19.1,12,717,308,401],
  c01_03: [106204,-28.1,-23.5,-17.8,8,636,426,499],
  s02_01: [438856,-31.3,-25.7,-17.6,14,2724,165,205,345,1035,1337,1725,1821,1862,2092,2351,2391,2439],
  s02_02: [336500,-27.3,-23.1,-17.3,12,2083,344,395,1601,1647],
  s02_03: [397940,-27.6,-23.1,-16.3,20,2454,612,683,1442,1499,1601,1649,1741,1787],
  s02_04: [478606,-27.4,-22.8,-15.5,11,2961,350,396,1552,1619,2133,2183,2630,2698],
  s02_05: [476891,-29.3,-23.8,-16.9,26,2929,396,564,873,1103,1388,1713,1883,2091,2388,2496,2698,2747],
  s03_01: [211112,-27.5,-23,-16.9,8,1297,280,337,657,709],
  s03_02: [428826,-28.2,-23.6,-18.5,11,2581,341,406,1440,1508,2265,2335],
  s03_03: [418420,-27.3,-22.8,-17.7,13,2582,340,408,465,506,1178,1233],
  s04_01: [606501,-27.5,-22.9,-15.9,21,3766,185,235,458,528,1743,1790,2384,2432,2729,2769,3198,3241],
  s05_01: [885698,-28.1,-23.8,-18,11,5509,327,385,799,855,1570,1621,2255,2308,3105,3169,3777,3820,4076,4137,4680,4724,5302,5350],
  s05_02: [265865,-26.9,-22.4,-16.7,18,1639,979,1024,1234,1277],
  s06_01: [458083,-29.4,-24.5,-17.1,29,2526,429,483,734,787,1334,1644,2143,2194],
  s06_02: [449306,-29.5,-24.8,-16,33,2456,446,498,731,785,1092,1138,1312,1563,1880,1926,2059,2109],
  s06_03: [423810,-29.1,-24.1,-18.7,31,2384,364,413,863,1158,1511,1564,1820,1865,2106,2148],
  s07_01: [415912,-26.9,-22.5,-16,9,2581,1570,1618],
  c07_02: [200663,-27.9,-23.3,-17.7,11,1224,229,283,709,760],
  c07_03: [436392,-28.4,-23.7,-18.9,14,2705,88,132,435,523,1040,1107,1523,1589,2058,2108,2229,2299,2499,2577]
};

function profile(cue) {
  const guided = fileURLToPath(new URL('../audio/takes/guided/', import.meta.url));
  const b = readStoryTake(guided, cue.audio) ??
    readFileSync(new URL('../audio/' + cue.audio, import.meta.url));
  let duration;
  if (b.readUInt16BE(0) === 0xfffb && b.indexOf('Info') < 0) {
    // The local encoder writes mono MPEG 1 Layer III frames at 128 kb/s.
    let offset = 0, frames = 0;
    while (offset < b.length) {
      if (offset + 4 > b.length || b.readUInt16BE(offset) !== 0xfffb ||
          (b[offset + 2] & 0xfc) !== 0x90 || (b[offset + 3] & 0xc0) !== 0xc0)
        throw new Error('Invalid MPEG frame in ' + cue.id);
      offset += 417 + ((b[offset + 2] >> 1) & 1);
      frames++;
    }
    if (offset !== b.length) throw new Error('Truncated recording for ' + cue.id);
    duration = round(frames * 1152 / 44100);
  } else {
    const tag = b.indexOf('Info');
    if (tag < 0 || b.readUInt32BE(tag + 4) !== 15 ||
        b.toString('ascii', tag + 120, tag + 124) !== 'Lavf')
      throw new Error('Unrecognised recording header for ' + cue.id);
    const frames = b.readUInt32BE(tag + 8);
    const padding = b.readUIntBE(tag + 141, 3);
    duration = round((frames * 1152 - (padding >> 12) - (padding & 4095)) / 44100);
  }
  const [size, rmsDb, p90Db, highestDb, first, last, ...silence] = levels[cue.id];
  if (b.length !== size || duration < last / 100 || Math.abs(durations[cue.audio] - duration) > .1)
    throw new Error('Recheck speech measurements for ' + cue.id);
  return { duration, rmsDb, p90Db, highestDb, first, last, silence };
}
const profiles = Object.fromEntries(story.cuesStory.map(c => [c.id, profile(c)]));


// Advance the same pacing function as the mixer. The camera damps changes
// at 4.5 per second and follows the opening recording directly. At the end
// the clock stands at 270 while the camera travels on for another 3.2 s.
export function storyClock({ fps=60, delay=0, delays={}, launchDelay=.05 }={}) {
  if (!Number.isFinite(fps) || fps<10 || fps>240) throw new Error('Choose a frame rate from 10 to 240.');
  const valid = n => Number.isFinite(n) && n>=0 && n<=2.5;
  if (!valid(launchDelay) || !valid(delay) || !delays || typeof delays !== 'object' ||
      Array.isArray(delays) || Object.entries(delays).some(([id,n]) => !Object.hasOwn(profiles,id) || !valid(n)))
    throw new Error('Use known cue names and delays in seconds from zero to 2.5.');
  const step = 1/fps, dt = Math.min(step, .05);
  let real=launchDelay, film=0, smooth=1, active=null, next=0;
  const time=[launchDelay], position=[0], clips=[];
  const audio=Object.assign(Object.create(DocAudio.prototype), {
    enabled:true, voiceEnabled:true, voiceKind:'film', missing:new Set(), durations,
    available:new Set(Object.keys(durations)), _playBlocked:false, _stallSec:0, _lastAudioTime:-1
  });
  const sequence=story.cuesStory;
  while (film<story.duration) {
    if (real>1200) throw new Error('Film clock failed to advance.');
    let speed=1;
    if (active && film<=active.end) {
      const row=clips.at(-1), v=audio.voiceEl;
      v.currentTime=Math.max(0, Math.min(v.duration,real+step-row.start));
      v.ended=real+step+1e-8>=row.end;
      v.paused=real+step+1e-8<row.start;
      speed=audio.getFilmTimeScale(active,film,dt);
    } else active=null;
    smooth=speed<.01 ? 0 : smooth+(speed-smooth)*(1-Math.exp(-4.5*dt));
    let target=Math.min(story.duration,film+dt*smooth);
    if (active?.id==='s01_01') {
      const v=audio.voiceEl;
      smooth=(active.end-active.start)/OPENING;
      target=v.ended ? active.end+.0001 : v.paused ? film+dt*smooth :
        Math.min(active.end-.0001,Math.max(film,active.start+v.currentTime*smooth));
      if(target>=active.end)smooth=(11.80-11.65)/(47.20-46.92);
    } else if (active?.id===SOLAR_LINE) {
      const v=audio.voiceEl;
      target=solarFrame(film,dt,v.paused||v.ended?null:v.currentTime,false);
      smooth=target>=active.end?1:SOLAR_RATE;
    } else if (active && active.id!==OUTWARD_LINE && speed<.01 && target>active.end-.06) target=Math.max(film,active.end-.06);
    const outerVoice = active?.id===OUTWARD_LINE ? audio.voiceEl : null;
    target=outwardFrame(film,target,dt,outerVoice && !outerVoice.ended && !outerVoice.paused ? outerVoice.currentTime : null,false);
    if(isOutward(film))smooth=1;
    film=target;
    real+=step;
    time.push(real);
    position.push(film);
    const cue=sequence[next];
    if (cue && film>=cue.start) {
      const offset=delays[cue.id]??delay;
      const duration=profiles[cue.id].duration;
      clips.push({
        id:cue.id, act:cue.act, filmStart:cue.start, filmEnd:cue.end, trigger:round(real),
        delay:offset, start:real+offset, end:real+offset+duration, duration
      });
      audio.activeCueId=cue.id;
      audio.voiceEl={duration,readyState:4};
      audio._startedOnce=true;
      audio._lastAudioTime=-1;
      audio._stallSec=0;
      active=cue;
      next++;
    }
  }

  function at(t) {
    if (!Number.isFinite(t)) throw new Error('Expected a film position in seconds.');
    if (t<=0) return 0;
    if (t>=story.duration) return real;
    let a=0, b=time.length-1;
    while (b-a>1) {
      const m=(a+b)>>1;
      if (position[m]<t) a=m;
      else b=m;
    }
    return time[a]+(t-position[a])*(time[b]-time[a])/(position[b]-position[a]);
  }
  function filmAt(seconds) {
    if (seconds<=launchDelay) return 0;
    if (seconds>=real) return story.duration;
    const frame=(seconds-launchDelay)*fps, i=Math.min(position.length-2,Math.floor(frame));
    return position[i]+(frame-i)*(position[i+1]-position[i]);
  }
  // Match the offset chosen in DocAudio.update when the user jumps into
  // a spoken line. Skip the final 350 ms just as the player does.
  function seek(t) {
    const row=clips.find(c => isOutward(t) ? c.id===OUTWARD_LINE : c.id!==OUTWARD_LINE && t>=c.filmStart && t<=c.filmEnd);
    if (row) {
      const raw=t-row.filmStart;
      const pace=row.id===SOLAR_LINE ? SOLAR_RATE : row.id===OUTWARD_LINE ? OUTWARD_RATE : 0;
      const offset=pace ? (raw/pace<.075 ? 0 : raw/pace) :row.id==='s01_01' ? (raw<.075?0:raw*row.duration/(row.filmEnd-row.filmStart)) :
        raw<=.25 ? 0 : raw>.65 ? raw*row.duration/(row.filmEnd-row.filmStart) : raw;
      if (offset<row.duration-.35)
        return { cue:row.id, offset:round(offset), score:round(row.start+offset), film:t };
    }
    return { cue:null, offset:null, score:round(at(t)), film:t };
  }
  return { clips, fps, launchDelay, at, filmAt, seek, filmEndSeconds:real, playbackSeconds:real+PULL };
}


// Only published titles and the times of the light curve cursor are emitted.
// The illustrative model is independent of the faintest measured visit.
function readStars() {
  const sources=get('../data/walkable_1914_public.json').stars;
  const meta=get('../data/showcase_50_meta.json');
  const curves=get('../data/showcase_lightcurves.json');
  return story.storyAct6.map((s,i) => {
    const row=sources.find(r => String(r.source_id||r.id)===String(s.source_id));
    const title=meta.find(r => String(r.source_id||r.id)===String(s.source_id)).title_en;
    const data=curves[s.source_id];
    const startDay=Number.isFinite(row.t_first) ? Math.max(1660,row.t_first-90) : 1750;
    const endDay=Number.isFinite(row.t_last) ? Math.min(3675,row.t_last+90) : 3620;
    const marked=data.t_day.flatMap((day,j) => data.marked[j] && Number.isFinite(data.flux_g[j]) &&
      day>=startDay && day<=endDay ? [{ day, g:data.flux_g[j] }] : []);
    if (!marked.length) throw new Error('No marked visits for ' + title);
    const low=marked.reduce((a,b) => a.g<b.g ? a : b);
    const point=u => s.start+(s.end-s.start)*u;
    const stops = [[[1929.377,.24],[1929.553,.45]],[[2625.825,.27],[3103.053,.65]],[[2745.133,.45]]][i];
    const stop = stops.find(([day])=>day===low.day);
    if (!stop) throw new Error('The guided observation changed for ' + title);
    return {
      key:'star'+(i+1), title, model:s.morphModel, filmStart:s.start, filmEnd:s.end,
      filmMinimum:point(stop[1]*s.morphAt), filmModel:point(s.morphAt)
    };
  });
}
const films=readStars();

function picture(clock) {
  const { at }=clock;
  const span=(filmStart,filmEnd) => ({
    filmStart:round(filmStart), filmEnd:round(filmEnd), start:round(at(filmStart)), end:round(at(filmEnd))
  });
  const chapters=story.acts.map(x => ({ id:x.id, title:x.title, ...span(x.start,x.end) }));
  const stars=films.map(s => ({
    key:s.key, title:s.title, model:s.model, ...span(s.filmStart,s.filmEnd),
    filmMinimum:round(s.filmMinimum), minimumAt:round(at(s.filmMinimum)),
    filmModel:round(s.filmModel), modelAt:round(at(s.filmModel))
  }));
  const scenes=[
    [0,2.5,'Opening sky'], [2.5,11.8,'Horizon, Virgo and the Local Group'],
    [11.8,28,'Milky Way and Sun'], [28,44,'Solar System'],
    [44,55.44,'Europe'], [55.44,59.6,'Moon'], [59.6,OUTWARD_START,'Gaia at L2'], [OUTWARD_START,70,'Outer planets'],
    [70,108,'Survey orbit'], [108,158,'The Sieve'], [158,194,'Reopening the survey'],
    ...films.map(s => [s.filmStart,s.filmEnd,s.title]), [242,270,'Return to the stars of the study']
  ].map(([a,b,label]) => ({ label, ...span(a,b) }));
  scenes.push({label:'Pull back into Explore',filmStart:270,filmEnd:270,
    start:round(clock.filmEndSeconds),end:round(clock.playbackSeconds)});

  const markers=[];
  const mark=(id,film,label) => markers.push({id,film:round(film),at:round(at(film)),label});
  // Opening flight knots and reference frames. The opening camera
  // follows the recording rather than the transport's linear scale.
  for (const [id,seconds,label] of [
    ['sky',.304,'Opening sky'], ['answer',5.146,'Cosmic web in view'],
    ['silence',12.236,'Opening survey view'], ['horizon',22.30,'Horizon expands'],
    ['inside',31.04,'Return inside the horizon'], ['virgo',40.3,'Virgo approach'],
    ['group',43.36,'Local Group'], ['localDisc',47.30,'Milky Way'],
    ['home',48.63,'Towards home']
  ]) {
    const film=seconds<2.5 ? seconds : 2.5+(seconds-2.5)*9.3/OPENING;
    if (['sky','answer','silence','horizon','inside'].includes(id))
      markers.push({ id, film:round(clock.filmAt(seconds)), at:seconds, label, fixed:true });
    else mark(id,film,label);
  }
  mark('sunlight',27.25,'Approach to the Sun');
  const visits=[['sun','Sun'],['mercury','Mercury'],['venus','Venus'],['earth','Earth and Moon']];
  visits.forEach(([id,label],i)=>mark(id,29.5+(SOLAR_PEAKS[i]-1.5)*SOLAR_RATE,label));
  const away=[['mars','Mars'],['belt','Asteroid belt'],['jupiter','Jupiter'],['saturn','Saturn'],
    ['uranus','Uranus'],['neptune','Neptune'],['returnSun','Look back to the Sun']];
  away.forEach(([id,label],i)=>mark(id,OUTWARD_START+OUTWARD_PEAKS[i]*OUTWARD_RATE,label));
  for (const [id,film,label] of [
    ['tribute',45.35,'European teams'], ['lunar',55.44,'Lunar orbit'], ['l2',59.6,'Gaia at L2'],
    ['tiles',70+38*.29,'Survey tiles emerge'], ['swarm',70+38*.54,'Survey swarm'],
    ['candidates',70+38*.92,'Candidate field'], ['known',108+50*.31,'Known sources fade'],
    ['asteroids',108+50*.42,'Asteroid pass'], ['gold',108+50*.84,'Gold beacons'],
    ['reopen',158+36*.058,'Reopen the field'], ['scan',158+36*.23,'Scan waves'],
    ['pixel',158+36*.555,'Pixel checks'], ['selection',158+36*.605,'Featured stars'],
    ['lastScan',158+36*.76,'Last scan'], ['return',242,'Back to the stars'],
    ['map',245.5,'Stars fully visible'], ['pull',270,'Final camera move']
  ]) mark(id,film,label);
  for (const s of films) {
    mark(s.key,s.filmStart,s.title);
    mark(s.key+'Low',s.filmMinimum,'Cursor reaches faintest marked visit');
    mark(s.key+'Model',s.filmModel,'Illustrative model');
  }
  markers.sort((a,b) => a.at-b.at);
  return {chapters, scenes, markers, stars};
}


function voiceSheet(clock) {
  const cues=clock.clips.map(c => {
    const {rmsDb,p90Db,highestDb,first,last,silence}=profiles[c.id];
    const rests=[];
    for (let i=0;i<silence.length;i+=2)
      rests.push([round(c.start+silence[i]/100), round(c.start+silence[i+1]/100)]);
    return {...c, start:round(c.start),end:round(c.end),
      manifest:durations[story.cuesStory.find(x => x.id===c.id).audio],
      slotEnd:round(clock.at(c.filmEnd)), speechStart:round(c.start+first/100),
      speechEnd:round(c.start+last/100), rmsDb,p90Db,highestDb,rests};
  });
  const gaps=[];
  for (let i=0;i<=cues.length;i++) {
    const previous=cues[i-1], next=cues[i];
    const start=previous?.speechEnd??0, end=next?.speechStart??clock.playbackSeconds;
    if (start>end) throw new Error('Overlapping lines at cue ' + i);
    // In film mode the mixer anticipates the next voice by 450 ms, holds
    // for 1.6 s and bridges gaps with under 2.2 s left during the first 4 s.
    const release=previous ? previous.end+1.6 : 0;
    const prepare=next ? next.trigger-.45 : clock.playbackSeconds;
    const bridge=previous && next && next.trigger-release<2.2;
    const open=bridge || prepare<=release ? null : [round(release),round(prepare)];
    gaps.push({after:previous?.id??null,before:next?.id??null,start,end:round(end),open});
  }
  return {cues,gaps};
}

export function storyTiming(options={}) {
  const clock=storyClock(options);
  const plan={
    edition:'story', fps:clock.fps, launchDelay:clock.launchDelay,
    filmSeconds:story.duration, filmEndSeconds:round(clock.filmEndSeconds),
    playbackSeconds:round(clock.playbackSeconds), pullSeconds:PULL,
    ...voiceSheet(clock), ...picture(clock)
  };
  if (options.observed) plan.verification=compareStory(plan,options.observed);
  return plan;
}


// Absence of a sample is different from zero drift. Never substitute a
// prediction for an unobserved event, including after a jump or interruption.
export function compareStory(plan,watch) {
  if (!watch || !watch.chapters || !watch.cues || !watch.markers)
    throw new Error('Expected a Story observation.');
  const check=(predicted,observed) => Number.isFinite(observed)
    ? {expected:predicted,observed:round(observed),delta:round(observed-predicted)}
    : {expected:predicted,observed:null,delta:null};
  return {
    continuous:!!watch.complete && !watch.interrupted,
    chapters:plan.chapters.map((c,i) => {
      const start=check(c.start,watch.chapters[c.id]);
      const end=check(c.end,watch.chapters[plan.chapters[i+1]?.id??'end']);
      return {id:c.id,start,end,spanDelta:start.delta==null || end.delta==null ? null : round(end.delta-start.delta)};
    }),
    cues:plan.cues.map(c => {
      const seen=watch.cues[c.id];
      return {id:c.id,start:check(c.start,seen?.start),end:check(c.end,seen?.end),
        delay:Number.isFinite(seen?.delay) ? round(seen.delay) : null};
    }),
    markers:plan.markers.map(m => ({id:m.id,...check(m.at,watch.markers[m.id]),
      music:check(m.at,watch.score?.markers?.[m.id])})),
    visuals:plan.stars.map(s => {
      const shown=watch.visuals?.[s.key];
      return {id:s.key,entry:check(s.start,shown?.entry),minimum:check(s.minimumAt,shown?.minimum),
        model:check(s.modelAt,shown?.model)};
    }),
    playback:check(plan.playbackSeconds,watch.playbackSeconds)
  };
}



// Functions passed to page.evaluate must be self contained. The passive
// observer starts before the normal Play gesture and never controls the app.
// await page.evaluate(startStoryWatch, storyTiming())
// const result = await page.evaluate(readStoryWatch)
// const deltas = compareStory(storyTiming(), result)
export function startStoryWatch(plan) {
  const key=Symbol.for('gaia.storyTiming');
  if (window[key]?.active) throw new Error('Already observing this film.');
  const app=window.__GAIA_DOKU__;
  if (!app || app.engine.docEdition!=='story') throw new Error('Open the Story edition first.');
  const { audio, engine, narration }=app;
  const r=n => Number(n.toFixed(3));
  const score={chapters:{},markers:{},activeFrames:0,missingFrames:0};
  const result={complete:false,interrupted:false,chapters:{},markers:{},cues:{},visuals:{},score};
  const points=[
    ...plan.chapters.map(c => [c.filmStart,c.id,result.chapters]),
    [plan.filmSeconds,'end',result.chapters],
    ...plan.markers.map(m => [m.film,m.id,result.markers])
  ].sort((a,b) => a[0]-b[0]);
  const stars=plan.stars.map((s,i) => {
    const row=engine.allStars?.find(v => String(v.source_id||v.id)===String(narration.storyAct6[i].source_id));
    const a=Number.isFinite(row?.t_first_marked) ? Math.max(1660,row.t_first_marked-90) : 1750;
    const b=Number.isFinite(row?.t_last_marked) ? Math.min(3675,row.t_last_marked+90) : 3620;
    const day=a+(b-a)*(s.filmMinimum-s.filmStart)/(s.filmEnd-s.filmStart);
    return {...s, title:row?.shortName||s.title, phase:(day-1660)/(3675-1660)};
  });
  const clean=s => String(s||'').toLowerCase().replace(/[^a-z0-9]/g,'');
  let frame=0, zero=null, previous=0, previousTime=0, point=0;
  let previousCue=null, previousMusic=null;
  function stop() {
    window[key].active=false;
    cancelAnimationFrame(frame);
  }
  function next() { frame=requestAnimationFrame(sample); }
  function sample() {
    const ctx=audio.ctx;
    if (zero===null) {
      if (!ctx || !audio.enabled || engine.mode!=='film' || engine.paused || ctx.state!=='running')
        return next();
      zero=ctx.currentTime-Math.min(.05,engine.time);
      if (engine.time>.15) result.interrupted=true;
    }
    const now=ctx.currentTime-zero, film=engine.time;
    if (engine.mode!=='film') {
      result.playbackSeconds=r(now);
      result.complete=Number.isFinite(result.chapters.end);
      if (!result.complete) result.interrupted=true;
      return stop();
    }
    if (engine.paused || document.hidden || !audio.enabled || audio._playBlocked ||
        ctx.state!=='running' || audio.rate!==1 || film<previous-.001) result.interrupted=true;
    const jumped=film>previous+.2 && now-previousTime<.15;
    if (jumped) result.interrupted=true;
    if (result.interrupted) {
      result.interruption = {
        film:r(film), previous:r(previous), elapsed:r(now), frameSeconds:r(now-previousTime),
        jumped, paused:engine.paused, hidden:document.hidden, enabled:audio.enabled,
        blocked:!!audio._playBlocked, audioState:ctx.state, rate:audio.rate
      };
      return stop();
    }
    const music=audio.scorePosition;
    const audible=Number.isFinite(music);
    if (audible) score.activeFrames++;
    else score.missingFrames++;
    while (point<points.length && points[point][0]<=film) {
      const [threshold,id,group]=points[point++];
      const fraction=film>previous ? Math.max(0,(threshold-previous)/(film-previous)) : 0;
      group[id]=r(previousTime+(now-previousTime)*fraction);
      if (audible) {
        const values=group===result.chapters ? score.chapters : score.markers;
        values[id]=r(previousMusic==null ? music : previousMusic+(music-previousMusic)*fraction);
      }
    }
    const cue=audio.voiceKind==='film' && plan.cues.find(c => c.id===audio.activeCueId);
    if (cue) {
      const seen=result.cues[cue.id]??={trigger:r(now)};
      const el=audio.voiceEl;
      const speaking=el && el.readyState>=2 && !el.paused && !el.ended;
      if (speaking && seen.start===undefined) {
        seen.start=r(now-el.currentTime);
        seen.delay=r(Math.max(0,seen.start-seen.trigger));
        seen.duration=r(el.duration);
      }
      if (speaking && audible) {
        const delta=r(music-cue.start-el.currentTime);
        const drift=seen.score??={first:delta,max:delta};
        drift.last=delta;
        if (Math.abs(delta)>Math.abs(drift.max)) drift.max=delta;
      }
      if (el?.ended && seen.end===undefined && seen.start!==undefined) seen.end=r(now);
      previousCue=cue.id;
    } else if (previousCue) {
      const last=result.cues[previousCue];
      if (last.start!==undefined && last.end===undefined && audio.voiceEl?.ended) last.end=r(now);
      previousCue=null;
    }
    if (film>=194 && film<242 && engine.activeSceneKey==='hypotheses') {
      const star=stars.find(s => film>=s.filmStart && film<s.filmEnd);
      if (star && clean(document.getElementById('caseName')?.textContent).includes(clean(star.title))) {
        const view=result.visuals[star.key]??={entry:r(now),scoreEntry:audible?r(music):null};
        if (engine.casePhase>=star.phase && view.minimum===undefined) {
          view.minimum=r(now);
          view.scoreMinimum=audible?r(music):null;
        }
        if (view.model===undefined && (document.querySelector('#caseHypBtns .hyp-btn.is-active')?.dataset.model===star.model ||
            /^Illustrative hypothesis/i.test(document.getElementById('caseStageLabel')?.textContent||''))) {
          view.model=r(now);
          view.scoreModel=audible?r(music):null;
        }
      }
    }
    previous=film;
    previousTime=now;
    previousMusic=audible ? music : null;
    next();
  }
  window[key]={active:true,result,stop};
  next();
  return true;
}

export function readStoryWatch(stop=false) {
  const state=window[Symbol.for('gaia.storyTiming')];
  if (!state) throw new Error('Start the Story observer first.');
  if (stop && state.active) state.stop();
  return state.result;
}

// Use on a separate, already activated Story test page. This short probe
// changes position and restores the original transport state afterwards.
export async function probeStorySeek({plan, checks, timeout=5000}) {
  if (window[Symbol.for('gaia.storyTiming')]?.active) throw new Error('Keep the continuous run intact.');
  const {engine,audio}=window.__GAIA_DOKU__;
  if (!audio.enabled || !audio.voiceEnabled || audio.ctx?.state!=='running' ||
      engine.mode!=='film' || engine.docEdition!=='story' || audio.rate!==1)
    throw new Error('Activate Story with narration at normal speed first.');
  const r=n => Number(n.toFixed(3));
  const initial=engine.time, playing=!engine.paused;
  const out=[];
  try {
    for (const check of checks) {
      if (!check.cue || !Number.isFinite(check.film)) throw new Error('Choose a spoken position.');
      const cue=plan.cues.find(c => c.id===check.cue);
      if (!cue) throw new Error('Unknown spoken position.');
      const began=audio.ctx.currentTime;
      await engine.seek(check.film,true);
      const until=performance.now()+timeout;
      let seen=false;
      while (performance.now()<until) {
        await new Promise(resolve => requestAnimationFrame(resolve));
        const el=audio.voiceEl;
        if (audio._playBlocked) break;
        if (audio.activeCueId!==check.cue || !el || el.ended || el.paused || el.readyState<2) continue;
        const wait=audio.ctx.currentTime-began;
        const score=cue.start+el.currentTime;
        const music=audio.scorePosition;
        const result={cue:cue.id, film:check.film, expected:check.score, score:r(score),
          wait:r(wait), delta:r(score-check.score-wait), scene:engine.activeSceneKey,
          firstMusicDelta:Number.isFinite(music)?r(music-score):null};
        // Distinguish the first decoded instant from the settled playhead.
        await new Promise(resolve => setTimeout(resolve,350));
        const settled=audio.scorePosition;
        result.settledMusicDelta=Number.isFinite(settled) && audio.activeCueId===cue.id && !el.ended
          ? r(settled-cue.start-el.currentTime) : null;
        out.push(result);
        seen=true;
        break;
      }
      if (!seen) out.push({cue:cue.id, film:check.film, missing:true});
    }
  } finally { await engine.seek(initial,playing); }
  return out;
}
