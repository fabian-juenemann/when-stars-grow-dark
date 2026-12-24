// Run against a local, compiled build. Never navigates to the public site.
import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
import { mkdirSync,writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { inFlight, press } from './quiet-edges.mjs';

const entry=new URL(process.argv[2]);
entry.searchParams.set('intro', '0');
assert(['127.0.0.1','localhost'].includes(entry.hostname));
const out=process.argv[3]?resolve(process.argv[3]):null;
if(out)mkdirSync(out,{recursive:false});
const mobile=process.argv.includes('--touch');
const errors=[],checks=[];
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--disable-background-networking','--enable-gpu','--autoplay-policy=user-gesture-required','--disk-cache-size=16777216']});
try {
  const page=await browser.newPage({viewport:mobile?{width:393,height:852}:{width:1280,height:720},
    deviceScaleFactor:mobile?2:1,isMobile:mobile,hasTouch:mobile,
    ...(mobile?{userAgent:'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 Version/18.5 Mobile/15E148 Safari/604.1'}:{})});
  page.setDefaultTimeout(12000);
  page.on('pageerror',err=>{errors.push(err.message);console.error(err.message.slice(0,200))});
  page.on('console',m=>{if(m.type()==='error'||/Shader Error|INVALID_/.test(m.text())){errors.push(m.text().slice(0,160));console.log(errors.at(-1))}});
  await page.route('**/*',route=>{
    const url=new URL(route.request().url());
    return url.origin===entry.origin||url.protocol==='data:'||url.protocol==='blob:'?route.continue():route.abort();
  });
  const hit=locator=>mobile?locator.tap():locator.click();
  const click=target=>typeof target==='string'?press(page,target,css=>hit(page.locator(css))):hit(target);
  const pin=id=>page.locator('.sky-pin[data-object="'+id+'"]');
  const panel=page.locator('#pinReader');
  const pose=()=>page.evaluate(()=>E.freePos.toArray());
  const snap=async (label,expectedMode='free')=>{
    await page.waitForTimeout(210);
    const check=await page.evaluate(()=>{
      const view=el=>{const r=el.getBoundingClientRect();return [r.left,r.top,r.right,r.bottom]};
      const rects=[...document.querySelectorAll('.sky-pin:not([hidden])')].filter(e=>e.offsetWidth).map(e=>[e.dataset.object,...view(e)]);
      const p=document.getElementById('pinReader');
      const outside=r=>r[0]<-.1||r[1]<-.1||r[2]>innerWidth+.1||r[3]>innerHeight+.1;
      const invalid=rects.some(([id,...r],i)=>outside(r)||rects.some(([,l,t,x,y],j)=>j>i&&r[0]<x&&r[2]>l&&r[1]<y&&r[3]>t));
      return {ids:rects.map(r=>r[0]),invalid,panelFits:p.hidden||!outside(view(p)),mode:E.mode,
        gl:E.renderer.getContext().getError(),position:E.freePos.toArray()};
    });
    if(out)await page.screenshot({path:resolve(out,label+'.png')});
    checks.push({label,...check});
    console.log(label,check.ids.length,'pins');
    assert.equal(check.gl,0);assert(!check.invalid);assert(check.panelFits);
    assert.equal(check.mode,expectedMode);
  };
  const settle=async()=>{await page.waitForFunction(()=>!E.inFlight);await page.waitForTimeout(250)};
  const fly=async id=>{await page.evaluate(key=>E.goFreeStop(key),id);await settle()};
  await page.goto(entry.href,{waitUntil:'commit'});
  await page.waitForFunction(()=>window.__GAIA_DOKU__&&!document.body.classList.contains('loading'),null,{timeout:85000});
  await page.evaluate(()=>{window.E=window.__GAIA_DOKU__.engine});
  await click(page.locator('#btnStartExplore'));
  await page.waitForFunction(()=>E.mode==='free');
  await inFlight(page);
  await settle();
  await snap('universe');
  await fly('galaxy');
  const before=await pose();
  await snap('galaxy');
  // On a phone the names of the levels take its place for a few seconds.
  await page.waitForFunction(()=>!document.querySelector('#qDepth.told'));await page.waitForTimeout(250);
  assert(await pin('SGR_A').isVisible());
  assert(!(await pin('LMC').isVisible()));
  if(!mobile){
    await pin('SUN').hover();
    assert.equal(await panel.getAttribute('role'),'tooltip');
    assert.equal(await pin('SUN').evaluate(b=>getComputedStyle(b).cursor),'pointer');
    await snap('hover');
    await page.mouse.move(14,150);
    await panel.waitFor({state:'hidden'});
    await page.keyboard.press('Tab');
    await pin('SUN').focus();
    assert.equal(await panel.getAttribute('role'),'tooltip');
    await page.keyboard.press('Enter');
    assert.equal(await page.evaluate(()=>document.activeElement.className),'pin-fly');
    await snap('keyboard');
    await page.keyboard.press('Escape');
    assert.equal(await page.evaluate(()=>document.activeElement.dataset.object),'SUN');
  }
  await click(pin('SGR_A'));
  assert.equal(await panel.getAttribute('role'),'dialog');
  assert.deepEqual(await pose(),before);
  await snap('centre');
  await click(panel.locator('.pin-close'));
  await panel.waitFor({state:'hidden'});
  await click('#btnFreeLabels');
  assert(!(await pin('SUN').isVisible()));
  await click('#btnFreeLabels');
  await pin('SUN').waitFor();
  await click('#btnExploreStars');
  await snap('stars');
  await click(page.locator('[data-stars="story"]'));
  assert.equal(await page.locator('.index-row').count(),4);
  await snap('filmStars');
  await click(page.locator('.index-locate').first());
  await settle();
  await page.locator('.sky-pin.is-located:visible').waitFor();
  await snap('located');
  const located=page.locator('.sky-pin.is-located:visible');
  const star=await located.getAttribute('data-object');
  await click(located);
  await page.waitForFunction(id=>E.mode==='case'&&window.__GAIA_DOKU__.hud.currentCase?.id===id&&
    !document.getElementById('curveTools').hidden,star);
  assert(!(await panel.isVisible()));
  await snap('star','case');
  await click(page.locator('#btnCloseCase'));
  await page.waitForFunction(()=>E.mode==='free'&&!E.inFlight);
  await fly('local_group');
  await snap('group');
  await click(pin('M31'));
  await snap('information');
  await click(panel.locator('.pin-fly'));
  await settle();
  const centre=[24.9841949,-18.6770778,40.4196803];
  assert(Math.hypot(...(await pose()).map((x,i)=>x-centre[i]))<6);
  await snap('arrived');
  await click(pin('M31'));
  await click(panel.locator('.pin-more'));
  await page.locator('#solarCard').waitFor();
  await page.keyboard.press('Escape');
  await page.locator('#solarCard').waitFor({state:'hidden'});
  await click('#chooseStop');
  await snap('destinations');
  await page.locator('#destSearch').fill('M31');
  assert.equal(await page.locator('#destGroups button:visible').count(),3);
  await click(page.locator('[data-stop="view:M31:pole"]'));
  await settle();
  await snap('above');
  if(mobile){
    await page.setViewportSize({width:844,height:390});
    await page.waitForTimeout(600);
    await click(pin('M31'));await snap('landscape');
    await click(panel.locator('.pin-close'));
  }
  await fly('lmc');
  await snap('clouds');
  await fly('solar');
  await snap('solar');
  const solar=page.locator('.sky-pin:visible').first();
  const start=await pose();
  await click(solar);
  assert.deepEqual(await pose(),start);
  await snap('planet');
  await click(panel.locator('.pin-close'));
  await fly('galaxy');
  await click('#chooseStop');
  await page.locator('#destSearch').fill('Small Cloud');
  await page.keyboard.press('Enter');
  await page.waitForFunction(()=>E.inFlight);
  await page.keyboard.down('w');
  await page.waitForTimeout(200);
  assert(!(await page.evaluate(()=>E.inFlight)));
  await page.keyboard.up('w');
  await fly('web');
  await snap('web');
  await click('#btnFreeSurvey');
  await page.waitForFunction(()=>E.realGalaxiesVisible&&E.realGalaxiesInfo.loaded);
  await snap('survey');
  await fly('galaxy');
  assert(!(await page.evaluate(()=>E.realGalaxiesVisible)));
  assert.equal(await page.locator('#btnFreeSurvey').getAttribute('aria-pressed'),'false');
  assert.deepEqual(errors,[]);
  console.log('Explore checks passed');
} finally {
  if(out)writeFileSync(resolve(out,'metrics.json'),JSON.stringify({errors,checks},null,2));
  await browser.close();
}
