// node scripts/check-curves.mjs http://127.0.0.1:4184/ RUN [--touch | --tiny] [--full]
// --tiny runs the complete touch journey in both orientations on a single page.
import assert from 'node:assert/strict';
import { mkdirSync,writeFileSync,readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { chromium } from 'playwright-core';
import { inFlight, press } from './quiet-edges.mjs';

const entry=new URL(process.argv[2]);
entry.searchParams.set('intro', '0');
assert(['127.0.0.1','localhost'].includes(entry.hostname));
const out=resolve(process.argv[3]),tiny=process.argv.includes('--tiny'),touch=tiny||process.argv.includes('--touch'),full=process.argv.includes('--full');
const sizes=tiny?[{width:320,height:568},{width:568,height:320}]:[touch?{width:393,height:852}:{width:1280,height:720}];
mkdirSync(out,{recursive:false});
const curves=JSON.parse(readFileSync(new URL('../data/showcase_lightcurves.json',import.meta.url),'utf8'));
const errors=[],checks=[],layout=[],navigation=[],audio=[],captions=[];
const perception={status:'Awaiting visual and listening review',frames:[]};
const report={errors,checks,layout,navigation,audio,captions,perception};

// Evaluate the actual scene and DOM in CSS pixels. A projected photosphere
// says nothing about whether a particular surface detail is discernible.
function measure(label){
  const $=s=>document.querySelector(s);
  const box=el=>{
    if(!el?.getClientRects().length)return null;
    const r=el.getBoundingClientRect();
    return [r.left,r.top,r.right,r.bottom];
  };
  const issues=[];
  const gap=(a,b)=>Math.max(b[0]-a[2],a[0]-b[2],b[1]-a[3],a[1]-b[3]);
  const overflow=Array.from(document.querySelectorAll(
    '#starIndex,#caseDrawer,#comparisonDetail,#curveTools,#comparisonDate,.comparison-grid,.drawer-top,.lc-head,.drawer-foot'))
    .filter(e=>e.clientWidth>0).map(e=>[e.id||e.className,e.scrollWidth-e.clientWidth]).filter(([,d])=>d>2);
  const result={frame:[innerWidth,innerHeight],issues};
  if(E.mode==='case'&&!$('dialog[open]')){
    const top=box($('.topbar'))??box($('#qTools')),drawer=box($('#caseDrawer')),head=box($('.drawer-top')),scroll=box($('.drawer-scroll'));
    const caption=$('#subtitleWrap.is-visible');
    const cc=caption&&Number(getComputedStyle(caption).opacity)>.5?box($('#subtitleText')):null;
    Object.assign(result,{top,drawer,head,scroll,cc,curve:box($('#lcCanvas'))});
    if(gap(head,top)<-1||Math.abs(head[1]-scroll[1])>1||head[3]>scroll[3]+1)issues.push('Header placement');
    if(getComputedStyle($('.drawer-top')).backgroundColor.startsWith('rgba('))issues.push('Translucent sticky header');
    for(const button of document.querySelectorAll('.drawer-top button,.drawer-foot button')){
      const r=box(button);
      if(!r||button.disabled)continue;
      const hit=document.elementFromPoint((r[0]+r[2])/2,(r[1]+r[3])/2);
      if(!button.contains(hit))issues.push(button.id+' covered by '+(hit?.id||hit?.className||'viewport edge'));
    }
    if(label==='study'){
      if(cc&&(gap(cc,top)<-1||gap(cc,drawer)<-1||cc[0]<-1||cc[2]>innerWidth+1||cc[3]>innerHeight+1))issues.push('Caption outside clear area');
      let body;
      E.activeScene.traverseVisible(obj=>{if(obj.name==='Observed Host Star Body')body=obj});
      if(!body)issues.push('No visible observed star');
      else{
        // Tangents to the host's unit sphere after its world transform.
        // The shifted projection matrix accounts for the mobile framing.
        const camera=E.camera,p=camera.projectionMatrix.elements;
        const centre=body.getWorldPosition(camera.position.clone()).applyMatrix4(camera.matrixWorldInverse);
        const r=body.getWorldScale(camera.position.clone()).x,d=-centre.z;
        const edge=(x,sign)=>(x*d+sign*r*Math.sqrt(d*d+x*x-r*r))/(d*d-r*r);
        const x=sign=>(1+p[0]*edge(centre.x,sign)-p[8])*innerWidth/2;
        const y=sign=>(1-p[5]*edge(centre.y,sign)+p[9])*innerHeight/2;
        const star=result.star=[x(-1),y(1),x(1),y(-1)];
        if(!(d>r&&r>0&&star.every(Number.isFinite)))issues.push('Invalid star projection');
        else{
          result.clearance={drawer:gap(star,drawer),top:gap(star,top),...(cc?{caption:gap(star,cc)}:{})};
          if(star[0]<-1||star[2]>innerWidth+1||star[3]>innerHeight+1)issues.push('Star cropped by viewport');
          for(const [name,value] of Object.entries(result.clearance))if(value< -1)issues.push('Star behind '+name);
        }
      }
    }
  }
  return {overflow,gl:E.renderer.getContext().getError(),mode:E.mode,shaders:D.auditShaders().length,result};
}

const browser=await chromium.launch({channel:'chrome',headless:true,args:['--disable-background-networking','--enable-gpu','--autoplay-policy=user-gesture-required','--disk-cache-size=16777216']});
try {
  const page=await browser.newPage({viewport:sizes[0],
    deviceScaleFactor:touch?2:1,isMobile:touch,hasTouch:touch});
  page.setDefaultTimeout(15500);
  page.on('pageerror',e=>{errors.push(e.message.slice(0,160));console.error(errors.at(-1))});
  page.on('console',m=>{if(m.type()==='error'||/Shader Error|INVALID_/.test(m.text())){errors.push(m.text().slice(0,180));console.error(errors.at(-1))}});
  await page.route('**/*',route=>{
    const url=new URL(route.request().url());
    return url.origin===entry.origin||url.protocol==='data:'||url.protocol==='blob:'?route.continue():route.abort();
  });
  const click=selector=>press(page,selector,css=>{
    const element=page.locator(css).first();
    return touch?element.tap():element.click();
  });
  let prefix='';
  const image=async label=>{
    const file=prefix+label+'.jpg';
    await page.screenshot({path:resolve(out,file),type:'jpeg',quality:90,scale:'css'});
    return file;
  };
  const snap=async (label,review)=>{
    await page.waitForTimeout(300);
    const {result,...check}=await page.evaluate(measure,label);
    const file=await image(label);
    checks.push({label:prefix+label,...check});
    layout.push({label:prefix+label,overflow:check.overflow,...result});
    if(review)perception.frames.push({file,review});
    console.log(prefix+label,check.mode,JSON.stringify(check.overflow),result.issues);
    assert.equal(check.gl,0);
    assert.equal(check.shaders,0);
  };
  const captionState=on=>page.waitForFunction(enabled=>{
    const wrap=document.querySelector('#subtitleWrap');
    const shown=!!wrap.getClientRects().length&&Number(getComputedStyle(wrap).opacity)>.9;
    return document.querySelector('#btnCc').getAttribute('aria-pressed')===String(enabled)&&
      (enabled?shown&&!!document.querySelector('#subtitleText').textContent.trim():
        !wrap.getClientRects().length||Number(getComputedStyle(wrap).opacity)<.05);
  },on);
  const resultRows=()=>page.locator('#starResults .index-row').evaluateAll(lines=>lines.map(line=>({
    id:line.dataset.id,film:line.classList.contains('index-film'),unnamed:!!line.querySelector('.index-id')
  })));
  const resultCount=async()=>Number((await page.locator('#starCount').textContent()).match(/[\d,]+/)[0].replaceAll(',',''));
  const waitForStar=id=>page.waitForFunction(key=>E.mode==='case'&&H.currentCase?.id===key,id);
  async function checkResults(){
    const filter='repeated-dips',query='40';
    await page.locator('#starChange').selectOption(filter);
    const all=await resultCount();
    await page.locator('#starIndexSearch').fill(query);
    const rows=await resultRows(),count=await resultCount();
    assert(count>=2&&count<all,'Search must narrow the filtered set to at least two results');
    const i=rows.findIndex((r,k)=>r.unnamed&&!r.film&&rows[k+1]?.unnamed&&!rows[k+1].film);
    assert(i>=0,'Two consecutive non-film catalogue sources required');
    const first=rows[i].id,next=rows[i+1].id;
    assert(first&&next&&first!==next);
    const counter=page.locator('#caseCounter');
    const position=async index=>{
      await waitForStar(rows[index].id);
      assert(await counter.isEnabled(),'Return to results is disabled');
      const numbers=(await counter.textContent()).match(/[\d,]+/g).map(s=>Number(s.replaceAll(',','')));
      assert.deepEqual(numbers,[index+1,count],'Counter must follow the filtered list');
    };
    const row=page.locator('#starResults .index-row .index-open').nth(i);
    await (touch?row.tap():row.click());
    await position(i);
    await click('#btnNextCase');
    await position(i+1);
    // The star stands alone for a moment before its panel comes.
    await page.waitForFunction(()=>!document.body.matches('.star-first, .star-told'));
    await snap('next','Check the navigation controls and Gaia identifier on a catalogue star.');
    const saved=await page.evaluate(()=>({
      id:sessionStorage.getItem('wsdg.lastStar'),title:H.currentCase.publicId||String(H.currentCase.source_id)
    }));
    assert.equal(saved.id,next,'Next must update Last viewed');
    await click('#caseCounter');
    await page.waitForFunction(()=>E.mode==='free'&&document.querySelector('#starIndex').open);
    await snap('results','Check whether the selected source is easy to find and the change filter is clear.');
    assert.equal(await page.locator('#starChange').inputValue(),filter);
    assert.equal(await page.locator('#starIndexSearch').inputValue(),query);
    assert.equal(await resultCount(),count);
    assert.deepEqual(await resultRows(),rows,'The results changed after Next');
    const selected=page.locator('#starResults .index-selected .index-open[aria-current="true"]');
    assert.equal(await selected.count(),1);
    const restored=await selected.evaluate(button=>{
      const r=button.getBoundingClientRect();
      const hit=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2);
      return {id:button.closest('.index-row').dataset.id,focus:document.activeElement===button,reachable:button.contains(hit)};
    });
    assert.deepEqual(restored,{id:next,focus:true,reachable:true});
    await page.locator('#starIndexSearch').fill('');
    await click('[data-stars="any"]');
    assert.equal(await page.locator('.index-recent strong').textContent(),saved.title);
    await click('.index-recent');
    await waitForStar(next);
    await click('#btnCloseCase');
    await page.waitForFunction(()=>E.mode==='free'&&!E.inFlight&&!document.querySelector('#starIndex').open);
    const back=await page.evaluate(()=>({stop:E.freeStopKey,sounding:!!(H.isSonifying||A._sonifying)}));
    assert.deepEqual(back,{stop:'located',sounding:false});
    navigation.push({viewport:page.viewportSize(),filter,query,all,count,first,next,restored,saved,back});
  }
  await page.goto(entry.href,{waitUntil:'commit'});
  await page.waitForFunction(()=>window.__GAIA_DOKU__&&!document.body.classList.contains('loading'),null,{timeout:85000});
  await page.evaluate(()=>{
    window.D=window.__GAIA_DOKU__;window.E=D.engine;window.H=D.hud;window.A=D.audio;
    A.setMix({voiceEnabled:false});
  });
  await click('#btnStartExplore');
  await page.waitForFunction(()=>E.mode==='free');
  await inFlight(page);
  for(const viewport of sizes)await journey(viewport);
  assert.equal(errors.length,0);
  assert.deepEqual(layout.filter(frame=>frame.overflow.length),[]);
  assert.deepEqual(layout.flatMap(({label,issues})=>issues.map(issue=>label+' '+issue)),[]);

  async function journey(viewport){
    prefix=tiny?viewport.width+'-':'';
    await page.setViewportSize(viewport);
    await page.waitForFunction(v=>innerWidth===v.width&&innerHeight===v.height&&(!v.touch||navigator.maxTouchPoints>0),{...viewport,touch});
    if(await page.locator('#btnCc').getAttribute('aria-pressed')!=='true')await click('#btnCc');
    await click('#btnExploreStars');
    await page.locator('#starIndexSearch').fill('');
    await page.locator('#starChange').selectOption('repeated-dips');
    assert(await page.locator('.index-row').count()>3);
    await snap('categories');
    if(touch&&!tiny){
      await page.setViewportSize({width:852,height:393});await snap('wide');
      await page.setViewportSize({width:393,height:852});
    }
    await click('[data-stars="story"]');
    assert.equal(await page.locator('.index-row').count(),4);
    await click('.index-row .index-open');
    await page.waitForFunction(()=>E.mode==='case'&&E.activeSceneKey==='hypotheses'&&!document.querySelector('#curveTools').hidden);
    // A star opens with its most likely cause. The star alone stands under the first button.
    await click('#morphDockBtns .md-btn');
    await page.waitForFunction(()=>{let shown=false;E.activeScene.traverseVisible(obj=>{shown||=obj.name==='Observed Host Star Body'});return shown});
    await snap('study','Check the star and the spacing around the curve and header.');
    await click('#compareCurve');
    await page.locator('#comparisonDetail').scrollIntoViewIfNeeded();
    await snap('visits');
    const sample=async()=>{
      const result=await page.evaluate(()=>{
        const cs=E.allStars.find(c=>c.publicId===document.getElementById('caseId').textContent);
        const [a,b]=H.getLcWindow(cs);
        return {sid:cs.source_id,day:a+(b-a)*E.casePhase,g:parseFloat(document.getElementById('measuredValue').textContent)};
      });
      const data=curves[result.sid]||curves.data?.[result.sid];
      assert(data?.t_day?.length>2);
      const i=data.t_day.findIndex(x=>Math.abs(x-result.day)<1e-6);
      assert(i>=0,'Cursor must point to an observation');
      assert(Math.abs(data.flux_g[i]-result.g)<=.000501,'Displayed measurement differs');
      return [result.day,i];
    };
    const [day,idx]=await sample();
    if(await page.locator('#exampleModel').isVisible()){
      await page.locator('#exampleModel').selectOption({index:1});
      await page.waitForFunction(()=>document.querySelector('#modelValue').textContent.startsWith('≈'));
      assert.equal((await sample())[0],day);
      await snap('compare');
    }
    const forward=await page.locator('#laterVisit').isEnabled();
    await click(forward?'#laterVisit':'#earlierVisit');
    await page.waitForTimeout(120);
    assert.equal((await sample())[1],idx+(forward?1:-1));
    await click(forward?'#earlierVisit':'#laterVisit');
    await page.waitForTimeout(150);
    assert.equal((await sample())[0],day);
    await page.evaluate(async()=>{if(!A.enabled)await A.enable(true);A.setMix({voiceEnabled:false,sfxEnabled:false})});
    await click('#hearCurve');
    assert(!await page.evaluate(()=>H.isSonifying));
    assert.match(await page.locator('#listenCaption').textContent(),/effects/);
    await page.evaluate(()=>A.setMix({sfxEnabled:true,sfx:.65}));
    await click('#hearCurve');
    await page.waitForFunction(()=>H.isSonifying&&A._sonifying&&E.casePhase>.04);
    const a=await page.evaluate(()=>E.casePhase);
    await snap('listen','Check cursor visibility. Listen separately for the relationship between pitch and brightness.');
    const b=await page.evaluate(()=>E.casePhase);
    assert(b>a&&!await page.evaluate(()=>H.isLcZoomed));
    await click('#btnLcZoom');await page.waitForFunction(()=>!H.isSonifying);
    await click('#hearCurve');await page.waitForFunction(()=>H.isSonifying);
    await page.evaluate(()=>A.setMix({sfxEnabled:false}));
    await page.waitForFunction(()=>!H.isSonifying);
    await page.evaluate(()=>A.setMix({sfxEnabled:true}));
    if(full){
      await click('#hearCurve');await page.waitForFunction(()=>H.isSonifying);
      await page.waitForFunction(()=>!H.isSonifying&&E.casePhase===1);
    }
    audio.push({viewport,mutedBlocked:true,phase:[a,b],zoomStopped:true,muteStopped:true,completed:full?true:null});
    await click('#readCase');await snap('evidence');
    await click('#readingDialog [aria-label*="Close"]');
    await page.waitForFunction(()=>document.activeElement?.id==='readCase'&&E.mode==='case');
    // The four stars of the film and the start of their scene, as in data/narration.json.
    const start={'422386638882662144':209.99,'1856281944758569344':252.04,'1872351964339629184':278.21,'4659984132576444800':298.61}[(await page.locator('#caseId').textContent()).replace('Gaia DR4 ','')];
    assert(start>0,'A star of the film');
    await click('#watchCase');
    await page.waitForFunction(()=>E.mode==='film'&&E.docEdition==='story'&&!E.paused);
    assert(Math.abs(await page.evaluate(()=>E.time)-start)<2);
    await captionState(true);
    await snap('film','Check the caption contrast.');
    await click('#btnCc');await captionState(false);
    await click('#btnCc');await captionState(true);
    captions.push({viewport,visibleAtStart:true,hiddenOnToggle:true,visibleOnReturn:true});
    await click('#modeFree');
    await page.waitForFunction(()=>E.mode==='free'&&!E.inFlight);
    assert.equal(await page.evaluate(()=>E.freeStopKey),'discover');
    // The first flight keeps the menu closed until it ends. It asks first, a moment after the arrival.
    await inFlight(page);
    if(await page.locator('#flightAlone').waitFor({timeout:3000}).then(()=>true,()=>false))await click('#flightAlone');
    await click('#btnExploreStars');
    await click('[data-stars="any"]');
    await page.locator('.index-recent').waitFor();
    await snap('recent','Check that the last viewed shortcut and catalogue results are distinguishable.');
    await checkResults();
  }
} catch(error) {
  report.failure=error.stack||error.message;
  throw error;
} finally {
  writeFileSync(resolve(out,'status.json'),JSON.stringify(report,null,2));
  await browser.close();
}
