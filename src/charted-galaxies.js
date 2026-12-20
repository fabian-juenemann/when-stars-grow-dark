// A survey row fixes a position. Its own measurements constrain the model
// where available. Everything smaller than a catalogue profile is synthetic.
import * as T from 'three';
import { random, smooth } from '/saltkit/engine/math.js';
import { createSkyPicker } from '/saltkit/engine/sky-picker.js';
import { createResolvedGalaxy } from '/saltkit/engine/resolved-galaxy.js';
import { galaxyRecord } from './galaxy-record.js';
import { browseGalaxies } from './quasar-index.js';
import { createGalaxyPreparation } from './galaxy-preparation.js';
import { createSurveyNucleus } from './survey-nucleus.js';

const rowPattern=/^(RGAL|DESI):(0|[1-9][0-9]{0,5})$/;
export const isSurveyRow=id=>typeof id==='string'&&rowPattern.test(id);
export function surveyRecord(tables,id){
  const pair=typeof id==='string'&&id.match(rowPattern);
  if(!pair)return null;
  const [_,source,index]=pair;
  const data=source==='RGAL'?tables.rgal:tables.desi;
  return galaxyRecord(source,Number(index),data,tables.shapes,tables.ks);
}

const scale=600/32767;
const norm=(a,b)=>a.distPx-b.distPx||a.depth-b.depth||a.index-b.index;
const options=()=>({out:[],limit:6,minDepth:.04});
// Match the screen-space guide in survey-field.js. A projected footprint
// only changes picking in Explore. It never changes the catalogue radius.
const up=new T.Vector3(.4838350155,.4559837762,.7469822445);
const point=new T.Vector3(),dir=new T.Vector3(),east=new T.Vector3(),major=new T.Vector3();
const normal=new T.Vector3(),eye=new T.Vector3(),projected=new T.Vector3();
const maxGuidePx=14;
function measuredProfile(rgal,shapes,i){
  if(!shapes||(rgal[i+3]&7)!==1||
     !(shapes[i]<255&&shapes[i+1]>0&&shapes[i+1]<255&&shapes[i+2]<255))return false;
  const type=(shapes[i+3]<<24)>>24;
  return type>=-7&&type<=9||type===20;
}
export function guideRadius(survey,hit,camera,x,y,w,h){
  const {rgal,shapes,ks}=survey.tables;
  const i=hit.index*4;
  if(!(survey.guideGain>0)||survey.guideLocal>=.999||hit.catalogue!=='RGAL'||
     !(hit.depth>0)||!measuredProfile(rgal,shapes,i))return 0;
  const type=(shapes[i+3]<<24)>>24;
  point.set(hit.x,hit.y,hit.z);
  const range=point.length();
  const height=survey.guideHeight||h,scale=survey.guideScale||height/h;
  const pixels=.5*height*camera.projectionMatrix.elements[5]*range*2**(shapes[i]*.051905126)/206264.806/hit.depth;
  const k20=pixels/scale;
  if(k20*1.55<=.14)return 0;
  const j=hit.index*3,m=ks&&j+2<ks.length?ks[j]|ks[j+1]<<8:65535;
  const level=m===65535?255:Math.round((12000-m)*.031);
  const photo=level<255?2**(.265754248*(level/31-1)):1;
  const light=k20*Math.min(1.55,Math.max(.92,.5+.48*photo));
  const guide=survey.guideGain*smooth(.14,.37,light);
  if(!(guide>.0001))return 0;
  const old=smooth(.72,2.4,pixels)*(1-(survey.guideLocal||0))*(1-smooth(104,135,hit.depth));
  const detail=Math.max(old,guide);
  const symbol=Math.min(124/scale,48,10+28*light);
  const width=Math.min(124,Math.max(5.3,3.55*pixels))/scale;
  // Six CSS pixels approximate the ordinary star-like point during
  // the short fade. The full guide and its 124 device pixel cap match.
  const size=6+Math.max(0,(symbol-6)*guide,(width-6)*detail);
  const radius=Math.min(maxGuidePx,.30*size);
  if(hit.distPx<1e-8)return radius;

  // Project the same oblate reconstruction into the current camera.
  // Position angle is measured east of north from the survey origin.
  dir.copy(point).normalize();
  east.crossVectors(up,dir).normalize();
  const angle=Math.PI*shapes[i+2]/254;
  major.crossVectors(dir,east).multiplyScalar(Math.cos(angle)).addScaledVector(east,Math.sin(angle));
  const q=Math.max(.1,shapes[i+1]/254);
  const q0=Math.min(q,type<=-4?.57:type<=0?.25:.16);
  const inc=Math.sqrt(Math.max(0,(q*q-q0*q0)/(1-q0*q0)));
  normal.crossVectors(major,dir).multiplyScalar(Math.sqrt(Math.max(0,1-inc*inc))).addScaledVector(dir,inc);
  eye.setFromMatrixPosition(camera.matrixWorld).sub(point).normalize();
  const cosine=eye.dot(normal);
  const axis=Math.sqrt(q0*q0+(1-q0*q0)*cosine*cosine);
  const ratio=1+(Math.max(.1,axis)-1)*detail;
  normal.addScaledVector(eye,-cosine);
  const v=camera.matrixWorldInverse.elements;
  const nx=v[0]*normal.x+v[4]*normal.y+v[8]*normal.z;
  const ny=v[1]*normal.x+v[5]*normal.y+v[9]*normal.z;
  projected.copy(point).project(camera);
  const dx=(1+projected.x)*.5*w-x,dy=(1-projected.y)*.5*h-y;
  const t=(dx*nx-dy*ny)/(hit.distPx*Math.sqrt(Math.max(1e-7,nx*nx+ny*ny)));
  return radius/Math.sqrt(1+t*t*(1/(ratio*ratio)-1));
}
const ranked=(a,b)=>a.priority-b.priority||norm(a,b);

