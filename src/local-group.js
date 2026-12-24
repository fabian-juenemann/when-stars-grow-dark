// The same sky coordinates anchor the selectable landmarks and the stellar volumes.
// Physical templates, catalogue references and limitations are listed in LOCAL-GROUP.md.
import * as T from 'three';
import { buildStellarDisc } from '/saltkit/engine/galaxy-warped.js';
import { random, smooth, clamp } from '/saltkit/engine/math.js';
import { fitVerticalFov } from '/saltkit/engine/viewport.js';
import { steadyPoints } from '/saltkit/engine/steady-marks.js';
import { equToGal, galToGalaxyUnits, LY_PER_PC, GALAXY_RADIUS_LY, SOLAR_X, SOLAR_Y, SOLAR_Z, DEG2RAD } from './config.js';
import { ESA_CONTEXT } from './esa-context.js';
import { paintGalaxy } from './galaxy-atlas.js';
import { BRIDGE, neighbour } from './proof-cosmic.js';
import { skyVeil } from './journey-light.js';
import { GAIA } from './picture-caption.js';

const sun = new T.Vector3(SOLAR_X,SOLAR_Y,SOLAR_Z);
const KPC = LY_PER_PC*1000/GALAXY_RADIUS_LY;
const hms = (h,m,s) => 15*(h+m/60+s/3600);
const dms = (d,m,s) => Math.sign(d)*(Math.abs(d)+m/60+s/3600);
function direction(ra,dec) {
  const [l,b] = equToGal(ra,dec);
  return new T.Vector3(...galToGalaxyUnits(l,b,GALAXY_RADIUS_LY)).sub(sun).normalize();
}

// Position angle runs east from equatorial north. X is the line of nodes,
// Y towards the near side (NW in M31, W in M33, NE in the LMC, E in the SMC).
function orientation(ra,dec,pa,inc) {
  const los = direction(ra,dec);
  const east = direction(ra+90,0);
  const north = new T.Vector3().crossVectors(los,east).normalize();
  const x = north.multiplyScalar(Math.cos(pa*DEG2RAD)).addScaledVector(east,Math.sin(pa*DEG2RAD)).normalize();
  const y = new T.Vector3().crossVectors(los,x).multiplyScalar(Math.cos(inc*DEG2RAD))
    .addScaledVector(los,-Math.sin(inc*DEG2RAD)).normalize();
  const z = new T.Vector3().crossVectors(x,y).normalize();
  return {x,y,z,los};
}

function host(id,pa,inc,radiusKpc,options) {
  const ref = ESA_CONTEXT.find(g=>g.id===id);
  const centre = new T.Vector3(ref.x,ref.y,ref.z);
  const basis = orientation(ref.ra_deg,ref.dec_deg,pa,inc);
  const profile = { id, name:ref.publicId, distLy:ref.distLy, x:centre.x,y:centre.y,z:centre.z,
    centre,basis,pa,inc,radiusKpc,radius:radiusKpc*KPC,...options };
  if(options.region){
    const [ra,dec,width]=options.region;
    // Intersect the ICRS sightline with the adopted plane. Depth and
    // width of the luminous knot are illustrative.
    const q=direction(ra,dec);
    const depth=centre.clone().sub(sun).dot(basis.z)/q.dot(basis.z);
    const delta=q.multiplyScalar(depth).add(sun).sub(centre);
    profile.complex={x:delta.dot(basis.x)/profile.radius,y:delta.dot(basis.y)/profile.radius,width};
  }
  return profile;
}

// The maps in assets/galaxies were projected onto exactly these planes. Position angle, inclination, distance,
// radius and bend belong to the files: change them only together with scripts/pack-neighbours.mjs.
// LMC: van der Marel & Kallivayalil (2014). SMC: line of nodes of the Cepheids, Subramanian & Subramaniam (2015),
// with a gentler tilt and a thick layer, because its older stars form a rounder body.
// turn rotates the painted fallback so that its bar and wing keep their direction on the sky.
export const LOCAL_GROUP_SPECS = [
  host('LMC',139.1,34,8.2,{seed:16309,height:.062,bend:.03,bulge:0,tint:[1,.87,.77],gain:1.7,turn:.344,
    light:.86,size:640,stars:17600,region:[hms(5,38,42.4),dms(-69,6,3),.022]}),
  host('SMC',155.3,45,6.4,{seed:20002,height:.125,bend:0,bulge:0,tint:[.95,.88,.82],gain:1.5,turn:.87,
    light:.73,size:512,stars:15000,region:[hms(0,59,5.1),dms(-72,10,33),.021]}),
  host('M31',37.5,77.5,25,{seed:31041,height:.021,bend:.012,bulge:1.34,tint:[1,.78,.57],
    light:.89,size:896,stars:21900,region:[hms(0,40,33.8),dms(40,44,22),.018]}),
  host('M33',22,54,9.6,{seed:33030,height:.040,bend:-.05,bulge:.134,tint:[.96,.89,.83],
    light:.85,size:704,stars:16800,region:[hms(1,34,33.2),dms(30,47,5),.020]})
];

