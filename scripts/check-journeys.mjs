// Run npm run preview in a separate terminal. Each journey starts afresh.
import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
import { catalogueJourney } from './journey-catalogue.mjs';
import { controlJourney } from './journey-controls.mjs';
import { galaxyJourney } from './journey-galaxies.mjs';
import { openingJourney } from './journey-opening.mjs';
import { guideJourney } from './journey-guide.mjs';
import { readingJourney } from './journey-reading.mjs';
import { scaleJourney } from './journey-scales.mjs';
import { starJourney } from './journey-stars.mjs';
import { webJourney } from './journey-web.mjs';

const choices={opening:openingJourney,guide:guideJourney,web:webJourney,galaxies:galaxyJourney,catalogue:catalogueJourney,
  controls:controlJourney,reading:readingJourney,scales:scaleJourney,stars:starJourney};
const args=process.argv.slice(2);
const touch=args.includes('--touch');
const url=new URL(args.find(q=>q.startsWith('http'))||'http://127.0.0.1:4184/');
assert(url.protocol==='http:'&&['127.0.0.1','[::1]','localhost'].includes(url.hostname));
const cases=args.filter(q=>q!=='--touch'&&!q.startsWith('http'));
if(!cases.length)cases.push('web');
for(const name of cases)assert.ok(Object.hasOwn(choices,name),'Unknown journey '+name);
const viewport=touch?{width:393,height:852}:{width:1280,height:720};
const browser=await chromium.launch({channel:'chrome',headless:true,
  args:['--disable-background-networking','--enable-gpu','--autoplay-policy=user-gesture-required']});
try {
  for(const name of cases) {
    const page=await browser.newPage({viewport,deviceScaleFactor:touch?2:1,isMobile:touch,hasTouch:touch});
    page.setDefaultTimeout(30000);
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    page.on('console',m=>{if(/Shader Error|INVALID_(VALUE|ENUM|OPERATION)/.test(m.text()))errors.push(m.text())});
    await page.route('**/*',route=>{
      const u=new URL(route.request().url());
      return u.origin===url.origin||['data:','blob:'].includes(u.protocol)?route.continue():route.abort();
    });
    try {
      const entry=new URL(url);
      entry.searchParams.set('intro',name==='opening'?'1':'0');
      await page.goto(entry.href,{waitUntil:'domcontentloaded'});
      await page.locator(name==='opening'?'#prologue':'#btnStartExplore').waitFor();
      if(name!=='opening')await page.waitForFunction(()=>window.__GAIA_DOKU__);
      const result=await choices[name](page,async()=>{});
      assert.deepEqual(errors,[]);
      console.log(JSON.stringify({name,viewport,result}));
    }finally{await page.close()}
  }
}finally{await browser.close()}
