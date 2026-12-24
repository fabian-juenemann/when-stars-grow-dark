import assert from 'node:assert/strict';
import { inFlight, press } from './quiet-edges.mjs';

// Check an actual 2MRS position on the edge of the Virgo target.
// Projection reads the camera. All movement goes through ordinary input.
export async function webJourney(page, shot) {
  const touch=await page.evaluate(()=>navigator.maxTouchPoints>0);
  const el=css=>page.locator(css);
  const use=css=>press(page,css,to=>touch?el(to).tap():el(to).click());
  const wait=async(fn,params)=>{
    const h=await page.waitForFunction(fn,params,{timeout:35000});
    const v=await h.jsonValue();await h.dispose();return v;
  };
  await use('#btnStartExplore');
  await wait(()=>window.__GAIA_DOKU__.engine.mode==='free');
  await inFlight(page);
  await use('#qDepth [data-key="web"]');
  const start=await wait(()=>{
    const e=window.__GAIA_DOKU__.engine;
    if(e.inFlight||e.freeStopKey!=='web'||!e.surveyAim)return false;
    return e.freePos.toArray();
  });
  const point=await page.evaluate(()=>{
    const e=window.__GAIA_DOKU__.engine,c=e.camera;
    const r=document.querySelector('#view').getBoundingClientRect();
    const p=c.position.clone().set(-934,2433,-1723).multiplyScalar(600/32767).project(c);
    const x=Math.round(r.left+r.width*(1+p.x)/2),y=Math.round(r.top+r.height*(1-p.y)/2);
    return {x,y,hit:document.elementFromPoint(x,y)?.id};
  });
  const {x,y}=point;
  assert.equal(point.hit,'view','A label covers 2MASS J12395949-1137230');
  if(touch){
    await use('.sky-pin[data-object="CL_VIRGO"]');
    await el('#pinReader:visible').waitFor();
    assert.equal(await el('#chartSpot i').isVisible(),false);
    await use('#pinReader button >> nth=0');
    await el('#pinReader').waitFor({state:'hidden'});
  }else{
    await page.mouse.move(x,y);
    await el('#chartSpot span:visible').waitFor();
    assert.match(await el('#chartSpot span').innerText(),/click to fly/i);
  }
  const id='RGAL:72318';
  await shot?.('web-start');
  if(touch)await page.touchscreen.tap(x,y);else await page.mouse.click(x,y);
  const entered=await wait(()=>{
    const e=window.__GAIA_DOKU__.engine;
    return !e.inFlight&&e.surveySelection?.id;
  });
  assert.equal(entered,id);assert.equal(await el('dialog[open]').count(),0);
  await shot?.('web-inside');
  await use('#viewInfoBtn');await use('#viewInfoMore');
  assert.equal(await el('#chartLookup').inputValue(),id);
  await use('#chartClose');await use('#viewInfoClose');await use('#chartBack');
  const home=()=>wait(origin=>{
    const e=window.__GAIA_DOKU__.engine;
    return !e.inFlight&&!e.surveySelection&&e.freePos.toArray().every((n,i)=>Math.abs(n-origin[i])<1e-8);
  },start);
  await home();
  if(touch){
    const cdp=await page.context().newCDPSession(page);
    const fingers=(type,d)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:d?
      [{x:x-d,y,id:1},{x:x+d,y,id:2}]:[]});
    const spread=async forward=>{
      await fingers('touchStart',forward?15:130);
      for(let i=1;i<=21;i++){
        await fingers('touchMove',forward?15+i*115/21:130-i*115/21);
        await page.waitForTimeout(24);
      }
      await fingers('touchEnd',0);
      await page.waitForTimeout(100);
    };
    try{
      for(let i=0;i<3;i++)await spread(true);
      await wait(key=>{
        const e=window.__GAIA_DOKU__.engine;
        return e.surveyAim?.id===key&&e.surveyUsage.weight>.97;
      },id);
      await shot?.('web-pinch');
      for(let i=0;i<3;i++)await spread(false);
    }finally{await cdp.detach()}
  }else{
    await page.mouse.move(x,y);
    for(let i=0;i<17;i++){await page.mouse.wheel(0,-120);await page.waitForTimeout(65)}
    await wait(key=>{
      const e=window.__GAIA_DOKU__.engine;
      return e.surveyAim?.id===key&&e.surveyUsage.weight>.97;
    },id);
    await page.keyboard.down('w');
    try{
      await wait(key=>{
        const e=window.__GAIA_DOKU__.engine;
        return e.surveyAim?.id===key&&e.surveyUsage.weight===0&&
          document.querySelector('#viewInfoSummary').textContent.includes('behind you');
      },id);
      await page.waitForTimeout(650);
      await shot?.('web-through');
    }finally{await page.keyboard.up('w')}
    await page.keyboard.down('s');
    try{await home()}finally{await page.keyboard.up('s')}
  }
  await home();await shot?.('web-return');
  return {touch,point,entered,returned:true};
}
