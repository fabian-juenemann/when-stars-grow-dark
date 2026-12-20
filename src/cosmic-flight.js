// Interpolate the distance to the destination in log space. Ease the departure
// separately when setting out from a close view of another object. Interpolating
// azimuth and elevation keeps Galactic north up even when crossing a pole.
const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));
const ease=t=>t*t*(3-2*t);
const length=Math.hypot;
function radial(p,c){
  const x=p.x-c.x,y=p.y-c.y,z=p.z-c.z;
  return {r:length(x,y,z),az:Math.atan2(x,z),el:Math.atan2(y,length(x,z))};
}

export function planFlight(start,angles,end,aim,localScale=Infinity){
  const a=radial(start,aim),b=radial(end,aim);
  const delta=length(end.x-start.x,end.y-start.y,end.z-start.z);
  const floor=Math.min(1e-12,Math.max(a.r,b.r)*1e-6)||1e-12;
  const sweep=wrap(b.az-a.az),rise=b.el-a.el;
  const zoom=Math.log(Math.max(floor,b.r)/Math.max(floor,a.r));
  const turn=wrap(angles.y-a.az),tilt=angles.x+a.el;
  const travel=Math.abs(zoom)+Math.hypot(sweep*Math.cos(.5*(a.el+b.el)),rise);
  // A zoom that already spans several orders of magnitude should not
  // accelerate a second time at the far end of the journey.
  const pull=Math.min(2.4,Math.log1p(delta/Math.max(.0001,localScale))*.46)/(1+.46*Math.abs(zoom));
  const rotationOnly=delta<1e-9;
  const duration=rotationOnly?.48+Math.hypot(turn,tilt)*.69:
    Math.min(Math.max(4.05,.29*Math.abs(zoom)),1.02+travel*.34+Math.hypot(turn,tilt)*.33+pull*.32);
  return {duration,rotationOnly,a,b,aim:{x:aim.x,y:aim.y,z:aim.z},sweep,rise,turn,tilt,pull,zoom,
    fromPos:start.clone(),toPos:end.clone(),elapsed:0};
}

export function sampleFlight(f,t,position,angles){
  if(f.look&&t<=0)position.copy(f.fromPos);
  else if(f.bridge)sampleBridge(f,t,position);
  else sampleOrbit(f,t,position,angles);
  if(f.look&&angles){
    const {az,el,turn,tilt}=f.look;
    const h=ease(clamp01(f.bridge?(t-.05)/.90:t));
    angles.set(el+tilt*h,az+turn*h,0,'YXZ');
  }
}
function sampleOrbit(f,t,position,angles){
  const {a,b,aim,sweep,rise,turn,tilt,pull,zoom}=f;
  const e=ease(Math.max(0,Math.min(1,t)));
  if(f.rotationOnly){
    position.copy(t>=1?f.toPos:f.fromPos);
    if(!f.look)angles.set(-a.el+tilt*(1-e),a.az+turn*(1-e),0,'YXZ');
    return;
  }
  const u=pull>.001?Math.expm1(pull*e)/Math.expm1(pull):e;
  const settle=1-ease(Math.min(1,t/Math.max(.22,.62-Math.abs(zoom)*.043)));
  const az=a.az+sweep*u;
  const el=a.el+rise*u;
  // A camera parked exactly at the Sun or Galactic centre has no polar angle.
  // Leave the origin linearly over the inner few light years.
  let r=a.r*Math.exp(zoom*u);
  if(a.r<1e-12||b.r<1e-12){
    const small=Math.min(.00005,Math.max(a.r,b.r)*.25)||1e-8;
    r=Math.exp((1-u)*Math.log(small+a.r)+u*Math.log(small+b.r))-small;
  }
  const flat=r*Math.cos(el);
  position.set(aim.x+flat*Math.sin(az),aim.y+r*Math.sin(el),aim.z+flat*Math.cos(az));
  if(t>=1)position.copy(f.toPos);
  if(!f.look)angles.set(Math.max(-Math.PI/2,Math.min(Math.PI/2,-el+tilt*settle)),az+turn*settle,0,'YXZ');
}

// The departure from a tiny source is as important as arrival. A simple
// zoom about the destination can cover the entire first galaxy in one frame.
// Bound the fractional motion at both ends using a shifted logistic curve.
// All vectors and logarithms are prepared once, outside the render loop.
const clamp01=x=>Math.max(0,Math.min(1,x));
export function planChartFlight(start,angles,end,aim,from,to=null,finalAngles=null){
  const flight=planFlight(start,angles,end,aim);
  const d=start.distanceTo(end);
  // A return view can face almost the same way as the current one. Turning
  // to face the chord first would add a full revolution. Keep north up
  // and turn once towards the actual saved orientation, even on a restart.
  const az=angles.y,el=angles.x;
  const turn=wrap((finalAngles?.y??flight.b.az)-az);
  const tilt=(finalAngles?.x??-flight.b.el)-el;
  flight.look={az,el,turn,tilt};
  const move=from&&from.record.id!==to?.record.id&&!flight.rotationOnly;
  if(move&&start.distanceTo(from.centre)<=.30*d)bridge(flight,start,end,aim,from,to,d);
  flight.duration=Math.max(flight.duration,1+.72*length(turn,tilt));
  if(move&&to)flight.swapAt=crossover(flight,from,to);
  return flight;
}

