// Run node --test scripts/test-web-input.mjs. This exercises the real
// input, motion and picker code without a renderer, network or browser.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import * as T from 'three';
import { decodeSurvey } from '../src/survey-catalogue.js';

function inputModule(source) {
  function block(begin, end) {
    const i=source.indexOf(begin),j=source.indexOf(end,i+1);
    assert.ok(i>=0 && j>i,'Review engine input anchor '+begin);
    return source.slice(i,j);
  }
  return `
    import * as T from 'three';
    import { clamp, smooth, lerp, damp } from '/saltkit/engine/math.js';
    import { GALAXY_RADIUS_LY, SOLAR_X, SOLAR_Y, SOLAR_Z, KM_PER_AU, KM_PER_LY } from './config.js';
    import { NEIGHBOURS, galaxyAtPointer } from './local-group.js';
    import { ScaleFlight, scaleFlightStep, scaleFlightDistance } from '/saltkit/engine/scale-track.js';
    import { fitVerticalFov } from '/saltkit/engine/viewport.js';
    import { scaleState } from './cosmic-scale.js';
    import { ESA_CONTEXT } from './esa-context.js';
    import { CLUSTER_POSITIONS } from './cluster-positions.js';
    const virgo=CLUSTER_POSITIONS.VIRGO;

    export function simulate(chart,chartUI,canvas,camera,cw,ch) {
      const mode='free',freeDomain='cosmic',activeSceneKey='cosmic';
      const hud={flightPractice:null},exploreLabel=null,proof={setView(){}};
      const chartAim=chart.aim,trail=[],cosmic={realGalaxiesInfo:{desi:true}};
      const freePos=camera.position.clone();
      const freeEuler=new T.Euler().setFromQuaternion(camera.quaternion,'YXZ');
      const freeVel=new T.Vector3(),_tmp=new T.Vector3(),_move=new T.Vector3();
      const _right=new T.Vector3(),_up=new T.Vector3(0,1,0),_fwd=new T.Vector3();
      const keys={f:0,b:0,l:0,r:0,u:0,d:0,boost:0};
      const stage={width:cw,height:ch,request(){}},rest={wake(){}};
      const leaving=null,hop=null,dawn=-1,drawDawn=()=>{};
      const mountScene=()=>{},refreshApproach=()=>{},releaseDiscoveryView=()=>{};
      const setSurveyMode=on=>{realGalaxiesVisible=on},resetFreeSpeed=()=>{};
      let focusNebula=null,locatedStar=null,focusNeighbour=null,sightline=null;
      let freeHoldSec=0,freeBoostSmooth=1,freeBaseSmooth=-1,freeMul=1,freeGlide=null;
      let simTime=0,movingCloser=false,realGalaxiesVisible=false,freeStopKey='web';

      ${block('  function rememberView()', '  // Keep the departing volume until')}
      ${block('  let course=null,','  function approachLabel(')}
      ${block('  function aimCamera() {','  const _reframeP = ')}
      ${block('  function forgetPointer(){', "  canvas.addEventListener('pointerleave',forgetPointer)")}
      function refresh(){
        const scaleInfo=scaleState(freePos.x,freePos.y,freePos.z,freeStopKey,
          realGalaxiesVisible||!!chart.current||!!chartAim.model||!!chartAim.current?.aligned,false);
        chart.sample(camera,ch,!realGalaxiesVisible);
        ${block("    const freeSky=mode==='free'",'    if (freeSky && !realGalaxiesVisible')}
      }
      function frame(sec) {
        simTime+=sec;
        ${block('      let base = 0.2,','      const wasGliding = !!freeGlide;')}
        ${block('        if (hasMoveKey) freeHoldSec','      }\n      for (const b of bodies) {')}
        camera.position.copy(freePos);
        ${block('      const closeGalaxy=', '      _freeStepDir.subVectors(')}
        ${block('    camera.fov = fitVerticalFov(camera.fov, camera.aspect);\n    camera.updateProjectionMatrix();',"    if (mode === 'film' && caseFromFilm")}
        refresh();
      }
      refresh();
      return {
        chart,camera,keys,pos:freePos,frame,trail,hud,
        sync(){
          freeEuler.setFromQuaternion(camera.quaternion,'YXZ');
          camera.updateMatrixWorld(true);refresh();
        },
        get course(){return course},
        get progress(){return courseDistance(course)/course.size},
        set survey(on){realGalaxiesVisible=on;refresh()},
        hover(x,y){skyX=x;skyY=y;return chartUI.hover(x,y,camera)},
        leave(){skyX=skyY=NaN;chartUI.hideHover()},
        restore:item=>restoreView(item),
        // A press and a release in one place, as the engine hears them.
        tap(x,y,pointerType='mouse'){
          const ev={clientX:x,clientY:y,pointerType};
          forgetPointer();
          ${block('        const star=!realGalaxiesVisible&&hud.exploreLabels&&!freeGlide&&!chart.current&&\n          hud.pointAtStar?.(ev.clientX,ev.clientY,true)',"      } else if (mode === 'free' && freeDomain === 'solar' && activeSceneKey === 'solar' && solar?.pickBody)")}
        },
        wheel(deltaY,x,y,ctrlKey=false,deltaMode=0,pin=''){
          return courseWheel({deltaY,deltaMode,ctrlKey,clientX:x,clientY:y,preventDefault(){}},pin);
        },
        pinch:coursePinch,
        drag(dx,dy){
          const lesson=hud.flightPractice;
          ${block('          if(dx||dy){\n            releaseDiscoveryView();',"        }\n      } else if (mode === 'film') {")}
        }
      };
    }
  `;
}

const engine=new URL('../src/engine.js',import.meta.url).href;
const config=new URL('../src/config.js',import.meta.url).href;
const hooks=registerHooks({
  resolve(id,context,next) {
    if(id.startsWith('/saltkit/'))return {
      url:new URL('../../salt-engine/'+id.slice(9),import.meta.url).href,shortCircuit:true
    };
    return next(id,context);
  },
  load(url,context,next) {
    const loaded=next(url,context);
    if(url!==engine&&url!==config)return loaded;
    const source=Buffer.from(loaded.source).toString('utf8').replaceAll('\r\n','\n');
    return {format:'module',shortCircuit:true,
      source:url===config?'const window={};\n'+source:inputModule(source)};
  }
});
const {simulate}=await import(engine);
const {createChartedGalaxies,surveyPose}=await import('../src/charted-galaxies.js');
const {createChartControls}=await import('../src/chart-controls.js');
const {readPhotos}=await import('../src/galaxy-photos.js');
const {CLUSTER_POSITIONS}=await import('../src/cluster-positions.js');
const {fitVerticalFov}=await import('/saltkit/engine/viewport.js');
const {matchShapes,readDesi}=await import('../src/survey-detail.js');
hooks.deregister();

