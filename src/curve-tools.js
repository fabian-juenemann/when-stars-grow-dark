import { closestVisit } from './observations.js';
import { faintestSample } from './faintest-sample.js';
import { planSonification, playSonification } from './sonification.js';
import { MODEL_LABELS, OBSERVATIONAL_STAGES, causeName, gaiaDayToUtc } from './pk1895-data.js';
import { isActiveNucleus } from './stellar-surface.js';

// Only show an illustration when the visitor deliberately chose one or
// the case has a defined physical example. Observational labels describe
// the light curve alone. They never imply a cause.
const known = {
  'known-eclipsing-binary': 'Eclipsing binary',
  'known-planet-candidate': 'Planet candidate',
  'known-emission-star': 'Emission line star'
};
const physical = id => id && !OBSERVATIONAL_STAGES.has(id) && !id.includes('artefact')
  && (Object.hasOwn(MODEL_LABELS,id)||Object.hasOwn(known,id));
const flux = x => Number.isFinite(x) ? x.toFixed(3) + '×' : 'unavailable';
function adjacent(real,index,step,start,end){
  for(let i=index+step;i>=0&&i<real.t_day.length;i+=step){
    const t=real.t_day[i],g=real.flux_g[i];
    if(!Number.isFinite(t)||t<start||t>end)continue;
    if(Number.isFinite(g)&&g>0)return i;
  }
  return -1;
}