export function createChartIndex(survey){
  const tables=survey.tables;
  let nearby=null,distant=null;
  const near=options(),far=options();
  const result=[];
  // Build once, on first use, from the arrays already on the GPU path.
  function pick(camera,x,y,w,h,radius,firstOnly=false,passive=false){
    result.length=0;
    if(!survey.catalogueVisible||!(w>0&&h>0)||!(radius>=0))return result;
    const nx=2*x/w-1,ny=1-2*y/h;
    const guide=survey.guideGain>0;
    const tolerance=guide&&(radius===8||radius===19)?radius+2:radius;
    const limit=firstOnly?1:6;
    // Look past the usual six neighbours only for visible silhouettes.
    // Keep a fixed bound even in the densest part of the survey.
    near.limit=guide&&tables.shapes?24:limit;
    far.limit=limit;
    if(tables.rgal){
      nearby??=createSkyPicker(tables.rgal,{stride:4,scale});
      const reach=guide&&tables.shapes?Math.max(maxGuidePx,tolerance):tolerance;
      const rows=nearby.pick(camera,nx,ny,w,h,reach,near);
      for(const row of rows){
        row.catalogue='RGAL';
        const contour=guide?guideRadius(survey,row,camera,x,y,w,h):0;
        row.hitPx=Math.max(tolerance,contour);
        if(row.distPx>row.hitPx)continue;
        // An actual centre beats a surrounding disc. A hit inside a
        // visible ellipse beats a different point's empty margin.
        row.priority=row.distPx<=1.5?0:row.distPx<=contour?1:2;
        // A small screen can put several centres in one CSS pixel.
        // Prefer its measured ellipse, but never override an exact hit.
        if(row.distPx<1e-6)row.priority=-2;
        else if(guide&&row.distPx<=Math.SQRT1_2&&measuredProfile(tables.rgal,tables.shapes,row.index*4)){
          projected.set(row.x,row.y,row.z).project(camera);
          if(Math.abs((1+projected.x)*.5*w-x)<=.5&&Math.abs((1-projected.y)*.5*h-y)<=.5)row.priority=-1;
        }
        result.push(row);
      }
    }
    if(tables.desi&&survey.desiVisible&&(!passive||distant?.built)){
      distant??=createSkyPicker(tables.desi,{stride:3,scale});
      const reach=!guide&&result.length===limit?result[limit-1].distPx:tolerance;
      const rows=distant.pick(camera,nx,ny,w,h,reach,far);
      for(const row of rows){
        row.catalogue='DESI';
        row.hitPx=tolerance;
        row.priority=row.distPx<1e-6?-2:row.distPx<=1.5?0:2;
        result.push(row);
      }
    }
    if(result.length>1)result.sort(guide?ranked:norm);
    if(result.length>limit)result.length=limit;
    return result;
  }
  // Passive previews favour the measured profiles already used by the
  // chart. A deliberate pointer pick or forward request may use any
  // visible source, including DESI, without allocating a second index.
  function ahead(camera,w,h,deliberate=false){
    const {rgal,shapes}=tables;
    if(!survey.catalogueVisible||!(w>0&&h>0))return null;
    const reach=Math.min(7,Math.max(4,h*.007));
    if(deliberate||survey.guideGain>0){
      const hit=pick(camera,w*.5,h*.5,w,h,reach,true,!deliberate)[0];
      const row=hit?surveyRecord(tables,hit.catalogue+':'+hit.index):null;
      if(row&&hit.hitPx>8)row.hitPx=hit.hitPx;
      return row;
    }
    if(!rgal)return null;
    nearby??=createSkyPicker(rgal,{stride:4,scale});
    near.limit=6;
    const hits=nearby.pick(camera,0,0,w,h,reach,near);
    if(!hits.length)return null;
    if(shapes&&hits[0].distPx>1){
      for(const hit of hits){
        const i=hit.index*4;
        if(shapes[i]===255||shapes[i+1]===255||shapes[i+2]===255)continue;
        const row=surveyRecord(tables,'RGAL:'+hit.index);
        if(row?.family&&row.radius>0&&row.major&&row.normal&&!row.nucleus)return row;
      }
    }
    // A precise unresolved point is still a valid catalogue destination.
    return hits[0].distPx<=Math.min(3,reach)?surveyRecord(tables,'RGAL:'+hits[0].index):null;
  }
  function dispose(){
    nearby?.dispose();distant?.dispose();nearby=distant=null;
    result.length=near.out.length=far.out.length=0;
  }
  return {pick,ahead,dispose,get bytes(){return (nearby?.byteLength||0)+(distant?.byteLength||0)}};
}

