// Positions stay in their published survey selection, transformed to the
// compressed display frame. The DESI sample is independent of the RGAL table.
import * as T from 'three';
import {desiToneShader,desiToneUniforms} from './desi-colour.js';
const littleEndian=new Uint8Array(new Uint16Array([1]).buffer)[0]===1;

function validate(buffer,magic,stride){
  if(!(buffer instanceof ArrayBuffer)||buffer.byteLength<16)throw Error('Missing survey extension');
  const h=new DataView(buffer);
  const count=h.getUint32(8,true);
  if(String.fromCharCode(...new Uint8Array(buffer,0,4))!==magic||
    h.getUint32(4,true)!==1||!count||buffer.byteLength!==16+stride*count)
    throw Error('Invalid survey extension');
  return {count,tag:h.getUint32(12,true)};
}

export function readDesi(buffer){
  const {count,tag}=validate(buffer,'DSBG',6);
  if(count!==300017||tag!==217600)throw Error('Different DESI selection');
  const xyz=new Int16Array(buffer,16);
  if(!littleEndian){
    const view=new DataView(buffer,16);
    for(let i=0;i<xyz.length;i++)xyz[i]=view.getInt16(i*2,true);
  }
  return xyz;
}

// Both 2MRS files refer to the same source rows. Preserve their order,
// including gaps. The current RGAL catalogue has two contiguous runs.
const block = 4096;
function scanRows(records, index, begin, end) {
  let { ranges, start, count, tag } = index;
  for (let i = begin * 4; i < end * 4; i += 4) {
    if ((records[i + 3] & 7) !== 1) {
      if (start >= 0) ranges.push(start, i >>> 2);
      start = -1;
      continue;
    }
    if (start < 0) start = i >>> 2;
    ++count;
    // FNV uses the low byte first on either host byte order.
    for (let k = i; k < i + 4; ++k) {
      const word = records[k];
      tag = Math.imul(tag ^ (word & 255), 16777619);
      tag = Math.imul(tag ^ ((word >>> 8) & 255), 16777619);
    }
  }
  index.start = start;
  index.count = count;
  index.tag = tag >>> 0;
}

function readLevels(table, levels, begin, end) {
  for (let row = begin, i = begin * 3; row < end; ++row, i += 3) {
    const m = table[i] | table[i + 1] << 8, error = table[i + 2];
    if (m === 65535 && error === 255) continue;
    if (m < 3900 || m > 12000 || !error || error === 255) throw Error('Invalid 2MRS photometry');
    levels[row] = Math.round((12000 - m) * .031);
  }
}

// Check each table independently against one index per loading attempt.
// A corrupt extension must leave the other extension usable.
function* decode2MRS(bytes, records, state, photometry) {
  const stride = photometry ? 3 : 4;
  const header = validate(bytes, photometry ? 'M2KS' : 'M2SH', stride);
  if (!(records instanceof Int16Array) || records.length % 4 || header.count > records.length / 4)
    throw Error('Incomplete source rows');
  const rows = records.length / 4;
  if (!state.index) {
    const index = { ranges: [], start: -1, count: 0, tag: 0x811c9dc5 };
    for (let row = 0; row < rows; row += block) {
      scanRows(records, index, row, Math.min(row + block, rows));
      yield;
    }
    if (index.start >= 0) index.ranges.push(index.start, rows);
    state.index = index;
  }
  const { count, tag, ranges } = state.index;
  if (count !== header.count || tag !== header.tag) throw Error('Wrong 2MRS row order');
  const data = new Uint8Array(bytes, 16);
  const table = new Uint8Array(rows * stride).fill(255);
  const levels = photometry ? new Uint8Array(rows).fill(255) : null;
  let offset = 0;
  for (let j = 0; j < ranges.length; j += 2) {
    const first = ranges[j], end = ranges[j + 1];
    const next = offset + (end - first) * stride;
    table.set(data.subarray(offset, next), first * stride);
    offset = next;
    if (photometry) {
      for (let row = first; row < end; row += block) {
        readLevels(table, levels, row, Math.min(row + block, end));
        yield;
      }
    }
  }
  return photometry ? { table, levels } : table;
}

// The standalone catalogue checks are synchronous and use fresh indices.
function complete(task) {
  let result;
  do result = task.next(); while (!result.done);
  return result.value;
}
export const matchShapes = (bytes, records) => complete(decode2MRS(bytes, records, {}, false));
export const matchKs = (bytes, records) => complete(decode2MRS(bytes, records, {}, true));

