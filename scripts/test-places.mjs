// Offline check of the Places dialogue, catalogue interface and destinations.
// Run with node scripts/test-places.mjs. No GPU or network is required.
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import assert from 'node:assert/strict';
const mapping = registerHooks({
  resolve(name, context, next) {
    if (!name.startsWith('/saltkit/')) return next(name, context);
    const url = new URL('../../salt-engine/' + name.slice(9), import.meta.url);
    return { url:url.href, shortCircuit:true };
  }
});
const vText = path => readFileSync(new URL('../'+path,import.meta.url),'utf8').replace(/\r/g,'');
globalThis.window={};
const {SOLAR_INFO}=await import('../src/solar-info.js');
const {ESA_CONTEXT}=await import('../src/esa-context.js');
const {DEEP_SKY_NEBULAE}=await import('../src/scene-nebulae.js');
const src=vText('src/destinations.js'),hud=vText('src/hud.js');
const functions=['topics','paths','sectionsFor','prepareRow','request','includes'];
const {topics,paths,sectionsFor,prepareRow,request,includes}=Function('DEEP_SKY_NEBULAE',
  src.slice(src.indexOf('const groups='),src.indexOf('const $='))+'return {'+functions.join(',')+'}')(DEEP_SKY_NEBULAE);
const missionMatch=hud.match(/const MISSIONS_LIST = (\[[\s\S]*?\n  \]);/);
const missions=Function('return '+missionMatch[1])();
const sections=sectionsFor(missions,ESA_CONTEXT,SOLAR_INFO);
const rows=sections.flatMap(([section,entries])=>entries.map(e=>prepareRow(e,section)));
const keys=rows.map(r=>r.key);
assert.equal(keys.length,new Set(keys).size);
for(const path of Object.values(paths))for(const key of path)assert.ok(keys.includes(key),key);
const result=(input,topic='')=>rows.filter(r=>includes(r,request(input,topic))).map(r=>r.key);

assert.equal(topics.length,12);
for(const [id,title,,words] of topics){
 const byButton=result('',id);
 assert.ok(byButton.length,title);
 for(const synonym of [title,...words.split('|')])assert.deepEqual(result(synonym),byButton,synonym);
}
assert.equal(result('Moons').length,21);
assert.equal(result('black holes').length,27);
assert.equal(result('stars')[0],'star_index');
assert.equal(result('planets').length,10);
assert.equal(result('nebula').length,10);
assert.deepEqual(result('M31'),['view:M31','view:M31:pole','view:M31:edge']);
assert.deepEqual(result('M1'),['nebula:M1_CRAB']);
assert.deepEqual(result('M 42'),['nebula:M42_ORION']);
assert.deepEqual(result('BH 2'),['case:GAIA_BH2']);
assert.deepEqual(result('Gaia BH1'),['case:GAIA_BH1']);
assert.deepEqual(result('Jupiter moons'),['io','europa','ganymede','callisto']);
assert.deepEqual(result('dwarf planets'),['pluto','ceres']);
assert.deepEqual(result('asteroids'),['ceres','bennu']);
assert.deepEqual(result('gas giants'),['jupiter','saturn']);
assert.deepEqual(result('red planet'),['mars']);
assert.deepEqual(result('mquasar'),['catalogue:quasars']);
assert.deepEqual(result('NGC 147'),['view:NGC147']);
assert.deepEqual(result('Small Cloud'),['view:SMC']);
assert.deepEqual(result('Small Cloudzz'),[]);
assert.equal(result('star nursery').length,3);
const cosmic=vText('src/scene-cosmic.js'),engine=vText('src/engine.js'),solar=vText('src/scene-solar.js');
const cosmicStops=Function('return '+engine.match(/const COSMIC_STOPS = (new Set\(\[[\s\S]*?\]\));/)[1])();
const clusters=cosmic.slice(cosmic.indexOf('const COSMIC_LANDMARKS = ['),cosmic.indexOf('];',cosmic.indexOf('const COSMIC_LANDMARKS = [')));
let supported=0;
for(const key of keys) {
 if(key.startsWith('catalogue:')){
   assert.ok(['quasars','all','active','spirals','irregulars','ellipticals','lenticulars'].includes(key.slice(10)),key);
 }else if(key.startsWith('CL_')){
   assert.ok(clusters.includes("'"+key.slice(3)+"'"),key);assert.ok(SOLAR_INFO[key],key);
 }else if(key.startsWith('view:')){
   assert.ok(['LMC','SMC','M31','M33','M32','M110','NGC147','NGC185','SGR_D','FORNAX_D','SCULPTOR_D'].includes(key.split(':')[1]),key);
 }else if(key.startsWith('case:')||key.startsWith('nebula:')){
   assert.ok(ESA_CONTEXT.find(o=>o.id===key.split(':')[1]&&!o.nonClickable),key);
 }else if(!cosmicStops.has(key)&&!['notes','film_stars','star_index','sgr_a','alpha_cen','giants','solar','gaia','earth'].includes(key)){
   assert.ok(SOLAR_INFO[key],key);
   assert.ok(solar.includes("'"+key+"'")||missions.some(m=>m.id===key),key);
 }
 supported++;
}
console.log('Verified',supported,'routes and',topics.length,'groups');