function input(name) {
  const b=readFileSync(new URL('../assets/cosmos/'+name+'.bin',import.meta.url));
  return b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength);
}
const rgal=decodeSurvey(input('real-galaxies'),'RGAL').data;
const tables={rgal,shapes:matchShapes(input('2mrs-shapes'),rgal),desi:readDesi(input('desi-bright'))};
const web=new T.Vector3(130,88,145),view=new T.Vector3(-8,6,-12);
const initialDocument=globalThis.document;
class Element {
  style={};dataset={};classList={toggle(){}};
  lastElementChild={style:{}};
  append(){} prepend(){} after(){} remove(){} replaceChildren(){}
  setAttribute(){} addEventListener(){} removeEventListener(){}
}
// The galaxy symbols with all their photographs, as the open map shows them.
const symbols=()=>({guideGain:1,guideScale:1,guideLocal:0,photoGain:1,photographs:true,remains:()=>1,resolved:()=>0,
  tables:{...tables,photos:readPhotos(input('galaxy-photos'),rgal).table}});
function fixture(t,w=1280,h=720,lookAtId,virgo=false) {
  // A null factory runs the application's local stellar field fallback.
  // The second table is asked for once in every search.
  let searches=0;
  const survey={tables,catalogueVisible:true,get desiVisible(){searches++;return true},select(){},...virgo&&symbols()};
  const chart=createChartedGalaxies(new T.Group(),survey,true,()=>null);
  const camera=new T.PerspectiveCamera(fitVerticalFov(52,w/h),w/h,.000001,2800);
  camera.rotation.order='YXZ';
  camera.position.copy(web);
  if(lookAtId){
    const row=chart.record(lookAtId);
    camera.lookAt(row.x,row.y,row.z);camera.rotation.y+=.24;
  }else camera.lookAt(view);
  if(virgo){
    const {x,y,z}=CLUSTER_POSITIONS.VIRGO;
    camera.position.set(x+8.4,y+8,z+5.7);camera.lookAt(x,y,z);
  }
  camera.updateMatrixWorld(true);
  const canvas=new Element(),nodes=new Map(),made=[],visits=[],centred=[],heard={};
  canvas.addEventListener=(type,listener)=>{heard[type]=listener};
  canvas.getBoundingClientRect=()=>({left:0,top:0,width:w,height:h});
  globalThis.document={
    createElement(){const node=new Element();made.push(node);return node},body:new Element(),querySelector:()=>null,
    getElementById(id){if(!nodes.has(id))nodes.set(id,new Element());return nodes.get(id)}
  };
  const controls=createChartControls({chart,canvas,visit:id=>visits.push(id),centre:row=>!!row&&centred.push(row.id)});
  t.after(()=>{
    controls.dispose();chart.dispose();
    if(initialDocument===undefined)delete globalThis.document;
    else globalThis.document=initialDocument;
  });
  const app=simulate(chart,controls,canvas,camera,w,h),spot=made.find(node=>node.id==='chartSpot');
  Object.defineProperties(app,Object.getOwnPropertyDescriptors({
    // What each way to choose a galaxy takes at this moment, without moving.
    press(){heard.pointerdown({isPrimary:true})},
    click(x,y,touch=false){visits.length=0;controls.hover(x,y,camera,true,touch);return visits[0]??null},
    centre(){centred.length=0;controls.centreHere();return centred[0]??null},
    searches(act){searches=0;act();return searches},
    dismiss:()=>controls.dismiss(),
    // A flight that a button of the page has started.
    glide(){const toPos=new T.Vector3();controls.update(true,true,{toPos,elapsed:1,duration:3},false,camera,w,h,true)},
    // The pixel of the mark that offers a flight, or an empty text.
    get caption(){return spot.hidden?'':spot.lastElementChild.textContent},
    get mark(){const words=spot.lastElementChild.textContent;return !spot.hidden&&words&&!/^(Hold|T to|Tap|Click|Pinch)|survey|catalogue/i.test(words)?spot.style.transform:''}
  }));
  app.point=id=>{
    const row=chart.record(id),p=new T.Vector3(row.x,row.y,row.z).project(camera);
    assert.ok(Math.max(Math.abs(p.x),Math.abs(p.y),Math.abs(p.z))<=1);
    return [(1+p.x)*w*.5,(1-p.y)*h*.5];
  };
  app.pixel=id=>'translate3d('+app.point(id).map(Math.round).join('px,')+'px,0)';
  return app;
}
test('From outside a click names the survey of a crowd, a pointer names nothing there, and a single galaxy is offered only where it stands apart',t=>{
  for(const [w,h,touch] of [[1280,720,false],[393,852,true]]){
    const app=fixture(t,w,h),{chart,camera}=app,radius=touch?19:8,apart=touch?12:6;
    const from=scale=>{app.pos.set(910,485,1265).multiplyScalar(scale);camera.position.copy(app.pos);camera.lookAt(0,0,0);app.sync();app.frame(.2)};
    from(Math.max(1,.449*h/w));
    const at=id=>{const row=chart.record(id),p=new T.Vector3(row.x,row.y,row.z).project(camera);return [(1+p.x)*w*.5,(1-p.y)*h*.5]};
    let crowds=0,single=0;
    // The arcs of DESI.
    for(let i=0;i<300017;i+=1500){
      const [x,y]=at('DESI:'+i);
      if(!(x>=0&&x<=w&&y>=0&&y<=h))continue;
      app.press();
      assert.equal(app.click(x,y,touch),null);
      assert.match(app.caption,/Survey|survey|catalogue/);
      if(app.caption==='DESI galaxy survey\nFly closer to pick one')crowds++;else single++;
    }
    assert.ok(crowds>10*single,crowds+' in the arcs name DESI, '+single+' another survey');
    // Hardly anything stands apart at this distance: 25 of the 8,000 quasars at 1280 by
    // 720 pixels. Closer to the sphere, 700 units out, 164 of 1,100 do. For a finger on
    // a phone it is one, so there a tap names a survey nearly everywhere.
    from(700/Math.hypot(910,485,1265));
    single=crowds=0;
    for(let i=0;i<rgal.length/4;i+=2){
      if((rgal[i*4+3]&7)!==4)continue;
      const id='RGAL:'+i,[x,y]=at(id);
      if(!(x>=0&&x<=w&&y>=0&&y<=h))continue;
      const alone=chart.pick(camera,x,y,w,h,apart).length===1;
      app.press();
      const got=app.click(x,y,touch);
      if(alone){assert.equal(got,id);single++}
      else{assert.equal(got,null);assert.match(app.caption,/survey|catalogue/i);crowds++}
    }
    assert.ok(crowds>20&&(touch?single<20:single>20),single+' quasars stand apart, '+crowds+' do not');
    from(Math.max(1,.449*h/w));
    // No flight sets out for a galaxy in the crowd, and a mouse that moves on finds the name gone.
    const spot=at('DESI:0');
    assert.ok(!app.wheel(-100,...spot)&&!app.course);
    app.click(...spot,touch);assert.match(app.caption,/^DESI galaxy survey\nFly closer to pick one$/);
    app.hover(...spot);assert.equal(app.caption,'','a pointer over the crowd names nothing');
    app.hover(3,3);assert.equal(app.caption,'');
    // Inside the sphere every galaxy can be chosen, as before.
    assert.notEqual(chart.pointed(camera,w/2,h/2,w,h,radius,apart).survey,'');
    app.pos.copy(web);camera.position.copy(web);camera.lookAt(view);app.sync();
    assert.equal(chart.pointed(camera,w/2,h/2,w,h,radius,apart).survey,'');
  }
});
test('From outside no key takes a galaxy out of the crowd, neither at the pointer nor at the crosshair',t=>{
  const app=fixture(t),{chart,camera}=app;
  const from=(scale,to=new T.Vector3())=>{
    app.pos.set(910,485,1265).multiplyScalar(scale);camera.position.copy(app.pos);camera.lookAt(to);app.sync();app.frame(.2);
  };
  from(1);
  const straight=()=>{
    const start=app.pos.clone(),ahead=camera.getWorldDirection(new T.Vector3());
    app.keys.f=1;for(let i=0;i<20;i++)app.frame(1/60);app.keys.f=0;app.frame(1/60);
    assert.equal(app.course,null,'W names no galaxy');
    const way=app.pos.clone().sub(start);
    assert.ok(way.length()>0&&way.angleTo(ahead)<1e-6,'W flies straight ahead');
    from(1);
  };
  // The pointer rests on a crowd, and then there is none on the canvas.
  const [x,y]=app.point('DESI:0');
  app.hover(x,y);
  assert.equal(app.caption,'','a pointer over the crowd names nothing');
  assert.equal(app.centre(),null,'T over a crowd');
  straight();
  app.leave();
  assert.equal(app.caption,'','Nothing at the crosshair offers a flight');
  assert.equal(app.centre(),null,'T at the crosshair');
  straight();
  // A quasar that stands apart is chosen the same way by a click, the wheel, T and W.
  const eye=new T.Vector3(910,485,1265).setLength(700);
  camera.position.copy(eye);camera.lookAt(0,0,0);camera.updateMatrixWorld(true);
  let found=0;
  for(let i=0;i<rgal.length/4&&found<4;i++){
    if((rgal[i*4+3]&7)!==4)continue;
    const id='RGAL:'+i,row=chart.record(id),to=new T.Vector3(row.x,row.y,row.z);
    if(to.clone().sub(eye).angleTo(eye.clone().negate())>.9)continue;
    app.leave();from(700/Math.hypot(910,485,1265),to);
    if(chart.pick(camera,640,360,1280,720,6).length!==1)continue;
    assert.equal(app.centre(),id,'T');
    app.keys.f=1;app.frame(1/60);
    assert.equal(app.course?.target.record.id,id,'W');
    app.keys.f=0;app.keys.l=1;app.frame(1/60);app.keys.l=0;app.frame(1/60);
    from(700/Math.hypot(910,485,1265),to);
    assert.equal(app.click(640,360),id,'a click');
    app.hover(640,360);
    assert.ok(app.wheel(-100,640,360),'The wheel takes a galaxy');
    assert.equal(app.course.target.record.id,id,'the wheel');
    app.keys.l=1;app.frame(1/60);app.keys.l=0;app.frame(1/60);
    found++;
  }
  assert.equal(found,4,found+' quasars');
});
test('The name of a survey after a tap ends with a flight of the page and with a closed map',t=>{
  const app=fixture(t,393,852);
  const tapped=()=>{
    app.pos.set(910,485,1265).multiplyScalar(1);app.camera.position.copy(app.pos);app.camera.lookAt(0,0,0);app.sync();app.frame(.2);
    const [x,y]=app.point('DESI:0');
    app.press();assert.equal(app.click(x,y,true),null);
    app.frame(1/60);
    assert.match(app.caption,/Fly closer to pick one/);
  };
  tapped();app.dismiss();app.frame(1/60);
  assert.equal(app.caption,'');
  tapped();app.glide();app.frame(1/60);
  assert.equal(app.caption,'');
  // The way in parts the crowd. Then the place of the finger is over as well: T takes the galaxy at the
  // crosshair, and the name does not come back on the way out.
  const inside=()=>{app.pos.set(910,485,1265).setLength(300);app.camera.position.copy(app.pos);app.camera.lookAt(0,0,0);app.sync();app.frame(1/60)};
  inside();app.leave();
  const ahead=app.centre();
  tapped();inside();
  assert.equal(app.centre(),ahead,'T asks at the crosshair, not at the old tap');
  app.pos.set(910,485,1265);app.camera.position.copy(app.pos);app.sync();app.frame(1/60);
  assert.equal(app.caption,'','The name is over');
  // A mouse still rests where it is, and marks again after the flight.
  inside();app.hover(196,426);app.frame(1/60);
  const under=app.caption;
  assert.match(under,/galaxy|quasar/i);
  app.glide();app.frame(1/60);
  assert.equal(app.caption,under);
});
test('While the name of a crowd stands there, neither T nor W takes a galaxy, whatever the hand',t=>{
  const app=fixture(t),{chart,camera}=app,eye=new T.Vector3(910,485,1265).setLength(700);
  // A quasar that stands alone at the crosshair, which a key without a pointer would take.
  let ahead=null;
  camera.position.copy(eye);camera.lookAt(0,0,0);camera.updateMatrixWorld(true);
  for(let i=0;i<rgal.length/4&&!ahead;i++){
    if((rgal[i*4+3]&7)!==4)continue;
    const row=chart.record('RGAL:'+i),to=new T.Vector3(row.x,row.y,row.z);
    if(to.clone().sub(eye).angleTo(eye.clone().negate())>.9)continue;
    camera.lookAt(to);camera.updateMatrixWorld(true);
    if(chart.pick(camera,640,360,1280,720,6).length===1)ahead=to;
  }
  const home=()=>{app.pos.copy(eye);camera.position.copy(eye);camera.lookAt(ahead);app.sync();app.frame(.2)};
  const forward=()=>{app.keys.f=1;app.frame(1/60);const id=app.course?.target.record.id??null;app.keys.f=0;app.keys.l=1;app.frame(1/60);app.keys.l=0;app.frame(1/60);return id};
  home();
  const lone=app.centre();
  assert.ok(lone,'T takes the quasar at the crosshair');
  assert.equal(forward(),lone,'W too');
  const named={touch:0,mouse:0,pen:0};
  for(const hand in named)for(let i=0;i<300017&&named[hand]<30;i+=700){
    home();
    const row=chart.record('DESI:'+i),p=new T.Vector3(row.x,row.y,row.z).project(camera);
    // Beside the nearest galaxy, where only a finger still reaches it, and right on it.
    const x=(1+p.x)*640+(hand==='touch'?i%3*7:0),y=(1-p.y)*360;
    if(!(x>=0&&x<=1280&&y>=0&&y<=720))continue;
    app.press();app.tap(x,y,hand);app.frame(1/60);
    if(!/Fly closer to pick one/.test(app.caption))continue;
    named[hand]++;
    assert.equal(app.centre(),null,`T after a ${hand} at ${x}, ${y}`);
    assert.equal(forward(),null,`W after a ${hand} at ${x}, ${y}`);
  }
  assert.deepEqual(named,{touch:30,mouse:30,pen:30});
  // A click into the empty sky names nothing. A key then asks at the crosshair, as before.
  let clear=false;
  for(let i=0;i<400&&!clear;i++){
    home();app.press();app.tap(20+i*310%1240,20+i*170%680);app.frame(1/60);
    clear=!app.caption&&!app.course;
  }
  assert.ok(clear,'a place without a galaxy');
  assert.equal(forward(),lone);
});
test('A return to an earlier view forgets the finger, also without a flight',t=>{
  const app=fixture(t,393,852),{camera,pos}=app;
  const outside=scale=>{pos.set(910,485,1265).multiplyScalar(scale);camera.position.copy(pos);camera.lookAt(0,0,0);app.sync();app.frame(.2)};
  outside(1.1);
  const item={pos:pos.clone(),angles:new T.Euler().setFromQuaternion(camera.quaternion,'YXZ'),speed:1,key:'observable',survey:false,record:null};
  outside(1);
  const [x,y]=app.point('DESI:0');
  app.press();app.tap(x,y,'touch');app.frame(1/60);
  assert.match(app.caption,/Fly closer to pick one/);
  // Reduced motion shows the earlier view at once.
  app.restore(item);app.sync();app.frame(1/60);
  assert.equal(app.caption,'');
});
test('One event of the pointer asks the map once',t=>{
  let crowds=0;
  for(const inside of [false,true]){
    const app=fixture(t,1280,720,null,inside);
    if(!inside){app.pos.set(910,485,1265);app.camera.position.copy(app.pos);app.camera.lookAt(0,0,0);app.sync();app.frame(.2)}
    const spots=[[3,3],[640,300],[700,330],...inside?[app.point('RGAL:72728')]:[app.point('DESI:0')]];
    for(const [x,y] of spots){
      // One question costs one search, and a second one around the nearest galaxy in a dense crowd from outside.
      const cost=touch=>app.searches(()=>app.chart.pointed(app.camera,x,y,1280,720,touch?19:8,touch?12:6,true));
      for(const touch of [false,true]){
        const n=cost(touch);
        assert.ok(n===1||n===2&&!inside,n+' searches at '+x+', '+y);
        if(n===2)crowds++;
      }
      assert.equal(app.searches(()=>app.hover(x,y)),cost(false),'move to '+x+', '+y);
      assert.equal(app.searches(()=>app.click(x,y)),cost(false),'click at '+x+', '+y);
      assert.equal(app.searches(()=>app.click(x,y,true)),cost(true),'tap at '+x+', '+y);
    }
  }
  assert.ok(crowds>0,'a dense crowd is among the places');
});
test('W sets out for the galaxy at the crosshair of this view, not for the one before a pan',t=>{
  const app=fixture(t),{chart,camera}=app;
  const face=row=>{camera.lookAt(row.x,row.y,row.z);app.sync()};
  let pairs=0;
  for(let i=0;i<4000&&pairs<4;i++){
    const row=chart.record('RGAL:'+i);
    face(row);app.frame(.2);
    if(chart.aim.current?.record.id!==row.id||chart.aim.current.aligned)continue;
    const near=chart.pick(camera,640,360,1280,720,7).find(p=>p.catalogue==='RGAL'&&p.index!==i&&p.distPx>3);
    if(!near)continue;
    const next=chart.record('RGAL:'+near.index);
    // The marker may lag by a tenth of a second. The key must not.
    face(next);
    assert.equal(chart.aim.current.record.id,row.id);
    app.keys.f=1;app.frame(1/60);
    assert.equal(app.course.target.record.id,next.id);
    assert.ok(chart.aim.current.approaching);
    app.keys.f=0;app.keys.l=1;app.frame(1/60);app.keys.l=0;app.frame(1/60);
    assert.ok(!app.course);
    pairs++;
  }
  assert.equal(pairs,4);
});
test('W and T know both catalogues before the first pointer on the map, a tap on the ring takes what it shows',t=>{
  // Seen from the stop of the Cosmic Web, RGAL:36747 lies 2.7 px beside DESI:1.
  for(const [galaxies,w,h] of [[true,1280,720],[false,1280,720],[true,393,852]])for(const way of ['W','T','tap']){
    const app=fixture(t,w,h,null,galaxies),{chart,camera}=app,best=chart.record('DESI:1');
    app.pos.copy(web);camera.position.copy(web);camera.lookAt(best.x,best.y,best.z);app.sync();app.frame(.2);
    const [x,y]=app.point('RGAL:36747'),near=Math.hypot(x-w/2,y-h/2);
    assert.ok(near>1&&near<8,near+' px');
    // The preview has marked a neighbour, without the large index of DESI.
    if(w===1280)assert.equal(chart.aim.current.record.id,galaxies?'RGAL:36747':'RGAL:33012');
    const bytes=chart.stats.indexBytes,ring=chart.aim.current.record.id;
    assert.ok(bytes<700000&&ring!==best.id);
    for(let i=0;i<5;i++)app.frame(.2);
    assert.equal(chart.stats.indexBytes,bytes);
    if(way==='W'){
      app.keys.f=1;app.frame(1/60);
      assert.equal(app.course.target.record.id,best.id);
    }else if(way==='T')assert.equal(app.centre(),best.id);
    else assert.equal(app.click(w/2,h/2,true),ring);
    assert.ok(chart.stats.indexBytes>bytes);
  }
  // A mouse that has looked at the map once and left again corrects the mark too.
  const app=fixture(t,1280,720,null,true),{chart,camera}=app,best=chart.record('DESI:1');
  app.pos.copy(web);camera.position.copy(web);camera.lookAt(best.x,best.y,best.z);app.sync();app.frame(.2);
  assert.equal(chart.aim.current.record.id,'RGAL:36747');
  app.hover(40,40);app.frame(.2);
  assert.equal(chart.aim.current.record.id,best.id);
});
test('a tap on the ring goes to what the ring shows, any other tap to what lies under the finger',t=>{
  const aimed=(w,h)=>{
    const app=fixture(t,w,h,null,true),{chart,camera}=app,best=chart.record('DESI:1');
    app.pos.copy(web);camera.position.copy(web);camera.lookAt(best.x,best.y,best.z);app.sync();app.frame(.2);
    return app;
  };
  // Beside the ring of RGAL:36747. DESI:1 is closer to the crosshair than the
  // galaxy in the ring, but no ring has shown it.
  const app=aimed(1280,720),{chart,camera}=app,finger=app.point('RGAL:30183');
  const away=id=>{const [x,y]=app.point(id);return Math.hypot(finger[0]-Math.round(x),finger[1]-Math.round(y))};
  assert.equal(chart.aim.current.record.id,'RGAL:36747');
  assert.ok(away('RGAL:36747')>10&&away('DESI:1')<10,away('RGAL:36747')+' and '+away('DESI:1')+' px');
  assert.equal(app.click(...finger,true),'RGAL:30183');
  assert.ok(app.pinch(.8,...finger));
  assert.equal(app.course.target.record.id,'RGAL:30183');
  let on=0,off=0;
  for(const [w,h] of [[1280,720],[393,852]])for(let i=0,app=aimed(w,h);i<150;i++){
    const {chart}=app,x=w/2+(i%15-7)*3,y=h/2+(Math.floor(i/15)-5)*4;
    const ring=chart.aim.current.record.id,[cx,cy]=app.point(ring).map(Math.round);
    // The rows of a pick are used again by the next one.
    const direct=chart.pick(app.camera,x,y,w,h,19,true)[0];
    const under=direct?direct.catalogue+':'+direct.index:null,inside=Math.hypot(x-cx,y-cy)<=10,got=app.click(x,y,true);
    assert.equal(got,inside?ring:under,x+', '+y+' beside '+ring);
    if(inside)on++;else if(under&&under!==ring)off++;
  }
  assert.ok(on>40&&off>50,on+' on the ring, '+off+' beside it');
  // A mouse has marked one of two neighbours, and then a finger comes down on this
  // mark. The finger hides it, and the next frame marks the crosshair again.
  const both=aimed(1280,720),marks=[];
  for(let x=200;x<1100&&marks.length<3;x+=23)for(let y=150;y<600&&marks.length<3;y+=19){
    if(!both.hover(x,y))continue;
    const row=both.chart.pick(both.camera,x,y,1280,720,8,true)[0],id=row.catalogue+':'+row.index,[cx,cy]=both.point(id).map(Math.round);
    const first=both.chart.pick(both.camera,cx+4,cy+4,1280,720,19,true)[0];
    if(first.catalogue+':'+first.index===id||Math.hypot(cx-640,cy-360)<40)continue;
    marks.push(id);
    assert.equal(both.mark,both.pixel(id));
    both.press();both.frame(1/60);
    assert.equal(both.mark,'');
    assert.equal(both.click(cx+4,cy+4,true),id);
  }
  assert.equal(marks.length,3);
  // A finger on the empty sky forgets the mark of the mouse.
  both.press();both.leave();both.frame(1/60);both.press();
  const [cx,cy]=both.point(marks[2]).map(Math.round);
  assert.notEqual(both.click(cx+4,cy+4,true),marks[2]);
});
test('W enters the indicated galaxy and S returns on the same line without pointer input',async t=>{
  for(const [w,h,hz,id] of [[1280,720,60,'RGAL:1221'],[1280,720,30,'RGAL:91'],
      [1280,720,60,'RGAL:72318'],[393,852,20,'RGAL:1']]){
    const app=fixture(t,w,h),q=app.camera.quaternion.clone();
    if(id==='RGAL:1221')assert.equal(app.chart.aim.current.record.id,id);
    else assert.ok(app.hover(...app.point(id)));
    app.keys.f=1;
    let frames=0,entry=0,inside=0,centre=0,back=0,turn=0;
    do{
      const before=app.camera.quaternion.clone();
      app.frame(1/hz);frames++;
      turn=Math.max(turn,before.angleTo(app.camera.quaternion));
      assert.equal(app.course?.target.record.id,id);
      assert.ok(app.chart.aim.current.approaching);
      assert.equal(app.trail.length,1);
      if(app.course.target.requested&&!app.chart.aim.model)await Promise.resolve();
      if(!entry&&app.progress<=1)entry=frames;
      if(!inside&&app.progress<=.72)inside=frames;
      if(!centre&&app.progress<=0)centre=frames;
    }while(app.progress>-1&&frames<20000);
    assert.ok(entry&&inside&&centre&&app.progress<=-1);
    assert.ok(entry/hz<8 && (centre-inside)/hz<1.6 && (frames-centre)/hz<1.25, id+' stalled');
    assert.ok(entry/hz>3, id+' arrived too abruptly');
    assert.ok(app.chart.stats.weight>.99);
    assert.ok(turn*hz<1.27);
    app.keys.f=0;app.keys.b=1;
    while(!app.course?.home&&back<20000){app.frame(1/hz);back++}
    assert.ok(back/hz<8.5, id+' failed to return promptly');
    assert.deepEqual(app.pos,web);
    assert.equal(app.trail.length,0);
    app.frame(1/hz);
    assert.deepEqual(app.pos,web);
    app.keys.b=0;
    for(let i=0;i<2*hz;i++)app.frame(1/hz);
    assert.ok(app.camera.quaternion.angleTo(q)<1e-6);
    t.diagnostic(id+' at '+hz+' Hz, seconds to radius, from 0.72 R to centre, centre to far edge, then back home '+
      [entry,centre-inside,frames-centre,back].map(n=>(n/hz).toFixed(3)).join(', '));
  }
});

