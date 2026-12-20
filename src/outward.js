// A straight Story montage. Keep each planet's distance from the Sun
// and its orientation to sunlight. The arrangement along the camera path
// is illustrative. The dated inward chart and Explore stay independent.
import * as T from 'three';
import { ScaleTrack } from '/saltkit/engine/scale-track.js';
import { smooth } from '/saltkit/engine/math.js';
import { SUN_POS, EARTH_DOT_POS } from './solar-light.js';

const rad = Math.PI / 180;
export const GAIA_EXIT = Object.freeze({ yaw:140, pitch:0, field:36, side:.67, depth:.35 });
const bearing = GAIA_EXIT.yaw * rad;
const course = new T.Vector3(-Math.sin(bearing), 0, -Math.cos(bearing));
const left = new T.Vector3(-Math.cos(bearing), 0, Math.sin(bearing));
const radial = v => new T.Quaternion().setFromEuler(new T.Euler(
  -Math.atan2(v.y, Math.hypot(v.x,v.z)), Math.atan2(v.x,v.z), 0, 'YXZ'));

function departure(earth, frame) {
  return new T.Vector3(-1.6, 0, 10.5).applyQuaternion(frame)
    .addScaledVector(left, -GAIA_EXIT.side).addScaledVector(course, -GAIA_EXIT.depth)
    .multiplyScalar(1.3).add(earth);
}

// One shared position for the handover from Gaia. The along-track
// coordinate preserves the chart radius of Mars to scene precision.
const marsStation = 37.489022064486306;
export function marsEntry() {
  const sun = SUN_POS.clone();
  const position = departure(EARTH_DOT_POS, radial(EARTH_DOT_POS.clone().sub(sun)))
    .addScaledVector(course, marsStation).addScaledVector(left, 2.1);
  return { position, radius:.692, sun, frame:radial(position.clone().sub(sun)) };
}

