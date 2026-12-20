// Survey space encodes radial distance from our observing position. The
// nearby, linear scene instead models a 50,000 light year Galactic radius.
// The same coordinate in a blend between maps has no unique physical depth.
export const HORIZON_RADIUS=560;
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
  return {radius,near,beyond,compressed,blend,
    text:blend?'Changing scale':compressed?surveyText(radius):localText(radius),
    label:blend||beyond?'VIEW':compressed?'MAP RADIUS':'FROM SUN'};
}

export function viewCaption(stop,state,survey,stats,travelling=false,row=null){
  if(travelling)return null;
  const {radius:r,beyond,compressed,blend}=state;
  if(survey){
    const note=stats.failed?'Unavailable. Switch Survey Only off and on to retry.':
      !stats.loaded?'Loading catalogues…':
      (stats.count+(stats.desi||0)).toLocaleString('en-GB')+' records · '+stats.clusters.toLocaleString('en-GB')+' clusters · '+(stats.partial?'partial load':'incomplete sky');
    return {id:'survey',scale:'SURVEY ONLY',note};
  }
  if(row)return {id:'solar_sky',scale:row.title,note:'Direction only · '+row.raDeg.toFixed(3)+'° RA · '+row.decDeg.toFixed(3)+'° Dec',row};
  if(beyond)return {id:'observable',scale:'OBSERVABLE UNIVERSE',note:'Planck in false colour · galaxy survey positions'};
  if(blend)return {id:'web',scale:'CHANGING SCALE',note:'Local space blends into a compressed survey map'};
  if(compressed){
    if(stop==='cmb'||r>350)return {id:'cmb',scale:'OLDEST LIGHT',note:'Planck · temperature differences in false colour'};
    if(stop==='virgo'||stop==='virgo_core'||stop==='CL_VIRGO'){
      return {id:stop,scale:'VIRGO CLUSTER',note:'Near M87 · about 54 Mly away · compressed map'};
    }
    return {id:'web',scale:'COSMIC WEB',note:stats.loaded?'Partial surveys · compressed map · enlarged galaxies':stats.failed?'Survey unavailable':'Loading surveys…'};
  }
  if(stop==='discover')return {id:stop,scale:'MILKY WAY AND CLOUDS',note:'Gold rings mark stars in the study'};
  if(stop==='study')return {id:stop,scale:'IN THE FILM',note:'Select a star to see its light curve'};
  if(stop==='solar_sky')return {id:stop,scale:'SKY FROM THE SUN',note:'Panorama and mapped stars'};
  if(stop==='lmc')return {id:stop,scale:'MAGELLANIC CLOUDS',note:'Two irregular galaxies and a faint stellar bridge'};
  if(stop?.startsWith('view:')||stop?.startsWith('galaxy')||stop==='sun_gal'||stop?.startsWith('nebula:'))return null;
  if(r>10)return {id:'local_group',scale:'LOCAL GROUP',note:'Milky Way and Andromeda · 2.54 Mly apart'};
  if(r>3.1)return {id:'lmc',scale:'MILKY WAY AND SATELLITES',note:'Nearby galaxies on a linear scale'};
  return null;
}
