import { openGalaxyObservation } from './galaxy-observation.js';
import { lightTravel } from './light-travel.js';
import { LENS_FIELDS, openLensObservation } from './lens-observation.js';
import { openPlanckWindow } from './planck-window.js';
import { createFieldNotes } from './field-notes.js';
import { createReading } from './reading.js';
import { skyReading } from './sky-reading.js';
import { describeStellarSurface, stellarSurfaceSource } from './stellar-surface.js';
import { studyReading } from './study-reading.js';

export function createEvidence({resolveLc,caseInfo,openStars,look,renderModel,painted=()=>false}){
  const $=id=>document.getElementById(id);
  const notes=createFieldNotes({
    onDirection:row=>{close();look(row)},
    onStars:()=>{close();openStars()}
  });
  const reader=createReading({onFieldNotes:button=>notes.open(button)});
  let solar=null,nebula=null,scale=null,star=null,shown=null;
  const read=(button,data)=>{shown=data;return reader.open(button,data)};

  function close(){
    $('galaxyObservation')?.close();
    $('lensObservation')?.close();
    $('planckWindow')?.close();
    notes.close();
    reader.close();
  }
  function forStar(obj,focus){
    if(!obj)return null;
    const {giant,alpha,model}=focus||{};
    const title=obj.shortName||obj.publicId;
    if(obj.isScaleGiants&&giant)return sky(giant.id,giant.name);
    if(obj.isAlphaCen){
      return sky('ALPHA_CEN',alpha?.name||'Alpha Centauri',{focus:alpha?.key||'full'});
    }
    if(obj.isContext)return sky(obj.id,obj.publicId||title,obj);
    const data=studyReading(obj,{real:resolveLc(obj),model,listening:true});
    if(data&&!obj.is_artefact){
      const text=describeStellarSurface(obj);
      const source=stellarSurfaceSource(obj);
      if(text)data.sections.push({heading:'What the light reveals',text});
      if(source&&!data.sources.some(s=>s.url===source.url))data.sources.push(source);
    }
    return data?{title,...data}:null;
  }
  const neighbour=id=>typeof id==='string'?id.match(/^(?:view:)?(LMC|SMC|M31|M33)(?::(?:pole|edge))?$/)?.[1]:null;
  // One of the four neighbour galaxies whose measured map is not on screen.
  function standIn(id){
    const host=neighbour(id);
    return !!host&&painted(host);
  }
  function sky(id,title,info){
    const data=skyReading(id,standIn(id)?{...info,painted:true}:info);
    const lens=LENS_FIELDS.find(field=>field.id===id);
    const light=lightTravel(id);
    if(data&&light){
      data.sections=[...data.sections,{heading:light.heading,text:light.text}];
      data.sources=[...data.sources];
      for(const src of light.sources)if(!data.sources.some(s=>s.url===src.url))data.sources.push(src);
    }
    const host=neighbour(id);
    const offer=(host==='M31'||host==='M33')&&renderModel?{id:'openGalaxyField',label:'Compare the photograph and model',
      open:button=>openGalaxyObservation(host,button,renderModel)}:lens?{id:'openLensField',label:'See the '+lens.instrument+' image',open:button=>openLensObservation(id,button)}:id==='cmb'||id==='observable'||id==='horizon'?
      {id:'openPlanckField',label:'Explore Planck temperature readings',open:openPlanckWindow}:null;
    return data&&title?{title,...data,offer,host,painted:standIn(id),proxima:info?.focus==='pb',again:()=>sky(id,title,info)}:null;
  }
  function openScale(button){
    if(scale?.row){notes.open(button,{collection:'landmarks',query:'#'+scale.row.rank});return true;}
    if(scale){read(button,sky(scale.id,scale.title));return true;}
    return false;
  }
  $('readNebula').addEventListener('click',e=>read(e.currentTarget,nebula));
  $('seeLens').addEventListener('click',e=>openLensObservation(e.currentTarget.dataset.field,e.currentTarget));
  $('readSolar').addEventListener('click',e=>read(e.currentTarget,solar));
  $('readCase').addEventListener('click',e=>read(e.currentTarget,forStar(star,caseInfo())));
  $('scaleRibbon').addEventListener('click',e=>openScale(e.currentTarget));
  return {
    close,
    notes:button=>notes.open(button),
    hasScale:()=>!!scale,
    openScale,
    // The map of a neighbour galaxy has arrived or failed while its text may be open. Only a new text is written again.
    renew(id){
      if(shown?.host===id&&shown.painted!==standIn(id)&&reader.isOpen())reader.refresh(shown=shown.again());
    },
    // Another view of Proxima b, or the arrival of its maps, changes the open text as well.
    renewProxima(){
      if(!shown?.proxima||!reader.isOpen())return;
      const next=shown.again(),words=data=>JSON.stringify([data.intro,data.sections]);
      if(words(next)!==words(shown))reader.refresh(shown=next);
    },
    setCase(obj,film,scene){
      star=film?null:obj;
      const data=forStar(star,caseInfo());
      $('caseEvidence').hidden=!data;
      $('caseIntro').textContent=star&&!star.isContext?data?.intro||'':'';
      $('watchCase').hidden=!star||!scene;
    },
    setSolar(id,title,substitute=''){
      solar=sky(id,title);
      if(solar&&substitute&&!standIn(id))solar.sections=[{heading:'What is missing',text:substitute},...solar.sections];
      $('readSolar').hidden=!solar;
      const button=$('seeLens'),lens=LENS_FIELDS.find(field=>field.id===id);
      button.hidden=!lens;button.dataset.field=lens?id:'';
      if(lens)button.textContent='See the '+lens.instrument+' image';
    },
    setNebula(item){
      nebula=sky(item.id,item.publicId);$('readNebula').hidden=!nebula;
    },
    setScale(id,title,row){
      // Written again when it is opened, because a map may have arrived by then.
      scale=row?{row}:sky(id,title)&&{id,title};
      const button=$('scaleRibbon');
      button.disabled=!scale;
      button.title=scale?(row?'Return to field notes':'How we know'):'';
      button.setAttribute('aria-label',title+(scale?'. '+button.title:''));
    },
    pin(id,item,title,button){
      const data=item?.source_id&&!item.isContext?forStar(item):sky(id,title,item);
      return data&&read(button,data);
    },
    starIntro:obj=>studyReading(obj)?.intro||''
  };
}