export function makeOutward({ sun, earth, positions:original, frames:basis, scale, auToRadius,
  segmentAu, earthDistanceAu }) {
  const positions = { ...original }, frames = { ...basis };
  const start = departure(earth, frames.earth);
  const point = (s, side = 0, lift = 0) => {
    const p = start.clone().addScaledVector(course,s).addScaledVector(left,side);
    p.y += lift;
    return p;
  };
  // Intersect a parallel to the course with a sphere about the Sun.
  function station(radius, side, lift) {
    const p = point(0,side,lift).sub(sun);
    const axial = p.dot(course);
    return Math.sqrt(axial * axial + radius * radius - p.lengthSq()) - axial;
  }
  function place(key, side, lift, depth) {
    const s = key === 'mars' ? marsStation : station(original[key].distanceTo(sun),side,lift);
    positions[key] = point(s,side,lift);
    frames[key] = radial(positions[key].clone().sub(sun));
    const gap = Math.sqrt(depth * depth - side * side - lift * lift);
    return { s, pass:s-gap, yaw:Math.atan2(side,gap)/rad, pitch:Math.asin(lift/depth)/rad };
  }
  const m = place('mars',2.1,0,3.3);
  const j = place('jupiter',38,7,58);
  const a = place('saturn',60,24,92);
  const u = place('uranus',22,-2,33);
  const n = place('neptune',13,1,19.5);
  const end = station(scale * auToRadius(128),0,0);
  const final = point(end).sub(sun);
  const look = Math.atan2(final.x,final.z)/rad + 360 - GAIA_EXIT.yaw;
  const tilt = -Math.atan2(final.y,Math.hypot(final.x,final.z))/rad;
  // Pass ten scene units above the illustrative belt on the same line.
  const belt = station(301, 11, -9.2);
  frames.belt = new T.Quaternion().setFromAxisAngle(new T.Vector3(0,1,0),bearing-Math.PI);
  const beltOrigin = point(belt-96,11,-10);
  const beltTarget = point(belt,11,-9.2);

  // The lens pans gently across the fixed line of travel. Slow the dolly
  // near each world independently of the direction the camera is facing.
  // Time, travel, pan and elevation. The last two values are in degrees.
  const keys = [
    [0,0,0,0],[.18,2.4,.4,0],[.5,15,3.5,0],[.95,26.8,9,0],
    [1.4,31,16,0],[1.97,33.5,28,0],[2.5125,m.pass,m.yaw,0],
    [2.87,35.91,46.8,-.4],[3.15,36.64,50,-2],[3.45,37.06,46.8,-4.8],
    [3.79,37.43,39.6,-8.6],[4.08,38.52,33,-11.6],[4.27,46,29,-13],
    [4.56,belt-56,23,-15],
    [4.9125,belt-31,Math.atan2(11,31)/rad,-Math.atan2(9.2,Math.hypot(31,11))/rad],
    [5.47,belt-2,18,-13],[5.98,belt+26,18,-8],[6.58,belt+65,20,-2],
    [7.03,j.s-127,23,2],[7.54,j.s-76,28,4.4],[8.1,j.s-53,35,6],
    [8.7,j.pass,j.yaw,j.pitch],[9.25,j.s-29,49,7.3],[9.71,j.s-15,54.7,7.2],
    [10.07,j.s-5,52.4,7],[10.45,j.s+1,47.8,6.7],
    [10.83,j.s+12,42.4,6.5],[11.03,j.s+37,40,6.65],
    [11.63,a.s-172,34,8],[12.25,a.s-109,31,10],
    [12.87,a.s-84,35,12.4],[13.46,a.s-72,39.8,14.4],
    [13.9125,a.pass,a.yaw,a.pitch],[14.43,a.s-59,45.6,16.3],
    [14.95,a.s-38,50,17],[15.32,a.s-20,51,16.3],
    [15.66,a.s-8,49,13.8],[16.01,a.s+1,44,10],
    [16.35,a.s+21,37.5,5],[16.6,a.s+114,33,2.4],
    [16.94,u.s-157,27.5,-.2],
    [17.12,u.s-77,25,-1],[17.71,u.s-39,30,-2.3],
    [18.38,u.s-28,38.2,-3.1],[18.9,u.pass,u.yaw,u.pitch],
    [19.42,u.s-21.4,45.5,-3.7],[19.91,u.s-13.2,49,-3.8],
    [20.31,u.s-5.8,49.5,-3.2],[20.7,u.s-1.6,45,-1.7],
    [21.05,u.s+2.5,39.3,-.6],[21.33,u.s+11.5,34,.5],
    [21.54,u.s+86,30,1],[21.88,n.s-137,24.3,1.55],[22.08,n.s-54,22,1.8],
    [22.68,n.s-27,26,2],[23.25,n.s-18.8,34,2.6],
    [23.7375,n.pass,n.yaw,n.pitch]
  ];
  // One continuous turn past Neptune. The camera travels forwards as
  // the planet draws away, uncovering the much more distant Sun.
  for (const [t, angle] of [[24.25,53],[24.8,68],[25.5,89],[26.25,112],
    [27,135],[27.58,152],[28.03,164],[28.33,171],[28.55,175.5],
    [28.73,178.25],[28.9,179.5]]) {
    const d = 13 / Math.tan(angle * rad);
    keys.push([t,n.s-d,angle,Math.atan2(1,Math.hypot(13,d))/rad]);
  }
  keys.push([29.14,n.s+2350,179.95,.016],[29.5,end-1080,180.42,.005],[30,end,look,tilt]);
  const track = new ScaleTrack(keys, { rest:true });
  function sample(progress, out) {
    const t = 30 * Math.max(0, Math.min(1, progress));
    track.sample(t,out);
    const s = out[0];
    out[4] = bearing + out[1] * rad;
    out[5] = out[2] * rad;
    out[0] = start.x + s * course.x;
    out[1] = start.y;
    out[2] = start.z + s * course.z;
    out[3] = out[7] = 0;
    out[6] = GAIA_EXIT.field + (52 - GAIA_EXIT.field) * smooth(.35,2.47,t)
      + 7 * smooth(23.8,25.15,t) * (1 - smooth(26.65,28.5,t));
    return out;
  }
  return { sample, positions, frames, scale, segmentAu, earthDistanceAu, beltOrigin, beltTarget };
}