// Both models share one set of buffers. Find the point where they subtend
// the same angle and leave time to fade via the original catalogue points
// when even the smaller model would still be visible.
function crossover(f,from,to){
  const pos=f.fromPos.clone();
  let lo=0,hi=1;
  for(let i=0;i<14;i++){
    const u=(lo+hi)*.5;
    sampleFlight(f,u,pos);
    if(pos.distanceTo(from.centre)*to.radius<pos.distanceTo(to.centre)*from.radius)lo=u;
    else hi=u;
  }
  return Math.max(.48,Math.min(f.duration-.48,(lo+hi)*.5*f.duration));
}

// During the exchange, let the survey point take over even if the two
// resolved hosts are close neighbours. Recover gradually after a stop.
export function chartModelGain(flight,previous,seconds){
  const at=flight?.swapAt;
  const target=at==null?1:ease(clamp01((Math.abs(flight.elapsed-at)-.065)/.405));
  return Math.min(target,(previous??1)+4*seconds);
}

function bridge(flight,start,end,aim,from,to,d){
  const lengthIn=start.distanceTo(from.centre);
  const lengthOut=to?end.distanceTo(to.centre):end.distanceTo(aim);
  const a=Math.max(1e-13,Math.max(lengthIn,from.radius*1e-5)/d);
  const b=Math.max(1e-13,Math.min(.6,lengthOut/d));
  const k=a/(1+b);
  const extent=Math.log1p(1/a)+Math.log1p(1/b);
  const axis=end.clone().sub(start).multiplyScalar(1/d);
  const outward=start.clone().sub(from.centre).normalize();
  const inbound=end.clone().sub(aim).normalize();
  if(!outward.lengthSq())outward.copy(axis);
  if(!inbound.lengthSq())inbound.copy(axis).negate();
  // Keep the exact radial tangents at each end. When either is pointing
  // back along the route, bow the middle towards the bisector of their
  // transverse components. This clears both centres without a hairpin.
  const outer=outward.clone().projectOnPlane(axis);
  const inner=inbound.clone().projectOnPlane(axis);
  if(outer.lengthSq()>1e-12)outer.normalize();
  if(inner.lengthSq()>1e-12)inner.normalize();
  const side=outer.clone().add(inner);
  if(side.lengthSq()<1e-10)side.crossVectors(axis,outer);
  if(side.lengthSq()<1e-10)side.set(-axis.z,0,axis.x);
  if(side.lengthSq()<1e-10)side.set(1,0,0);
  side.normalize();
  const bend=clamp01((-outward.dot(axis)-.22)/.78);
  const arrive=clamp01((inbound.dot(axis)-.22)/.78);
  const p1=start.clone().addScaledVector(outward,d*.28);
  const p2=end.clone().addScaledVector(inbound,d*.28);
  side.multiplyScalar(6*d*Math.max(bend,arrive));
  // Reserve another 0.6 s for the wide part of the bend. The extra time
  // tapers away smoothly before either endpoint is reached.
  const mid=-Math.log(k),gap=3;
  const begin=Math.max(0,mid-3.8),finish=Math.min(extent,mid+3.8)+gap;
  flight.bridge={a,k,extent,p1,p2,side,begin,finish,gap};
  flight.duration=1.46+.2*(extent+gap);
}

// Smooth acceleration over one sixth of the journey. Unlike cubic easing
// over the entire interval, this gives a long, steady cruising speed.
function cruise(t){
  if(t<1/6)return 3.6*t*t;
  if(t>5/6)return 1-3.6*(1-t)*(1-t);
  return t*1.2-.1;
}
function sampleBridge(f,t,p){
  const {a,k,extent,p1,p2,side,begin,finish,gap}=f.bridge;
  const u=clamp01(t),elapsed=(extent+gap)*cruise(u);
  const x=elapsed-gap*ease(clamp01((elapsed-begin)/(finish-begin)));
  const q=Math.expm1(x);
  const v=clamp01(a*q/(1+k*(q+1))),w=1-v;
  // De Casteljau weights retain the small source offsets in double precision.
  if(u===0)p.copy(f.fromPos);
  else if(u===1)p.copy(f.toPos);
  else p.copy(f.fromPos).multiplyScalar(w*w*w).addScaledVector(p1,3*w*w*v)
    .addScaledVector(p2,3*w*v*v).addScaledVector(f.toPos,v*v*v)
    .addScaledVector(side,v*v*w*w);
}