// Radius in the compressed chart. A measured K20 radius sits well inside
// the stellar envelope. Objects with no image scale receive a display symbol
// with an unlabelled scale. Never infer a physical diameter from that symbol.
export function displayRadius(record){
  if(record.radius>0)return record.radius/.70;
  const range=Math.hypot(record.x,record.y,record.z);
  const u=random(record.seed^0x21a4be5)();
  return Math.min(.13,Math.max(.0009,range*(.035+.035*u)/
    Math.max(1,record.distanceMly/(1+(record.redshift||0)))));
}

export function modelFrame(record){
  const centre=new T.Vector3(record.x,record.y,record.z);
  const radius=displayRadius(record);
  const major=new T.Vector3(),pole=new T.Vector3(),side=new T.Vector3();
  if(record.major&&record.normal){
    major.copy(record.major).normalize();pole.copy(record.normal).normalize();
  }else{
    // Unknown PA is not zero. If q is known, retain that flattening along
    // a repeatable, explicitly modelled axis.
    const rng=random(record.seed^0xf7a43c);
    const dir=centre.clone().normalize();
    const east=new T.Vector3(.4838350155,.4559837762,.7469822445).cross(dir);
    if(east.lengthSq()<1e-10)east.set(1,0,0).cross(dir);
    east.normalize();
    major.copy(dir).cross(east);
    const theta=Math.PI*(record.paDeg==null?rng():record.paDeg/180);
    major.multiplyScalar(Math.cos(theta)).addScaledVector(east,Math.sin(theta));
    const q=record.axisRatio,q0=Math.min(record.thickness??.16,q??1);
    const c=q==null?rng():Math.sqrt(Math.max(0,(q*q-q0*q0)/(1-q0*q0)));
    pole.crossVectors(major,dir).multiplyScalar(Math.sqrt(Math.max(0,1-c*c))).addScaledVector(dir,c).normalize();
  }
  side.crossVectors(pole,major).normalize();
  const frame=new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(major,side,pole));
  return {centre,radius,major,pole,side,frame,record};
}