test('wheel, trackpad and pinch retrace the same path from behind a galaxy',async t=>{
  for(const [w,h,id,method] of [[1280,720,'RGAL:91','wheel'],[1280,720,'RGAL:237','trackpad'],
      [1280,720,'DESI:120800','ctrl'],[393,852,'RGAL:1','pinch'],[1280,720,'RGAL:2522','wheel']]){
    const app=fixture(t,w,h,id.startsWith('DESI')?id:null);
    const [x,y]=app.point(id),q=app.camera.quaternion.clone();
    if(method!=='pinch')assert.ok(app.hover(x,y));
    const steps=[];
    const send=(delta,u,v)=>{
      if(method==='pinch')return app.pinch(Math.exp(delta/100),u,v);
      return app.wheel(delta,u,v,method==='ctrl');
    };
    let entry=0,turn=0;
    do{
      const fine=app.course&&app.progress<-1.30;
      const delta=fine?-.25:method==='wheel'?-120:method==='trackpad'?-9:-22;
      const prev=app.camera.quaternion.clone();
      // After acquisition deliberately vary the coordinates. Other
      // sources can move through the active pixels during a gesture.
      const offset=steps.length?12:0;
      assert.ok(send(delta,x+offset,y+offset));
      steps.push(delta);
      app.frame(1/60);
      assert.equal(app.course?.target.record.id,id);
      assert.ok(app.chart.aim.current.approaching);
      if(app.course.target.requested&&!app.chart.aim.model){
        if(app.course.target.record.nucleus)await new Promise(resolve=>setTimeout(resolve,0));
        else await Promise.resolve();
      }
      if(!entry&&app.progress<=1)entry=steps.length;
      turn=Math.max(turn,prev.angleTo(app.camera.quaternion));
    }while(app.progress>-1.989&&steps.length<5000);
    assert.ok(entry&&app.progress<=-1.989&&app.progress>=-2);
    assert.ok(turn*60<1.27);
    assert.ok(app.camera.getWorldDirection(new T.Vector3()).angleTo(app.course.ray)<1e-4);
    assert.equal(app.trail.length,1);
    assert.ok(app.chart.stats.weight>.99);
    for(const delta of steps.reverse()){
      assert.ok(send(-delta,x,y));
      app.frame(1/60);
    }
    assert.deepEqual(app.pos,web);
    assert.equal(app.trail.length,0);
    for(let i=0;i<120;i++)app.frame(1/60);
    assert.ok(app.camera.quaternion.angleTo(q)<1e-6);
    t.diagnostic(id+' '+method+' events to radius '+entry+', retraced '+steps.length+' events');
  }
});

