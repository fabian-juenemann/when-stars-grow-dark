// Exercise public controls in the compiled local build with the installed browser.
import {chromium} from 'playwright-core';
import assert from 'node:assert/strict';
import {mkdirSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import sharp from 'sharp';
import { inFlight, press } from './quiet-edges.mjs';
const out=resolve(process.argv.slice(2).find(q=>!/^(-|http)/.test(q)));
mkdirSync(out,{recursive:false});
const mobile=process.argv.includes('--touch'),old=process.argv.includes('--before');
const sample=process.argv.includes('--motion'),all=process.argv.includes('--all');
const portrait=mobile&&!process.argv.includes('--wide');
const viewport=portrait?{width:393,height:852}:mobile?{width:844,height:390}:{width:1280,height:720};
const host=(process.argv.find(q=>/^http:\/\/(127\.0\.0\.1|localhost):/.test(q))||'http://127.0.0.1:4184').replace(/\/$/,'');
const report={viewport,mobile,old,sample,shots:[],errors:[],failures:[]};
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--disable-background-networking','--enable-gpu','--autoplay-policy=user-gesture-required','--disk-cache-size=16777216']});
try {
 const page=await browser.newPage({viewport,deviceScaleFactor:mobile?2:1,isMobile:mobile,hasTouch:mobile,
  ...(mobile?{userAgent:'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 Version/18.5 Mobile/15E148 Safari/604.1'}:{})});
 page.setDefaultTimeout(16000);
 page.on('pageerror',err=>report.errors.push(err.message.slice(0,200)));
 page.on('console',m=>{if(m.type()==='error'||/Shader Error|INVALID_/.test(m.text()))report.errors.push(m.text().slice(0,200))});
 await page.route('**/*',route=>{
   const url=new URL(route.request().url());
   return url.origin===host||['data:','blob:'].includes(url.protocol)?route.continue():route.abort();
 });
 const click=selector=>press(page,selector,css=>{
   const b=page.locator(css).first();
   return mobile?b.tap():b.click();
 });
 const expect=(ok,what)=>{if(!ok)report.failures.push(what)};
 const shot=async(name,mode='free')=>{
   const data=await page.evaluate(()=>{
     const c=E.camera;
     const pin=[...document.querySelectorAll('.sky-pin:not([hidden])')].filter(el=>el.offsetWidth>0);
     return {mode:E.mode,domain:E.freeDomain,pos:c.position.toArray(),forward:c.getWorldDirection(c.position.clone()).toArray(),fov:c.fov,flight:E.inFlight,
       label:document.querySelector('#chooseStop span')?.textContent,pins:pin.length,stars:pin.filter(b=>b.classList.contains('is-star')).length,
       selected:pin.some(b=>b.classList.contains('is-located')),gl:E.renderer.getContext().getError(),gpu:E.stage.stats.lastGpu};
   });
   const png=await page.screenshot({path:resolve(out,name+'.png'),scale:'css'});
   const {width:w,height:h}=viewport;
   const pixels=await sharp(png).extract({left:Math.floor(w*.32),top:Math.floor(h*.32),width:Math.floor(w*.36),height:Math.floor(h*.36)}).greyscale().raw().toBuffer();
   let covered=0,light=0;
   for(const p of pixels){if(p>12)covered++;light+=p}
   const item={name,...data,bright:covered/pixels.length,mean:light/pixels.length};
   report.shots.push(item);
   console.log(name,data.mode,data.label,Math.hypot(...data.pos).toFixed(3),'stars',data.stars,'brightness',item.mean.toFixed(2));
   expect(!data.gl,name+' GL');expect(data.mode===mode,name+' mode');return item;
 };
 const settle=async()=>{await page.waitForFunction(()=>!E.inFlight);await page.waitForTimeout(620)};
 const go=async(key,name,steps=0)=>{
   await click('#chooseStop');
   await click('#destGroups [data-stop="'+key+'"]');
   if(sample&&steps)for(let i=1;i<=steps;i++){
     await page.waitForTimeout(320);
     if(!await page.evaluate(()=>E.inFlight))break;
     await shot(name+'-'+i);
   }
   await settle();return await shot(name);
 };
 await page.goto(host+'/index.html?intro=0',{waitUntil:'commit'});
 await page.waitForFunction(()=>window.__GAIA_DOKU__&&!document.body.classList.contains('loading'),null,{timeout:85000});
 await page.evaluate(()=>{window.E=window.__GAIA_DOKU__.engine});
 await click('#btnStartExplore');
 await page.waitForFunction(()=>E.mode==='free');
 await inFlight(page);
 await settle();await shot('start');
 await go('galaxy','disc',7);
 const outer=await go('observable','universe',8);
 expect(outer.bright>.33,'Outer sky barely visible');
 await click('#btnExploreStars');
 await click('[data-stars="story"]');
 await click('.index-open');
 await page.waitForFunction(()=>E.mode==='case');
 await page.waitForTimeout(520);await shot('star','case');
 await page.keyboard.down('s');
 try{await page.waitForFunction(()=>E.mode!=='case')}finally{await page.keyboard.up('s')}
 await settle();const back=await shot('exit');
 expect(Math.hypot(...back.pos)<2.4&&back.selected,'Exit failed to frame star');
 await go('view:SGR_D','sagittarius',6);
 await go('view:M32','m32');
 await go('view:FORNAX_D','fornax');
 await go('sun_gal','sun');
 await go('solar_sky','sky');
 if(old){
   await page.evaluate(()=>E.warpToCase('M42_ORION'));
   await page.waitForTimeout(1800);await shot('orion');
 }else{
   await go('nebula:M42_ORION','orion',4);
   if(all){
     const entries=await page.locator('#destGroups button').evaluateAll(nodes=>nodes.map(b=>b.dataset.stop).filter(k=>k.startsWith('nebula:')||k.startsWith('view:')));
     await page.emulateMedia({reducedMotion:'reduce'});
     for(const id of entries)await go(id,'visit-'+id.replaceAll(':','_'));
   }
 }
 assert.deepEqual(report.errors,[]);
 if(!old)assert.deepEqual(report.failures,[]);
}finally{
 writeFileSync(resolve(out,'navigation.json'),JSON.stringify(report,null,2));
 await browser.close();
}
