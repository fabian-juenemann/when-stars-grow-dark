// A direct route to every inspectable Gaia source, independently of the Map layer.
import { starThumbnail } from './stellar-preview.js';
import { isActiveNucleus } from './stellar-surface.js';
import { filmRows } from './star-facts.js';

const PAGE_SIZE=24;
const LAST_STAR='wsdg.lastStar';
// Existing showcase entries, in a fixed order. The film has its own filter.
const SUGGESTIONS=[10,32,13,11,30];
const CHANGES=[
  ['single-dip','One dip','One dip','once'],
  ['repeated-dips','Repeated dips','Two or more dips','again several multiple repeats repeatedly'],
  ['brightening','Brighter','Grew brighter','brightening brightened rises rising'],
  ['long-fade','Long fades','Long fades','fading faded slowly'],
  ['box-dip','Flat dips','Dips with a flat bottom','flat bottomed'],
  ['complex-dips','Uneven dips','Dips with uneven shapes','irregular complex'],
  ['other-dips','Other dips','Dips in other reference cases','benchmark examples'],
  ['instrument-artefact','Possible errors','Possible measurement errors','artefacts artifacts instrumental']
];
// The three reference cases have their own stage, without a shape label.
const pattern=s=>s.is_artefact?'instrument-artefact':
  s.stageType?.startsWith('known-')&&s.event_sign==='dip'?'other-dips':
  s.plain_en&&s.stageType==='complex-dips'?'repeated-dips':s.stageType; // with a report the stage only says that there was more than one dip