// Give the browser a chance to present the core positions before decoding
// extra measurements. Check the time between blocks instead of per row.
async function processTable(task, signal) {
  if (signal.aborted) throw Error('Survey cancelled');
  const scheduler = globalThis.scheduler;
  if (!scheduler?.yield && typeof document === 'undefined') return complete(task);
  let deadline = 0;
  for (;;) {
    if (performance.now() >= deadline) {
      if (scheduler?.yield) await scheduler.yield();
      else await new Promise(resolve => setTimeout(resolve, 0));
      deadline = performance.now() + 3;
    }
    if (signal.aborted) throw Error('Survey cancelled');
    const result = task.next();
    if (result.done) return result.value;
  }
}

export function create2MRSReader(records, signal) {
  const state = {};
  let previous = Promise.resolve();
  function read(bytes, photometry) {
    const task = decode2MRS(bytes, records, state, photometry);
    const ready = previous.then(() => processTable(task, signal));
    previous = ready.catch(() => {});
    return ready;
  }
  return { shapes: bytes => read(bytes, false), ks: bytes => read(bytes, true) };
}

export function desiPoints(positions,pointTriangles,evenPoints){
  const geom=new T.BufferGeometry();
  geom.setAttribute('position',new T.BufferAttribute(positions,3,true));
  geom.boundingSphere=new T.Sphere(new T.Vector3(),399);
  const material=new T.ShaderMaterial({
    name:'DESI DR1 BGS Bright galaxies',
    transparent:true,depthWrite:false,blending:T.AdditiveBlending,
    uniforms:{uSize:{value:1},uGain:{value:0},uPure:{value:0},uFocusGain:{value:0},uFocusRow:{value:-1},uResolve:{value:0},uNear:{value:1},...desiToneUniforms()},
    vertexShader:desiToneShader+`
      uniform float uSize,uGain,uPure,uFocusGain;
      uniform int uFocusRow;
      uniform float uResolve,uNear;
      varying vec3 vEnergy;
      void main(){
        vec4 mv=modelViewMatrix*vec4(position*600.,1.);
        gl_Position=projectionMatrix*mv;
        float z=-mv.z;
        if(z<.02){
          gl_Position=vec4(2.,2.,2.,1.);gl_PointSize=1.;return;
        }
        // Every dot is one tracer. A small optical footprint supports
        // motion without inferring the object's size or morphology.
        float close=1.-smoothstep(4.,155.,z);
        gl_PointSize=(2.18+2.6*close+uPure*.27)*uSize;
        vec3 col=mix(measuredLight(vec3(.82,.86,1.)),vec3(.59,.43,1.),uPure);
        float flux=mix(.19+.37*close,.44,uPure);
        if(gl_VertexID==uFocusRow)flux*=1.-uResolve;
        // A selected compact symbol can remain subpixel well into
        // the ordinary point fade. Hand off only this row to uResolve.
        float falloff=gl_VertexID==uFocusRow?smoothstep(.02,.055,z):smoothstep(.04,1.3,z);
        float gain=gl_VertexID==uFocusRow?max(uGain,uFocusGain):uGain;
        // Seen from far outside, the half that faces the camera would hide the
        // middle. It keeps a share of its light. No galaxy is left out.
        if(uNear<1.&&gl_VertexID!=uFocusRow){
          float side=dot(normalize(position),normalize(cameraPosition));
          gain*=mix(1.,uNear,smoothstep(-.35,.35,side));
        }
        vEnergy=gain*col*flux*falloff;
      }
    `,
    fragmentShader:`
      varying vec3 vEnergy;
      void main(){
        vec2 q=gl_PointCoord*2.-1.;
        float r2=dot(q,q);
        gl_FragColor=vec4(vEnergy*(exp2(-7.9*r2)*max(0.,1.-r2*r2)),1.);
      }
    `
  });
  // 300,017 sprites of two to five pixels. The vertex shader keeps their light even, so that each pixel is still read once.
  evenPoints?.(material,{light:'vEnergy',core:.295});
  const points=new T.Points(geom,material);
  points.name=material.name;
  points.visible=false;
  points.renderOrder=-9;
  // The maximum sprite diameter is (2.18 + 2.6 + .27) * 1.5 = 7.575 pixels. The triangle of a galaxy
  // ends where its light has fallen to a hundredth of the middle. 0.16 % of the light lies beyond.
  pointTriangles?.(points, { extent: 600, maxDiameterPx: 8, reach: .84, later: { aTone: { type: Uint8Array, itemSize: 1, normalized: true } } });
  return points;
}