export function surveyPose(state,from,aspect,fov,pose='approach'){
  const {centre,radius,pole,side,major,record}=state;
  const pos=new T.Vector3().subVectors(from,centre);
  if(pos.lengthSq()<1e-22)pos.copy(pole);
  const span=Math.tan(fov*Math.PI/360)*Math.min(aspect,1);
  const fit=Math.max(1.7,.98/span);
  const aim=centre.clone();
  if(pose==='inside'){
    pos.copy(major).multiplyScalar(.38).addScaledVector(side,.09).addScaledVector(pole,.019);
  }else if(pose==='nucleus'&&record.nucleus){
    pos.copy(major).multiplyScalar(.77).addScaledVector(pole,.63).normalize().multiplyScalar(Math.max(.00016,.000048/span));
  }else{
    if(pose==='edge')pos.copy(side).addScaledVector(pole,.105);
    if(pose==='pole')pos.copy(pole);
    if(pose==='earth')pos.copy(centre).negate();
    // The full optical view includes surrounding dust. A disc view
    // frames the luminous orbits and leaves room around their edge.
    const discView=record.nucleus&&(pose==='edge'||pose==='pole');
    const reach=discView?Math.max(.00016,.000095/span):record.nucleus?.00195*fit:fit;
    pos.normalize().multiplyScalar(reach);
  }
  pos.multiplyScalar(radius).add(centre);
  return {pos,aim};
}

