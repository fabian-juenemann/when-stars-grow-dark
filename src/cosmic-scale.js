import { enlarged } from './journey-light.js';
// Survey space encodes radial distance from our observing position. The
// nearby, linear scene instead models a 50,000 light year Galactic radius.
// The same coordinate in a blend between maps has no unique physical depth.
export const HORIZON_RADIUS=560;
// From here on the false-colour Planck sphere is the view, no longer the web.
export const OLDEST_LIGHT_FROM=350;
// Further in, the shader of the map draws nothing any more: smooth(229,428,235) is just above its limit of .002.
const OLDEST_LIGHT_SEEN=235;
// Use a separate radius for recombination and the particle horizon.
export const LAST_SCATTER_RADIUS=60+500*Math.log(45250/54)/Math.log(46500/54);
export function surveyDistance(radius){
  if(!Number.isFinite(radius)||radius<0||radius>HORIZON_RADIUS)return null;
  return radius<60?54*Math.pow(radius/60,1/.55):54*Math.pow(46500/54,(radius-60)/500);
}
export function localText(radius){
  const ly=radius*50000;
  return ly<1000?Math.round(ly)+' ly':ly<1e6?(ly/1000).toFixed(ly<10000?1:0)+' kly':(ly/1e6).toFixed(2)+' Mly';
}
function surveyText(radius){
  const d=surveyDistance(radius);
  if(d===null)return 'Overview';
  if(d<1)return '~'+Math.round(d*1000)+' kly';
  if(d<1000)return '~'+d.toFixed(d<10?1:0)+' Mly';
  return '~'+(d/1000).toFixed(d<10000?2:1)+' Gly';
}
const namedSurvey=key=>key==='virgo'||key==='virgo_core'||key==='web'||key==='observable'||
  key==='cmb'||(key?.startsWith('CL_')&&key!=='CL_LOCAL_GRP');
export function scaleState(x,y,z,stop,survey,travelling){
  const radius=Math.hypot(x,y,z);
  const localAnchor=Math.min(
    Math.hypot(x-24.9841949,y+18.6770778,z-40.41968),
    Math.hypot(x-32.69863,y+28.38956,z-33.768302)
  );
  const beyond=radius>HORIZON_RADIUS;
  const near=localAnchor<19||(stop==='local_group'||stop==='CL_LOCAL_GRP'||stop?.startsWith('view:'))&&radius<77;
  const compressed=survey||beyond||radius>=83||!near&&(radius>=68||namedSurvey(stop)&&radius>=37);
  const blend=!beyond&&!survey&&!near&&(travelling&&radius>38&&radius<82||
    (!namedSurvey(stop)&&radius>=56&&radius<68));
  return {radius,near,beyond,compressed,blend,enlarged:enlarged(radius,survey?1:0)>0,
    text:blend?'Changing scale':compressed?surveyText(radius):localText(radius),
    label:blend||beyond?'VIEW':compressed?'MAP RADIUS':'FROM SUN'};
}

// planck is said only while that map is drawn (sourced in engine.js). note is the one sentence that everybody reads. changed says where the picture is not to scale, for those who ask.
const SQUEEZED='The map is squeezed so that near and far fit into one picture.',LARGER=' Galaxies are drawn larger than they are.',GAPS=' Sky surveys have covered only part of the sky.';
/** What is not to scale around a chosen galaxy, or after it was passed. */
export const mapLimits=state=>SQUEEZED+(state?.enlarged?LARGER:'')+GAPS;
export function viewCaption(stop,state,survey,stats,travelling=false,row=null){
  if(travelling)return null;
  const {radius:r,beyond,compressed,blend,enlarged:drawnLarger}=state,drawn=!stats.failed&&stats.loaded!==false,larger=drawnLarger&&drawn?LARGER:'',gaps=drawn?GAPS:'';
  if(survey){
    if(stats.failed)return {id:'survey',scale:'Measured galaxies only',note:'The surveys could not be loaded. Switch Measured galaxies only off and on again.'};
    if(!stats.loaded)return {id:'survey',scale:'Measured galaxies only',note:'The galaxies are on their way.'};
    return {id:'survey',scale:'Measured galaxies only',note:'Only what sky surveys have measured, with nothing added.',
      changed:(stats.count+(stats.desi||0)).toLocaleString('en-GB')+' catalogue records and '+stats.clusters.toLocaleString('en-GB')+' clusters.'+(stats.partial?' Some of them could not be loaded.':'')+GAPS+' '+SQUEEZED};
  }
  if(row)return {id:'solar_sky',scale:row.title,note:'This is where it stands in the sky, seen from the Sun.',changed:'Only its direction is shown: '+row.raDeg.toFixed(3)+'° RA, '+row.decDeg.toFixed(3)+'° Dec.',row};
  if(beyond)return {id:'observable',scale:'Observable Universe',note:'As far as anyone can see from Earth.',changed:SQUEEZED+gaps,planck:' The oldest light is shown in false colours.'};
  if(blend)return {id:'web',scale:'Changing scale',note:'On the way from the nearest galaxies to the map of all the others.',changed:SQUEEZED+larger+gaps};
  if(compressed){
    if(stop==='cmb'&&r>OLDEST_LIGHT_SEEN||r>OLDEST_LIGHT_FROM)return {id:'cmb',scale:'Oldest light',note:'The oldest light that can still be seen.',changed:SQUEEZED+larger+gaps,planck:' Tiny differences in temperature are shown in false colours.'};
    if(stop==='virgo'||stop==='virgo_core'||stop==='CL_VIRGO')return {id:stop,scale:'Virgo Cluster',note:'A city of galaxies, about 54 million light years away.',changed:SQUEEZED+larger+gaps};
    if(!stats.loaded)return {id:'web',scale:'Cosmic Web',note:stats.failed?'The galaxies could not be loaded.':'The galaxies are on their way.'};
    return {id:'web',scale:'Cosmic Web',note:'Almost every point here is a whole galaxy.',changed:SQUEEZED+larger+gaps};
  }
  if(stop==='discover')return {id:stop,scale:'Milky Way and Clouds',note:'Home, with two small neighbours. The bright points around the Sun are this study\'s stars.'};
  if(stop==='study')return {id:stop,scale:'Stars in the film',note:'Choose a marked star and see how its light changed.'};
  if(stop==='solar_sky')return {id:stop,scale:'Sky from the Sun',note:'The whole sky, seen from the Sun.'};
  if(stop==='lmc')return {id:stop,scale:'Magellanic Clouds',note:'Two small galaxies, joined by a faint bridge of stars.'};
  if(stop?.startsWith('view:')||stop?.startsWith('galaxy')||stop==='sun_gal'||stop?.startsWith('nebula:'))return null;
  if(r>10)return {id:'local_group',scale:'Local Group',note:'The Milky Way, Andromeda and their small neighbours.',changed:'Andromeda is 2.54 million light years away. Beyond it, the map is squeezed.'+larger};
  if(r>3.1)return {id:'lmc',scale:'Milky Way and satellites',note:'The Milky Way and its small companions.',changed:'Beyond them, the map is squeezed so that near and far fit into one picture.'};
  return null;
}