export function createCurveTools({$,callbacks,full,choose,getWindow,getPhase}){
  const root=$('curveTools'),compare=$('compareCurve'),detail=$('comparisonDetail');
  const caption=$('listenCaption'),hear=$('hearCurve'),prev=$('earlierVisit'),next=$('laterVisit');
  const selector=$('exampleModel'),date=$('comparisonDate'),colours=$('colourValues');
  const gaia=$('measuredValue'),model=$('modelValue'),note=$('comparisonNote');
  const faintest=$('faintestVisit'),reading=$('faintestDetail');
  let sample=null,reveal=false;
  let star=null,real=null,player=null,currentModel='',hasModels=false,showModel=false;
  let previous=-1,following=-1,selected=-1,pinned=-1,lastStart,lastEnd,example=null;
  function message(value=''){
    caption.hidden=!value;
    caption.textContent=value;
  }
  function stop(){
    if(!player)return;
    const old=player;
    player=null;
    old.stop();
    hear.textContent='Hear full curve';
    hear.setAttribute('aria-pressed','false');
    message();
  }
  function hide(){
    detail.hidden=true;
    compare.setAttribute('aria-expanded','false');
    selected=pinned=-1;
    example=null;
  }
  function closeReading(){
    reading.hidden=true;
    faintest.setAttribute('aria-expanded','false');
    reveal=false;
  }
  function setCase(item,curve,{refresh=false}={}){
    // A ground-based overlay may arrive while the visitor is reading Gaia.
    if(refresh&&item===star&&curve===real)return;
    stop();
    message();
    hide();
    closeReading();
    star=item;
    real=curve;
    currentModel='';
    root.hidden=!(star&&!star.isContext&&real?.t_day?.length&&real.flux_g&&!real.markedOnly);
    sample=root.hidden?null:faintestSample(star,real);
    faintest.hidden=!sample;
    faintest.textContent=sample?.excludedLower?'Low point':'Faintest point';
    if(root.hidden)return;
    const choices=star.hasCauses&&!star.is_artefact&&!known[star.stageType]&&!['undecided','other'].includes(star.cause_kind)&&!isActiveNucleus(star)
      ? (star.competing_models||[]).filter(m=>physical(m.id)):[];
    hasModels=choices.length>0;
    showModel=hasModels||(!star.is_artefact&&physical(star.stageType));
    selector.replaceChildren();
    selector.hidden=!hasModels;
    if(hasModels){
      const option=(id,text)=>{
        const node=selector.ownerDocument.createElement('option');
        node.value=id;
        node.textContent=text;
        selector.append(node);
      };
      option('',physical(star.stageType)?MODEL_LABELS[star.stageType]:'Choose an illustration');
      for(const m of choices)option(m.id,causeName(star,m.id));
    }
    model.parentElement.hidden=!showModel;
    model.parentElement.parentElement.classList.toggle('is-measured',!showModel);
    compare.textContent=showModel?'Compare model':'Gaia visits';
  }
  function pinnedVisit(curve,day){
    return pinned>=0&&curve===real&&Math.abs(day-real.t_day[pinned])<=1e-8?pinned:-1;
  }
  function update(phase,start,end){
    if(root.hidden)return;
    if(!reading.hidden&&(sample.day<start||sample.day>end))closeReading();
    if(detail.hidden&&pinned<0)return;
    const day=start+(end-start)*phase;
    // A published date can represent several distinct visits. Remember a
    // deliberately chosen row until the cursor leaves that exact time.
    if(pinned>=0&&(pinnedVisit(real,day)<0||real.t_day[pinned]<start||real.t_day[pinned]>end))pinned=-1;
    if(detail.hidden)return;
    const i=pinned>=0?pinned:closestVisit(real,day,start,end);
    if(i===selected&&start===lastStart&&end===lastEnd)return;
    lastStart=start;
    lastEnd=end;
    selected=i;
    previous=i<0?-1:adjacent(real,i,-1,start,end);
    following=i<0?-1:adjacent(real,i,1,start,end);
    prev.disabled=previous<0;
    next.disabled=following<0;
    example=null;
    if(i<0){
      date.textContent='No visits in view';
      gaia.textContent=model.textContent='Unavailable';
      colours.textContent='';
      note.textContent='Switch to the full curve to see more visits.';
      return;
    }
    const t=real.t_day[i],g=real.flux_g[i],error=real.flux_g_err?.[i];
    const repeated=real.t_day[i-1]===t||real.t_day[i+1]===t;
    date.textContent=gaiaDayToUtc(t)+(repeated?' · visit '+(i+1):' · d'+t.toFixed(3));
    const precision=error>0&&Number.isFinite(error)?Math.min(5,Math.max(3,1-Math.floor(Math.log10(error)))):3;
    gaia.textContent=g.toFixed(precision)+(Number.isFinite(error)&&error>0?' ± '+error.toFixed(precision):'')+'×';
    colours.textContent='Blue (BP) '+flux(real.flux_bp?.[i])+' · Red (RP) '+flux(real.flux_rp?.[i]);
    const id=currentModel||star.stageType;
    if(showModel&&physical(id)){
      const sample=callbacks.onCompareVisit?.((t-start)/(end-start),start,end);
      if(Number.isFinite(sample)&&sample>=0)example=sample;
    }
    model.textContent=example!==null?'≈ '+example.toFixed(2)+'×':hasModels?'Select below':'Unavailable';
    if(example!==null){
      note.textContent=(known[id]||causeName(star,id))+'. Scaled to the event for illustration. The measurements have not been fitted.';
    }else if(hasModels){
      note.textContent='Compare a possible cause at the same Gaia visit. The curve alone cannot establish what happened.';
    }else{
      note.textContent=star.is_artefact?'The instrument may account for the change.':'Each band is relative to its own reference level. Missing values are left out.';
    }
  }
  function seek(index){
    if(index<0||!real)return;
    stop();
    const [a,b]=getWindow();
    const t=real.t_day[index];
    if(!(t>=a&&t<=b&&b>a))return;
    const u=(t-a)/(b-a);
    pinned=index;
    callbacks.onScrubPhase(u);
    update(u,a,b);
  }
  function readPhase(){
    if(!player)return null;
    if(!callbacks.onSonificationOutput?.()||document.hidden){stop();return null}
    return player.phase();
  }
  faintest.addEventListener('click',()=>{
    if(!reading.hidden){closeReading();return}
    if(!sample||root.hidden)return;
    const {index,day}=sample;
    const [a,b]=getWindow();
    if(day<a||day>b)full();
    stop();
    message();
    hide();
    seek(index);
    if(pinned!==index)return;
    const repeated=real.t_day[index-1]===day||real.t_day[index+1]===day;
    reading.hidden=false;
    faintest.setAttribute('aria-expanded','true');
    $('faintestValue').textContent=sample.value;
    $('faintestDate').textContent=sample.date+(repeated?' · visit '+(index+1):'');
    $('faintestSummary').textContent=sample.summary;
    $('faintestGaps').textContent=sample.gaps;
    $('faintestCaution').textContent=sample.caution;
    reveal=true;
  });
  compare.addEventListener('click',()=>{
    if(!detail.hidden){hide();return}
    if(!real||root.hidden)return;
    closeReading();
    const [a,b]=getWindow();
    detail.hidden=false;
    compare.setAttribute('aria-expanded','true');
    const t=Number.isFinite(star.t_deep)&&star.t_deep>=a&&star.t_deep<=b?
      star.t_deep:a+getPhase()*(b-a);
    const i=pinned>=0?pinned:closestVisit(real,t,a,b);
    if(!player&&i>=0)seek(i);
    else update(getPhase(),a,b);
  });
  prev.addEventListener('click',()=>seek(previous));
  next.addEventListener('click',()=>seek(following));
  selector.addEventListener('change',()=>{
    const index=selected;
    stop();
    choose(selector.value);
    seek(index);
  });
  hear.addEventListener('click',()=>{
    if(player){stop();return}
    if(!real||root.hidden)return;
    const route=callbacks.onSonificationOutput?.();
    if(!route){
      const mix=callbacks.onGetAudioMix?.();
      message(!mix?.enabled||!mix.sfxEnabled||!mix.sfx
        ?'Turn on sound and effects to hear the measurements.'
        :'Wait for the narration to finish, then try again.');
      return;
    }
    const plan=planSonification(real);
    if(!plan)return;
    full();
    player=playSonification(plan,route,()=>{
      if(player){
        stop();
        callbacks.onListenCursor?.(1);
      }
    });
    if(!player){message('Sound is unavailable. Try again after enabling audio.');return}
    callbacks.onListenCursor?.(0);
    hear.setAttribute('aria-pressed','true');
    hear.textContent='Stop listening';
    message('Brighter visits sound higher. '+plan.pointCount+' Gaia readings form '+plan.notes.length+' notes. Closely spaced visits share a note.');
  });
  document.addEventListener('visibilitychange',()=>{if(document.hidden)stop()});
  return {
    setCase,stop,update,readPhase,pinnedVisit,
    markerFor(curve){return !reading.hidden&&curve===real?sample:null},
    revealMarker(fraction){
      // Run once after drawing the new zoom window. Keep the point and the
      // focused button visible, with as much of the explanation as fits.
      if(!reveal)return;
      reveal=false;
      const scroller=root.closest('.drawer-scroll');
      const plot=$('lcCanvas').getBoundingClientRect();
      const top=scroller.querySelector('.drawer-top').getBoundingClientRect().bottom+4;
      const bottom=scroller.getBoundingClientRect().bottom-5;
      const point=plot.top+fraction*plot.height;
      const last=reading.getBoundingClientRect().bottom;
      const limit=last-plot.top<=bottom-top?plot.top:point-14;
      scroller.scrollTop+=Math.max(faintest.getBoundingClientRect().bottom-bottom,
        Math.min(Math.max(0,last-bottom),limit-top));
    },
    setModel(id){
      if((id||'')===currentModel)return;
      stop();
      currentModel=id||'';
      if(hasModels)selector.value=physical(currentModel)?currentModel:'';
      selected=-1;example=null;
    },
    get isPlaying(){return !!player},
    get isComparing(){return !root.hidden&&!detail.hidden},
    get visitIndex(){return detail.hidden?pinned:selected},
    get example(){return example}
  };
}