const key=s=>String(s.source_id||s.id);
const name=s=>(s.isShowcase&&s.shortName)||s.publicId||key(s);
const format=n=>n.toLocaleString('en-GB');
const normalise=value=>value.toLowerCase().replace(/['\u2019]/g,'').replace(/[-_\s]+/g,' ').trim();

function text(tag,value,cls){
  const el=document.createElement(tag);
  el.textContent=value;
  if(cls)el.className=cls;
  if(tag==='button')el.type='button';
  return el;
}

// Keep the first five fixed. Interleave other named examples with the wider
// catalogue, retaining the relative order within each source list.
export function createStarBrowse(stars,film=new Map()){
  const picks=[],named=[],other=[];
  for(const s of stars){
    const rank=s.isShowcase&&!film.has(key(s))?s.plain_en?s.map_order??-1:SUGGESTIONS.indexOf(s.showcase_index):-1;
    if(rank>=0&&!picks[rank])picks[rank]=s;
    else if(s.isShowcase)named.push(s);
    else other.push(s);
  }
  const rows=picks.filter(Boolean),suggestions=new Set(rows);
  for(let i=0;i<Math.max(named.length,other.length);i++){
    if(other[i])rows.push(other[i]);
    if(named[i])rows.push(named[i]);
  }
  // When someone asks for a particular pattern, surface less familiar stars
  // first. The same objects are used for opening and locating the source.
  const groups=new Map(CHANGES.map(([code,label,full,words])=>[code,{
    label,stars:[],terms:['Gaia DR4',label,full,words,
      code==='brightening'||code==='instrument-artefact'?'':'dips drops dimmed dimmer fainter dimming'
    ].join(' ')
  }]));
  for(const part of [other,named,picks]){
    for(const s of part)if(s)groups.get(pattern(s))?.stars.push(s);
  }
  return {rows,suggestions,groups,search:createSearch(film,groups)};
}

// Search each distinct label once per word. A source stores five references
// to labels, while the 64-bit ID stays a string in the original catalogue.
function createSearch(film,groups){
  const indices=new WeakMap();
  function prepare(stars){
    const labels=[],ids=new Map();
    function intern(value){
      let id=ids.get(value);
      if(id===undefined){
        id=labels.length;
        labels.push(normalise(value||''));
        ids.set(value,id);
      }
      return id;
    }
    const fields=new Uint32Array(5*stars.length);
    let at=0;
    for(const s of stars){
      fields[at++]=intern(s.shortName);
      fields[at++]=intern(s.classLabel);
      fields[at++]=intern(s.stageLabel);
      fields[at++]=intern(s.showcase_group);
      const n=film.get(key(s));
      const aliases=groups.get(pattern(s))?.terms||'Gaia DR4';
      const standard=s.publicId?.startsWith('Gaia DR4 ')&&s.shortId?.startsWith('DR4 ...');
      const nucleus=isActiveNucleus(s);
      fields[at++]=intern(!n&&!nucleus&&standard?aliases:
        [aliases,s.publicId,s.shortId,n?'in the film story '+n:'',
          nucleus?'possible active galactic nucleus AGN galaxy '+(s.simbad_types||''):'',
          nucleus&&s.simbad_types==='QSO'?'quasar quasars':nucleus&&s.simbad_types==='BLL'?'BL Lac object blazar':''].join(' '));
    }
    const index={labels,fields};
    indices.set(stars,index);
    return index;
  }
  return (stars,query)=>{
    if(!query)return stars;
    if(/^\d{6,}$/.test(query))return stars.filter(s=>key(s).includes(query));
    const {labels,fields}=indices.get(stars)||prepare(stars);
    const keep=new Uint8Array(stars.length).fill(1);
    // Separate substring matches for "bl" and "lac" would also match
    // "possible" and "galactic" on the quasar candidate.
    for(const word of query.replace(/\bbl lac\b/g,'bll').split(' ')){
      const hit=labels.map(text=>text.includes(word));
      const numeric=/^\d+$/.test(word);
      let count=0;
      for(let i=0,at=0;i<stars.length;i++,at+=5){
        if(!keep[i])continue;
        if(hit[fields[at]]||hit[fields[at+1]]||hit[fields[at+2]]||hit[fields[at+3]]||
           hit[fields[at+4]]||(numeric&&key(stars[i]).includes(word)))count++;
        else keep[i]=0;
      }
      if(!count)return [];
    }
    return stars.filter((s,i)=>keep[i]);
  };
}

// Show individual Gaia G samples only. The two paths are sets of separate
// round dots, so gaps in the observations stay empty even at phone size.
export function measuredPreview(curve,width=84,height=24){
  const {t_day:days,flux_g:flux,marked}=curve||{};
  if(!days?.length||!flux?.length)return null;
  let start=Infinity,end=-Infinity,low=Infinity,high=-Infinity,count=0;
  for(let i=0;i<days.length;i++){
    if(!Number.isFinite(days[i])||!Number.isFinite(flux[i]))continue;
    count++;
    start=Math.min(start,days[i]);end=Math.max(end,days[i]);
    low=Math.min(low,flux[i]);high=Math.max(high,flux[i]);
  }
  if(!Number.isFinite(start))return null;
  const ns='http://www.w3.org/2000/svg';
  const chart=document.createElementNS(ns,'svg');
  chart.setAttribute('viewBox','0 0 '+width+' '+height);
  chart.setAttribute('width',width);
  chart.setAttribute('height',height);
  chart.dataset.visits=String(count);
  chart.setAttribute('aria-hidden','true');
  chart.setAttribute('focusable','false');
  const dots=['',''];
  for(let i=0;i<days.length;i++){
    if(!Number.isFinite(days[i])||!Number.isFinite(flux[i]))continue;
    const x=end>start?2+(width-4)*(days[i]-start)/(end-start):width/2;
    const y=high>low?2+(height-4)*(high-flux[i])/(high-low):height/2;
    const flagged=curve.markedOnly||(curve.flags?curve.flags[i]&1:marked?.[i]);
    dots[flagged?1:0]+='M'+x.toFixed(1)+' '+y.toFixed(1)+'h.01';
  }
  for(const d of dots){
    const path=document.createElementNS(ns,'path');
    path.setAttribute('d',d);
    chart.append(path);
  }
  return chart;
}

function brightness(star,measured){
  const metric=star.headlineMetric?.includes('%')?star.headlineMetric.replace(/^\+/,''):'';
  if(!metric)return '';
  const event=star.event_sign==='brightening'||star.stageType==='brightening'?'rise':'dip';
  // The catalogue's g_depth is not the maximum of the marked samples.
  const listed=!star.isShowcase&&!measured;
  if(!star.isShowcase&&!star.is_artefact&&star.n_episodes>1){
    return star.n_episodes+' '+event+'s'+(listed?' · '+metric+' (catalogue)':' up to '+metric);
  }
  return metric+(star.is_artefact?' apparent ':' ')+event+(listed?' (catalogue)':'');
}

// Native buttons fire a click after some drags, even if the pointer
// returns to its starting point. Track only a live press. Leave keyboard
// and assistive activation alone, and let the browser scroll or pinch.
export function guardStarTap(root){
  let blocked=false,holding=false;
  root.addEventListener('pointerdown',ev=>{
    if(holding||ev.button!==0||ev.isPrimary===false){blocked=true;return}
    const controller=new AbortController();
    const options={capture:true,passive:true,signal:controller.signal};
    let x=ev.clientX,y=ev.clientY,distance=0;
    blocked=false;
    holding=true;
    function move(e){
      if(e.pointerId!==ev.pointerId)return;
      distance+=Math.hypot(e.clientX-x,e.clientY-y);
      x=e.clientX;y=e.clientY;
      if(distance>=6)blocked=true;
    }
    function finish(e){
      if(e.type!=='blur'&&e.pointerId!==ev.pointerId)return;
      if(e.type==='pointerup')move(e);
      else blocked=true;
      holding=false;
      controller.abort();
    }
    document.addEventListener('pointerdown',()=>{blocked=true},options);
    document.addEventListener('pointermove',move,options);
    document.addEventListener('pointerup',finish,options);
    document.addEventListener('pointercancel',finish,options);
    window.addEventListener('blur',finish,{signal:controller.signal});
  },{capture:true,passive:true});
  return e=>(!e.detail&&!e.pointerType)||(!holding&&!blocked);
}

export function createStarIndex(stars,narration,{inspect,locate,byCause,lightcurves,getLightcurve,getStarView}){
  const $=id=>document.getElementById(id);
  const dialog=$('starIndex'), input=$('starIndexSearch'),list=$('starResults'),status=$('starCount');
  const allowTap=guardStarTap(list);
  const filters=dialog.querySelectorAll('button[data-stars]');
  const film=new Map(filmRows(narration,stars).map((s,i)=>[String(s.source_id),i+1]));
  const {rows,suggestions,groups,search}=createStarBrowse(stars,film);
  const hasVoice=s=>!!narration.caseCues?.[s.id];
  const visibleRows=[];
  const header=text('div','','index-title');
  const title=$('starIndexTitle');
  title.replaceWith(header);
  header.append(title,status);
  const scaleNote=text('span','Preview scales vary','index-scale');
  dialog.querySelector('.index-footer').prepend(scaleNote);
  const viewButton=text('button','In this view','index-view');
  viewButton.id='starsInView';
  viewButton.hidden=true;
  viewButton.setAttribute('aria-label','In this view');
  viewButton.setAttribute('aria-controls',list.id);
  viewButton.setAttribute('aria-pressed','false');
  viewButton.title='Limit the results to the current area of sky';
  const placeholder=input.placeholder;
  if(getStarView)input.parentElement.append(viewButton);
  const options=[];
  const picker=text('label','','index-pattern');
  const pickerLabel=text('span','Light pattern');
  pickerLabel.setAttribute('aria-hidden','true');
  const changeSelect=text('select','');
  changeSelect.id='starChange';
  changeSelect.setAttribute('aria-label','Browse by change in brightness');
  changeSelect.setAttribute('aria-controls',list.id);
  for(const [code,label,full=label] of [['any','All stars'],...CHANGES]){
    const count=groups.get(code)?.stars.length??rows.length;
    if(!count&&code!=='any')continue;
    const option=text('option',full+' ('+format(count)+')');
    option.value=code;
    options.push({option,code,full,count});
    changeSelect.append(option);
  }
  changeSelect.addEventListener('change',()=>setFilter(changeSelect.value));
  picker.append(pickerLabel,changeSelect);
  dialog.querySelector('.star-index-filters').append(picker);
  let filter='any',matches=[],last,pageStart=0;
  let narrated,story,returnPoint,viewSource,inView;
  const findStar=id=>rows.find(s=>s.id===id);
  try{last=findStar(sessionStorage.getItem(LAST_STAR))}catch{}

  // Keep the selected area fixed across searches, pages and visits to a case.
  // Build its filter lists once, without touching any light curves.
  function setView(selection){
    inView=null;
    if(selection){
      inView=new Map(CHANGES.map(([code])=>[code,[]]));
      inView.set('any',selection);
      inView.set('voice',selection.filter(hasVoice));
      inView.set('story',selection.filter(s=>film.has(key(s))).sort((a,b)=>film.get(key(a))-film.get(key(b))));
      for(const s of selection)inView.get(pattern(s))?.push(s);
    }
    viewButton.setAttribute('aria-pressed',String(!!inView));
    for(const {option,code,full,count} of options){
      const n=inView?inView.get(code).length:count;
      option.textContent=full+' ('+format(n)+')';
      option.disabled=!n&&code!=='any';
    }
  }
  viewButton.addEventListener('click',()=>{
    if(!viewSource)return;
    setView(inView?null:viewSource());
    setFilter(filter);
  });

  function remember(id){
    const star=last?.id===id?last:findStar(id);
    if(!star)return;
    // Previous and Next can move beyond the page where the visit began.
    if(returnPoint&&!dialog.open&&returnPoint.id!==id){
      if(matches.includes(star))Object.assign(returnPoint,{id,action:'inspect'});
      else returnPoint=null;
    }
    if(last===star)return;
    last=star;
    // Private browsing may disable storage. The in-memory shortcut still works.
    try{sessionStorage.setItem(LAST_STAR,star.id)}catch{}
  }

  function visit(event,star,action='inspect'){
    if(!dialog.open||!allowTap(event))return;
    returnPoint={id:star.id,action,pageStart,top:list.scrollTop,dialogTop:dialog.scrollTop};
    dialog.close();
    if(action==='locate')locate(star.id);
    else inspect(star.id,matches);
  }

  function makeRow(star){
    const title=name(star),sid=key(star),order=film.get(sid);
    const featured=suggestions.has(star)||(order&&(filter==='story'||input.value.trim()));
    const nucleus=isActiveNucleus(star);
    const actionLabel=nucleus?'Visit source':'Fly to star';
    const description=groups.get(pattern(star))?.label;
    const summary=featured?'':order?'In the film':star.is_artefact?'Possible artefact':hasVoice(star)?'Narrated':description||star.classLabel||'Gaia';
    const distance=star.distField?star.distShort:star.distUncertain||star.has_acc?'Distance uncertain':star.distShort||star.distLabel;
    const visits=star.n_lc_epochs>0?format(star.n_lc_epochs)+(star.n_lc_epochs===1?' visit':' visits'):'';
    const line=text('div','','index-row');
    line.dataset.id=star.id;
    const open=text('button','','index-open');
    const light=text('i','');
    light.setAttribute('aria-hidden','true');
    const icon=starThumbnail(star);
    if(icon){light.className='index-photosphere';light.append(icon)}
    if(/^#[0-9a-f]{6}$/i.test(star.starHex))light.style.color=star.starHex;
    if(order)line.classList.add('index-film');
    if(featured)line.classList.add('index-featured');
    // The getter only unpacks one source if its observations are available.
    // Repaint in place so late data never moves focus off the active button.
    let previous;
    function update(){
      const real=lightcurves?.[sid]||getLightcurve?.(sid)||null;
      if(previous===real)return;
      previous=real;
      const points=star.markedLc;
      const curve=real||(points?.length?{
        t_day:points.map(p=>p[0]),flux_g:points.map(p=>p[1]),markedOnly:true
      }:null);
      const chart=measuredPreview(curve);
      const change=brightness(star,chart&&!curve.markedOnly);
      const heading=star.isShowcase?title:change||description||star.classLabel||'Gaia source';
      const detail=(nucleus?['Possible active galactic nucleus']:star.isShowcase
        ?[summary,distance,change]:[star.is_artefact?'Possible artefact':visits,distance]).filter(Boolean).join(' · ');
      open.replaceChildren(light,text('strong',heading),text('small',detail));
      if(!star.isShowcase)open.append(text('small',title,'index-id'));
      line.classList.toggle('index-preview',!!(featured||chart));
      if(featured||chart){
        const action=text('span','','index-curve');
        if(chart)action.append(chart);
        if(curve?.markedOnly)action.append('Marked only');
        else if(featured)action.append(actionLabel);
        open.append(action);
      }
      const spoken=detail.replace(/\bly\b/g,'light years');
      open.setAttribute('aria-label',[heading,star.isShowcase?'':title,actionLabel,'View light curve',
        order?'Film star '+order:'',spoken,curve?.markedOnly?'Marked observations only':''].filter(Boolean).join('. '));
    }
    visibleRows.push(update);
    update();
    const find=text('button','Locate','index-locate');
    find.setAttribute('aria-label','Locate '+title+(nucleus?' on the sky':' in space'));
    open.addEventListener('click',e=>visit(e,star));
    find.addEventListener('click',e=>visit(e,star,'locate'));
    line.append(open,find);
    return line;
  }

  function recent(){
    const button=text('button','','index-recent');
    button.append(text('span','Last viewed'),text('strong',name(last)));
    button.setAttribute('aria-label','Last viewed. '+name(last)+'. Reopen light curve');
    button.addEventListener('click',e=>visit(e,last,'recent'));
    return button;
  }

  // One shortcut after a visit or a unique match. Preserve the current
  // sky area and the original source order, even after an exact ID search.
  function offerSimilar(fragment,star){
    const code=pattern(star),group=groups.get(code);
    if(!group||(code===filter&&!input.value.trim()))return;
    const pool=inView?inView.get(code):group.stars;
    if(pool.length<2)return;
    const label=code==='other-dips'?'Show reference cases':
      code==='instrument-artefact'?'Show possible measurement errors':'Find similar · '+group.label;
    const button=text('button',label+' ('+format(pool.length)+')','index-similar');
    button.setAttribute('aria-controls',list.id);
    button.addEventListener('click',()=>{
      input.value='';
      setFilter(code);
      // The count includes the original. Focus a different source.
      list.querySelectorAll('.index-open')[matches[0]===star?1:0]?.focus();
    });
    fragment.append(button);
  }

  function noResults(){
    const empty=text('div','','index-empty');
    const message=inView&&!input.value.trim()?'No matching sources in this view.':'No sources match this search.';
    empty.append(text('p',rows.length?message:'The star catalogue is unavailable.','dest-empty'));
    if(rows.length){
      const reset=text('button',filter==='any'&&!inView?'Clear search':'Search all stars','index-reset');
      reset.addEventListener('click',()=>{
        if(inView)setView(null);
        else if(filter==='any')input.value='';
        setFilter('any');
        input.focus();
      });
      empty.append(reset);
    }
    return empty;
  }

  function pageButton(label,cls,start){
    const b=text('button',label,cls);
    b.setAttribute('aria-controls',list.id);
    b.addEventListener('click',()=>showPage(start,true));
    return b;
  }

  function showPage(start=0,focus=false){
    pageStart=start;
    if(focus)returnPoint=null;
    visibleRows.length=0;
    const fragment=document.createDocumentFragment();
    const end=Math.min(start+PAGE_SIZE,matches.length);
    let first,selected;
    if(start){
      fragment.append(pageButton('Previous stars','index-previous',start-PAGE_SIZE));
    }else if(last&&!inView&&!input.value.trim()&&filter==='any'){
      const shortcut=recent();
      if(returnPoint?.action==='recent')selected=shortcut;
      fragment.append(shortcut);
      if(!returnPoint||returnPoint.action==='recent')offerSimilar(fragment,last);
    }
    for(let i=start;i<end;i++){
      const star=matches[i];
      const line=makeRow(star);
      if(!selected&&returnPoint?.id===star.id){
        line.classList.add('index-selected');
        selected=line.querySelector(returnPoint.action==='locate'?'.index-locate':'.index-open');
      }
      if(!first)first=line;
      fragment.append(line);
      if(matches.length===1||(returnPoint?.id===star.id&&returnPoint.action!=='recent'))offerSimilar(fragment,star);
    }
    selected?.setAttribute('aria-current','true');
    scaleNote.hidden=!fragment.querySelector('.index-curve svg');
    if(matches.length>end){
      fragment.append(pageButton('Show more stars','index-next',end));
    }
    // Keep at most one page of rows and their handlers in the document.
    list.replaceChildren();
    list.append(fragment);
    list.scrollTop=0;
    if(focus)first?.querySelector('.index-open')?.focus({preventScroll:true});
    status.textContent=start
      ?format(start+1)+' to '+format(end)+' of '+format(matches.length)
      :format(matches.length)+(matches.length===1?' source':' sources');
    return selected;
  }

  function refresh(){
    if(!dialog.open)return;
    for(const update of visibleRows)update();
    scaleNote.hidden=!list.querySelector('.index-curve svg');
  }

  function render(){
    returnPoint=null;
    let query=normalise(input.value).replace(/^gaia\s*dr4\s+/,'').replace(/\.{3}(?=\d)/g,'');
    // Keep source IDs as strings, including when a pasted ID has grouping spaces.
    if(/^[\d\s]+$/.test(query))query=query.replace(/\s/g,'');
    let scope=groups.get(filter)?.stars||rows;
    if(inView)scope=inView.get(filter);
    else if(filter==='voice')scope=narrated??=rows.filter(hasVoice);
    else if(filter==='story')scope=story??=rows.filter(s=>film.has(key(s))).sort((a,b)=>film.get(key(a))-film.get(key(b)));
    matches=search(scope,query);
    if(matches.length)showPage();
    else{
      pageStart=0;
      visibleRows.length=0;
      scaleNote.hidden=true;
      list.replaceChildren();
      list.append(noResults());
      list.scrollTop=0;
      status.textContent='0 sources';
    }
  }

  function setFilter(value){
    filter=value;
    for(const b of filters)b.setAttribute('aria-pressed',String(b.dataset.stars===filter));
    const group=groups.get(filter);
    changeSelect.value=group?filter:'any';
    pickerLabel.textContent=group?.label||'Light pattern';
    picker.setAttribute('data-active',String(!!group));
    input.setAttribute('aria-label',inView?'Search sources in this view':group?'Search this selection of stars':filter==='story'?'Search stars in the film':filter==='voice'?'Search narrated stars':'Search all explorable stars');
    note.textContent=inView&&filter!=='story'?'Sources nearest the centre of the view appear first.':'Choose a light pattern to see which stars dimmed or brightened. Locate shows each position.';
    render();
  }

  const note=dialog.querySelector('.star-index-note');
  note.id='starIndexNote';
  dialog.setAttribute('aria-describedby',note.id);
  input.setAttribute('aria-controls',list.id);
  input.setAttribute('enterkeyhint','go');
  input.setAttribute('autocapitalize','none');
  for(const b of filters){
    // No choice that leads to an empty list: stars with reports have no recorded stories, and perhaps no film yet.
    b.hidden=b.dataset.stars==='story'?!film.size:b.dataset.stars==='voice'&&!rows.some(hasVoice);
    b.setAttribute('aria-controls',list.id);
    b.addEventListener('click',()=>setFilter(b.dataset.stars));
  }
  input.addEventListener('input',render);
  input.addEventListener('keydown',e=>{
    if(e.isComposing||e.altKey||e.ctrlKey||e.metaKey)return;
    if(e.key==='ArrowDown'||e.key==='Enter'){
      e.preventDefault();
      const first=list.querySelector('.index-open');
      if(e.key==='Enter')first?.click();
      else (first||list.querySelector('.index-reset'))?.focus();
    }
  });
  list.addEventListener('keydown',e=>{
    if(e.altKey||e.ctrlKey||e.metaKey)return;
    if(e.key==='PageUp'||e.key==='PageDown'){
      const start=pageStart+(e.key==='PageUp'?-PAGE_SIZE:PAGE_SIZE);
      if(start>=0&&start<matches.length){
        e.preventDefault();
        showPage(start,true);
      }
      return;
    }
    if(!e.key.startsWith('Arrow'))return;
    const row=e.target.closest('.index-row,.index-recent,.index-similar,.index-next,.index-previous,.index-reset');
    if(!row)return;
    let target;
    if(e.key==='ArrowRight')target=row.querySelector('.index-locate');
    if(e.key==='ArrowLeft')target=row.querySelector('.index-open');
    if(e.key==='ArrowUp'||e.key==='ArrowDown'){
      const down=e.key==='ArrowDown';
      const sibling=down?row.nextElementSibling:row.previousElementSibling;
      const selector=e.target.matches('.index-locate')?'.index-locate':'.index-open';
      target=sibling?.matches('button')?sibling:sibling?.querySelector(selector);
      if(!target&&!down)target=input;
    }
    if(target){e.preventDefault();target.focus()}
  });

  // On mobile the keyboard can cover the lower part of a modal while the
  // layout viewport stays unchanged. Leave pinch zoom to the browser.
  const viewport=window.visualViewport;
  function fitViewport(){
    const keyboard=viewport.scale===1&&window.innerHeight-viewport.height>80;
    dialog.toggleAttribute('data-keyboard',keyboard);
    if(keyboard){
      dialog.style.setProperty('--index-top',Math.round(viewport.offsetTop)+'px');
      dialog.style.setProperty('--index-height',Math.floor(viewport.height)+'px');
    }
  }
  dialog.addEventListener('close',()=>{
    if(!viewport||dialog.open)return;
    viewport.removeEventListener('resize',fitViewport);
    viewport.removeEventListener('scroll',fitViewport);
  });

  function open(value='any'){
    // Keep the search, active tab and ordered matches intact while inspecting
    // a source. An explicit filter always starts a fresh search.
    let selected;
    if(!value?.fromResults||!returnPoint){
      viewSource=value==='story'?null:getStarView?.();
      viewButton.hidden=!viewSource;
      input.placeholder=viewSource?'Name or Gaia ID':placeholder;
      if(inView&&!(value?.resume&&returnPoint&&viewSource)){
        returnPoint=null;
        setView(null);
      }
    }
    if(value?.resume&&returnPoint){
      const i=returnPoint.action==='recent'?0:matches.findIndex(s=>s.id===returnPoint.id);
      selected=showPage(Math.floor(Math.max(i,0)/PAGE_SIZE)*PAGE_SIZE);
    }else{
      input.value='';
      setFilter(typeof value==='string'?value:'any');
    }
    dialog.scrollTop=0;
    if(!dialog.open)dialog.showModal();
    if(viewport){
      fitViewport();
      viewport.addEventListener('resize',fitViewport);
      viewport.addEventListener('scroll',fitViewport);
    }
    if(selected){
      dialog.scrollTop=returnPoint.dialogTop;
      if(pageStart===returnPoint.pageStart)list.scrollTop=returnPoint.top;
      selected.focus({preventScroll:true});
      const bounds=list.getBoundingClientRect(),row=selected.getBoundingClientRect();
      if(row.top<bounds.top||row.bottom>bounds.bottom)selected.scrollIntoView({block:'nearest'});
    }else if(matchMedia('(pointer: fine)').matches)input.focus({preventScroll:true});
  }

  $('btnExploreStars').setAttribute('aria-label','Explore stars, '+format(rows.length)+' sources');
  $('btnExploreStars').addEventListener('click',()=>open({resume:true}));
  $('openStarList').addEventListener('click',()=>{dialog.close();byCause()});
  $('closeStarIndex').addEventListener('click',()=>dialog.close());
  dialog.addEventListener('click',e=>{
    if(e.target!==dialog)return;
    const r=dialog.getBoundingClientRect();
    if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dialog.close();
  });
  return {open,remember,refresh,close(){if(dialog.open)dialog.close()}};
}
