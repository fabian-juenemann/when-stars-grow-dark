// The same sky coordinates anchor the selectable landmarks and the stellar volumes.
// Physical templates, catalogue references and limitations are listed in LOCAL-GROUP.md.
import * as T from 'three';
import { buildStellarDisc } from '/saltkit/engine/galaxy-warped.js';
import { random, smooth, clamp } from '/saltkit/engine/math.js';
import { fitVerticalFov } from '/saltkit/engine/viewport.js';
import { equToGal, galToGalaxyUnits, LY_PER_PC, GALAXY_RADIUS_LY, SOLAR_X, SOLAR_Y, SOLAR_Z, DEG2RAD } from './config.js';
import { ESA_CONTEXT } from './esa-context.js';
import { paintGalaxy } from './galaxy-atlas.js';
import { LAST_SCATTER_RADIUS } from './cosmic-scale.js';

const sun = new T.Vector3(SOLAR_X,SOLAR_Y,SOLAR_Z);
const KPC = LY_PER_PC*1000/GALAXY_RADIUS_LY;
const hms = (h,m,s) => 15*(h+m/60+s/3600);
const dms = (d,m,s) => Math.sign(d)*(Math.abs(d)+m/60+s/3600);
function direction(ra,dec) {
  const [l,b] = equToGal(ra,dec);
  return new T.Vector3(...galToGalaxyUnits(l,b,GALAXY_RADIUS_LY)).sub(sun).normalize();
}

// Position angle runs east from equatorial north. X is the line of nodes,
// Y towards the near side (NW in M31, W in M33, NE in the LMC).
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
  const basis = orientation(ref.ra_deg,ref.dec_deg,pa??0,inc??0);
  const profile = { id, name:ref.publicId, distLy:ref.distLy, x:centre.x,y:centre.y,z:centre.z,
    centre,basis,pa,inc,radiusKpc,radius:radiusKpc*KPC,...options };
  if(id==='SMC') {
    // The wing is projected towards the LMC. A thick, distorted volume is
    // used here because the SMC has no single well-defined stellar plane.
    const lmc=ESA_CONTEXT.find(g=>g.id==='LMC');
    const toLmc=new T.Vector3(lmc.x,lmc.y,lmc.z).sub(centre);
    basis.x.copy(toLmc).projectOnPlane(basis.los).normalize();
    basis.y.crossVectors(basis.los,basis.x).normalize();
    basis.z.copy(basis.los);
  }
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

