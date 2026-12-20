// The redshift survey and the linear map of the Local Group share the
// same line of sight. Only the camera and the survey origin move.
import * as T from 'three';
import { ScaleTrack, curveJoin } from '/saltkit/engine/scale-track.js';
import { smooth, lerp } from '/saltkit/engine/math.js';
import { VIRGO_ELLIPTICAL } from './virgo-field.js';

// The voice, music and unvoiced edition use one continuous time map.
// Playback and scrubbing both sample it, including during silent pauses.
const phrasing=new ScaleTrack([
  [0,.10],[3.04,.34],[10.39,.80],[19.8,1.24],[26.8,1.416],[27.49,1.48],
  [28.84,2.4],[32.48,4.90],[36.82,7.40],[41.91,9.80],[44.80,10.95],
  [46.13,11.37],[46.92,11.65],[47.20,11.80]
]);
export const OPENING_SECONDS=47.20;
export const OPENING_RATE=9.30/OPENING_SECONDS;
// The camera continues with the slope of the last narration knot.
export const OPENING_EXIT_RATE=(11.80-11.65)/(47.20-46.92);
// Audio can advance by a second between two presentations on a busy GPU.
// Follow a late reading gradually even if the source ended in that frame.
// User seeks already set the transport position directly.
export function openingFrame(time,step,voice,ended=false){
  if(!(step>0))return time;
  const cap=time+OPENING_RATE*step*1.32;
  if(ended)return Math.min(11.8001,cap);
  const target=2.5+Math.min(OPENING_SECONDS,Math.max(0,voice))*OPENING_RATE;
  return Math.max(time,Math.min(11.7999,cap,target));
}
const phrasingResult=new Float64Array(1);
export function openingTime(seconds){
  return phrasing.sample(seconds,phrasingResult)[0];
}

const V=VIRGO_ELLIPTICAL;

// Approach Virgo on the line back towards the Galactic Centre. Carry
// the horizontal reference through the pole instead of asking lookAt
// to choose a new up direction on the far side of the meridian.
const meridian=1.47;
const alongV=V.x*Math.sin(meridian)+V.z*Math.cos(meridian);
const sideV=V.x*Math.cos(meridian)-V.z*Math.sin(meridian);
const pitchV=Math.atan2(V.y,alongV);
const yawV=Math.asin(sideV/V.length());

// Track time, meridian, pitch, vertical field, roll and cross-track angle.
const view=new ScaleTrack([
  [0,    .80, .38, 50, -.018, 0],
  [1.50, .92, .46, 50, -.018, 0],
  [2.4,  .98, .51, 49, -.016, .01],
  [3.7, 1.11, .74, 48, -.016, .07],
  [5.1, 1.29,1.14, 47, -.010, .16],
  [6.8, 1.45,1.56, 48, -.005, .238],
  [7.95,meridian,pitchV,49, 0, yawV],
  [8.52,meridian,pitchV,49, 0, yawV],
  [9.18,meridian,1.618,50, 0, .224],
  [9.88,meridian,1.449,50, 0, .183],
  [10.55,meridian,1.123,49,0, .144],
  [11.20,meridian,.765,47, 0, .102],
  [11.80,meridian,.487,45, 0, .060],
  [12.4,meridian,.334,43.6, 0, .033],
  [13.3,meridian,.208,42.5, 0, .005],
  [14.5,meridian,.150,42, 0, 0]
]);
const inbound=new ScaleTrack([
  [0,1880],[1.40,1700],[1.74,1395],[2.41,559],[3.3,402],
  [4.1,305],[4.92,193],[5.64,75],[6.23,24],[6.96,5.25],
  [7.46,1.45],[7.94,.413],[8.21,.244]
],{log:[0]});
// Depth along the view axis and two lateral offsets as fractions of depth.
// At 8.40 the axis still passes through M87. Switching from an offset
// relative to M87 to Galactic depth then preserves position and velocity.
const virgoDistance=V.length();
const group=new ScaleTrack([
  [8.21,virgoDistance+.244,0,0],[8.40,virgoDistance+.112,0,0],
  [8.58,virgoDistance-.42,-.003,-.002],
  [8.93,58.4,-.052,-.040],[9.55,44.5,-.203,-.161],
  [10.20,27.2,-.214,-.155],[10.95,14.4,-.125,-.094],
  [11.55,8.35,-.059,-.041],[11.8,7.10,-.036,-.024],
  [12.4,5.25,0,0],[13.2,3.98,0,0],[14.60,2.88,0,0]
],{log:[0]});
const bridgeVirgo=curveJoin(8.13,8.29,t=>t<=8.21?inbound.sample(t)[0]:group.sample(t)[0]-virgoDistance);