test('fractional wheel events and Ctrl-pinch preserve total motion',t=>{
  function move(repetitions,action){
    const app=fixture(t),[x,y]=app.point('RGAL:91');
    assert.ok(app.hover(x,y));
    for(let i=0;i<repetitions;i++)assert.ok(action(app,x,y));
    return app.pos;
  }
  const whole=move(1,(a,x,y)=>a.wheel(-120,x,y));
  assert.ok(whole.distanceTo(move(240,(a,x,y)=>a.wheel(-.5,x,y)))<1e-8);
  assert.ok(whole.distanceTo(move(1,(a,x,y)=>a.wheel(-7.5,x,y,false,1)))<1e-8);
  const spread=move(1,(a,x,y)=>a.pinch(.25,x,y));
  assert.ok(spread.distanceTo(move(500,(a,x,y)=>a.wheel(-100*Math.log(4)/500,x,y,true)))<1e-8);
});

test('a practice turn leaves its subject in sight and W ignores a passing hover',t=>{
  const app=fixture(t),[x,y]=app.point('RGAL:91');
  const turns=[];
  app.hud.flightPractice={turn:(x,y)=>turns.push([x,y])};
  assert.ok(app.hover(x,y));
  app.keys.f=1;
  app.frame(1/60);
  assert.ok(!app.course);
  app.keys.f=0;
  app.drag(720,0);
  assert.ok(Math.abs(turns[0][0]+.14)<1e-8);
  assert.equal(turns[0][1],0);
  app.hud.flightPractice=null;
  app.drag(720,0);
  assert.equal(turns.length,1);
});

