import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { decodeSurvey } from '../src/survey-catalogue.js';
import { attachSurvey,createSurveyField } from '../src/survey-field.js';
import { Scene, PointsMaterial } from 'three';
const file=name=>readFileSync(new URL('../assets/cosmos/real-'+name+'.bin',import.meta.url));
const ab=b=>b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength);
const galaxies=file('galaxies'),clusters=file('clusters');
const digest=b=>createHash('sha256').update(b).digest('hex');

test('Frozen RGAL file, survey provenance, morphology flags and storage',()=>{
  assert.equal(digest(galaxies),'0da4256d596c9e2e3094232f88c6b9e858e9bdd6e91ada7ec3bc456c3081219b');
  const bytes=ab(galaxies);
  const a=decodeSurvey(bytes,'RGAL');
  assert.equal(a.data.buffer,bytes);
  assert.equal(a.count,97319);
  assert.deepEqual(a.counts,[871,43448,24000,21000,8000]);
  assert.equal(a.earlyTypes,11761);
  const p=attachSurvey(a.data,a.stride,new PointsMaterial(),-8);
  const attrs=p.geometry.attributes;
  assert.equal(attrs.aPacked.data,attrs.position.data);
  assert.equal(attrs.position.count,a.count);
  assert.equal(attrs.position.data.array.byteLength,a.count*8);
  for(let i=0;i<a.count;i++){
    const v=attrs.aPacked.getX(i)&65535;
    assert.equal(v,galaxies.readUInt16LE(i*8+22));
    assert(Math.abs(attrs.position.getX(i)-galaxies.readInt16LE(i*8+16)/32767)<1e-6);
  }
  p.geometry.dispose();p.material.dispose();
});
test('RCLU coordinates include the Virgo field and retain the high byte',()=>{
  assert.equal(digest(clusters),'f02f38b9fd2b6de47c74c78728f064f272aae51463ac1d197f902cc856c914f7');
  const a=decodeSurvey(ab(clusters),'RCLU');
  assert.equal(a.count,1743);
  assert.equal(a.data.byteLength,1743*12);
  let nearest=Infinity,ones=0;
  for(let k=0;k<a.data.length;k+=6){
    const s=600/32767;
    nearest=Math.min(nearest,Math.hypot(a.data[k]*s+3.8,a.data[k+1]*s-56.7,a.data[k+2]*s+15.3));
    if((a.data[k+5]>>8)===1)ones++;
  }
  assert(nearest<.07);assert.equal(ones,264);
});
test('Reject empty, malformed, truncated or mixed snapshots',()=>{
  for(const [b,key] of [[galaxies,'RGAL'],[clusters,'RCLU']]){
    for(const n of [0,11,16,b.length-1])assert.throws(()=>decodeSurvey(ab(b.subarray(0,n)),key),RangeError);
    for(const byte of [0,4,8,12]){
      const buf=ab(b);new Uint8Array(buf)[byte]^=1;
      assert.throws(()=>decodeSurvey(buf,key),RangeError);
    }
    assert.throws(()=>decodeSurvey(ab(b),key==='RGAL'?'RCLU':'RGAL'),RangeError);
  }
  const bytes=ab(galaxies);
  new Uint8Array(bytes)[22]=7;
  assert.throws(()=>decodeSurvey(bytes,'RGAL'),RangeError);
});