// A deliberate visit and a manual fly-through share one worker and one
// volume. The latter never starts a flight or changes the selection.
export function createChartedGalaxies(scene,survey,lean,workerFactory){
  const index=createChartIndex(survey);
  const localEye=new T.Vector3(),inverseFrame=new T.Quaternion();
  const queue=createGalaxyPreparation({lean,workerFactory});
  let active=null,host=null,nucleus=null,frame=null,closed=false,weight=0;
  let revision=0,waiting=null,releaseTimer=null,queueUsed=false;
  let target=null,probe=-Infinity;
  function forgetBearing(state){
    if(!state?.approaching)return;
    state.approaching=state.aligned=state.centred=false;
    state.ray=state.origin=state.bearing=state.lineCentre=null;
    state.passed=state.through=false;
  }
  function cancel(){
    if(target&&(active===target||target.approaching))survey.select?.(null);
    forgetBearing(target);
    if(target&&active===target){
      host?.clear();
      nucleus?.clear();
      active=null;weight=0;
    }
    target=null;
    revision++;
    waiting=null;
    queue.cancel();
  }
  function release(){
    cancel();
    clearTimeout(releaseTimer);releaseTimer=null;
    index.dispose();
    queue.release();queueUsed=false;
    // Drop the extra stellar volume when leaving the survey. A new
    // selection always reuses it during a tour through multiple galaxies.
    if(!active){
      host?.dispose();host?.root.removeFromParent();host=null;
      nucleus?.dispose();frame?.removeFromParent();nucleus=frame=null;
    }
  }
  // A hover may build the index without a selection. Cancelling a first
  // visit can also leave a worker or an optical nucleus without a host.
  function releaseLater(){
    if(closed||active||waiting||releaseTimer!==null)return;
    if(!host&&!nucleus&&!queueUsed&&!index.bytes)return;
    const due=setTimeout(()=>{if(releaseTimer===due)release()},lean?9500:24000);
    releaseTimer=due;
    due?.unref?.();
  }
  function cancelVisit(){
    cancel();
    releaseLater();
  }
  function clear(){
    cancel();
    if(active){
      survey.select(null);
      host?.clear();
      nucleus?.clear();
      weight=0;
      active=null;
    }
    releaseLater();
  }
  function core(){
    if(!nucleus){
      nucleus=createSurveyNucleus({lean});
      frame=new T.Group();
      frame.add(nucleus.root);
      scene.add(frame);
    }
    return nucleus;
  }
  // Build just the requested galaxy. A repeated angle change needs no
  // worker job. Active sources use only the optical nucleus model.
  async function prepare(record,rehearse){
    if(closed||!record)return null;
    if(active===target&&target?.record.id===record.id){forgetBearing(target);target=null}
    cancel();
    clearTimeout(releaseTimer);releaseTimer=null;
    const token=revision;
    if(active?.record.id===record.id)return active;
    const state=modelFrame(record);
    waiting=record.id;
    try{
      if(record.nucleus)await core().prepare?.(rehearse,rehearse&&(()=>!closed&&token===revision));
      else {queueUsed=true;state.field=await queue.prepare(record)}
      return !closed&&token===revision&&(record.nucleus||state.field)?state:null;
    }finally{
      if(token===revision)waiting=null;
    }
  }
  function select(record,prepared,passing=false){
    if(closed||!record){clear();return null}
    if(!passing&&target)cancel();
    if(active?.record.id===record.id)return active;
    clearTimeout(releaseTimer);releaseTimer=null;
    if(prepared&&prepared.record.id!==record.id)throw Error('Incorrect survey source');
    const state=prepared||modelFrame(record);
    let root;
    if(record.nucleus){
      core().resolve(record);
      host?.clear();
      root=frame;
    }else{
      if(!host){
        host=createResolvedGalaxy({lean});
        scene.add(host.root);
      }
      host.resolve(record,state.field);
      state.field=undefined;
      root=host.root;
      nucleus?.clear();
    }
    root.position.copy(state.centre);
    root.quaternion.copy(state.frame);
    if(record.nucleus){
      // The standalone nucleus also has an illustrative rotation. Cancel
      // it here so the displayed disc and the two camera axes coincide.
      root.quaternion.multiply(inverseFrame.copy(nucleus.root.quaternion).invert());
      inverseFrame.copy(root.quaternion).invert();
      nucleus.root.position.setScalar(0);
    }
    root.scale.setScalar(state.radius);
    root.updateMatrixWorld(true);
    active=state;
    active.family=record.nucleus?null:host.family;
    if(weight)survey.select(null);
    weight=0;
    return active;
  }
  // Aiming never writes the camera. Only the input controller can adopt
  // a bearing. The catalogue frame has the observer at the origin.
  const sight=new T.Vector3(),pose=new T.Matrix4();
  const offset=new T.Vector3(),across=new T.Vector3(),forward=new T.Vector3();
  let lastFocal=0,probedShapes=null,probedData=null,probedGuide=false,probedKs=null;
  function requestModel(candidate,ready){
    if(candidate.requested)return;
    const token=revision,source=candidate.record;
    clearTimeout(releaseTimer);releaseTimer=null;
    candidate.requested=true;
    if(!source.nucleus)queueUsed=true;
    const job=source.nucleus?core().prepare():queue.prepare(source);
    job.then(field=>{
      if(closed||token!==revision||candidate!==target||active||waiting)return;
      if(!source.nucleus){
        if(!field){candidate.requested=false;return}
        candidate.field=field;
      }
      select(source,candidate,true);
      ready?.();
    }).catch(()=>{if(candidate===target)cancelVisit()});
  }
  function releaseRay(){
    if(!target?.approaching)return;
    // Keep an already visible model in frame for ordinary manual panning.
    if(target!==active||weight<=.00001)cancelVisit();
    else forgetBearing(target);
  }
  // A visitor leaving an explicitly chosen model can keep flying along
  // the current view, even after turning away from the core. Preserve the
  // line separately so a reversal never translates the catalogue position.
  function follow(activeCourse,camera){
    if(!active||active!==activeCourse.target||target||closed||waiting)return false;
    const c=activeCourse,s=target=active;
    s.requested=s.approaching=s.aligned=s.through=true;
    s.ray=c.ray;s.origin=c.origin;s.originDistance=c.distance;
    s.lineCentre=c.centre;
    s.bearing=new T.Vector3().setFromMatrixColumn(camera.matrixWorld,2);
    return true;
  }
  function alongRay(camera,focal,ready){
    const s=target,r=s.radius;
    offset.subVectors(s.lineCentre||s.centre,camera.position);
    const along=offset.dot(s.ray),size=s.record.nucleus?r*.00195:r;
    if(!s.through&&along < -2*size||along>s.originDistance+Math.max(1e-7,s.originDistance*1e-6)){
      cancelVisit();
      return;
    }
    // A pan, strafe or camera cut also releases an interrupted input.
    forward.setFromMatrixColumn(camera.matrixWorld,2);
    const drift=Math.max(1e-9,.3*size,Math.abs(along)*1e-5);
    if(forward.dot(s.bearing)<.99985||across.crossVectors(offset,s.ray).lengthSq()>drift*drift){
      releaseRay();
      return;
    }
    sight.copy(s.centre).applyMatrix4(camera.matrixWorldInverse);
    s.centred=sight.z<=0&&sight.x*sight.x+sight.y*sight.y<=r*r;
    s.aligned=true;
    s.passed=along < -2*size;
    if(s.passed){
      // The centre is behind us. Retain the return line but shed the
      // invisible field and any in-flight build once clear of its outskirts.
      if(along < -8*size&&s.requested){
        s.requested=false;
        if(s===active){
          host?.clear();nucleus?.clear();active=null;
        }else{
          revision++;queue.cancel();
        }
        weight=0;survey.select?.(null);
      }
      return;
    }
    // Begin before the ordinary survey point fades. Backing out releases
    // the model once invisible but preserves the initial return bearing.
    const build=Math.max(3,r*focal*1.6);
    if(along<=build)requestModel(s,ready);
    else if(along>build*1.4&&s===active&&weight<=.00001){
      host?.clear();nucleus?.clear();
      active=null;s.requested=false;
    }
  }
  function acquire(row,camera,w,h,time,ready){
    if(closed||waiting||!survey.catalogueVisible||!(w>0&&h>0)||active&&active!==target)return null;
    if(row===null)return null;
    if(target?.approaching)return row===undefined||target.record.id===row.id?target:null;
    // Only an absent keyboard target requests the central picker. An
    // explicit pointer miss never redirects travel to a different source.
    const record=row===undefined?index.ahead(camera,w,h,true):surveyRecord(survey.tables,row.id);
    if(!record||record.catalogue==='DESI'&&!survey.desiVisible)return null;
    const {x,y,z}=sight.set(record.x,record.y,record.z).project(camera);
    if(!(Math.abs(x)<=1&&Math.abs(y)<=1&&Math.abs(z)<=1))return null;
    if(target?.record.id!==record.id||!target.requested&&target.record.radius!==record.radius){
      cancel();
      target=modelFrame(record);
    }
    clearTimeout(releaseTimer);releaseTimer=null;
    const s=target;
    s.origin=camera.position.clone();
    s.ray=new T.Vector3().subVectors(s.centre,s.origin);
    s.originDistance=s.ray.length();
    s.ray.normalize();
    s.bearing=new T.Vector3().setFromMatrixColumn(camera.matrixWorld,2);
    s.approaching=true;
    survey.select?.(record,weight);
    probe=Number.isFinite(time)?time+.10:-Infinity;
    alongRay(camera,h*.5*camera.projectionMatrix.elements[5],ready);
    return s.approaching?s:null;
  }
  function aimAt(enabled,camera,w,h,time,inward,ready){
    if(closed||waiting||active&&active!==target)return;
    if(!enabled||!(w>0&&h>0)){
      if(target||probe!==-Infinity)cancelVisit();
      probe=-Infinity;lastFocal=0;probedShapes=probedData=null;
      return;
    }
    const focal=h*.5*camera.projectionMatrix.elements[5];
    if(target?.approaching){
      alongRay(camera,focal,ready);
      return;
    }
    const guide=survey.guideGain>0;
    const changed=probedShapes!==survey.tables.shapes||probedGuide!==guide||guide&&probedKs!==survey.tables.ks;
    if(target&&!target.requested&&changed)target=null;
    if(target){
      sight.copy(target.centre).applyMatrix4(camera.matrixWorldInverse);
      const r=target.radius,depth=-sight.z;
      const miss=sight.x*sight.x+sight.y*sight.y,close=sight.lengthSq()<=4*r*r;
      if(target.requested){
        // A pending build must never freeze the last input bearing.
        target.centred=target.aligned=close||depth>0&&miss<=r*r;
        if(!target.aligned&&target===active&&weight>.01){
          // Keep the resolved image in view during a pan. A sphere
          // crossing a side plane stays visible without affecting speed.
          const p=camera.projectionMatrix.elements,x=p[0],y=p[5],pad=1.5*r;
          if(depth>-pad&&Math.abs(sight.x*x)<=depth+pad*Math.sqrt(1+x*x)&&
             Math.abs(sight.y*y)<=depth+pad*Math.sqrt(1+y*y))return;
        }
      }
      const limit=Math.max(1.35*r,(target.record.hitPx||8)*depth/focal);
      if(!close&&(depth<=0||miss>limit*limit||
          target.requested&&depth>1.5*r*focal)){
        cancelVisit();lastFocal=0;probe=-Infinity;
      }
    }
    if(!target&&(time>=probe||inward&&time>=probe-.05)){
      probe=time+.10;
      if(pose.equals(camera.matrixWorld)&&lastFocal===focal&&!changed&&
          probedData===survey.tables.rgal)return;
      pose.copy(camera.matrixWorld);lastFocal=focal;
      probedShapes=survey.tables.shapes;probedData=survey.tables.rgal;
      probedGuide=guide;probedKs=survey.tables.ks;
      const row=index.ahead(camera,w,h);
      if(row){
        clearTimeout(releaseTimer);releaseTimer=null;
        target=modelFrame(row);
      }
    }
    if(!target||target.requested)return;
    sight.copy(target.centre).applyMatrix4(camera.matrixWorldInverse);
    const r=target.radius,miss=sight.x*sight.x+sight.y*sight.y;
    target.centred=miss<=r*r;
    target.aligned=target.centred&&(inward||!!target.aligned);
    // A small angular miss at great distance can be many galaxy radii.
    // Wait until the user actually approaches the measured envelope.
    if(!inward||sight.z>0||-sight.z>r*focal||miss>r*r)return;
    requestModel(target,ready);
  }
  const aim={update:aimAt,acquire,follow,releaseRay,
    get current(){return target},get model(){return target&&target===active&&!target.passed?target:null}};
  function sample(camera,h,visible=true){
    if(!active)return 0;
    const {centre,radius,record}=active;
    const distance=camera.position.distanceTo(centre);
    const focal=h*.5*camera.projectionMatrix.elements[5];
    const pixels=focal*radius/Math.max(radius*.00001,distance);
    const previous=weight;
    // The projected model takes over once it fills the navigation
    // symbol. Fading a 30 px ellipse to a 2 px object would lose the
    // chosen galaxy precisely as it is coming into view.
    const guide=record.radius&&record.major&&record.normal&&!record.nucleus&&
      (record.family==='elliptical'||record.family==='lenticular'||record.family==='spiral')?
      survey.guideGain||0:0;
    const floor=guide*survey.guideScale||0;
    weight=visible&&!active.passed?smooth(.75+floor*8,5.6+floor*15,pixels)*(active.passageGain??1):0;
    if(previous||weight)survey.select(record,weight);
    if(weight<=.00001){
      if(record.nucleus)nucleus.root.visible=false;
      else host.root.visible=false;
      return 0;
    }
    if(record.nucleus){
      // Subtract before scaling to retain precision at a distant source.
      // At the exact centre the projected quad has zero depth. Keep only
      // the optical proxy ahead of the near plane, four times the camera's
      // minimum clip distance. The catalogue frame stays fixed.
      localEye.subVectors(camera.position,centre).multiplyScalar(1/radius);
      const offset=nucleus.root.position;
      if(distance<4e-6*radius){
        offset.copy(localEye);
        if(distance===0)localEye.set(0,0,1).applyQuaternion(camera.quaternion);
        localEye.setLength(4e-6);
        offset.sub(localEye).applyQuaternion(inverseFrame);
      }else offset.setScalar(0);
      localEye.applyQuaternion(inverseFrame);
      nucleus.sample(localEye,focal,weight);
    }else host.sample(camera.position,focal,weight);
    return weight;
  }
  function dispose(){
    if(closed)return;
    closed=true;clear();
    release();queue.dispose();
  }
  return {
    prepare,select,cancel:cancelVisit,clear,sample,dispose,release,aim,
    record:id=>surveyRecord(survey.tables,id),
    browse:(category,page,size,sky)=>browseGalaxies(closed?null:survey.tables,category,page,size,sky),
    ensure:retry=>survey.ensure(retry),
    pick(...args){return closed?[]:index.pick(...args)},
    get available(){return !closed&&survey.catalogueVisible},
    get current(){return active===target?null:active},
    get waiting(){return waiting},
    get stats(){return {pending:waiting,indexBytes:index.bytes,atlasBytes:host?.atlasBytes??0,
      pointBytes:host?.pointBytes??0,selected:active===target?null:active?.record.id??null,weight}}
  };
}