// Use the measured sightlines even when the illustrative warp moves the
// diffuse light away from the nominal plane. No cluster tilt is assumed.
function magellanicClusters(host){
  if(host.id!=='LMC'&&host.id!=='SMC')return;
  const {basis,radius,bend}=host,pc=1/(1000*host.radiusKpc);
  const local=v=>new T.Vector3(v.dot(basis.x),v.dot(basis.y),v.dot(basis.z));
  const origin=local(sun.clone().sub(host.centre)).multiplyScalar(1/radius);
  function centreAt(ra,dec){
    const ray=local(direction(ra,dec)),p=new T.Vector3();
    let t=-origin.z/ray.z;
    for(let i=0;i<5;i++){
      p.copy(origin).addScaledVector(ray,t);
      const z=bend*(p.x*p.x+p.y*p.y-.18)*(.74*p.x-.67*p.y);
      t+=(z-p.z)/ray.z;
    }
    return p;
  }
  if(host.id==='LMC'){
    // R136a1 and the surrounding 30 Doradus population (Doran et al.
    // 2013, section 2 and table 9). Sabbi et al. (2012) find a second
    // concentration within about 5.4 pc to the north-east. The extension
    // models the projected reach of this ridge.
    const ra=hms(5,38,42.39),dec=dms(-69,6,2.91),centre=centreAt(ra,dec);
    const north=direction(ra,dec+90),east=direction(ra+90,0);
    const extension=local(north.add(east)).setLength(5.4*pc);
    return [
      {centre,radius:2*pc,count:17,peak:.91},
      {centre,radius:1.75*pc,count:10,peak:.73,extension},
      {centre,radius:10*pc,count:13,peak:.74},
      {centre,radius:20*pc,count:16,peak:.69},
      {centre,radius:150*pc,count:34,peak:.64}
    ];
  }
  // Sabbi et al. (2007), table 3. Sc 1 to 15 are the young population.
  // RA seconds after 00h59m, south declination minutes and seconds after
  // 72 degrees, radius in pc, then illustrative point budget and light.
  return [
    [5.2,10,28,2.5,11,.86], [1.8,10,35,2.3,9,.77], [6.0,10,43,1.6,5,.70],
    [2.5,10,7,.6,2,.48], [.3,10,4,1.1,2,.51], [-2.6,9,55,1.2,1,.42],
    [5.4,10,57,1.5,3,.58], [7.7,10,48,1.9,4,.65], [12.5,11,8,1,2,.50],
    [14.9,11,1,1.6,3,.57], [15.3,11,12,1.1,2,.52], [19.8,11,20,1.5,2,.46],
    [11.3,10,0,1.9,4,.63], [13.9,9,27,.9,2,.47], [17.0,9,15,.6,2,.49]
  ].map(([s,m,d,r,count,peak])=>({
    centre:centreAt(hms(0,59,s),dms(-72,m,d)),radius:r*pc,count,peak
  }));
}

// McConnachie (2012), tables 1 to 3. Distance, projected half-light
// radius, ellipticity and PA. Adopted depths and display light are models.
function satellite(id,name,ra,dec,kpc,errorKpc,halfPc,ellipticity,pa,light) {
  const centre=direction(ra,dec).multiplyScalar(kpc*KPC).add(sun);
  return {id,name,kpc,errorKpc,halfPc,pa,ellipticity,light,centre,basis:orientation(ra,dec,pa,0),
    x:centre.x,y:centre.y,z:centre.z,distLy:kpc*1000*LY_PER_PC,radius:halfPc*.001*KPC};
}
export const DWARFS = [
  satellite('M32','Messier 32',hms(0,42,41.8),dms(40,51,55),805,78,110,.25,159,.83),
  satellite('M110','Messier 110',hms(0,40,22.1),dms(41,41,7),824,27,590,.43,28,.32),
  satellite('NGC147','NGC 147',hms(0,33,12.1),dms(48,30,32),676,28,623,.41,25,.15),
  satellite('NGC185','NGC 185',hms(0,38,58),dms(48,20,15),617,26,458,.15,35,.18),
  satellite('SGR_D','Sagittarius Dwarf',hms(18,55,19.5),dms(-30,32,43),26,2,2587,.64,102,.034),
  satellite('FORNAX_D','Fornax Dwarf',hms(2,39,59.3),dms(-34,26,57),147,12,710,.30,41,.048),
  satellite('SCULPTOR_D','Sculptor Dwarf',hms(1,0,9.4),dms(-33,42,33),86,6,283,.32,99,.036)
];
export const NEIGHBOURS = new Map([...LOCAL_GROUP_SPECS,...DWARFS].map(g=>[g.id,g]));

// A galaxy has no edge: its light thins out. Below a hundredth of the height of the picture it is a faint smudge
// that nobody finds without its name. The radius counts against half the height, as in proof.js.
export const LEAST = .01;

// The linear Local Group has its own centres and radii. These are never
// survey rows. In particular a sky photograph supplies no target here.
// flatten is the thickness of the disc against its width, as for a flattened globe in picture-sight.js.
export const HOME = {id:'HOME',name:'Milky Way',centre:new T.Vector3(),radius:1,flatten:.15};
// Whether the disc of the Milky Way stands between the eye and a galaxy. The line of sight to its centre decides.
// Nothing is behind the disc for an eye inside it. eye and centre are in the frame of the group.
export function behindDisc(eye,centre,{radius,flatten}=HOME) {
  const from=eye.clone(),to=centre.clone().sub(eye);
  from.y/=flatten;to.y/=flatten;
  const a=to.lengthSq(),b=from.dot(to),c=from.lengthSq()-radius**2,d=b*b-a*c;
  return c>0&&b<0&&d>=0&&-b-Math.sqrt(d)<a;
}
const nearbyTargets = new Map([HOME,...NEIGHBOURS.values()].map(spec => {
  const {id,centre,radius,name} = spec;
  const {x,y,z} = centre;
  return [id,{local:true,centre,radius,record:{id,name,x,y,z,nucleus:null}}];
}));
const localPoint = new T.Vector3();