export function createOpeningFlight(){
  const v=new Float64Array(5),s=new Float64Array(3);
  const pose=new T.Euler(0,0,0,'YXZ');
  const eye=new T.Vector3(),origin=new T.Vector3();
  const frame={cx:0,cy:0,cz:0,d:0,origin,local:0,virgo:0,focus:null};
  return (camera,t,lookYaw,lookPitch,pull,drift,rest)=>{
    view.sample(t,v);
    let [az,el,fov,roll,offset]=v;
    az+=drift;
    const handoff=smooth(8.58,9.15,t);
    const settle=smooth(12.45,14.50,t);
    if(settle>0){
      az=lerp(az,rest[1],settle);el=lerp(el,rest[2],settle);
      fov=lerp(fov,rest[6],settle);roll=lerp(roll,rest[7],settle);
      offset*=1-settle;
    }
    camera.quaternion.setFromEuler(pose.set(-el,az,0,'YXZ'));
    camera.rotateY(offset);
    const pass=1-smooth(8.69,9.4,t);
    const side=-(.071*smooth(7.58,8.28,t)+.21*smooth(7.91,8.67,t))*pass;
    const rise=-.026*smooth(7.3,8.4,t)*pass;
    if(t<=8.40){
      const distance=t<8.13?inbound.sample(t,s)[0]*pull:
        t>8.29?group.sample(t,s)[0]-virgoDistance:bridgeVirgo(t);
      eye.set(side,rise,distance).applyQuaternion(camera.quaternion)
        .addScaledVector(V,smooth(2.4,6.1,t));
    }else{
      // The Milky Way grows in the foreground. M31 and M33 drift past
      // in the background as the view tilts towards the Galactic disc.
      const [radius,x,y]=group.sample(t,s);
      const depth=settle>0?lerp(radius,rest[0],settle):radius;
      eye.set(side+x*depth,rise+y*depth,depth).applyQuaternion(camera.quaternion);
      if(settle>0){
        eye.x+=rest[3]*settle;eye.y+=rest[4]*settle;eye.z+=rest[5]*settle;
      }
    }
    // Only the compressed catalogue needs a different camera distance.
    // Its apparent centre stays on the Galactic Centre throughout.
    const scale=Math.exp(-Math.log(18)*smooth(8.60,10.22,t));
    origin.copy(eye).multiplyScalar((1-scale)*(1-settle));
    camera.position.copy(eye);
    camera.rotateZ(roll);
    if(lookYaw)camera.rotateY(lookYaw);
    if(lookPitch)camera.rotateX(lookPitch);
    frame.cx=eye.x;frame.cy=eye.y;frame.cz=eye.z;
    // The later camera track need not be sampled before the crossfade.
    frame.d=settle>0?lerp(eye.length(),rest[0],settle):eye.length();
    camera.fov=fov;
    camera.near=settle>0?lerp(.002,Math.min(.05,Math.max(.000002,rest[0]*.008)),settle):.002;
    camera.far=settle>0?lerp(19000,Math.max(540,rest[0]*4.2),settle):19000;
    frame.local=handoff;frame.virgo=1-smooth(8.36,8.60,t);
    frame.focus=t<5.24?null:t<8.52?'virgo':t<9.15?'transition':t<9.78?'group':
      t<12.15?'home':null;
    return frame;
  };
}