test('a drag, lateral input, an empty pointer or Survey Only cannot steer to a new source',t=>{
  for(const drag of [true,false]){
    const app=fixture(t),[x,y]=app.point('RGAL:91');
    assert.ok(app.hover(x,y));app.keys.f=1;
    app.frame(1/60);
    assert.equal(app.course.target.record.id,'RGAL:91');
    if(drag)app.drag(15,9);
    else app.keys.l=1;
    app.frame(1/60);
    assert.ok(!app.course&&!app.chart.aim.current?.approaching);
    app.keys.l=0;
    app.frame(1/60);
    assert.ok(!app.course);
  }
  const app=fixture(t),[x,y]=app.point('RGAL:91');
  let empty=false;
  for(let px=24;px<1200&&!empty;px+=48){
    if(app.chart.pick(app.camera,px,24,1280,720,8,true).length)continue;
    assert.ok(!app.wheel(-120,px,24));
    empty=true;
  }
  assert.ok(empty);
  assert.ok(!app.course);
  app.survey=true;
  assert.ok(!app.wheel(-120,x,y)&&!app.pinch(.8,x,y));
  assert.deepEqual(app.pos,web);
  app.keys.f=1;app.frame(1/60);
  assert.ok(!app.course&&!app.chart.aim.current&&!app.chart.current);
  assert.equal(app.trail.length,0);
});