const {neighbourView}=await import('../src/local-group.js');
for(const key of keys.filter(k=>k.startsWith('view:'))){
 const [,id,side]=key.split(':');
 for(const aspect of [390/844,1810/900])assert.ok(neighbourView(id,aspect,side),key);
}
const chart=vText('src/chart-controls.js');
assert.match(chart,/export function openGalaxyCatalogue/);
for(const key of keys.filter(k=>k.startsWith('catalogue:')&&k!=='catalogue:all')){
 assert.ok(chart.includes("['"+key.slice(10)+"',"),key);
}

const nodes=new Map();
class Box{
 constructor(tag='div',id=''){
   this.tag=tag;this.listeners={};this.dataset={};this.attr={};this.children=[];this.hidden=false;
   this.textContent='';this.value='';this.open=false;this.id=id;if(id)nodes.set(id,this);
 }
 set innerHTML(html){
   for(const k of ['previousStop','chooseStop','nextStop'])new Box('button',k);
 }
 appendChild(n){this.children.push(n);n.parent=this}
 setAttribute(k,v){this.attr[k]=v}
 removeAttribute(k){delete this.attr[k]}
 addEventListener(k,f){(this.listeners[k]||=[]).push(f)}
 querySelector(k){return this.span||=new Box('span')}
 focus(){globalThis.document.activeElement=this}
 showModal(){this.open=true}close(){this.open=false}
 send(event,e={}){for(const fn of this.listeners[event]||[])fn({target:this,preventDefault(){},...e})}
 closest(){return this}
}
const markup=vText('index.html');
for(const id of ['destinations','destSearch','destBrowse','destGroups','destKinds','destKindsTitle','destHelp','destAll','destReturn','destEmpty','destTitle','openNotes','closeDestinations']){
 assert.ok(markup.includes('id="'+id+'"'),id);
 new Box('div',id);
}
globalThis.document={getElementById:id=>nodes.get(id),createElement:t=>new Box(t)};
globalThis.matchMedia=()=>({matches:false});
const visited=[];
const marker={dismiss(){}},nav={onFreeStop:k=>visited.push(k),onWarpToCase:k=>visited.push('case:'+k)};
const choose=Function('callbacks','markers','evidence','starIndex','openGalaxyCatalogue','$',
 'return '+hud.match(/const chooseFreeStop = (key => \{[\s\S]*?\n  \});/)[1])(nav,marker,{notes(){visited.push('notes')}},{open(){visited.push('star_index')}},(k,n)=>{assert.equal(n.id,'chooseStop');visited.push('catalogue:'+k)},id=>nodes.get(id));
const {createDestinations}=await import('../src/destinations.js');
const navUI=createDestinations(new Box(),missions,choose,ESA_CONTEXT,SOLAR_INFO);
const get=k=>nodes.get(k),type=v=>{get('destSearch').value=v;get('destSearch').send('input')};
const visible=()=>get('destGroups').children.filter(s=>!s.hidden).flatMap(s=>s.children.filter(x=>x.dataset.stop&&!x.hidden));
const show=()=>get('chooseStop').send('click');
const enter=()=>get('destSearch').send('keydown',{key:'Enter'});
const clickItem=b=>get('destGroups').send('click',{target:b});
navUI.set('discover','cosmic');show();
assert.equal(get('destKinds').children.length,12);
for(const button of get('destKinds').children){
 button.send('click');
 assert.deepEqual(visible().map(n=>n.dataset.stop),result('',button.dataset.kind));
 assert.equal(document.activeElement,get('destAll'));
 assert.ok(get('destKinds').hidden&&!get('destReturn').hidden);
 get('destAll').send('click');
 assert.equal(document.activeElement,button);
 assert.ok(!get('destKinds').hidden&&get('destReturn').hidden);
}
for(const [query,target] of [['Quasare','catalogue:quasars'],['mquasar','catalogue:quasars'],['stars','star_index'],['Gaia BH1','case:GAIA_BH1'],['M31','view:M31'],['Earth','earth_solar'],['Sun','sun'],['Moon','moon']]){
 show();type(query);enter();assert.equal(visited.at(-1),target,query);
}
show();type('invalid target');assert.equal(visible().length,0);assert.ok(!get('destEmpty').hidden);
get('destinations').send('cancel');assert.ok(!get('destKinds').hidden);
for (const row of rows) {
 show();
 if(row.key==='notes'){get('openNotes').send('click')}
 else{
   if(row.types.length) get('destKinds').children.find(b=>b.dataset.kind===row.types[0]).send('click');
   const b=visible().find(b=>b.dataset.stop===row.key);
   assert.ok(b,row.key);clickItem(b);
 }
 assert.equal(visited.at(-1),row.key);
 assert.equal(get('destinations').open,false);
}
console.log('All 144 buttons route through HUD, Enter, returning, no hits and focus passed');

mapping.deregister();
