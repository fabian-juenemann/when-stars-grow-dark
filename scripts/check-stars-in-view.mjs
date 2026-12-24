// node scripts/check-stars-in-view.mjs http://127.0.0.1:4184/ RUN [--touch | --tiny]
// The output directory must be new. --tiny also rotates the open results list.
import assert from 'node:assert/strict';
import { mkdirSync,readFileSync,writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { chromium } from 'playwright-core';
import { inFlight, press as pressEdge } from './quiet-edges.mjs';

const entry=new URL(process.argv[2]);
entry.searchParams.set('intro', '0');
assert(['127.0.0.1','localhost'].includes(entry.hostname)&&['http:','https:'].includes(entry.protocol));
const out=resolve(process.argv[3]),tiny=process.argv.includes('--tiny'),touch=tiny||process.argv.includes('--touch');
const viewport=tiny?{width:320,height:568}:touch?{width:393,height:852}:{width:1280,height:720};
const catalogue=JSON.parse(readFileSync(new URL('../data/showcase_lightcurves.json',import.meta.url),'utf8'));
const curves=catalogue.data||catalogue;
const errors=[],checks=[],report={viewport,touch,errors,checks};
mkdirSync(out,{recursive:false});

// Independent of the marker pool and the list filter. Project the catalogue
// coordinates directly through the live camera, including sources without labels.
function expectedView(){
  const point=E.camera.position.clone(),hits=[];
  for(const s of E.allStars){
    const l=s.gal_l*Math.PI/180,b=s.gal_b*Math.PI/180,r=s.distLy/50000;
    point.set(.53-r*Math.cos(b)*Math.cos(l),.0013+r*Math.sin(b),r*Math.cos(b)*Math.sin(l)).project(E.camera);
    if(!(Math.abs(point.x)<=1&&Math.abs(point.y)<=1&&Math.abs(point.z)<=1))continue;
    hits.push({id:s.id,change:s.is_artefact?'instrument-artefact':s.stageType,
      distance:(point.x*E.camera.aspect)**2+point.y**2});
  }
  hits.sort((a,b)=>a.distance-b.distance);
  const seen=new Set(hits.map(s=>s.id));
  return {total:E.allStars.length,hits,outside:E.allStars.find(s=>!seen.has(s.id))?.id};
}

function verifyPlot(plot,id){
  const series=curves[id];
  assert(series&&String(series.source_id)===id,'Missing local Gaia observations for '+id);
  const samples=series.t_day.map((day,i)=>({day,g:series.flux_g[i],
    marked:series.flags?series.flags[i]&1:Number(!!series.marked[i])}))
    .filter(p=>Number.isFinite(p.day)&&Number.isFinite(p.g));
  assert.equal(plot.count,samples.length);
  assert.equal(plot.caption,'Brightness · '+samples.length+' Gaia visits');
  assert.equal(plot.paths.length,2);
  const t=samples.map(p=>p.day),g=samples.map(p=>p.g);
  const start=Math.min(...t),end=Math.max(...t),low=Math.min(...g),high=Math.max(...g);
  assert(end>start&&high>low);
  for(const [index,path] of plot.paths.entries()){
    const expected=samples.filter(p=>p.marked===index);
    const dots=[...path.matchAll(/M([\d.]+) ([\d.]+)h\.01/g)];
    assert.equal(dots.map(match=>match[0]).join(''),path,'Expected isolated measurements with no connecting lines');
    assert.equal(dots.length,expected.length);
    for(const [i,p] of expected.entries()){
      const x=2+(plot.width-4)*(p.day-start)/(end-start);
      const y=2+(plot.height-4)*(high-p.g)/(high-low);
      assert(Math.abs(Number(dots[i][1])-x)<=.051&&Math.abs(Number(dots[i][2])-y)<=.051,
        'The preview does not match Gaia visit '+i+' for '+id);
    }
  }
}

const browser=await chromium.launch({channel:'chrome',headless:true,args:[
  '--disable-background-networking','--enable-gpu','--autoplay-policy=user-gesture-required','--disk-cache-size=16777216'
]});
let page;
try {
  page=await browser.newPage({viewport,deviceScaleFactor:touch?2:1,isMobile:touch,hasTouch:touch});
  page.setDefaultTimeout(20000);
  page.on('pageerror',e=>errors.push(e.message.slice(0,200)));
  page.on('console',m=>{if(m.type()==='error'||/Shader Error|INVALID_/.test(m.text()))errors.push(m.text().slice(0,200))});
  await page.route('**/*',route=>{
    const url=new URL(route.request().url());
    return url.origin===entry.origin||['data:','blob:'].includes(url.protocol)?route.continue():route.abort();
  });
  const $=selector=>page.locator(selector);
  const press=key=>page.keyboard.press(key);
  const hit=node=>touch?node.tap():node.click();
  const click=target=>typeof target==='string'?pressEdge(page,target,css=>hit($(css))):hit(target);
  const button=$('#starsInView'),input=$('#starIndexSearch'),dialog=$('#starIndex');
  const panel=$('#pinReader'),action=panel.locator('.pin-fly');
  const rows=$('#starResults .index-row'),filter=$('#starChange');
  const ids=()=>rows.evaluateAll(lines=>lines.map(line=>line.dataset.id));
  const count=async()=>Number((await $('#starCount').textContent()).match(/[\d,]+/g).at(-1).replaceAll(',',''));
  const checkView=async active=>assert.equal(await button.getAttribute('aria-pressed'),String(active));
  const pose=()=>page.evaluate(()=>E.freePos.toArray());
  const snap=async label=>{
    await page.waitForTimeout(180);
    const state=await page.evaluate(()=>{
      const issues=[];
      for(const node of document.querySelectorAll('#pinReader,#pinCurve,#starIndex,#starIndex .dest-find,#starsInView,#starResults')){
        if(!node.getClientRects().length)continue;
        const r=node.getBoundingClientRect();
        if(node.scrollWidth>node.clientWidth+2)issues.push((node.id||node.className)+' horizontal overflow');
        if(r.left<-.5||r.top<-.5||r.right>innerWidth+.5||r.bottom>innerHeight+.5)issues.push((node.id||node.className)+' outside viewport');
        if(node.id==='starsInView'&&!node.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)))issues.push('View control covered');
      }
      return {mode:E.mode,stop:E.freeStopKey,screen:[innerWidth,innerHeight],issues,
        gl:E.renderer.getContext().getError(),shaderErrors:D.auditShaders().length,
        focus:document.activeElement?.id||document.activeElement?.className,
        position:E.freePos.toArray(),current:H.currentCase?.id};
    });
    checks.push({label,...state});
    await page.screenshot({path:resolve(out,label+'.jpg'),type:'jpeg',quality:90,scale:'css'});
    console.log(label,state.mode,state.issues);
    assert.equal(state.gl,0);
    assert.equal(state.shaderErrors,0);
    assert.deepEqual(state.issues,[]);
  };
  const openStars=async()=>{
    await click('#btnExploreStars');
    await dialog.waitFor();
  };
  const closeStars=async()=>{
    if(touch)await click('#closeStarIndex');
    else await press('Escape');
    await dialog.waitFor({state:'hidden'});
  };
  const settle=async (domain='cosmic')=>{
    await page.waitForFunction(key=>E.mode==='free'&&E.freeDomain===key&&E.activeSceneKey===key&&!E.inFlight,domain);
    await page.waitForTimeout(250);
  };
  const fly=async (key,domain='cosmic')=>{
    const moving=await page.evaluate(async stop=>{
      await E.goFreeStop(stop);
      return {moving:E.inFlight,available:!!E.getStarView()};
    },key);
    if(moving.moving)assert(!moving.available,'A moving camera must not offer a star selection');
    await settle(domain);
  };
  const waitForStar=async id=>{
    await page.waitForFunction(key=>E.mode==='case'&&E.activeSceneKey==='hypotheses'&&H.currentCase?.id===key,id);
    await page.waitForFunction(()=>!document.getElementById('curveTools').hidden);
    assert.equal(await $('#caseId').textContent(),await page.evaluate(()=>H.currentCase.publicId));
    assert.doesNotMatch(await $('#btnCloseCase').textContent(),/star map/i);
    assert.equal(await page.evaluate(()=>!!E.getStarView()),false);
    assert(!(await panel.isVisible()));
    assert(!(await dialog.isVisible()));
  };
  const unavailable=async label=>{
    assert.equal(await page.evaluate(()=>!!E.getStarView()),false,label);
    await openStars();
    assert.equal(await button.count(),1);
    assert(!(await button.isVisible()),label+' should hide the view control');
    await checkView(false);
    assert.equal(await count(),report.total);
    await snap(label);
    await closeStars();
  };

  await page.goto(entry.href,{waitUntil:'commit'});
  await page.waitForFunction(()=>window.__GAIA_DOKU__&&!document.body.classList.contains('loading'),null,{timeout:85000});
  await page.evaluate(()=>{
    window.D=window.__GAIA_DOKU__;window.E=D.engine;window.H=D.hud;
    D.audio.setMix({voiceEnabled:false});
  });
  assert.equal(await page.evaluate(()=>!!E.getStarView()),false);
  await click('#btnStartExplore');
  await page.waitForFunction(()=>E.mode==='free');
  await inFlight(page);
  await settle();
  if(touch)assert(await page.evaluate(()=>navigator.maxTouchPoints>0));
  await $('.sky-pin.is-star:visible').first().waitFor();
  const candidates=await $('.sky-pin.is-star:visible').evaluateAll(nodes=>nodes.map(node=>node.dataset.object));
  const film=['422386638882662144','1856281944758569344','1872351964339629184','4659984132576444800'];
  const target=candidates.find(id=>curves[id]&&!film.includes(id));
  assert(target,'Expected a discovery target with a real, non-film Gaia series');
  const pin=$('.sky-pin[data-object="'+target+'"]');
  await page.evaluate(()=>{
    window.openedMap=false;
    new MutationObserver(records=>{
      if(document.body.classList.contains('in-map')||records.some(r=>r.oldValue?.split(' ').includes('in-map')))window.openedMap=true;
    }).observe(document.body,{attributes:true,attributeFilter:['class'],attributeOldValue:true});
  });
  const before=await pose();
  report.target=target;
  report.visits=curves[target].flux_g.filter((g,i)=>Number.isFinite(g)&&Number.isFinite(curves[target].t_day[i])).length;
  const checkStarMark=async ()=>{
    const mark=await pin.evaluate(node=>{
      const ring=node.querySelector('i'),style=getComputedStyle(ring);
      const core=getComputedStyle(ring,'::before'),outer=node.getBoundingClientRect(),inner=ring.getBoundingClientRect();
      // Compare the opaque centre and surrounding fill over a white arm.
      // This bounds the flat colours, independently of glow and antialiasing.
      function luminance(colour){
        const [r,g,b,a=1]=colour.match(/[\d.]+/g).map(Number);
        const linear=channel=>{
          const x=channel*a/255+1-a;
          return x<=.04045?x/12.92:((x+.055)/1.055)**2.4;
        };
        return .2126*linear(r)+.7152*linear(g)+.0722*linear(b);
      }
      return {
        hit:Math.min(outer.width,outer.height),
        offset:Math.hypot(inner.x+inner.width/2-outer.x-outer.width/2,inner.y+inner.height/2-outer.y-outer.height/2),
        core:Math.min(parseFloat(core.width),parseFloat(core.height)),
        contrast:(luminance(core.backgroundColor)+.05)/(luminance(style.backgroundColor)+.05),
        pulse:node.getAnimations({subtree:true}).some(a=>a.effect.getTiming().iterations===Infinity),
        focus:node.matches(':focus-visible')?parseFloat(getComputedStyle(node).outlineWidth):null
      };
    });
    assert(mark.hit>=44&&mark.offset<1,'The star must stay centred in its original touch target');
    assert(mark.core>=4&&mark.contrast>=3,'The core must remain distinct over a bright arm');
    assert(!mark.pulse,'Explore stars must not pulse');
    if(mark.focus!==null)assert(mark.focus>=2,'The keyboard focus outline was lost');
    return mark;
  };
  report.mark=await checkStarMark();
  await snap('discover');
  assert.match(await pin.getAttribute('aria-label'),/View light curve/);
  assert.equal(await pin.getAttribute('aria-haspopup'),null);
  const checkPin=async ()=>{
    await $('#pinCurve svg').waitFor();
    await checkStarMark();
    assert.equal(await panel.getAttribute('role'),'region');
    const plot=await $('#pinCurve svg').evaluate(svg=>({
      width:svg.viewBox.baseVal.width,height:svg.viewBox.baseVal.height,
      count:Number(svg.dataset.visits),caption:svg.parentElement.querySelector('span').textContent,
      paths:Array.from(svg.querySelectorAll('path'),path=>path.getAttribute('d'))
    }));
    verifyPlot(plot,target);
    report.visits=plot.count;
    assert.deepEqual(await pose(),before,'Inspecting the pin must not move the camera');
    assert(await action.isVisible());
    assert.equal((await action.textContent()).trim(),'Fly to star');
  };
  if(!touch){
    await pin.hover();
    await checkPin();
    await snap('hover');
    const box=await pin.boundingBox(),x=box.x+box.width/2,y=box.y+box.height/2;
    await page.mouse.down();
    await page.mouse.move(x+10,y);
    await page.mouse.move(x,y);
    await page.mouse.up();
    assert(await page.evaluate(()=>E.mode==='free'&&!E.inFlight));
    await page.mouse.move(2,120);
    await panel.waitFor({state:'hidden'});
    await press('Tab');
    await pin.focus();
    await checkPin();
    assert.match(await pin.getAttribute('aria-describedby'),/pinCurve/);
    await snap('keyboard');
    await press('Escape');
    await panel.waitFor({state:'hidden'});
    assert(await pin.evaluate(node=>document.activeElement===node));
    await press('Enter');
  }else await click(pin);
  await waitForStar(target);
  await snap('study');
  await click('#btnCloseCase');
  await settle();
  assert.equal(await page.evaluate(()=>E.freeStopKey),'located');

  // A fixed sightline from the Sun gives a proper subset in both orientations.
  await fly('solar_sky');
  // Select an isolated, unlabelled source by its projected Gaia position.
  // A tap on the canvas must not depend on a free place in the label pool.
  const bare=await page.evaluate(()=>{
    const labels=new Set(Array.from(document.querySelectorAll('.sky-pin:not([hidden])'),n=>n.dataset.object));
    const point=E.camera.position.clone(),hits=[];
    for(const s of E.allStars){
      const l=s.gal_l*Math.PI/180,b=s.gal_b*Math.PI/180,r=s.distLy/50000;
      point.set(.53-r*Math.cos(b)*Math.cos(l),.0013+r*Math.sin(b),r*Math.cos(b)*Math.sin(l)).project(E.camera);
      if(!(Math.abs(point.x)<=1&&Math.abs(point.y)<=1&&Math.abs(point.z)<=1))continue;
      hits.push({x:(1+point.x)*innerWidth/2,y:(1-point.y)*innerHeight/2,id:s.id,r});
    }
    for(const q of hits){
      const x=Math.round(q.x),y=Math.round(q.y);
      if(q.r>=1||labels.has(q.id)||document.elementFromPoint(x,y)?.id!=='view')continue;
      if(hits.some(p=>p!==q&&Math.hypot(p.x-x,p.y-y)<5))continue;
      return {id:q.id,x,y};
    }
  });
  assert(bare,'No isolated Gaia source on the canvas');
  report.unlabelled=bare;
  if(touch)await page.touchscreen.tap(bare.x,bare.y);
  else await page.mouse.click(bare.x,bare.y);
  await waitForStar(bare.id);
  await snap('unlabelled');
  await click('#btnCloseCase');
  await settle();
  await fly('solar_sky');
  const scope=await page.evaluate(expectedView);
  const expected=scope.hits.map(s=>s.id);
  assert(expected.length>48&&expected.length<scope.total&&scope.outside);
  report.total=scope.total;
  report.inView=expected.length;
  await snap('sky');
  await openStars();
  assert(await button.isVisible());
  await checkView(false);
  assert.equal(await count(),scope.total);
  if(touch)await click(button);
  else{
    await input.focus();
    await press('Tab');
    assert(await button.evaluate(node=>document.activeElement===node));
    await press('Space');
  }
  await checkView(true);
  assert.equal(await count(),expected.length);
  assert.equal(await $('#starResults .index-recent').count(),0);
  assert.deepEqual(await ids(),expected.slice(0,24));
  await snap('in-view');
  if(touch)await click('.index-next');
  else{
    await input.focus();
    await press('ArrowDown');
    assert(await rows.first().locator('.index-open').evaluate(node=>document.activeElement===node));
    await press('PageDown');
  }
  assert.deepEqual(await ids(),expected.slice(24,48));
  if(touch)await click('.index-previous');
  else await press('PageUp');
  assert.deepEqual(await ids(),expected.slice(0,24));

  // A valid source outside the frame must not leak into a scoped ID search.
  await input.fill(scope.outside);
  assert.equal(await count(),0);
  assert.deepEqual(await ids(),[]);
  await snap('empty');
  await click('.index-reset');
  await checkView(false);
  assert.equal(await input.inputValue(),scope.outside);
  assert.deepEqual(await ids(),[scope.outside]);
  await input.fill('');
  assert.equal(await count(),scope.total);
  await click(button);
  await checkView(true);

  // The first digits of an identifier name a part of the sky, so stars in one view share them.
  // Take the longest beginning that two stars with a single dip have in common.
  const category='single-dip';
  const single=scope.hits.filter(s=>s.change===category).map(s=>s.id),starts=single.map(id=>id.slice(0,6));
  const query=starts.find((q,i)=>starts.indexOf(q)!==i)??single[0].slice(0,3);
  const matches=single.filter(id=>id.includes(query));
  assert(matches.length>=2&&matches.length<single.length);
  await filter.selectOption(category);
  assert.equal(await count(),single.length);
  assert.deepEqual(await ids(),single.slice(0,24));
  await input.fill(query);
  assert.equal(await count(),matches.length);
  assert.deepEqual(await ids(),matches.slice(0,24));
  await checkView(true);
  await snap('filtered');
  if(touch)await click(rows.first().locator('.index-open'));
  else await input.press('Enter');
  const counter=$('#caseCounter');
  const checkCase=async i=>{
    await waitForStar(matches[i]);
    assert(await counter.isEnabled());
    const numbers=(await counter.textContent()).match(/[\d,]+/g).map(s=>Number(s.replaceAll(',','')));
    assert.deepEqual(numbers,[i+1,matches.length]);
  };
  await checkCase(0);
  await click('#btnNextCase');
  await checkCase(1);
  await snap('next');
  await click(counter);
  await dialog.waitFor();
  await settle();
  await checkView(true);
  assert.equal(await filter.inputValue(),category);
  assert.equal(await input.inputValue(),query);
  assert.deepEqual(await ids(),matches.slice(0,24));
  const selected=$('#starResults .index-selected .index-open[aria-current="true"]');
  assert.equal(await selected.count(),1);
  const restored=await selected.evaluate(node=>{
    const r=node.getBoundingClientRect();
    return {id:node.closest('.index-row').dataset.id,focus:document.activeElement===node,
      reachable:node.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))};
  });
  assert.deepEqual(restored,{id:matches[1],focus:true,reachable:true});
  report.navigation={query,category,first:matches[0],restored};
  await snap('restored');
  await input.fill('');
  await click('[data-stars="any"]');
  assert.equal(await count(),expected.length,'Returning must keep the original field of view');
  assert.deepEqual(await ids(),expected.slice(0,24));
  if(touch){
    await page.setViewportSize({width:viewport.height,height:viewport.width});
    await page.waitForFunction(()=>innerWidth>innerHeight);
    await snap('landscape');
    await checkView(true);
    assert.deepEqual(await ids(),expected.slice(0,24));
    await page.setViewportSize(viewport);
    await page.waitForFunction(()=>innerWidth<innerHeight);
  }
  await click(button);
  await checkView(false);
  assert.equal(await filter.inputValue(),'any');
  assert.equal(await count(),scope.total);
  await snap('reset');
  await closeStars();

  // Hiding labels must not remove the sources themselves. The Survey Only
  // and Solar System domains, on the other hand, have no study selection.
  await click('#btnFreeLabels');
  await page.waitForFunction(()=>!H.exploreLabels);
  assert(!(await $('.sky-pin:visible').count()));
  await openStars();
  assert(await button.isVisible());
  await checkView(false);
  await closeStars();
  await click('#btnFreeLabels');
  await page.waitForFunction(()=>H.exploreLabels);
  await click('#btnFreeSurvey');
  await page.waitForFunction(()=>E.realGalaxiesVisible&&E.freeStopKey==='web');
  await settle();
  await unavailable('survey');
  await click('#btnFreeSurvey');
  await page.waitForFunction(()=>!E.realGalaxiesVisible);
  await unavailable('distant');
  await fly('solar','solar');
  const planet=$('.sky-pin:visible').first();
  await click(planet);
  assert.equal(await panel.getAttribute('role'),'dialog');
  assert(!(await $('#pinCurve').isVisible()));
  assert.equal(await $('#pinCurve svg').count(),0);
  assert.doesNotMatch(await action.textContent(),/Fly to star|Visit source/);
  await click(panel.locator('.pin-close'));
  await unavailable('solar');
  await fly('discover');
  await openStars();
  assert(await button.isVisible());
  await checkView(false);
  assert.equal(await count(),scope.total);
  await closeStars();
  assert.equal(await page.evaluate(()=>window.openedMap),false,'Explore must not enter Star Map');
  assert.deepEqual(errors,[]);
  console.log('Star card and view checks passed',target,report.visits,report.inView);
} catch(error) {
  report.failure=error.stack||error.message;
  if(page&&!page.isClosed())await page.screenshot({path:resolve(out,'failed.jpg'),type:'jpeg',quality:90,scale:'css'}).catch(()=>{});
  throw error;
} finally {
  writeFileSync(resolve(out,'metrics.json'),JSON.stringify(report,null,2));
  await browser.close();
}