test('a local pin uses a linear flight and a selected source keeps the existing navigation',async t=>{
  const app=fixture(t);
  assert.ok(app.wheel(-60,634,397,false,0,'HOME'));
  app.frame(1/60);
  assert.ok(app.course.target.local);
  assert.equal(app.course.target.record.id,'HOME');
  assert.equal(app.chart.aim.current,null);
  assert.ok(app.wheel(60,634,397));
  app.frame(1/60);
  assert.deepEqual(app.pos,web);
  assert.equal(app.trail.length,0);

  const other=fixture(t),row=other.chart.record('RGAL:91');
  const prepared=await other.chart.prepare(row);
  other.chart.select(row,prepared);
  assert.ok(!other.wheel(-120,640,360)&&!other.pinch(.8,640,360));
  assert.equal(other.chart.current.record.id,row.id);
  assert.equal(other.course,null);
});

test('uninterrupted gestures cross the far edge and reverse without swallowing or changing target', async t=>{
  for(const [id,delta,hz,touch] of [['RGAL:1221',-120,10,false],['RGAL:91',-9,60,false],['RGAL:72318',-16,30,true]]){
    const app=fixture(t),[x,y]=app.point(id);
    if(!touch)assert.ok(app.hover(x,y));
    const send=d=>touch?app.pinch(Math.exp(d*.008/2.8),x,y):app.wheel(d,x,y);
    let count=0;
    do{
      assert.ok(send(delta));
      app.frame(1/hz);count++;
      if(app.course?.target.requested&&!app.chart.aim.model)await Promise.resolve();
      assert.equal(app.course?.target.record.id,id);
    }while(app.progress>=-2&&count<3000);
    assert.ok(app.progress<-2);
    const eye=app.pos.clone();
    for(let i=0;i<hz*5;i++){
      const before=app.progress;
      assert.ok(send(delta));
      app.frame(1/hz);count++;
      assert.equal(app.course?.target.record.id,id);
      assert.ok(app.progress<before);
    }
    const step=app.pos.distanceTo(eye);
    assert.ok(step>0&&step<=app.course.exit*hz*5*Math.abs(delta)*.008+.00001);
    assert.equal(app.chart.stats.weight,0);
    assert.equal(app.chart.aim.model,null);
    assert.ok(app.chart.aim.current.passed);
    let seen=false;
    for(let i=0;i<count;i++){
      const before=app.pos.clone();
      assert.ok(send(-delta));app.frame(1/hz);
      if(app.course?.target.requested&&!app.chart.aim.model)await Promise.resolve();
      assert.ok(before.distanceTo(app.pos)>0);
      if(app.chart.stats.weight>.99)seen=true;
    }
    assert.ok(seen);
    assert.deepEqual(app.pos,web);
    t.diagnostic(id+' distance during five seconds beyond the far edge '+step.toFixed(5));
  }
});

