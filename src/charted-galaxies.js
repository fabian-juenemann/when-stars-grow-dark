// A survey row fixes a position. Its own measurements constrain the model
// where available. Everything smaller than a catalogue profile is synthetic.
import * as T from 'three';
import { random, smooth } from '/saltkit/engine/math.js';
import { createSkyPicker } from '/saltkit/engine/sky-picker.js';
import { galaxyParameters } from '/saltkit/engine/galaxy-field.js';
import { createResolvedGalaxy } from '/saltkit/engine/resolved-galaxy.js';
import { galaxyRecord, surveyName } from './galaxy-record.js';
import { browseGalaxies } from './quasar-index.js';
import { createGalaxyPreparation } from './galaxy-preparation.js';
import { createSurveyNucleus } from './survey-nucleus.js';
import { HEART,PHOTO_CREDIT,PHOTO_SHAPE,PHOTO_SIZE,photoShortAxis,photoTilt } from './galaxy-photos.js';
import { meetsView } from './view-bounds.js';
import { chartedProof } from './proof-cosmic.js';
import { HORIZON_RADIUS } from './cosmic-scale.js';
import { CHOSEN } from './journey-light.js';
import { FAINT } from './picture-sight.js';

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
// By the source kinds of galaxy-record.js. The last one is the separate DESI table.
const SURVEYS=['Cosmicflows-4 catalogue','2MASS Redshift Survey','6dF Galaxy Survey',
  'Sloan Digital Sky Survey','Sloan Digital Sky Survey','DESI galaxy survey'];