// Inputs are relative to the canvas in CSS pixels. A pin identifies a body
// explicitly, including its caption. Otherwise favour the nearest visible
// core on screen and leave the faint outer disc free for manual steering.
export function galaxyAtPointer(camera,xCss,yCss,width,height,pinId=''){
  if(!(width>0&&height>0&&xCss>=0&&xCss<width&&yCss>=0&&yCss<height))return null;
  if(pinId&&!nearbyTargets.has(pinId))return null;
  const range=camera.position.length();
  // The Milky Way label remains a way home on the wider map and from outside
  // it, even beyond the disc renderer's range. A bare survey point stays a point.
  const homePin=pinId==='HOME'&&range>=3.8;
  if(!homePin&&!(range<205))return null;
  // Halfway through the change of scale the survey row answers in place of the
  // model, see CHOSEN in journey-light.js. A name still leads to its model.
  // Close to the Sun the measured sky stands in front of the models.
  const light=(1-skyVeil(camera.position.distanceTo(sun)))*(1-smooth(112,205,range)),least=pinId?.01:.5;
  const focal=.5*height*camera.projectionMatrix.elements[5];
  let nearest=null,best=Infinity;
  for(const body of nearbyTargets.values()){
    const id=body.record.id;
    if(pinId&&pinId!==id)continue;
    if(id==='HOME'?range<1.05||(range>=190&&!homePin):light<least)continue;
    const distance=camera.position.distanceTo(body.centre);
    const apparent=focal*body.radius/Math.max(distance,1e-8);
    if(!homePin&&apparent<=.38)continue;
    const p=localPoint.copy(body.centre).applyMatrix4(camera.matrixWorldInverse);
    if(p.z>=-camera.near)continue;
    p.applyMatrix4(camera.projectionMatrix);
    if(Math.max(Math.abs(p.x),Math.abs(p.y),Math.abs(p.z))>1)continue;
    if(pinId)return body;
    const dx=(p.x+1)*.5*width-xCss,dy=(1-p.y)*.5*height-yCss;
    const miss=dx*dx+dy*dy;
    const reach=clamp(.36*apparent,6,20);
    if(miss<best&&miss<=reach*reach){nearest=body;best=miss}
  }
  return nearest;
}

// The names sit above the canvas in a separate layer. Keep a single tap
// native. Claim a pinch only when at least one finger starts on a local
// galaxy. A second finger can land on either the sky or another local pin.
export function bindLocalGalaxyPins(layer,{wheel,pointerenter,pointerleave,pinch,cancelTouch}){
  if(!layer)return ()=>{};
  const canvas=layer.ownerDocument.getElementById('view');
  const touches=new Map(),blocked=new Set(),release=[];
  let owner='',gap=0;
  const pin=e=>e.target?.closest?.('.sky-pin[data-object]');
  const idOf=b=>nearbyTargets.has(b?.dataset.object)?b.dataset.object:'';
  function listen(node,type,callback,options=false){
    if(!node)return;
    node.addEventListener(type,callback,options);
    release.push(()=>node.removeEventListener(type,callback,options));
  }
  // An unrelated pin can slide under the pointer during an existing
  // wheel gesture. An empty id is for continuation only.
  listen(layer,'wheel',e=>{
    const b=pin(e);
    if(b)wheel(e,idOf(b));
  },{passive:false});
  for(const [type,fn] of [['pointerenter',pointerenter],['pointerleave',pointerleave]]){
    listen(layer,type,e=>{
      const b=pin(e);
      if(b&&e.target===b&&e.pointerType!=='touch')fn?.(e,idOf(b));
    },true);
  }
  function updateGap(send){
    if(touches.size!==2){gap=0;return}
    const [a,b]=touches.values();
    const d=Math.hypot(a.x-b.x,a.y-b.y);
    if(send&&gap>8&&d>8&&gap!==d)pinch(clamp(gap/d,.72,1.38),(a.x+b.x)*.5,(a.y+b.y)*.5,owner);
    gap=d;
  }
  function handle(e){
    if(e.pointerType!=='touch'){
      if(e.type==='pointerdown')blocked.clear();
      return;
    }
    const key=e.pointerId;
    if(e.type==='pointerdown'){
      const button=pin(e),id=idOf(button);
      if(e.target!==canvas&&!id)return;
      if(!touches.size)blocked.clear();
      touches.set(key,{button,id,x:e.clientX,y:e.clientY});
      if(touches.size===2){
        for(const p of touches.values()){
          if(p.button){owner ||= p.id;blocked.add(p.button)}
        }
        if(owner){
          for(const [k,p] of touches){
            if(!p.button&&k!==key)cancelTouch({pointerId:k,clientX:p.x,clientY:p.y});
            try{canvas.setPointerCapture(k)}catch{}
          }
          updateGap(false);
        }
      }
    }else{
      const p=touches.get(key);
      if(!p)return;
      if(e.type==='pointermove'){
        p.x=e.clientX;p.y=e.clientY;
        if(owner)updateGap(true);
      }else touches.delete(key);
    }
    if(!owner)return;
    if(e.cancelable)e.preventDefault();
    e.stopImmediatePropagation();
    if(!touches.size){owner='';gap=0}
  }
  for(const node of [layer,canvas]){
    for(const type of ['pointerdown','pointermove','pointerup','pointercancel']){
      listen(node,type,handle,{capture:true,passive:false});
    }
  }
  listen(layer,'click',e=>{
    if(e.detail&&blocked.delete(pin(e))){e.preventDefault();e.stopImmediatePropagation()}
  },true);
  return ()=>{
    for(const remove of release)remove();
    touches.clear();blocked.clear();
  };
}