test('a pan within a volume releases the keyboard bearing',async t=>{
  const app=fixture(t),[x,y]=app.point('RGAL:1221');
  assert.ok(app.hover(x,y));
  for(let i=0;i<80;i++){
    assert.ok(app.wheel(-120,x,y));app.frame(1/60);
    await Promise.resolve();
    if(app.progress<1.2)break;
  }
  app.frame(1/60);assert.ok(app.chart.aim.model);
  app.drag(80,0);app.frame(1/60);
  const old=app.camera.quaternion.clone();
  app.keys.f=1;
  for(let i=0;i<30;i++)app.frame(1/60);
  assert.ok(!app.course);
  assert.ok(old.angleTo(app.camera.quaternion)<.00001);
});

test('W rechecks a stationary pointer after returning to exactly the same view',t=>{
  for(const wait of [0,5,150])for(const id of ['RGAL:91','RGAL:72318','RGAL:237']){
    const app=fixture(t),[x,y]=app.point(id);
    assert.ok(app.hover(x,y));
    app.keys.f=1;
    for(let i=0;i<60;i++)app.frame(1/60);
    app.keys.f=0;app.keys.b=1;
    for(let i=0;i<500&&!app.course?.home;i++)app.frame(1/60);
    app.keys.b=0;
    for(let i=0;i<wait;i++)app.frame(1/60);
    assert.deepEqual(app.pos,web);
    app.keys.f=1;app.frame(1/60);
    assert.equal(app.course?.target.record.id,id);
  }
});

test('holding S stops at the original view, but a second press moves freely',t=>{
  const app=fixture(t),[x,y]=app.point('RGAL:91');
  app.hover(x,y);app.keys.f=1;
  for(let i=0;i<60;i++)app.frame(1/60);
  app.keys.f=0;app.keys.b=1;
  for(let i=0;i<500&&!app.course?.home;i++)app.frame(1/60);
  for(let i=0;i<6;i++)app.frame(1/60);
  assert.deepEqual(app.pos,web);
  app.keys.b=0;app.frame(1/60);
  app.keys.b=1;app.frame(1/60);
  assert.ok(app.pos.distanceTo(web)>0);
});

test('returning from a large selected model restores picking in the surrounding field',async t=>{
  for(const [w,h,id] of [[1280,720,'RGAL:13'],[1920,1080,'RGAL:91']]){
    const app=fixture(t,w,h),row=app.chart.record(id);
    const model=await app.chart.prepare(row);
    app.chart.select(row,model);
    const {pos,aim}=surveyPose(model,web,w/h,52,'inside');
    app.pos.copy(pos);app.camera.position.copy(pos);app.camera.lookAt(aim);app.sync();
    app.keys.b=1;
    for(let i=0;i<2400&&!app.course?.home;i++)app.frame(1/60);
    assert.ok(app.course?.home);
    app.keys.b=0;
    for(let i=0;i<25;i++)app.frame(1/60);
    assert.equal(app.chart.aim.model,null);
    assert.equal(app.chart.stats.weight,0);
    let found=false;
    for(let y=180;y<h-95&&!found;y+=40){
      for(let x=120;x<w-100&&!found;x+=50){
        const hit=app.chart.pick(app.camera,x,y,w,h,8,true)[0];
        if(!hit||hit.catalogue+':'+hit.index===id)continue;
        assert.ok(app.hover(x,y));assert.ok(app.wheel(-120,x,y));
        assert.notEqual(app.course?.target.record.id,id);found=true;
      }
    }
    assert.ok(found);
  }
});

test('a sustained forward key retains the same sight line in a sparse field',async t=>{
  const app=fixture(t);app.keys.f=1;
  for(let i=0;i<1200;i++){
    app.frame(1/60);
    if(app.course?.target.requested&&!app.chart.aim.model)await Promise.resolve();
    if(app.progress<-2)break;
  }
  assert.ok(app.course.target.passed);
  const start=app.pos.clone();
  for(let i=0;i<300;i++)app.frame(1/60);
  assert.ok(app.pos.distanceTo(start)>.05);
  assert.ok(app.pos.distanceTo(start)<76);
  assert.ok(app.pos.length()<560);
  t.diagnostic('Map radius after five seconds '+app.pos.length().toFixed(2));
  app.keys.f=0;app.keys.b=1;
  for(let i=0;i<2100&&!app.course?.home;i++){
    app.frame(1/60);if(app.course?.target.requested&&!app.chart.aim.model)await Promise.resolve();
  }
  assert.deepEqual(app.pos,web);
});