const options=()=>({out:[],limit:6,minDepth:.04});
// Match the screen-space guide in survey-field.js. A projected footprint
// only changes picking in Explore. It never changes the catalogue radius.
const up=new T.Vector3(.4838350155,.4559837762,.7469822445);
const point=new T.Vector3(),dir=new T.Vector3(),east=new T.Vector3(),major=new T.Vector3();
const normal=new T.Vector3(),eye=new T.Vector3(),projected=new T.Vector3();
const maxGuidePx=14;
// Half the point times the radius at which a photograph ends.
const photoEdge=.5*PHOTO_SHAPE.edge,maxPhotoPx=scale=>photoEdge*PHOTO_SIZE.most/scale;
const mix=(a,b,t)=>a+(b-a)*t;
function measuredProfile(rgal,shapes,i){
  if(!shapes||(rgal[i+3]&7)!==1||
     !(shapes[i]<255&&shapes[i+1]>0&&shapes[i+1]<255&&shapes[i+2]<255))return false;
  const type=(shapes[i+3]<<24)>>24;
  return type>=-7&&type<=9||type===20;
}
// The guide and the photograph of one row at a given depth, as in the shader.
// The point holds its position in the map.
const look={type:0,pixels:0,light:0,scale:1,guide:0,detail:0,picture:0};
function lookAt(survey,index,depth,camera,h){
  const {rgal,shapes,ks,photos}=survey.tables;
  const i=index*4;
  if(!(survey.guideGain>0)||!(depth>0)||!measuredProfile(rgal,shapes,i))return null;
  const height=survey.guideHeight||h,scale=survey.guideScale||height/h;
  const pixels=.5*height*camera.projectionMatrix.elements[5]*point.length()*2**(shapes[i]*.051905126)/206264.806/depth;
  const k20=pixels/scale;
  if(k20*1.55<=.14)return null;
  const j=index*3,m=ks&&j+2<ks.length?ks[j]|ks[j+1]<<8:65535;
  const level=m===65535?255:Math.round((12000-m)*.031);
  const photo=level<255?2**(.265754248*(level/31-1)):1;
  look.light=k20*Math.min(1.55,Math.max(.92,.5+.48*photo));
  look.guide=survey.guideGain*smooth(.14,.37,look.light);
  if(!(look.guide>.0001))return null;
  look.type=(shapes[i+3]<<24)>>24;
  look.pixels=pixels;look.scale=scale;
  look.detail=Math.max(look.guide,smooth(.72,2.4,pixels)*(1-(survey.guideLocal||0))*(1-smooth(104,135,depth)));
  look.picture=photos?.[i+2]?smooth(0,.25,survey.guideGain):0;
  return look;
}
// The weights of the photograph and of the modelled light in what the screen
// shows of this galaxy. The weight of its close model comes from the caller. The
// symbol of the map and the four resolved profiles in Virgo are models too. A
// plain point is neither. The symbols end with their centre at the edge of the
// view. The larger bodies stay, and both weights count only while they are in it.
// With `complete` it is the picture in which all photographs have fully appeared.
export function drawnLight(survey,record,model,camera,h,complete=false){
  if(record?.catalogue!=='RGAL'||!camera)return {photo:0,model};
  model+=survey.resolved(record.index,complete);
  point.set(record.x,record.y,record.z);
  const depth=-projected.copy(point).applyMatrix4(camera.matrixWorldInverse).z;
  projected.copy(point).project(camera);
  if(!(Math.abs(projected.x)<=1&&Math.abs(projected.y)<=1&&Math.abs(projected.z)<=1))return {photo:0,model};
  const seen=lookAt(survey,record.index,depth,camera,h);
  if(!seen)return {photo:0,model};
  const symbol=seen.detail*survey.remains(record.index,depth,seen.detail,complete);
  const photo=complete?seen.picture*symbol:survey.photographs?survey.photoGain*seen.picture*symbol:0;
  return {photo,model:model+symbol-photo};
}
// The body of a resolved galaxy in units of its radius: an oblate spheroid, or a
// thin disc around the bulge of galaxy-field.js. The disc ends at 4.4 scale heights.
// About one part in a hundred of the modelled light lies beyond it at most.
function bodyReach(record){
  const {elliptical,q,h,bend,bulge}=galaxyParameters(record);
  if(elliptical)return (x,y,z)=>Math.hypot(x,y,q*z);
  const thick=4.4*h+Math.abs(bend);
  return (x,y,z)=>{
    const wide=Math.hypot(x,y),disc=wide+thick*Math.abs(z);
    return bulge>0?Math.max(disc,Math.hypot(.54*wide,.36*z)):disc;
  };
}
const clip=new T.Matrix4();
const quadReach=(x,y)=>Math.hypot(x,y);
export function guideRadius(survey,hit,camera,x,y,w,h){
  if(hit.catalogue!=='RGAL')return 0;
  point.set(hit.x,hit.y,hit.z);
  const seen=lookAt(survey,hit.index,hit.depth,camera,h);
  if(!seen)return 0;
  const {type,pixels,light,scale,guide,detail}=seen,{shapes,photos}=survey.tables,i=hit.index*4;
  const shown=(survey.photoGain||0)*seen.picture;
  let symbol=Math.min(124/scale,48,10+28*light);
  let width=Math.min(124,Math.max(5.3,3.55*pixels))/scale,limit=maxGuidePx;
  if(shown>0){
    const reach=photos[i+3]*.01,{base,slope,curve,cap,most}=PHOTO_SIZE;
    symbol=mix(symbol,Math.min(most/scale,Math.min(cap,base+(slope+curve*light)*light)*reach/1.75),shown);
    width=mix(width,Math.min(most,Math.max(5.3,2*reach*pixels))/scale,shown);
    limit=mix(limit,maxPhotoPx(scale),shown);
  }
  // Six CSS pixels approximate the ordinary star-like point during
  // the short fade. The full guide and its device pixel cap match.
  const size=6+Math.max(0,(symbol-6)*guide,(width-6)*detail);
  const radius=Math.min(limit,mix(.30,photoEdge,shown)*size);
  if(hit.distPx<1e-8)return radius;

  // Project the same oblate reconstruction into the current camera.
  // Position angle is measured east of north from the survey origin.
  dir.copy(point).normalize();
  east.crossVectors(up,dir).normalize();
  const angle=Math.PI*shapes[i+2]/254;
  major.crossVectors(dir,east).multiplyScalar(Math.cos(angle)).addScaledVector(east,Math.sin(angle));
  // A photograph lies on its own disc. Follow the shader in survey-field.js.
  const ellipse=Math.max(.1,shapes[i+1]/254),q=mix(ellipse,photoTilt(ellipse),shown);
  const q0=Math.min(q,type<=-4?.57:type<=0?.25:.16);
  const inc=Math.sqrt(Math.max(0,(q*q-q0*q0)/(1-q0*q0)));
  normal.crossVectors(major,dir).multiplyScalar(Math.sqrt(Math.max(0,1-inc*inc))).addScaledVector(dir,inc);
  eye.setFromMatrixPosition(camera.matrixWorld).sub(point).normalize();
  const cosine=eye.dot(normal);
  const axis=Math.sqrt(q0*q0+(1-q0*q0)*cosine*cosine);
  const ratio=1+(mix(Math.max(.1,axis),photoShortAxis(axis,q),shown)-1)*detail;
  normal.addScaledVector(eye,-cosine);
  const v=camera.matrixWorldInverse.elements;
  const nx=v[0]*normal.x+v[4]*normal.y+v[8]*normal.z;
  const ny=v[1]*normal.x+v[5]*normal.y+v[9]*normal.z;
  projected.copy(point).project(camera);
  const dx=(1+projected.x)*.5*w-x,dy=(1-projected.y)*.5*h-y;
  const t=(dx*nx-dy*ny)/(hit.distPx*Math.sqrt(Math.max(1e-7,nx*nx+ny*ny)));
  return radius/Math.sqrt(1+t*t*(1/(ratio*ratio)-1));
}
const ranked=(a,b)=>a.rank-b.rank||norm(a,b);
// What cannot be seen is never chosen. Rows that wait for the map are left out by the
// shader, for example a member of the Local Group while its model stands there.
const standsOut=(survey,{x,y,z})=>(survey.shown?.(Math.hypot(x,y,z))??1)>=CHOSEN;
// From outside, more sources than this around a pointer are a crowd in any case.
const CROWD=32;