test('only the fully local view skips the verified initial CF4 run',async t=>{
  let bytes=galaxies;
  t.mock.method(globalThis,'fetch',async url=>new Response(url.includes('clusters')?clusters:bytes));
  for(const firstOther of [871,4,0]){
    bytes=Buffer.from(galaxies);
    // Keep every record and header intact while moving a 2MRS row forward.
    galaxies.copy(bytes,16+firstOther*8,16+871*8,16+872*8);
    galaxies.copy(bytes,16+871*8,16+firstOther*8,16+(firstOther+1)*8);
    const scene=new Scene(),layer=createSurveyField(scene,'./');
    t.after(()=>layer.dispose());
    await layer.ensure();
    const [sources,groups]=scene.children;
    const packed=sources.geometry.attributes.position.data;
    assert.equal(layer.status.cf4,871);
    for(const [pure,local] of [[false,1],[true,1],[false,1],[false,.99999],[false,0],[true,0]]){
      layer.draw(pure?1704:720,1,pure||local<1?1:0,pure,local);
      const start=!pure&&local===1?firstOther:0;
      assert.deepEqual(sources.geometry.drawRange,{start,count:97319-start});
      assert.equal(sources.geometry.attributes.aPacked.data,packed);
      assert.equal(sources.material.uniforms.uSurvey.value,Number(pure));
      assert.equal(sources.material.uniforms.uLocal.value,local);
      assert.equal(groups.visible,pure||local<1);
      assert.equal(groups.geometry.attributes.position.count,1743);
    }
    layer.draw(720,0,0,false,1);
    assert.ok(!sources.visible&&!groups.visible);
  }
});

test('scale changes reverse continuously, finish exactly and never persist into Survey Only',async t=>{
  const scene=new Scene(),layer=createSurveyField(scene,'./');
  t.after(()=>layer.dispose());
  t.mock.method(globalThis,'fetch',async url=>new Response(url.includes('clusters')?clusters:galaxies));
  assert.equal(layer.compression(true,true,0),1);
  await layer.ensure();
  const [sources,groups]=scene.children;
  const sample=(compressed,ms,pure=false)=>{
    const weight=layer.compression(compressed,!pure,ms);
    // At radius 77 the full radial weight applies to the scale transition.
    layer.draw(720,1,pure?1:weight,pure,1-weight);
    return weight;
  };
  assert.equal(sample(false,0),0);
  assert.equal(layer.changingScale,false);
  assert.equal(sample(true,10),0);
  assert.equal(layer.changingScale,true);
  assert.equal(sample(true,160),.15625);
  assert.equal(sample(true,310),.5);
  assert.equal(sample(false,310),.5);
  assert.equal(sample(false,610),.25);
  assert.equal(groups.visible,true);
  assert.equal(sources.geometry.drawRange.start,0);
  assert.equal(sample(false,910),0);
  assert.equal(layer.changingScale,false);
  assert.equal(groups.visible,false);
  assert.equal(sources.geometry.drawRange.start,871);
  assert.equal(sample(true,930),0);
  assert.equal(sample(true,1530),1);
  assert.equal(layer.changingScale,false);
  assert.equal(sample(false,1560),1);
  // With reduced motion the scale changes once, and nothing asks for further frames.
  const calm=createSurveyField(new Scene(),'./',{reducedMotion:()=>true});
  t.after(()=>calm.dispose());
  await calm.ensure();
  assert.equal(calm.compression(false,true,0),0);
  assert.equal(calm.compression(true,true,10),1);
  assert.equal(calm.changingScale,false);
  assert.equal(sample(true,1600,true),1);
  assert.equal(layer.changingScale,false);
  assert.equal(sources.geometry.drawRange.start,0);
  assert.equal(sample(false,1601),0);
  assert.equal(layer.changingScale,false);
});

test('Failures are visible, retries explicit and disposal idempotent',async t=>{
  const scene=new Scene(),layer=createSurveyField(scene,'./');
  let fail=true;
  const responses=t.mock.method(globalThis,'fetch',async url=>new Response(fail?'bad':url.includes('clusters')?clusters:galaxies));
  t.mock.method(console,'warn',()=>{});
  await layer.ensure();
  assert(layer.status.failed&&!layer.status.loaded);
  fail=false;
  await layer.ensure();assert.equal(responses.mock.callCount(),2);
  await layer.ensure(true);assert(layer.status.loaded&&!layer.status.failed);
  assert.equal(layer.status.bytes,799468);
  layer.draw(720,1,1,true,0);
  assert.equal(scene.children.length,2);
  assert(scene.children.every(p=>p.visible));
  layer.dispose();layer.dispose();
  assert.equal(scene.children.length,0);
  const late=createSurveyField(scene,'./'),pending=late.ensure();
  late.dispose();await pending;
  assert.equal(scene.children.length,0);
});
