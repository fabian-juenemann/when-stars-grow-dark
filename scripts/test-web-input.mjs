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
    import { scaleState } from './cosmic-scale.js';
    import { ESA_CONTEXT } from './esa-context.js';
    import { CLUSTER_POSITIONS } from './cluster-positions.js';
    const virgo=CLUSTER_POSITIONS.VIRGO;

    export function simulate(chart,chartUI,canvas,camera,cw,ch) {
      const mode='free',freeDomain='cosmic',activeSceneKey='cosmic';
      const hud={flightPractice:null};
      const chartAim=chart.aim,trail=[],cosmic={realGalaxiesInfo:{desi:true}};
      const freePos=camera.position.clone();
      const freeEuler=new T.Euler().setFromQuaternion(camera.quaternion,'YXZ');
      const freeVel=new T.Vector3(),_tmp=new T.Vector3(),_move=new T.Vector3();
      const _right=new T.Vector3(),_up=new T.Vector3(0,1,0),_fwd=new T.Vector3();
      const keys={f:0,b:0,l:0,r:0,u:0,d:0,boost:0};
      const stage={width:cw,height:ch,request(){}},rest={wake(){}};
      const mountScene=()=>{},refreshApproach=()=>{},releaseDiscoveryView=()=>{};
      const focusNebula=null,locatedStar=null,focusNeighbour=null,sightline=null;
      let freeHoldSec=0,freeBoostSmooth=1,freeBaseSmooth=-1,freeMul=1,freeGlide=null;
      let simTime=0,movingCloser=false,realGalaxiesVisible=false,freeStopKey='web';

      ${block('  function rememberView()', '  function restoreView(')}
      ${block('  let course=null,','  function approachLabel(')}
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
        camera.updateProjectionMatrix();camera.updateMatrixWorld(true);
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
function fixture(t,w=1280,h=720,lookAtId) {
  // A null factory runs the application's local stellar field fallback.
  const survey={tables,catalogueVisible:true,desiVisible:true,select(){}};
  const chart=createChartedGalaxies(new T.Group(),survey,true,()=>null);
  const camera=new T.PerspectiveCamera(fitVerticalFov(52,w/h),w/h,.000001,2800);
  camera.rotation.order='YXZ';
  camera.position.copy(web);
  if(lookAtId){
    const row=chart.record(lookAtId);
    camera.lookAt(row.x,row.y,row.z);camera.rotation.y+=.24;
  }else camera.lookAt(view);
  camera.updateMatrixWorld(true);
  const canvas=new Element(),nodes=new Map();
  canvas.getBoundingClientRect=()=>({left:0,top:0,width:w,height:h});
  globalThis.document={
    createElement:()=>new Element(),body:new Element(),querySelector:()=>null,
    getElementById(id){if(!nodes.has(id))nodes.set(id,new Element());return nodes.get(id)}
  };
  const controls=createChartControls({chart,canvas});
  t.after(()=>{
    controls.dispose();chart.dispose();
    if(initialDocument===undefined)delete globalThis.document;
    else globalThis.document=initialDocument;
  });
  const app=simulate(chart,controls,canvas,camera,w,h);
  app.point=id=>{
    const row=chart.record(id),p=new T.Vector3(row.x,row.y,row.z).project(camera);
    assert.ok(Math.max(Math.abs(p.x),Math.abs(p.y),Math.abs(p.z))<=1);
    return [(1+p.x)*w*.5,(1-p.y)*h*.5];
  };
  return app;
}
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