export function neighbourView(id,aspect=1,angle='sky'){
  const host=NEIGHBOURS.get(id);
  if(!host)return null;
  const {basis,centre,radius}=host;
  const outward=angle==='pole'?basis.z.clone().negate()
    :angle==='edge'?basis.y.clone().addScaledVector(basis.z,-.092).normalize()
    :basis.los.clone().negate();
  // Preserve the solar line of sight. A close perspective cannot reproduce
  // the Earth's nearly orthographic view of a highly inclined galaxy.
  // Sagittarius lies almost directly behind the Galactic centre from the
  // Sun. Approach across the disc from above it to clear the foreground.
  if (id === 'SGR_D') {
    // At narrow angles keep the Galactic centre in the corner, without
    // changing the direction of the dwarf or its projected star density.
    const blend = smooth(.6, 1.1, aspect);
    outward.set(.34 + .02 * blend, -.93 + .18 * blend, .105 + .545 * blend).normalize();
  }
  const framing=host.kpc?8.7:id==='LMC'?1.95:id==='SMC'?1.75:id==='M31'?2.04:1.75;
  const extra=Math.max(1,.50/Math.max(.22,aspect));
  const camera=centre.clone().addScaledVector(outward,radius*framing*extra);
  return [...camera.toArray(),...centre.toArray()];
}

// A Plummer surface density is the analytic integral of an ellipsoidal
// population along a sightline. Evaluate the forward half-line if the
// viewer enters the stellar body. The sky axes and half-light radius are
// observational constraints. Depth, tint and radiance are illustrative.
function spheroids(){
  const geometry=new T.BoxGeometry(15,15,15);
  const items=DWARFS.map(g=>{
    const tint=g.id==='M32'?[1,.83,.63]:g.id==='M110'?[1,.86,.72]:
      g.id==='SCULPTOR_D'?[.82,.88,1]:g.id==='SGR_D'?[1,.78,.62]:[1,.9,.82];
    const density=g.id==='M32'?1.9:g.id==='M110'?.82:g.id==='SGR_D'?.29:g.kpc>500?.56:.35;
    const eye=new T.Vector3(),colour=new T.Vector3(...tint).multiplyScalar(density);
    const mat=new T.ShaderMaterial({
      name:'Projected satellite starlight',transparent:true,side:T.BackSide,
      blending:T.AdditiveBlending,depthWrite:false,
      uniforms:{uEye:{value:eye},uTint:{value:colour},uStrength:{value:1}},
      vertexShader:`
        varying vec3 vLocal;
        void main(){
          vLocal=position;
          gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
        }`,
      fragmentShader:`
        uniform vec3 uEye,uTint;
        uniform float uStrength;
        varying vec3 vLocal;
        void main(){
          vec3 ray=normalize(vLocal-uEye);
          vec3 offset=cross(ray,uEye);
          float r2=dot(offset,offset);
          if(r2>49.)discard;
          float s=1./(1.+r2);
          float t=dot(ray,uEye)*inversesqrt(1.+dot(uEye,uEye));
          float halfLine=.5-.75*t+.25*t*t*t;
          float light=s*s*halfLine*(1.-smoothstep(20.,49.,r2));
          gl_FragColor=vec4(uTint*(uStrength*light),1.);
        }`
    });
    const m=new T.Mesh(geometry,mat);
    const {basis:{x,y,z},radius}=g;
    m.position.copy(g.centre);
    m.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(x,y,z));
    const depth=Math.max(.31,.77*(1-g.ellipticity));
    m.scale.set(radius,(1-g.ellipticity)*radius,depth*radius);
    m.name=g.name;
    return {m,g,eye,mat,depth};
  });
  const rel=new T.Vector3(),forward=new T.Vector3(),ray=new T.Vector3();
  return {meshes:items.map(it=>it.m),update(eyePos,focal,gain,inner,camera){
    // The ray through the centre of the picture, also for a shifted frustum.
    forward.set(0,0,.5).applyMatrix4(camera.projectionMatrixInverse).applyQuaternion(camera.quaternion);
    for(const {m,g,eye,mat,depth} of items){
      const {x,y,z}=g.basis;
      rel.subVectors(eyePos,g.centre);
      const distance=rel.length();
      const apparent=focal*g.radius/Math.max(.000001,distance);
      m.visible=apparent>.38;
      if(!m.visible)continue;
      eye.set(rel.dot(x)/g.radius,rel.dot(y)/m.scale.y,rel.dot(z)/m.scale.z);
      // Sagittarius is extended but has very low surface brightness: 25.2 mag
      // per square arcsecond (McConnachie 2012, table 3), a fifth of the disc
      // at the Sun seen face on. Beside the disc it stays that faint. Only a close
      // view whose centre ray crosses its half-light ellipse is exposed for longer,
      // independent of DPR. The axes are scaled as in the shader, so the edge lies at 1.
      ray.set(forward.dot(x)/g.radius,forward.dot(y)/m.scale.y,forward.dot(z)/m.scale.z).normalize();
      // Behind the viewer the closest point is the viewer, not a point on the line.
      const ahead=-ray.dot(eye),along=Math.max(0,ahead);
      const aimed=smooth(-.5,.5,ahead)*(1-smooth(.5,1,eye.lengthSq()-along*along));
      const close=g.id==='SGR_D'?aimed*(1-smooth(8,16,distance/g.radius)):smooth(7,44,apparent);
      const fade=g.id==='SGR_D'?Math.max(gain,inner*close):gain;
      mat.uniforms.uStrength.value=fade*smooth(.38,1.3,apparent)*
        (g.kpc>500?.82+.18*close:.105+.895*close);
    }
  },dispose(){
    geometry.dispose();for(const {mat} of items)mat.dispose();
  }};
}