test('W held as a selected model finishes loading retains the departure speed limit',async t=>{
  const app=fixture(t),row=app.chart.record('RGAL:1221');
  const model=await app.chart.prepare(row);
  app.chart.select(row,model);
  app.keys.f=1;app.frame(1/60);
  assert.equal(app.course,null);
  const {pos,aim}=surveyPose(model,web,16/9,52,'inside');
  app.pos.copy(pos);app.camera.position.copy(pos);app.camera.lookAt(aim);app.sync();
  app.frame(1/60);
  assert.equal(app.course?.target.record.id,row.id);
  assert.equal(app.course?.selected,true);
});

test('leaving a clicked galaxy never picks a new source in the same gesture',async t=>{
  for(const id of ['RGAL:1221','RGAL:91','RGAL:72318','RGAL:237']){
    const app=fixture(t),row=app.chart.record(id);
    const model=await app.chart.prepare(row);
    app.chart.select(row,model);
    const {pos,aim}=surveyPose(model,web,16/9,52,'inside');
    app.pos.copy(pos);
    app.camera.position.copy(pos);
    app.camera.lookAt(aim);
    app.sync();
    for(let i=0;i<80;i++){
      assert.ok(app.wheel(-120,640,360));
      app.frame(.1);await Promise.resolve();
      assert.equal(app.course?.target.record.id,id);
      if(app.progress<-2)break;
    }
    assert.ok(app.course.target.passed);
    const p=app.pos.clone();
    assert.ok(app.wheel(-120,640,360));app.frame(.1);
    assert.equal(app.course.target.record.id,id);
    assert.ok(app.pos.distanceTo(p)>0);
    assert.ok(app.wheel(120,640,360));app.frame(.1);
    assert.ok(app.pos.distanceTo(p)<1e-8);
  }
});

test('no way to set out keeps a galaxy that has left the pointer',t=>{
  const app=fixture(t,1280,720,null,true),{chart,camera}=app;
  const home=app.pos.clone(),x=640,y=300,focal=360*camera.projectionMatrix.elements[5];
  const first=(radius=8)=>{const p=chart.pick(camera,x,y,1280,720,radius,true)[0];return p?p.catalogue+':'+p.index:null};
  const right=new T.Vector3().setFromMatrixColumn(camera.matrixWorld,0),up=new T.Vector3().setFromMatrixColumn(camera.matrixWorld,1);
  for(const id of ['RGAL:72647','RGAL:72664','RGAL:72786']){
    const row=chart.record(id),centre=new T.Vector3(row.x,row.y,row.z);
    // Strafe until the galaxy lies at this distance from the resting pointer.
    const place=(px,angle)=>{
      app.pos.copy(home);camera.position.copy(home);camera.updateMatrixWorld(true);
      const p=centre.clone().applyMatrix4(camera.matrixWorldInverse),unit=-p.z/focal;
      app.pos.addScaledVector(right,p.x-(x-640+px*Math.cos(angle))*unit).addScaledVector(up,p.y+(y-360+px*Math.sin(angle))*unit);
      camera.position.copy(app.pos);app.sync();
      const [cx,cy]=app.point(id);
      assert.ok(Math.abs(Math.hypot(cx-x,cy-y)-px)<.01,'placed '+Math.hypot(cx-x,cy-y)+' for '+px);
    };
    const all=Array.from({length:72},(_,i)=>i*Math.PI/36);
    let far=0,along,beside=null;
    for(let px=40;px>14&&!far;px--)for(const angle of all){place(px,angle);if(first()===id){far=px;along=angle;break}}
    assert.ok(far>13,id+' reaches '+far+' px');
    const hover=()=>{place(far,along);assert.ok(app.hover(x,y));assert.equal(app.mark,app.pixel(id));return first()};
    for(const angle of all){
      place(far-2,angle);
      if(!chart.pick(camera,x,y,1280,720,8).some(p=>p.catalogue+':'+p.index===id)){beside=angle;break}
    }
    assert.notEqual(beside,null,id+' has no empty side');
    const leave=()=>{assert.equal(hover(),id);place(far-2,beside);return first()};
    // The mark goes with the view, and everything follows it.
    let now=leave();
    assert.equal(app.mark,now?app.pixel(now):'');
    if(now)assert.equal(app.centre(),now);else assert.notEqual(app.centre(),id);
    app.keys.f=1;app.frame(1/60);
    if(now)assert.equal(app.course.target.record.id,now);else assert.notEqual(app.course?.target.record.id,id);
    app.keys.f=0;app.keys.l=1;app.frame(1/60);app.keys.l=0;app.frame(1/60);
    assert.ok(!app.course);
    now=leave();
    assert.equal(app.wheel(-120,x,y),!!now);
    assert.equal(app.course?.target.record.id??null,now);
    app.keys.l=1;app.frame(1/60);app.keys.l=0;app.frame(1/60);
    now=leave();
    assert.equal(app.click(x,y),now);
    // A finger reaches further than a mouse, but also only from this view.
    leave();
    const touched=app.click(x,y,true);
    leave();
    assert.equal(app.pinch(.8,x,y),!!touched);
    assert.equal(app.course?.target.record.id??null,touched);
    app.keys.l=1;app.frame(1/60);app.keys.l=0;app.frame(1/60);
  }
});

test('while the view moves, the mark names what W, the wheel, a click and T would take',t=>{
  const app=fixture(t,1280,720,null,true),{chart,camera}=app,x=700,y=330;
  const seen=new Set();
  app.hover(x,y);
  for(let i=0;i<150;i++){
    app.keys.l=1;app.frame(1/60);app.keys.l=0;
    const p=chart.pick(camera,x,y,1280,720,8,true)[0],row=p&&chart.record(p.catalogue+':'+p.index);
    if(!row){assert.equal(app.mark,'');continue}
    seen.add(row.id);
    assert.equal(app.mark,app.pixel(row.id));
    assert.equal(app.centre(),row.id);
    if(i%10)continue;
    assert.ok(app.wheel(-1,x,y));
    assert.equal(app.course.target.record.id,row.id);
  }
  assert.ok(seen.size>3,seen.size+' galaxies');
  // A pointer that has left the sky marks nothing, and T turns to the crosshair.
  app.leave();app.frame(1/60);
  assert.equal(app.mark,'');
  assert.equal(app.centre(),chart.aim.current?.record.id??null);
});