export const LOCAL_GROUP_SPECS = [
  host('LMC',122.5,34.7,9.0,{seed:16309,height:.059,bend:.083,bulge:0,tint:[1,.87,.77],
    light:.86,size:512,stars:17600,region:[hms(5,38,42.4),dms(-69,6,3),.022]}),
  host('SMC',null,null,5.25,{seed:20002,height:.157,bend:-.19,bulge:0,tint:[.91,.86,.84],
    light:.73,size:384,stars:10500,region:[hms(0,59,5.1),dms(-72,10,33),.021]}),
  host('M31',37.5,77.5,31,{seed:31041,height:.019,bend:.043,bulge:1.34,tint:[1,.78,.57],
    light:.89,size:896,stars:39200,region:[hms(0,40,33.8),dms(40,44,22),.018]}),
  host('M33',22,54,11.3,{seed:33030,height:.038,bend:-.068,bulge:.134,tint:[.96,.89,.83],
    light:.85,size:704,stars:27000,region:[hms(1,34,33.2),dms(30,47,5),.020]})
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

// The linear Local Group has its own centres and radii. These are never
// survey rows. In particular a sky photograph supplies no target here.
const home = {id:'HOME',name:'Milky Way',centre:new T.Vector3(),radius:1};
const nearbyTargets = new Map([home,...NEIGHBOURS.values()].map(spec => {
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
  // The Milky Way label remains a way home on the wider map, even
  // beyond the disc renderer's range. A bare survey point stays a point.
  const homePin=pinId==='HOME'&&range>=3.8&&range<=1.1*LAST_SCATTER_RADIUS;
  if(!homePin&&!(range>.95&&range<205))return null;
  const light=smooth(.95,2.15,range)*(1-smooth(112,205,range));
  const focal=.5*height*camera.projectionMatrix.elements[5];
  let nearest=null,best=Infinity;
  for(const body of nearbyTargets.values()){
    const id=body.record.id;
    if(pinId&&pinId!==id)continue;
    if(id==='HOME'?range<1.05||(range>=190&&!homePin):light<.01)continue;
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
  const framing=host.kpc?8.7:id==='LMC'?2.08:id==='SMC'?2.34:id==='M31'?2.04:2.13;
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
  const rel=new T.Vector3();
  return {meshes:items.map(it=>it.m),update(eyePos,focal,gain,inner){
    for(const {m,g,eye,mat,depth} of items){
      const {x,y,z}=g.basis;
      rel.subVectors(eyePos,g.centre);
      const distance=rel.length();
      const apparent=focal*g.radius/Math.max(.000001,distance);
      m.visible=apparent>.38;
      if(!m.visible)continue;
      eye.set(rel.dot(x)/g.radius,rel.dot(y)/m.scale.y,rel.dot(z)/m.scale.z);
      // Sagittarius is extended but has very low surface brightness
      // (McConnachie 2012, table 3). Keep the close view independent of DPR.
      const close=g.id==='SGR_D'?1-smooth(8,16,distance/g.radius):smooth(7,44,apparent);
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
    blocks.push({centre,start:i-n,end:i,bound,reachSq:(Math.sqrt(5)+bound)**2});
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
  const points=new T.Points(geo,mat);
  points.name='Satellite spheroidals and the Magellanic Bridge';
  const bridgeBound=Math.sqrt(bridgeSq)+.001,rotation=new T.Quaternion();
  // Test bounding spheres against the four side planes. Widen each plane
  // by the largest point radius so a sprite crossing the rim is retained.
  function inView(bound,tx,ty){
    return p.z<=bound&&Math.abs(p.x)+p.z*tx<=bound*Math.sqrt(1+tx*tx)&&
      Math.abs(p.y)+p.z*ty<=bound*Math.sqrt(1+ty*ty);
  }
  return {root:points,update(focal,opacity,eye,camera,height){
    // The unparented camera receives its final aspect correction after this
    // update. Use its current rotation and enclose both projections.
    rotation.copy(camera.quaternion).conjugate();
    const m=camera.projectionMatrix.elements;
    const ty=Math.max(1/m[5],Math.tan(fitVerticalFov(camera.fov,camera.aspect)*DEG2RAD*.5)/camera.zoom);
    const tx=Math.max(1/m[0],ty*camera.aspect);
    const pad=Math.max(ty,tx/camera.aspect)/height;
    const centred=camera.isPerspectiveCamera&&!camera.view?.enabled&&!camera.filmOffset&&!m[8]&&!m[9];
    // Keep one contiguous range, including any intervening blocks.
    let start=bridgeStart,end=0;
    for(const block of blocks){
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
  },dispose(){geo.dispose();mat.dispose()}};
}

export const localAtlasSize = (spec,lean) => lean ? Math.round(spec.size*.625) : spec.size;

// An optional startAtlasPreload() hands over completed RGBA8 buffers once.
// Consume them before the load rehearsal and paint any missing host here.
export function buildLocalGroup({lean=false,atlasPreload}={}) {
  const atlases=atlasPreload?.finish();
  const group=new T.Group();
  group.name='Local Group';
  const satellites=companions(lean),light=spheroids();
  const hosts=LOCAL_GROUP_SPECS.map(spec=>{
    const size=localAtlasSize(spec,lean);
    const ready=atlases?.get(spec.id);
    const disc=buildStellarDisc({
      pixels:ready?.byteLength===4*size*size?ready:paintGalaxy(spec,size),
      size,seed:spec.seed,height:spec.height,bend:spec.bend,
      clusters:magellanicClusters(spec),
      tint:spec.tint,bulge:spec.bulge,count:Math.round(spec.stars*(lean?.46:1)),samples:lean?26:38
    });
    const {x,y,z}=spec.basis;
    disc.root.name=spec.name;
    disc.root.position.copy(spec.centre);
    disc.root.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(x,y,z));
    disc.root.scale.setScalar(spec.radius);
    group.add(disc.root);
    return {disc,spec};
  });
  group.add(satellites.root,...light.meshes);
  const eye=new T.Vector3(),v=new T.Vector3();
  return {
    group,
    update(opacity,camX,camY,camZ,r,camera,height){
      const gain=clamp(opacity)*(1-smooth(112,205,r));
      group.visible=gain>.0002;
      if(!group.visible)return;
      eye.set(camX,camY,camZ);
      const focal=.5*height*camera.projectionMatrix.elements[5];
      for(const {disc,spec} of hosts) {
        v.copy(spec.centre).sub(eye);
        let through=1;
        if(r<27&&Math.abs(v.y)>.00001){
          const t=-eye.y/v.y;
          const radial=Math.hypot(eye.x+v.x*t,eye.z+v.z*t);
          through-=.94*(1-smooth(.36,1.04,radial))*smooth(.01,.06,t)*(1-smooth(.93,.99,t))*(1-smooth(18,27,r));
        }
        disc.sample(eye,focal,gain*spec.light*through);
      }
      light.update(eye,focal,gain,opacity);
      satellites.update(focal,gain,eye,camera,height);
    },
    dispose(){
      group.removeFromParent();
      for(const {disc} of hosts) disc.dispose();
      satellites.dispose();light.dispose();group.clear();
    }
  };
}