function companions(lean) {
  // Both the resolved stars and the diffuse light use the satellite axes.
  const n=lean?900:2300,bridgeCount=136;
  let rnd=random(320110);
  const bell=()=>rnd()+rnd()+rnd()+rnd()-2;
  const geo=new T.BufferGeometry();
  const blocks=[],bridgeStart=n*DWARFS.length,total=bridgeStart+bridgeCount;
  const positions=new Float32Array(total*3), sizes=new Float32Array(total), light=new Uint8Array(4*total);
  let i=0;
  const p=new T.Vector3();
  for(const g of DWARFS) {
    const {basis,centre,radius}=g;
    let extentSq=0;
    // The tidal extent of Sagittarius should not enlarge its giant stars.
    const starScale=Math.min(radius,KPC);
    for(let k=0;k<n;k++,i++){
      const extent=radius*(k%5===0?2.84:1.22);
      p.copy(centre).addScaledVector(basis.x,bell()*extent).addScaledVector(basis.y,bell()*extent*(1-g.ellipticity))
        .addScaledVector(basis.z,bell()*extent*.59);
      p.toArray(positions,i*3);
      extentSq=Math.max(extentSq,p.distanceToSquared(centre));
      sizes[i]=starScale*(k%49===0?.139:k%5===0?.062:.033);
      const colour=.69+.31*rnd();
      const cool=k%7===0;
      light[4*i]=Math.round((cool?175:255)*colour);light[4*i+1]=Math.round(222*colour);light[4*i+2]=Math.round((cool?255:189)*colour);
      light[4*i+3]=Math.round((86+169*rnd())*(.62+g.light*.29));
    }
    // Include the outermost star and a margin for float camera transforms.
    // The shader's nearby weight vanishes at squared view distance five.
    const bound=Math.sqrt(extentSq)+.001;
    blocks.push({name:g.name,centre,radius,start:i-n,end:i,bound,reachSq:(Math.sqrt(5)+bound)**2});
  }
  // OGLE-IV (Skowron et al. 2014) locates two concentrations
  // of young stars and a sparse extension towards the LMC. Gaia EDR3
  // resolves a displaced evolved population. Depths, widths and light
  // below are illustrative. Both quality settings sample the same field.
  rnd=random(320111);
  const [lmc,smc]=LOCAL_GROUP_SPECS;
  const anchor=(ra,dec,u)=>direction(ra,dec)
    .multiplyScalar((smc.distLy+(lmc.distLy-smc.distLy)*u)/GALAXY_RADIUS_LY).add(sun);
  const wing=anchor(30,-74,.25),island=anchor(43.5,-73.5,.45),east=anchor(62,-73.5,.72);
  const los=direction(43.5,-73.5),south=direction(43.5,16.5).negate();
  const bridgeCentre=lmc.centre.clone().lerp(smc.centre,.5);
  let bridgeSq=0,minSize=Infinity,maxSize=0;
  for(let k=0;k<bridgeCount;k++,i++){
    const evolved=k<32;
    const u=(evolved||k>=82) ? .06+.87*rnd() : k<66 ? .25+.096*bell() : .45+.081*bell();
    if(u<.25)p.lerpVectors(smc.centre,wing,u/.25);
    else if(u<.45)p.lerpVectors(wing,island,(u-.25)/.20);
    else if(u<.72)p.lerpVectors(island,east,(u-.45)/.27);
    else p.lerpVectors(east,lmc.centre,(u-.72)/.28);
    p.addScaledVector(south,evolved?.083+.125*bell():.068*bell())
      .addScaledVector(los,(evolved?.19:.115)*bell());
    p.toArray(positions,i*3);
    // A negative diameter selects diffuse surface light in the same draw.
    sizes[i]=-KPC*((evolved?2.45:1.04)+1.78*rnd());
    bridgeSq=Math.max(bridgeSq,p.distanceToSquared(bridgeCentre));
    minSize=Math.min(minSize,-sizes[i]);
    maxSize=Math.max(maxSize,-sizes[i]);
    light.set(evolved?[255,224,204,2]:[180,213,255,Math.round(1.5+2*rnd())],4*i);
  }
  geo.setAttribute('position',new T.BufferAttribute(positions,3));
  geo.setAttribute('aSize',new T.BufferAttribute(sizes,1));
  geo.setAttribute('aLight',new T.BufferAttribute(light,4,true));
  const mat=new T.ShaderMaterial({
    transparent:true,blending:T.AdditiveBlending,depthWrite:false,
    uniforms:{uFocal:{value:1},uGain:{value:0},uStars:{value:1230/n}},
    vertexShader:`
      attribute float aSize;attribute vec4 aLight;
      uniform float uFocal,uGain,uStars;
      varying vec3 vLight;
      void main(){
        vec4 mv=modelViewMatrix*vec4(position,1.);
        gl_Position=projectionMatrix*mv;
        float px=uFocal*abs(aSize)/max(.001,-mv.z);
        if(aSize<0.){
          gl_PointSize=clamp(px,1.,52.);
          float haze=smoothstep(3.,12.,px)*(1.-smoothstep(45.,128.,px));
          vLight=aLight.rgb*aLight.a*uGain*haze;
          return;
        }
        gl_PointSize=clamp(px,2.4,6.8);
        float energy=clamp(px/gl_PointSize,.0,1.5);
        // Resolve giant stars only during the final approach. A close
        // projected dwarf should still be diffuse in a wide Galactic view.
        float nearby=1.-smoothstep(1.,5.,dot(mv.xyz,mv.xyz));
        float resolve=smoothstep(.72,4.7,px)*nearby;
        vLight=aLight.rgb*aLight.a*energy*energy*uGain*uStars*resolve;
      }`,
    fragmentShader:`
      varying vec3 vLight;
      void main(){
        vec2 uv=2.*gl_PointCoord-1.;
        gl_FragColor=vec4(vLight*exp2(-7.3*dot(uv,uv)),1.);
      }`
  });
  steadyPoints(mat,{core:.314});
  const points=new T.Points(geo,mat);
  points.name='Satellite spheroidals and the Magellanic Bridge';
  const bridgeBound=Math.sqrt(bridgeSq)+.001,rotation=new T.Quaternion();
  // Test bounding spheres against the four side planes. Widen each plane
  // by the largest point radius so a sprite crossing the rim is retained.
  function inView(bound,tx,ty){
    return p.z<=bound&&Math.abs(p.x)+p.z*tx<=bound*Math.sqrt(1+tx*tx)&&
      Math.abs(p.y)+p.z*ty<=bound*Math.sqrt(1+ty*ty);
  }
  return {root:points,update(focal,opacity,eye,camera,height,resolved){
    mat.uniforms.uStars.value=resolved?1230/n:0;
    // A caller can ask before the camera has its final aspect correction.
    // Use its current rotation and enclose both projections.
    rotation.copy(camera.quaternion).conjugate();
    const m=camera.projectionMatrix.elements;
    const ty=Math.max(1/m[5],Math.tan(fitVerticalFov(camera.fov,camera.aspect)*DEG2RAD*.5)/camera.zoom);
    const tx=Math.max(1/m[0],ty*camera.aspect);
    const pad=Math.max(ty,tx/camera.aspect)/height;
    const centred=camera.isPerspectiveCamera&&!camera.view?.enabled&&!camera.filmOffset&&!m[8]&&!m[9];
    // Keep one contiguous range, including any intervening blocks.
    let start=bridgeStart,end=0;
    if(resolved)for(const block of blocks){
      p.subVectors(block.centre,eye);
      if(p.lengthSq()>block.reachSq)continue;
      p.applyQuaternion(rotation);
      if(centred?!inView(block.bound,tx+7*pad,ty+7*pad):p.z>block.bound)continue;
      start=Math.min(start,block.start);
      end=block.end;
    }
    // A Bridge patch has light only for a projected diameter of 3 to 128 px.
    const depth=-p.subVectors(bridgeCentre,eye).applyQuaternion(rotation).z;
    if(depth+bridgeBound>=focal*minSize/128&&depth-bridgeBound<=focal*maxSize/3&&
       (!centred||inView(bridgeBound,tx+52*pad,ty+52*pad)))end=total;
    points.visible=end>start;
    geo.setDrawRange(start,Math.max(0,end-start));
    mat.uniforms.uFocal.value=focal;
    mat.uniforms.uGain.value=opacity;
  },
  // For "How do we know?": the Bridge if it can be seen, or else the first companion that can.
  proof(light,camera){
    const {start,count}=geo.drawRange,view=new T.Frustum().setFromProjectionMatrix(
      new T.Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse),camera.coordinateSystem,camera.reversedDepth);
    const parts=[{start:bridgeStart,end:total,centre:bridgeCentre,bound:bridgeBound},...blocks]
      .map(part=>({...part,ball:new T.Sphere(part.centre.clone(),part.bound).applyMatrix4(points.matrixWorld)}));
    const eye=points.worldToLocal(new T.Vector3().setFromMatrixPosition(camera.matrixWorld)),tall=camera.projectionMatrix.elements[5];
    const seen=parts.filter(part=>part.start<start+count&&part.end>start&&view.intersectsSphere(part.ball)&&
      (part.radius??part.bound)*tall>=LEAST*eye.distanceTo(part.centre)&&!behindDisc(eye,part.centre)),[first=parts[0]]=seen;
    // Beside real stars the companions draw no points, and only the glow of the Bridge is left.
    const drawn=seen.reduce((n,part)=>n+(part.name?part.end-part.start:0),0);
    return {...first.name?neighbour(first.name,{drawn}):{...BRIDGE,...drawn>0&&{stars:{made:true}}},at:{light,balls:[first.ball],unseen:!seen.length}};
  },dispose(){geo.dispose();mat.dispose()}};
}