export function createChartIndex(survey){
  const tables=survey.tables;
  let nearby=null,distant=null;
  const near=options(),far=options();
  const result=[],pointer={survey:'',rows:[]};
  // Without a waiting row the picker may stop at the nearest ones.
  const drawnRows=()=>(survey.shown?.(0)??1)<1?row=>standsOut(survey,row)?0:Infinity:undefined;
  // Build once, on first use, from the arrays already on the GPU path.
  function search(camera,x,y,w,h,radius,limit,passive){
    result.length=0;
    if(!survey.catalogueVisible||!(w>0&&h>0)||!(radius>=0))return result;
    const nx=2*x/w-1,ny=1-2*y/h;
    const guide=survey.guideGain>0;
    const tolerance=guide&&(radius===8||radius===19)?radius+2:radius;
    near.limit=far.limit=limit;
    if(tables.rgal){
      nearby??=createSkyPicker(tables.rgal,{stride:4,scale});
      const widest=Math.max(maxGuidePx,survey.photoGain>0?maxPhotoPx(survey.guideScale||1):0);
      const reach=guide&&tables.shapes?Math.max(widest,tolerance):tolerance;
      // Every silhouette under the pointer counts, however many centres are closer.
      near.rank=guide?row=>{
        if(row.distPx>Math.max(tolerance,tables.photos?.[row.index*4+2]?widest:maxGuidePx))return Infinity;
        if(!standsOut(survey,row))return Infinity;
        row.catalogue='RGAL';
        const contour=guideRadius(survey,row,camera,x,y,w,h);
        if(row.distPx>Math.max(tolerance,contour))return Infinity;
        // A small screen can put several centres in one CSS pixel.
        // Prefer its measured ellipse, but never override an exact hit.
        if(row.distPx<1e-6)return -2;
        if(row.distPx<=Math.SQRT1_2&&measuredProfile(tables.rgal,tables.shapes,row.index*4)){
          projected.set(row.x,row.y,row.z).project(camera);
          if(Math.abs((1+projected.x)*.5*w-x)<=.5&&Math.abs((1-projected.y)*.5*h-y)<=.5)return -1;
        }
        // An actual centre beats a surrounding disc. A hit inside a
        // visible ellipse beats a different point's empty margin.
        return row.distPx<=1.5?0:row.distPx<=contour?1:2;
      }:drawnRows();
      for(const row of nearby.pick(camera,nx,ny,w,h,reach,near)){
        row.catalogue='RGAL';
        row.hitPx=Math.max(tolerance,guide?guideRadius(survey,row,camera,x,y,w,h):0);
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
        row.rank=row.distPx<1e-6?-2:row.distPx<=1.5?0:2;
        result.push(row);
      }
    }
    if(result.length>1)result.sort(guide?ranked:norm);
    if(result.length>limit)result.length=limit;
    return result;
  }
  const pick=(camera,x,y,w,h,radius,firstOnly=false,passive=false)=>
    search(camera,x,y,w,h,radius,firstOnly?1:6,passive);
  // What a pointer means at this place, the best row first. From outside the sphere of
  // the oldest light, hundreds of thousands of sources share a small part of the screen.
  // Where another one lies within `apart` pixels of the nearest, no pointer can mean a
  // single one, and `survey` names the catalogue of most sources beside it. It is empty
  // where the nearest one stands apart, where there is nothing, and inside the sphere.
  function pointed(camera,x,y,w,h,radius,apart,firstOnly=false){
    const e=camera.matrixWorld.elements,limit=firstOnly?1:6;
    pointer.survey='';
    if(!(Math.hypot(e[12],e[13],e[14])>HORIZON_RADIUS)){
      pointer.rows=search(camera,x,y,w,h,radius,limit,false);
      return pointer;
    }
    // One search reaches everything that can lie beside the nearest source.
    const rows=search(camera,x,y,w,h,radius+apart,CROWD,false),first=rows[0];
    pointer.rows=rows.filter(row=>row.distPx<=radius).slice(0,limit);
    if(!pointer.rows.length)return pointer;
    const place=row=>projected.set(row.x,row.y,row.z).project(camera);
    const {x:u,y:v}=place(first),full=rows.length===CROWD&&rows[CROWD-1].distPx<first.distPx+apart;
    const beside=list=>{
      const count=new Map();
      let most='',all=0;
      for(const row of list){
        place(row);
        if(Math.hypot((projected.x-u)*.5*w,(projected.y-v)*.5*h)>apart)continue;
        const name=SURVEYS[row.catalogue==='DESI'?5:tables.rgal[row.index*4+3]&7];
        count.set(name,(count.get(name)||0)+1);all++;
        if(!most||count.get(name)>count.get(most))most=name;
      }
      return all>1?most:'';
    };
    // A dense edge on the other side of the pointer can fill the whole list. Then the
    // surroundings of the nearest one need a search of their own.
    if(full)pointer.rows=pointer.rows.map(row=>({...row}));
    pointer.survey=beside(full?search(camera,(1+u)*.5*w,(1-v)*.5*h,w,h,apart,CROWD,false):rows);
    return pointer;
  }
  // Passive previews favour the measured profiles already used by the
  // chart. A deliberate pointer pick or forward request may use any
  // visible source, including DESI, without allocating a second index.
  // Returns false over a crowd, where a key means no galaxy either.
  function ahead(camera,w,h,deliberate=false){
    const {rgal,shapes}=tables;
    if(!survey.catalogueVisible||!(w>0&&h>0))return null;
    const reach=Math.min(7,Math.max(4,h*.007));
    if(deliberate||survey.guideGain>0){
      const {survey:crowd,rows}=deliberate?pointed(camera,w*.5,h*.5,w,h,reach,6,true)
        :{survey:'',rows:pick(camera,w*.5,h*.5,w,h,reach,true,true)};
      if(crowd)return false;
      const hit=rows[0];
      return hit?surveyRecord(tables,hit.catalogue+':'+hit.index):null;
    }
    if(!rgal)return null;
    nearby??=createSkyPicker(rgal,{stride:4,scale});
    near.limit=6;near.rank=drawnRows();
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
  return {pick,pointed,ahead,dispose,get both(){return !!distant?.built},
    get bytes(){return (nearby?.byteLength||0)+(distant?.byteLength||0)}};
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
    // The survey gives the place, everything in it is a model. From inside, the
    // galaxy is the place that a saved picture shows.
    const kind=surveyName(record),name=kind+' '+record.id;
    root.userData.shows=()=>({key:'model',name,place:name,radius:state.radius*(record.nucleus?.00195:1),
      open:true,light:weight,data:record.source,reconstructed:kind.toLowerCase(),proof:chartedProof(name,record.source)});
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
  let lastFocal=0,probedShapes=null,probedData=null,probedGuide=false,probedKs=null,probedPhoto=0,probedBoth=false;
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
  // Whether the crosshair has left a source. A tilted disc is narrow on one
  // side, so its outline counts in the direction of the crosshair. A galaxy
  // that is larger than its symbol keeps that shape. Once a visit has begun,
  // the whole sphere around it counts.
  const edge={catalogue:'',index:0,depth:0,distPx:0,x:0,y:0,z:0};
  function missed(s,camera,w,h,focal){
    if(!s.requested&&s.record.catalogue==='RGAL'&&!standsOut(survey,s.record))return true;
    sight.copy(s.centre).applyMatrix4(camera.matrixWorldInverse);
    const r=s.radius,depth=-sight.z;
    if(sight.lengthSq()<=4*r*r)return false;
    if(depth<=0)return true;
    const distPx=Math.hypot(sight.x,sight.y)*focal/depth,disc=1.35*r*focal/depth;
    if(distPx<=8||s.requested&&distPx<=disc)return false;
    if(!(survey.guideGain>0))return distPx>disc;
    const {record}=s;
    edge.catalogue=record.catalogue;edge.index=record.index;
    edge.x=record.x;edge.y=record.y;edge.z=record.z;
    edge.depth=depth;edge.distPx=0;
    const long=guideRadius(survey,edge,camera,w*.5,h*.5,w,h);
    edge.distPx=distPx;
    const here=guideRadius(survey,edge,camera,w*.5,h*.5,w,h);
    return distPx>Math.max(here,disc*(long?here/long:1));
  }
  // Rank the sources at the crosshair of this view. Without a better one the
  // present target stays. The caller has checked that it still meets the crosshair.
  // A frame must not build the large index of DESI, a deliberate choice does.
  function rankHere(camera,w,h,focal,deliberate=false){
    pose.copy(camera.matrixWorld);lastFocal=focal;
    probedShapes=survey.tables.shapes;probedData=survey.tables.rgal;
    probedGuide=survey.guideGain>0;probedKs=survey.tables.ks;
    probedPhoto=probedGuide&&survey.photoGain||0;
    const row=index.ahead(camera,w,h,deliberate);
    probedBoth=index.both;
    if(row===false&&!target?.requested)target=null;
    if(!row||target?.record.id===row.id)return;
    if(target?.requested)cancel();
    clearTimeout(releaseTimer);releaseTimer=null;
    target=modelFrame(row);
  }
  // What a visitor takes at the crosshair without pointing at it, by W or by T. A
  // tap on the ring takes what the ring shows instead. Both catalogues are always
  // ranked anew. The view, the size of the photographs and the tables may all have
  // changed since the mark was drawn, and the mark itself may not know DESI yet.
  function here(camera,w,h){
    if(closed||waiting||!survey.catalogueVisible||!(w>0&&h>0))return null;
    const focal=h*.5*camera.projectionMatrix.elements[5];
    if(target?.approaching||target&&target===active)return target;
    if(target){
      // On the way in, a disc can outgrow the symbol that the picker knows.
      const {centre,radius,requested}=target;
      if(requested&&radius*focal>maxGuidePx*camera.position.distanceTo(centre))return target;
      if(missed(target,camera,w,h,focal)){if(requested)cancel();else target=null}
    }
    rankHere(camera,w,h,focal,true);
    return target;
  }
  function acquire(row,camera,w,h,time,ready){
    if(closed||waiting||!survey.catalogueVisible||!(w>0&&h>0)||active&&active!==target)return null;
    if(row===null)return null;
    if(target?.approaching)return row===undefined||target.record.id===row.id?target:null;
    // Only the keyboard asks for the source at the crosshair. An explicit pointer
    // miss never redirects travel to a different source.
    const record=row!==undefined?surveyRecord(survey.tables,row.id):here(camera,w,h)?.record;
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
    // Photographs grow in a still view. Their larger discs can reach the
    // centre, so the same view is probed again until they are complete.
    const photo=guide&&survey.photoGain||0,grown=probedPhoto!==photo;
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
      if(missed(target,camera,w,h,focal)||!close&&target.requested&&depth>1.5*r*focal){
        cancelVisit();lastFocal=0;probe=-Infinity;
      }
    }
    // The crosshair of a moving view meets other sources. Rank them again a few
    // times a second until the visitor sets out for one of them.
    if(!target?.requested&&(time>=probe||inward&&time>=probe-.05||grown&&photo===1)){
      probe=time+.10;
      if(grown||changed||!pose.equals(camera.matrixWorld)||lastFocal!==focal||probedData!==survey.tables.rgal||
         index.both&&!probedBoth)
        rankHere(camera,w,h,focal);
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
  const aim={update:aimAt,acquire,here,follow,releaseRay,
    get current(){return target},get model(){return target&&target===active&&!target.passed?target:null}};
  // Whether the close model stands in the picture. Its weight alone only says how
  // far it has faded in, and it keeps that weight behind the visitor.
  const quad=new T.Matrix4();
  function modelInView(camera){
    if(!active||!(weight>0)||!camera)return false;
    if(!active.record.nucleus)return meetsView(camera,host.root.matrixWorld,active.reach??=bodyReach(active.record));
    // The nucleus is a flat picture that always faces the camera.
    const {root}=nucleus,extent=nucleus.extent*active.radius;
    root.updateWorldMatrix(true,false);
    sight.setFromMatrixPosition(root.matrixWorld).applyMatrix4(camera.matrixWorldInverse);
    quad.makeScale(extent,extent,extent).setPosition(sight).premultiply(camera.matrixWorld);
    return extent>0&&meetsView(camera,quad,quadReach);
  }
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
    // A photograph stays longer: its symbol is larger, and the model has
    // to reach the same size before the two change places.
    const row=record.catalogue==='RGAL'?4*record.index:-1,photos=survey.tables.photos;
    const shown=floor&&photos?.[row+2]?(survey.photoGain||0)*smooth(0,.25,guide):0;
    const end=mix(5.6+floor*15,shown?Math.min(27*floor,PHOTO_SIZE.most*50/photos[row+3]):0,shown);
    weight=visible&&!active.passed?smooth(mix(.75+floor*8,.52*end,shown),end,pixels)*(active.passageGain??1):0;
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
  // The photographed rows, the largest in the sky first. One of them usually is in
  // the view, mostly the one of the frame before, so a frame rarely looks at many.
  const seen={catalogue:'RGAL',index:0,x:0,y:0,z:0};
  let album=null,rows=null,last=0,near=null;
  const lens=new T.Matrix4();
  // The credit stays as long as their light changes a step of an 8-bit picture.
  function photographInView(camera,h,complete=false,least=complete?.01:FAINT/HEART){
    const {rgal,shapes,photos}=survey.tables;
    if(!photos||!shapes||!camera||!(h>0)||!((complete?1:survey.photoGain)*smooth(0,.25,survey.guideGain)>least))return false;
    if(album!==photos){
      album=photos;last=0;near=null;rows=[];
      for(let i=0;i<photos.length;i+=4)if(photos[i+2])rows.push(i);
      rows.sort((a,b)=>shapes[b]-shapes[a]||a-b);
    }
    const e=clip.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse).elements;
    const framed=i=>{
      const x=rgal[i]*scale,y=rgal[i+1]*scale,z=rgal[i+2]*scale,w=e[3]*x+e[7]*y+e[11]*z+e[15];
      return Math.abs(e[0]*x+e[4]*y+e[8]*z+e[12])<=w&&Math.abs(e[1]*x+e[5]*y+e[9]*z+e[13])<=w;
    };
    const lit=i=>{
      seen.index=i/4;seen.x=rgal[i]*scale;seen.y=rgal[i+1]*scale;seen.z=rgal[i+2]*scale;
      return drawnLight(survey,seen,0,camera,h,complete).photo>least;
    };
    if(last<rows.length&&framed(rows[last])&&lit(rows[last]))return true;
    // Both questions of one frame, and every frame at rest, share the list of what the frame holds.
    if(!near||!lens.equals(clip)){lens.copy(clip);near=rows.filter(framed)}
    const found=near.find(lit);
    if(found===undefined)return false;
    last=rows.indexOf(found);
    return true;
  }
  function dispose(){
    if(closed)return;
    closed=true;clear();
    release();queue.dispose();
  }
  // What the screen shows of this galaxy: 'photo', 'model', 'both' while one
  // gives way to the other, or an empty text for a plain point and for a place
  // outside the view. Downloaded is not enough, the drawn weights decide.
  function shows(record,camera,h){
    const close=active&&active.record.id===record?.id&&modelInView(camera)?weight:0;
    const {photo,model}=drawnLight(survey,record,close,camera,h);
    return photo>.05?model>.05?'both':'photo':model>.05?'model':'';
  }
  // Whether a photograph gives light in this view. Downloaded and switched on is
  // not enough here either: the visitor may look at DESI or stand inside a model.
  const photographs=(camera,h)=>survey.photographs&&photographInView(camera,h);
  // The credit for a saved picture. The photograph of a visited galaxy names it.
  survey.describePhotos?.(camera=>{
    const h=survey.guideHeight/survey.guideScale;
    if(!photographs(camera,h))return null;
    const record=active===target?null:active?.record,named=record&&/photo|both/.test(shows(record,camera,h));
    return {data:PHOTO_CREDIT+', CC BY 4.0',...named&&{key:'photograph',place:surveyName(record)+' '+record.id+', photograph'}};
  });
  return {
    prepare,select,cancel:cancelVisit,clear,sample,dispose,release,aim,
    record:id=>surveyRecord(survey.tables,id),
    browse:(category,page,size,sky)=>browseGalaxies(closed?null:survey.tables,category,page,size,sky),
    ensure:retry=>survey.ensure(retry),
    shows,photographs,
    // Whether one would, once the pictures are on the graphics card. This decides
    // whether they have to be there.
    wantsPhotographs(camera,h){return photographInView(camera,h,true)},
    pick(...args){return closed?[]:index.pick(...args)},
    pointed(...args){return closed?{survey:'',rows:[]}:index.pointed(...args)},
    get available(){return !closed&&survey.catalogueVisible},
    get current(){return active===target?null:active},
    get waiting(){return waiting},
    get stats(){return {pending:waiting,indexBytes:index.bytes,atlasBytes:host?.atlasBytes??0,
      pointBytes:host?.pointBytes??0,selected:active===target?null:active?.record.id??null,weight}}
  };
}