export const localAtlasSize = (spec,lean) => lean ? Math.round(spec.size*.625) : spec.size;
export const localStarShare = lean => lean ? .46 : 1;
// Side of the painted atlas that stands in while a file is on its way, as a share of the full side.
const STAND_IN = .5;

// Whose maps a measured neighbour shows, for the caption of a saved picture.
const mapCredit = id => id === 'M31' || id === 'M33' ? [GAIA, 'NASA/JPL-Caltech/WISE', 'NASA/JPL-Caltech/GALEX'] : [GAIA, 'NASA/JPL-Caltech/WISE'];

// A sphere in front of the camera that covers more than a few pixels. The
// position is relative to the eye.
function onScreen(position,radius,camera,focal){
  const p=position.clone().applyQuaternion(camera.quaternion.clone().conjugate()),m=camera.projectionMatrix.elements;
  const beside=(x,t)=>Math.abs(x)>t*Math.max(0,-p.z)+radius*Math.sqrt(1+t*t);
  // As for the satellites, the camera may still get its final angle after this update.
  const ty=Math.max(1/m[5],Math.tan(fitVerticalFov(camera.fov,camera.aspect)*DEG2RAD*.5)/camera.zoom),tx=Math.max(1/m[0],ty*camera.aspect);
  return focal*radius>1.5*p.length()&&p.z<radius&&!beside(p.x,tx)&&!beside(p.y,ty);
}

const FADE=700;
// The Magellanic Clouds can fill the view on the way past them. While the view moves they take half of their steps.
// After HOLD milliseconds without a movement more and more pixels take all of them, every one within RISE
// milliseconds. FALL takes them back. HOLD outlasts the pauses of a slow drag, and with RISE it ends before a view
// counts as resting. Less than MOVED pixels are no movement.
const CLOUDS=new Set(['LMC','SMC']),MOVING=.5,HOLD=600,RISE=400,FALL=150,MOVED=.05;

// An optional startAtlasPreload() hands over the RGBA8 buffers that are ready.
// The scene never waits for the others. While a file is on its way, a small
// painted atlas stands in. The measured disc takes its place later, at once
// if nobody can see it and with a short fade if somebody can. After a failure
// the painted model stays. With a measured map every point is a star from
// Gaia. A painted atlas scatters synthetic points instead. `measured` counts
// the stars of the first kind and `waiting` names the galaxies still to come.
// prepare(texture) may bring a new atlas to the graphics card before it is
// drawn, changed(id) hears of every galaxy that has arrived or failed.
// With reducedMotion() a map changes places in one step, and the Magellanic Clouds keep all their steps in motion.
export function buildLocalGroup({lean=false,atlasPreload,prepare,changed,invalidate,reducedMotion,now=()=>performance.now()}={}) {
  const atlases=atlasPreload?.collect(receive);
  const group=new T.Group(),measured=new Map(),waiting=new Set();
  const eye=new T.Vector3(),v=new T.Vector3();
  let closed=false,spent=null,focal=0,points=true,share=1,shareAt=0,movedAt=-Infinity,pose=null;
  group.name='Local Group';
  const satellites=companions(lean),light=spheroids();
  // For the caption of a saved picture.
  let lit=0;
  // stars are the points of a disc. known counts those that stand where a catalogue has a star, 0 for a painted disc.
  const shown=({id,name,radius,centre},{stars,known,data}={})=>camera=>({key:id,name,radius,open:true,least:LEAST,light:lit,data,reconstructed:'neighbouring galaxies',
    unseen:!!camera&&behindDisc(group.worldToLocal(new T.Vector3().setFromMatrixPosition(camera.matrixWorld)),centre),
    proof:neighbour(name,{drawn:stars?.visible?stars.geometry.drawRange.count:0,known})});
  function build(spec,ready,share=1){
    const full=localAtlasSize(spec,lean),valid=ready?.pixels?.byteLength===4*full*full;
    const size=valid?full:Math.round(full*share);
    const catalogue=valid&&ready.catalogue||undefined;
    const clusters=magellanicClusters(spec),known=catalogue ? catalogue.light.length/2 : 0;
    const disc=buildStellarDisc({
      pixels:valid?ready.pixels:paintGalaxy(spec,size),
      size,seed:spec.seed,height:spec.height,bend:spec.bend,clusters,catalogue,
      tint:known&&spec.gain?spec.tint.map(v=>v*spec.gain):spec.tint,bulge:spec.bulge,samples:lean?26:38,
      count:known?known+(clusters??[]).reduce((n,c)=>n+c.count,0):Math.round(spec.stars*localStarShare(lean))
    });
    const {x,y,z}=spec.basis;
    disc.root.name=spec.name;
    disc.root.position.copy(spec.centre);
    disc.root.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(x,y,z));
    disc.root.scale.setScalar(spec.radius);
    disc.root.userData.shows=shown(spec,{stars:disc.stars,known,data:known?mapCredit(spec.id):undefined});
    return {disc,known};
  }
  const hosts=LOCAL_GROUP_SPECS.map(spec=>{
    const ready=atlases?.get(spec.id),late=!ready&&!!atlasPreload?.pending;
    const {disc,known}=build(spec,ready,late?STAND_IN:1);
    if(known)measured.set(spec.id,known);
    if(late)waiting.add(spec.id);
    group.add(disc.root);
    // next is a disc that has arrived: first on its way to the graphics card, then ready, then fading in.
    return {disc,spec,next:null,since:0,light:0};
  });
  function receive(id,atlas){
    const host=hosts.find(h=>h.spec.id===id);
    if(closed||!host||!waiting.has(id))return;
    if(!atlas){waiting.delete(id);changed?.(id);return}
    const next=host.next={...build(host.spec,atlas),ready:false};
    // The file has failed and the worker has painted the model in full size. The words say so at once.
    if(!next.known){waiting.delete(id);changed?.(id)}
    const done=()=>{if(!closed){next.ready=true;invalidate?.()}};
    Promise.resolve(prepare?.(next.disc.volume.material.uniforms.uDisc.value)).then(done,done);
  }
  function exchange(host){
    const {disc,known}=host.next,{id}=host.spec;
    // Its large buffers go now. The last one replaced keeps its materials: if all four change places in a hidden
    // frame, nobody else holds the shader programs, and the next view would stall while they are compiled again.
    spent?.dispose();
    spent=host.disc;
    spent.root.removeFromParent();
    const picture=spent.volume.material.uniforms.uDisc.value;
    picture.dispose();picture.image=null;
    for(const {geometry} of [spent.volume,spent.stars]){
      geometry.dispose();
      for(const name of Object.keys(geometry.attributes))geometry.deleteAttribute(name);
    }
    host.disc=disc;host.next=null;host.since=0;
    march(share);
    if(known)measured.set(id,known);
    if(waiting.delete(id))changed?.(id);
  }
  function march(value){
    share=value;
    for(const {spec,disc,next} of hosts)if(CLOUDS.has(spec.id)){
      disc.stepShare=share;
      if(next)next.disc.stepShare=share;
    }
  }
  // Whether the picture of the clouds has moved by more than MOVED pixels since the last pose that counted.
  function moved({position,quaternion,projectionMatrix:{elements:m}}){
    const lens=[m[0],m[5],m[8],m[9]];
    if(pose){
      let near=Infinity;
      for(const {spec} of hosts)if(CLOUDS.has(spec.id))near=Math.min(near,Math.max(position.distanceTo(spec.centre)-spec.radius,.1*spec.radius));
      const zoom=Math.max(...lens.map((x,i)=>Math.abs(x-pose.lens[i])));
      if(focal*(position.distanceTo(pose.position)/near+quaternion.angleTo(pose.quaternion)+zoom)<=MOVED)return false;
    }
    const first=!pose;
    pose={position:position.clone(),quaternion:quaternion.clone(),lens};
    return !first;
  }
  // The next view opens with all steps.
  function rested(){march(1);movedAt=-Infinity;pose=null}
  // The light of a disc, and its points where they may be seen.
  function draw(disc,light){
    disc.sample(eye,focal,light);
    if(!points)disc.stars.visible=false;
  }
  // Every map that is ready changes places now, without a fade. It takes the full light of the last view, since a
  // saved picture is drawn without another update.
  function settle(){
    // The frames drawn for a saved picture take nothing back: the first one only notes the view.
    rested();
    for(const host of hosts)if(host.next?.ready){
      group.add(host.next.disc.root);exchange(host);
      if(group.visible&&focal)draw(host.disc,host.light);
    }
  }
  light.meshes.forEach((mesh,i)=>{mesh.userData.shows=shown(DWARFS[i])});
  satellites.root.userData.proof=camera=>satellites.proof(lit,camera);
  group.add(satellites.root,...light.meshes);
  return {
    group,measured,waiting,settle,
    // Call after update() in every frame, with the final camera. Only the view decides, in every mode: a click does
    // not move it, and a single step is a cut, not a movement. True once the clouds have all their steps: the picture
    // of a view at rest waits for that. Where no cloud is large in the view the change takes no time.
    sharpen(camera){
      if(reducedMotion?.()){rested();return true}
      const at=now(),step=Math.max(0,at-shareAt)*(1-MOVING),recent=at-movedAt<HOLD,moves=moved(camera);
      const goal=moves&&recent?MOVING:moves||recent?share:1;
      shareAt=at;
      if(moves)movedAt=at;
      const seen=group.visible&&hosts.some(h=>CLOUDS.has(h.spec.id)&&h.large);
      march(!seen?goal:goal<share?Math.max(goal,share-step/FALL):Math.min(goal,share+step/RISE));
      return share===1;
    },
    // A map is about to take its place or on its way there. The view may not come to rest before that.
    get fading(){return hosts.some(host=>host.next?.ready)},
    // Another scene takes the screen. What arrives until the return needs no fade.
    leave(){group.visible=false;settle()},
    // What stands in for a measured map: 'awaited' while its file is on its way, 'painted' after a failure, '' for nothing.
    part:id=>waiting.has(id)?'awaited':hosts.some(h=>h.spec.id===id)&&!measured.has(id)?'painted':'',
    /** resolved = false: light without points, for a picture that counts the real stars on it. */
    update(opacity,camX,camY,camZ,r,camera,height,resolved=true){
      const gain=clamp(opacity)*(1-smooth(112,205,r)),before=group.visible;
      points=resolved;
      group.visible=gain>.0002;
      lit=gain;
      if(!group.visible){settle();return}
      eye.set(camX,camY,camZ);
      focal=.5*height*camera.projectionMatrix.elements[5];
      for(const host of hosts) {
        const {spec}=host;
        v.copy(spec.centre).sub(eye);
        host.large=focal*spec.radius>30*v.length()&&onScreen(v,spec.radius,camera,focal);
        let through=1;
        if(r<27&&Math.abs(v.y)>.00001){
          const t=-eye.y/v.y;
          const radial=Math.hypot(eye.x+v.x*t,eye.z+v.z*t);
          through-=.94*(1-smooth(.36,1.04,radial))*smooth(.01,.06,t)*(1-smooth(.93,.99,t))*(1-smooth(18,27,r));
        }
        const light=host.light=gain*spec.light*through;
        if(host.next?.ready){
          const at=now();
          if(!host.since){
            group.add(host.next.disc.root);
            if(before&&!reducedMotion?.()&&onScreen(v,spec.radius,camera,focal))host.since=at;
            else exchange(host);
          }
          if(host.next){
            const share=reducedMotion?.()?1:smooth(0,FADE,at-host.since);
            draw(host.disc,light*(1-share));
            draw(host.next.disc,light*share);
            invalidate?.();
            if(share<1)continue;
            exchange(host);
          }
        }
        draw(host.disc,light);
      }
      light.update(eye,focal,gain,opacity,camera);
      satellites.update(focal,gain,eye,camera,height,resolved);
    },
    dispose(){
      closed=true;
      atlasPreload?.dispose?.();
      waiting.clear();
      spent?.dispose();spent=null;
      group.removeFromParent();
      for(const host of hosts){host.disc.dispose();host.next?.disc.dispose();host.next=null}
      satellites.dispose();light.dispose();group.clear();
    }
  };
}
