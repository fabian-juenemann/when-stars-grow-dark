// The survey stays uncluttered. Only a source under the pointer, a flight
// destination or an explicitly opened catalogue row gets a marker.
import { Vector3 } from 'three';
import { estimateTravel } from './light-travel.js';
import { surveyPose } from './charted-galaxies.js';
import { surveyName } from './galaxy-record.js';
import { PHOTO_CREDIT, PHOTO_URL } from './galaxy-photos.js';
import { keyLetters } from './flight-keys.js';

const byId=id=>document.getElementById(id);
const show=(el,on)=>{if(el.hidden===!!on)el.hidden=!on};
const label=(el,text)=>{if(el.textContent!==text)el.textContent=text};
const number=n=>n.toLocaleString('en-GB',{maximumFractionDigits:2});
const nice=n=>number(Number(n.toPrecision(3)));
// The direct examples also work without knowing a catalogue number.
const categories = [
  ['quasars','Quasars','Bright cores that can outshine a galaxy','RGAL:63735'],
  ['active','Active galaxies','Gas glows as it falls towards a black hole','RGAL:2522'],
  ['spirals','Spiral galaxies','Follow arms curving around the centre','RGAL:1198'],
  ['ellipticals','Elliptical galaxies','Smooth ovals of stars with no spiral arms','RGAL:1768'],
  ['lenticulars','Lenticular galaxies','A flat disc around a central bulge','RGAL:1818'],
  ['irregulars','Irregular galaxies','Uneven groups of stars with no clear pattern','RGAL:874'],
  ['desi','DESI galaxies','Trace the cosmic web with a sky survey','DESI:120800'],
  ['other','Other galaxies','Explore galaxies whose shape is uncertain','RGAL:0']
];
const categoryByKey = new Map(categories.map(item => [item[0],item]));
const categoryFor = row => row.nucleus ? (row.nucleus === 'quasar' ? 'quasars' : 'active')
  : row.id.startsWith('DESI:') ? 'desi'
  : ({spiral:'spirals',elliptical:'ellipticals',lenticular:'lenticulars',irregular:'irregulars'})[row.family] || 'other';
const openers = new WeakMap();
export function openGalaxyCatalogue(category='all',opener){
  return openers.get(byId('chartDialog'))?.(category,opener) ?? false;
}
// The survey asks for this exact wording, clear to read and with a live link.
const creditLink=`<a href="${PHOTO_URL}" target="_blank" rel="noopener noreferrer">${PHOTO_CREDIT}</a>`;
// Names what the screen shows of a galaxy, for the state that chart.shows returns.
const classes={photo:['PHOTO','A real photograph, at its measured place.'],
  both:['PHOTO + MODEL','From near by, the photograph turns into a model.'],
  model:['MODEL','Its place is measured. The rest of what you see is a model.'],'':['CATALOGUE','A galaxy from a sky survey.']};
export function surveyClass(state){
  const [short,note]=classes[state]||classes[''];
  return {short,note};
}
const intro=row=>row.nucleus?
  'Light from gas falling towards a black hole can outshine an entire galaxy. The survey marks an active source here. The model shows gas close to the black hole.':
  row.semiMajorArcsec!=null?
    'A near infrared survey traced the outline of this galaxy. The model uses that outline to place a three dimensional distribution of stars.':
    'The survey places a galaxy here. The stars, gas and dust you can fly through are a possible reconstruction.';
export function surveyFacts(row){
  const facts=[];
  if(row.morphology)facts.push(['Catalogue class',row.morphology]);
  if(row.semiMajorArcsec!=null)facts.push(['Ks semi-major axis','About '+nice(row.semiMajorArcsec)+'″']);
  if(row.axisRatio!=null)facts.push(['Projected axis ratio',row.axisRatio.toFixed(2)]);
  if(row.paDeg!=null)facts.push(['Axis east of north',row.paDeg.toFixed(1)+'°']);
  if(row.ksMag!=null)facts.push([row.nucleus?'Ks aperture magnitude':'Ks magnitude',row.ksMag.toFixed(3)+(row.ksError!=null?' ± '+row.ksError.toFixed(3):'')]);
  if(row.distanceKind==='comoving'){
    const travel=estimateTravel(row.distanceMly);
    if(travel){
      facts.push(['Light travel time',travel.time]);
      facts.push(['Distance today',travel.distance]);
    }
  }else if(row.distanceKind==='distance-modulus'){
    facts.push(['Distance estimate',nice(row.distanceMly)+' million light years']);
  }
  if(row.diameterLy!=null&&row.distanceKind==='comoving'){
    facts.push(['Estimated Ks diameter',nice(row.diameterLy)+' light years']);
  }
  return facts;
}
export function createChartControls({chart,canvas,visit,back,stop,centre,covered,onPhotos}){
  const actions=document.createElement('div'),ring=document.createElement('div');
  actions.id='chartActions';
  actions.hidden=true;
  actions.innerHTML=`
    <button id="chartBack" type="button" hidden>↶ Previous view</button>
    <button id="chartFind" type="button" hidden aria-haspopup="dialog">Find a galaxy</button>
    <button id="chartApproach" type="button" hidden>Fly inside</button>
    <button id="chartStop" type="button" hidden>Stop here</button>`;
  byId('freeBar').prepend(actions);
  ring.id='chartSpot';
  ring.setAttribute('aria-hidden','true');
  ring.innerHTML='<i></i><span></span>';
  ring.hidden=true;
  byId('scaleRibbon').after(ring);
  const credit=document.createElement('p');
  credit.id='photoCredit';
  credit.innerHTML=creditLink;
  credit.hidden=true;
  ring.after(credit);

  const dialog=document.createElement('dialog');
  dialog.id='chartDialog';
  dialog.setAttribute('aria-labelledby','chartTitle');
  dialog.innerHTML=`
    <header class="chart-heading">
      <button id="chartClose" type="button" aria-label="Close catalogue">×</button>
      <div id="chartOverline" class="chart-overline">Galaxy surveys</div>
      <button id="chartReturn" type="button" hidden>All types</button>
      <h2 id="chartTitle">Find a galaxy</h2>
    </header>
    <section id="chartDetails" hidden>
      <p class="chart-ref" id="chartRef"></p>
      <p id="chartDescription"></p>
      <p id="chartPhoto" hidden>The map shows a real photograph of this galaxy. Image: ${creditLink}, <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener noreferrer">CC BY 4.0</a>. A heuristic clean-up of stars in front can leave a star or replace a real star cluster. The colours were adjusted.</p>
      <div id="chartNeighbours" hidden>
        <button id="chartPrev" type="button" aria-label="Previous source here">‹</button>
        <span id="chartRank" aria-live="polite"></span>
        <button id="chartNext" type="button" aria-label="Next source here">›</button>
      </div>
      <div class="chart-moves">
        <button id="chartFly" type="button">Fly to galaxy</button>
        <button id="chartEnter" type="button">Fly inside</button>
        <button id="chartCentre" type="button" title="Turn once without moving">Centre in view</button>
        <button id="chartEdge" type="button">Edge on</button>
        <button id="chartFace" type="button">Face on</button>
      </div>
      <details id="chartScience">
        <summary>What was measured?</summary>
        <dl id="chartFacts"></dl>
        <p id="chartCaveat"></p>
        <p>Catalogue positions use a compressed map. A row is a reference in this edition. Two rows can describe the same object. The model is not a telescope image.</p>
      </details>
    </section>
    <section id="chartExamples">
      <p>Browse a group or try one example. Close views are models.</p>
      <div id="chartPresets"></div>
    </section>
    <section id="chartBrowse" hidden>
      <p id="chartHint"></p>
      <div id="chartSkies" role="group" aria-label="Part of the sky">
        <button type="button" data-sky="all">All sky</button>
        <button type="button" data-sky="north">North</button>
        <button type="button" data-sky="south">South</button>
      </div>
      <nav id="chartPaging" aria-label="Catalogue pages">
        <button type="button" id="chartEarlier">Previous</button>
        <span id="chartCount" role="status" aria-atomic="true"></span>
        <button type="button" id="chartLater">Next</button>
      </nav>
      <div id="chartRows"></div>
      <button type="button" id="chartRetry" hidden>Try again</button>
      <p class="chart-note">Directions are measured from the celestial equator. Close views are models.</p>
    </section>
    <form id="chartSearch">
      <label for="chartLookup">Look up a catalogue number</label>
      <div><input id="chartLookup" autocomplete="off" spellcheck="false" maxlength="20" placeholder="RGAL:72728" aria-describedby="chartFormat"><button type="submit">Look up</button></div>
      <small id="chartFormat">RGAL 0 to 97,318 · DESI 0 to 300,016</small>
      <p id="chartNotice" hidden role="status"></p>
    </form>`;
  document.body.append(dialog);
  const close=byId('chartClose'),finder=byId('chartFind'),enter=byId('chartApproach'),halt=byId('chartStop'),leave=byId('chartBack');
  const lookup=byId('chartLookup'),notice=byId('chartNotice'),fly=byId('chartFly'),dive=byId('chartEnter');
  const title=byId('chartTitle'),ref=byId('chartRef'),choices=byId('chartNeighbours'),details=byId('chartDetails');
  const examples=byId('chartExamples'),science=byId('chartScience'),caveat=byId('chartCaveat');
  const overline=byId('chartOverline'),up=byId('chartReturn'),presets=byId('chartPresets');
  const browser=byId('chartBrowse'),rows=byId('chartRows'),count=byId('chartCount');
  const earlier=byId('chartEarlier'),later=byId('chartLater'),retry=byId('chartRetry');
  const skies=byId('chartSkies');
  const pageSize=5;
  let bookmark=null,canCentre=false,lookupId=0;
  const desiChip=document.querySelector('#surveyLegend .sl-desi');
  let chosen=null,returnTo=null,hits=[],cursor=0,current=null,busy=false,enabled=false,epoch=0;
  let previous='',activeLabel='',nearbyIds=[],photosShown=false;
  let flyHints=0,hintedRow='',hasFlown=false,centreUsed=false;
  const target=new Vector3();
  const fine=globalThis.matchMedia?.('(pointer:fine)')?.matches;
  const pointHint=fine?'T to centre':'Tap to fly',flyHint=()=>fine?keyLetters().fill('Hold {w} to fly'):'Tap to fly';
  const startFlight=(id,pose)=>{hasFlown=true;hintedRow='';visit?.(id,pose);};
  // Where a mouse rests over the sky, in pixels of the canvas.
  let hoverX=NaN,hoverY=NaN,tapped=false,pressed=false;
  // The record that the ring marks, and the one that it marked when a finger came
  // down, because the finger hides the ring.
  let ringed=null,held=null;
  // Angle and distance both matter. The face and edge views can share
  // the core view's radius. Rebuild its reference only if the lens changes.
  let atCore = false, coreRow, coreAspect, coreFov, coreEye, tolerance;
  const coreAxis = new Vector3();
  function viewingCore(camera) {
    if (!current || busy) return false;
    if (!current.record.nucleus)
      return camera.position.distanceToSquared(current.centre) < .25 * current.radius * current.radius;
    if (coreRow !== current || coreAspect !== camera.aspect || coreFov !== camera.fov) {
      coreRow = current;
      coreAspect = camera.aspect;
      coreFov = camera.fov;
      coreEye = surveyPose(current, current.centre, coreAspect, coreFov, 'nucleus').pos;
      coreAxis.subVectors(coreEye, current.centre);
      tolerance = coreAxis.lengthSq() * .0004;
      coreAxis.normalize();
    }
    return camera.position.distanceToSquared(coreEye) < tolerance &&
      target.setFromMatrixColumn(camera.matrixWorld, 2).dot(coreAxis) > .999;
  }
  // Name the photograph only while the map shows it. It can still be on its
  // way when the panel opens, it can fail to decode, it can lie outside the
  // view, and close to a galaxy the model takes its place.
  let state='',lens=null,lensWidth=0,lensHeight=0;
  const shown=row=>chart.shows?.(row,lens,lensHeight)||'';
  function describe(row){
    state=shown(row);
    const photo=state==='photo'||state==='both';
    show(byId('chartPhoto'),photo);
    const ten=row.distanceKind==='comoving'?'Light travel time and distance today are estimates from the rounded map position and an expanding Universe. Local motions can affect nearby estimates. ':
      row.distanceKind==='virgo-adjusted'?'The map compresses the Virgo region further. This row alone gives no reliable light travel time. ':
      row.distanceKind==='survey-map'?'The map retains this position without a reliable individual travel time. ':'';
    label(caveat,ten+(row.nucleus?'The disc and its tilt are modelled. The host galaxy is not shown. No black hole mass is inferred.':
      photo?'Small galaxies are enlarged to help you navigate. '+(state==='both'?'This view mixes a photograph with a model. ':'')+'The photograph shows the galaxy as seen from Earth. From any other direction its tilt is a reconstruction. The diameter follows a near infrared brightness contour in the Ks band. The close view is a model.':
      row.semiMajorArcsec!=null?'Small galaxies are enlarged to help you navigate. The diameter follows a near infrared brightness contour in the Ks band. The tilt, dust and stars are models.':
      'The catalogue supplies a location. This view does not establish a shape, size or viewing angle.'));
  }
  function draw(row){
    chosen=row;
    label(title,row?surveyName(row):'Find a galaxy');
    show(details,!!row);show(examples,!row);show(notice,false);
    show(browser,false);show(overline,!row);show(up,!!row);
    if(row){
      label(up,categoryByKey.get(categoryFor(row))[1]);
      show(byId('chartCentre'),canCentre&&!busy);
    }
    science.open=false;
    lookup.value=row?.id||'';
    if(row){
      label(ref,row.source+'  ·  '+row.id);
      label(byId('chartDescription'),intro(row));
      show(choices,hits.length>1);
      label(byId('chartRank'),(cursor+1)+' of '+hits.length+' points here');
      const focused=current?.record.id===row.id;
      show(dive,!focused||!atCore);
      label(fly,focused?'View from Earth':row.nucleus?'Fly to source':'Fly to galaxy');
      label(dive,row.nucleus?'Approach the core':'Fly inside');
      label(byId('chartEdge'),row.nucleus?'Disc edge':'Edge on');
      label(byId('chartFace'),row.nucleus?'Disc face':'Face on');
      const facts=byId('chartFacts');
      facts.replaceChildren();
      for(const [key,value]of surveyFacts(row)){
        const k=document.createElement('dt'),v=document.createElement('dd');
        k.textContent=key;v.textContent=value;facts.append(k,v);
      }
      describe(row);
    }
    dialog.scrollTop=0;
  }
  // The name of a survey after a tap belongs to the view of that moment.
  function forgetTap(){if(tapped){hoverX=NaN;tapped=false}}
  function dismiss(){
    epoch++;pressed=false;forgetTap();
    if(dialog.open)dialog.close();
    show(ring,false);
  }
  dialog.addEventListener('close',()=>{
    if(dialog.open)return;
    chosen=null;hits=[];epoch++;
    if(returnTo?.isConnected&&!returnTo.hidden)returnTo.focus({preventScroll:true});
  });
  function open(row,button,list=[]){
    returnTo=button;
    epoch++;hits=list;cursor=0;
    draw(row);show(ring,false);
    if(!dialog.open)dialog.showModal();
    if(row)fly.focus({preventScroll:true});
    else if(bookmark)void browse(bookmark);
    else categoryButtons.get('quasars').focus({preventScroll:true});
  }
  function next(step){
    if(!hits.length)return;
    cursor=(cursor+step+hits.length)%hits.length;
    epoch++;draw(chart.record(hits[cursor]));
  }
  async function find(id){
    const value=id.trim().toUpperCase().replace(/\s*[: ]\s*/,':');
    const serial=epoch,request=++lookupId;
    let row=chart.record(value);
    if(!row&&/^(RGAL|DESI):[0-9]{1,6}$/.test(value)){
      label(notice,'Checking the survey…');show(notice,true);
      try{await chart.ensure(true)}catch{/* Report an unavailable row below. */}
      if(!dialog.open||serial!==epoch||request!==lookupId)return;
      row=chart.record(value);
    }
    if(!row){
      label(notice,'This row is unavailable. Check the prefix and number, or try again when the survey has loaded.');
      show(notice,true);lookup.focus();return;
    }
    epoch++;hits=[];draw(row);fly.focus({preventScroll:true});
  }
  // A category and its single example are separate buttons. The same pattern
  // lets people read about a result or fly straight to it.
  function choice(parent,heading,caption,action,inspect,activate){
    const wrap=document.createElement('div'),read=document.createElement('button'),jump=document.createElement('button');
    const name=document.createElement('strong'),note=document.createElement('small');
    wrap.className='chart-choice';
    read.type=jump.type='button';
    read.className='chart-main';jump.className='chart-jump';
    name.textContent=heading;note.textContent=caption;
    read.append(name,note);jump.textContent=action;
    jump.setAttribute('aria-label',action+' · '+heading+' · '+caption);
    read.addEventListener('click',inspect);
    jump.addEventListener('click',activate);
    wrap.append(read,jump);parent.append(wrap);
    return {read,jump};
  }
  const categoryButtons=new Map();
  for(const [key,name,hint,id] of categories){
    const {read,jump}=choice(presets,name,hint,'Example',()=>browse({key}),()=>find(id));
    read.dataset.category=key;jump.dataset.row=id;
    categoryButtons.set(key,read);
  }
  async function browse({key,sky='all',page=0,selected=null},focus=null){
    const serial=++epoch,group=categoryByKey.get(key);
    bookmark={key,sky,page,selected};
    hits=[];draw(null);
    show(examples,false);show(browser,true);show(overline,false);show(up,true);
    label(up,'All types');label(title,group[1]);label(byId('chartHint'),group[2]+'.');
    for(const button of skies.children)button.setAttribute('aria-pressed',String(button.dataset.sky===sky));
    earlier.disabled=later.disabled=true;
    rows.replaceChildren();show(retry,false);
    const read=()=>chart.browse(key,page,pageSize,sky);
    let list=read();
    if(!list.ready){
      label(count,'Loading…');
      if(!focus)up.focus({preventScroll:true});
      const previousFocus=document.activeElement;
      try{await chart.ensure(true)}catch{/* Keep the category available for a retry. */}
      if(!dialog.open||serial!==epoch)return;
      if(document.activeElement!==previousFocus)focus=document.activeElement;
      list=read();
    }
    if(!list.ready){
      label(count,'Survey unavailable');
      show(retry,true);
      if(!focus)retry.focus({preventScroll:true});
      return;
    }
    bookmark.page=list.page;
    const start=list.page*pageSize,end=start+list.rows.length;
    earlier.disabled=start===0;later.disabled=end>=list.total;
    label(count,list.total ? number(start+1)+' to '+number(end)+' of '+number(list.total) : 'No matches');
    let first,remembered;
    for(const row of list.rows){
      const [latitude,hour]=row.direction.split(' · ');
      const place=latitude.replace('<1°','Under 1°')+' of the equator';
      const choose=direct=>{
        bookmark.selected=row.id;
        if(direct){dismiss();startFlight(row.id,'approach');return}
        epoch++;draw(row);fly.focus({preventScroll:true});
      };
      const {read,jump}=choice(rows,place,[hour,row.id].filter(Boolean).join(' · '),'Fly',()=>choose(false),()=>choose(true));
      read.dataset.entry=row.id;jump.dataset.visit=row.id;
      if(!first)first=read;
      if(selected===row.id){read.setAttribute('aria-current','true');remembered=read}
    }
    const target=focus||remembered||first||up;
    target.focus({preventScroll:true});
    target.scrollIntoView?.({block:'nearest'});
  }
  earlier.addEventListener('click',()=>browse({...bookmark,page:bookmark.page-1}));
  later.addEventListener('click',()=>browse({...bookmark,page:bookmark.page+1}));
  retry.addEventListener('click',()=>browse(bookmark));
  skies.addEventListener('click',event=>{
    const sky=event.target.dataset.sky;
    if(sky&&sky!==bookmark.sky)void browse({key:bookmark.key,sky},event.target);
  });
  up.addEventListener('click',()=>{
    if(chosen){
      const key=categoryFor(chosen);
      const page=bookmark?.key===key?bookmark:{key};
      void browse({...page,selected:chosen.id});
      return;
    }
    const button=categoryButtons.get(bookmark.key);
    bookmark=null;epoch++;draw(null);
    button.focus({preventScroll:true});button.scrollIntoView?.({block:'nearest'});
  });
  openers.set(dialog,(key,button)=>{
    if(key==='all')bookmark=null;
    else if(!categoryByKey.has(key))return false;
    else if(bookmark?.key!==key)bookmark={key};
    open(null,button||finder);
    return true;
  });
  function go(pose){
    const row=chosen;if(!row)return;
    dismiss();startFlight(row.id,pose);
  }
  close.addEventListener('click',dismiss);
  byId('chartSearch').addEventListener('submit',e=>{e.preventDefault();void find(lookup.value)});
  byId('chartPrev').addEventListener('click',()=>next(-1));
  byId('chartNext').addEventListener('click',()=>next(1));
  fly.addEventListener('click',()=>go(current?.record.id===chosen?.id?'earth':'approach'));
  dive.addEventListener('click',()=>go(chosen?.nucleus?'nucleus':'inside'));
  byId('chartCentre').addEventListener('click',()=>{
    if(chosen&&centre(chosen)){centreUsed=true;dismiss();}
  });
  byId('chartEdge').addEventListener('click',()=>go('edge'));
  byId('chartFace').addEventListener('click',()=>go('pole'));
  finder.addEventListener('click',()=>open(null,finder));
  enter.addEventListener('click',()=>{
    if(current)startFlight(current.record.id,current.record.nucleus?'nucleus':'inside');
  });
  halt.addEventListener('click',stop);
  leave.addEventListener('click',back);
  function openSelected(button){
    if(!current||busy)return false;
    open(current.record,button,nearbyIds[0]===current.record.id?nearbyIds:[]);
    return true;
  }
  function marker(x,y,w,h,caption,edge=false,phase=''){
    const dx=Math.round(x),dy=Math.round(y);
    // The survey ring stays on the exact source. Move its caption
    // around existing projected labels without measuring the DOM.
    const above=dy>=h*.5-10,pad=Math.min(w*.5,caption===pointHint||caption===flyHint?50:84);
    let upper=above,cx=Math.min(w-pad,Math.max(pad,dx));
    if(!busy&&caption&&covered){
      for(let i=0;i<6;i++){
        const high=i%2?!above:above;
        const shift=i<2?0:i<4?-pad-36:pad+36;
        const pos=Math.min(w-pad,Math.max(pad,dx+shift));
        if(covered(pos-pad,pos+pad,dy+(high?-28:28)))continue;
        if(phase==='ready'&&covered(pos-pad,pos+pad,dy+(high?-44:44)))continue;
        upper=high;cx=pos;break;
      }
    }
    // The projected source may sit under the title or the bottom controls.
    // Keep the text clear of both, even if the labels layer is switched off.
    const inset=h<450?45:w<600?94:60;
    const bh=phase==='ready'?40:25;
    const top=dy+(upper?-16-bh:16);
    const lift=Math.max(inset,Math.min(h-(h<450?58:84)-bh,top))-top;
    const key=dx+' '+dy+' '+caption+' '+edge+' '+upper+' '+cx+' '+phase+' '+lift;
    if(previous!==key){
      previous=key;
      ring.style.transform='translate3d('+dx+'px,'+dy+'px,0)';
      ring.classList.toggle('is-edge',edge);
      ring.classList.toggle('is-low',upper);
      ring.classList.toggle('is-ready',phase==='ready');
      ring.classList.toggle('is-approaching',phase==='approaching');
      ring.lastElementChild.style.left=(cx-dx)+'px';
      ring.lastElementChild.style.transform=lift?'translate(-50%,'+lift+'px)':'';
      label(ring.lastElementChild,caption);
    }
    show(ring,true);
  }
  let canFly=false;
  function insideRing(point,x,y,w,h,camera){
    target.copy(point).project(camera);
    const dx=x-Math.round((1+target.x)*.5*w),dy=y-Math.round((1-target.y)*.5*h);
    return Math.abs(target.z)<=1&&dx*dx+dy*dy<=100;
  }
  // The sources under a point of the canvas, best first, in the view of this very
  // moment. The mark, W, the wheel, a click, T and a touch all ask here, so none
  // of them can keep a galaxy that has left the pointer. From outside, where galaxies
  // lie closer together than a pointer can part, the map names their survey instead.
  // Then no flight sets out for one of them by chance.
  function under(x,y,w,h,camera,touch=false,all=false){
    if(!(x>=0&&y>=0&&x<=w&&y<=h&&w>0&&h>0))return {survey:'',ids:[]};
    const {survey,rows}=chart.pointed(camera,x,y,w,h,touch?19:8,touch?12:6,!all);
    const ids=rows.map(p=>p.catalogue+':'+p.index),aim=chart.aim.current;
    if(survey&&canFly&&!aim?.approaching)return {survey,ids};
    // A fingertip covers several points. On the ring it takes what the ring shows,
    // with all the neighbours behind it, and anywhere else what lies under it. A
    // mouse takes the ring where it points at nothing else.
    const row=touch?held||ringed:aim&&(aim.approaching||!ids.length)?aim.record:null;
    if(row&&insideRing(row,x,y,w,h,camera))return {survey:'',ids:[row.id,...ids.filter(id=>id!==row.id)]};
    return {survey:'',ids};
  }
  // The record there, null where there is nothing, and false over a crowd.
  function sourceAt(...place){
    const {survey,ids}=under(...place);
    return !survey&&chart.record(ids[0]);
  }
  // Acquire on input only. After movement begins, the point passing under
  // a stationary mouse must never replace the one the visitor chose.
  function pointerTarget(x,y,camera,touch=false){
    if(!canFly||dialog.open)return null;
    // After a tap the name of the crowd still stands there, and a key means no galaxy either.
    if(!Number.isFinite(x)||!Number.isFinite(y))
      return tapped&&sourceAt(hoverX,hoverY,lensWidth,lensHeight,camera,true)===false?false:null;
    const aim=chart.aim.current;
    if(aim?.approaching)return aim.record;
    const rect=canvas.getBoundingClientRect();
    return sourceAt(x-rect.left,y-rect.top,rect.width,rect.height,camera,touch);
  }
  function centreHere(){
    if(!enabled||busy||dialog.open)return false;
    centreUsed=true;
    const row=chart.aim.current?.approaching?null:sourceAt(hoverX,hoverY,lensWidth,lensHeight,lens,tapped);
    if(row===false)return false;
    return centre(row||(canFly?chart.aim.here(lens,lensWidth,lensHeight):chart.aim.current)?.record);
  }
  // Mark what a flight from here would take. An event that has asked already passes
  // on what it found.
  function mark(camera,w,h,found){
    if(!enabled||busy||dialog.open||chart.aim.current?.approaching)return false;
    const {survey,ids}=found??under(hoverX,hoverY,w,h,camera,tapped);
    if(!survey)pressed=false;
    if(survey){
      hintedRow='';
      // Nothing here can be named yet. Whoever clicks into the crowd wanted to go there, and learns why nothing happens.
      if(!pressed){ringed=null;show(ring,false);return true}
      marker(hoverX,hoverY,w,h,survey+'\nFly closer to pick one',false,'ready');
      return true;
    }
    // The name after a tap ends once the flight has parted the galaxies. So does the place of the finger.
    if(tapped){forgetTap();return false}
    const row=chart.record(ids[0]);
    if(!row){hintedRow='';return false}
    ringed=row;
    const name=surveyName(row);
    const showHint=canFly&&!hasFlown&&(hintedRow===row.id||flyHints<2);
    if(showHint&&hintedRow!==row.id){flyHints++;hintedRow=row.id;}
    target.set(row.x,row.y,row.z).project(camera);
    marker((1+target.x)*.5*w,(1-target.y)*.5*h,w,h,showHint?name+keyLetters().fill('\nClick to fly, Hold {w}'):name,false,showHint?'ready':'');
    return true;
  }
  function hover(x,y,camera,tap=false,touch=false,inspect=false){
    const rect=canvas.getBoundingClientRect();
    const w=rect.width,h=rect.height;
    x-=rect.left;y-=rect.top;
    hoverX=tap?NaN:x;hoverY=y;tapped=false;pressed=tap;
    if(!enabled||busy||dialog.open)return false;
    const aim=chart.aim.current;
    if(!tap&&aim&&!aim.centred&&(Math.hypot(x-w*.5,y-h*.5)<=20||insideRing(aim.centre,x,y,w,h,camera)))centreUsed=true;
    const found=under(x,y,w,h,camera,touch,tap),{ids}=found;
    if(found.survey&&!inspect){
      // It stays until the next touch. Nothing opens here, so the cursor promises nothing.
      hoverX=x;tapped=touch;
      mark(camera,w,h,found);
      return tap;
    }
    if(!tap){
      const marked=mark(camera,w,h,found);
      if(!marked&&!chart.aim.current?.approaching)hideRing();
      return marked;
    }
    const row=chart.record(ids[0]);
    if(!row||canFly&&!inspect)show(ring,false);
    if(!row)return false;
    if(canFly&&!inspect){
      nearbyIds=ids;
      startFlight(row.id,row.nucleus?'approach':'inside');
    }else open(row,finder,ids);
    return true;
  }
  function hideRing(){ringed=null;hintedRow='';show(ring,false)}
  function hideHover(){hoverX=NaN;tapped=pressed=false;if(!busy)hideRing()}
  // A finger leaves the canvas with every tap. The name of a survey stays for reading.
  const left=event=>{if(!tapped||event?.pointerType!=='touch')hideHover()};
  function press(event){
    // A second finger keeps the ring of the first, unless another one has appeared since.
    if(event.isPrimary!==false||ringed)held=ringed;
    hideHover();
  }
  canvas.addEventListener('pointerleave',left);
  canvas.addEventListener('pointerdown',press);
  function update(active,pick,glide,hasBack,camera,w,h,channel,webFlightOn=true){
    const nextPhotos=!!(active&&chart.photographs?.(camera,h));
    show(credit,nextPhotos);
    if(nextPhotos!==photosShown){photosShown=nextPhotos;onPhotos?.(photosShown);}
    lens=camera;lensWidth=w;lensHeight=h;
    if(chosen&&dialog.open&&state!==shown(chosen))describe(chosen);
    canCentre=active;
    current=active?(chart.current||chart.aim.model):null;
    busy=!!(active&&glide);if(busy)pressed=false;
    // A trip from one place to another teaches nothing about flying to a galaxy.
    if(current||chart.aim.current?.approaching)hasFlown=true;
    if(busy||hasFlown)hintedRow='';
    if(busy||!active)forgetTap();
    enabled=active&&pick&&!current;
    canFly=enabled&&!busy&&webFlightOn;
    const visible=busy||enabled||!!current||(active&&hasBack);
    atCore=viewingCore(camera);
    const key=[visible,busy,enabled,current?.record.id,hasBack,channel,atCore].join('|');
    if(key!==activeLabel){
      activeLabel=key;
      show(actions,visible);
      show(leave,hasBack&&!busy);
      show(halt,busy);
      show(finder,(enabled||!!current)&&!busy);
      show(enter,!!current&&!busy&&!atCore);
      if(current)label(enter,current.record.nucleus?'See the core':'Fly inside');
      if(desiChip)show(desiChip,!!channel);
    }
    ringed=null;
    if(!busy){
      if(!enabled||dialog.open){show(ring,false);return}
      if(mark(camera,w,h))return;
      const aim=chart.aim.current,approaching=canFly&&aim?.approaching;
      if(aim){
        target.copy(aim.centre).project(camera);
        if(Math.abs(target.x)<=1&&Math.abs(target.y)<=1&&Math.abs(target.z)<=1){
          const centrePrompt=fine?(centreUsed?pointHint:''):(!hasFlown?pointHint:'');
          const movePrompt=hasFlown?'':flyHint();
          const caption=approaching?(fine?keyLetters().fill('Hold {s} to reverse'):'Pinch to go back'):
            canFly?(aim.centred?movePrompt:centrePrompt):fine?'Click to inspect':'Tap to inspect';
          marker((1+target.x)*.5*w,(1-target.y)*.5*h,w,h,caption,false,approaching?'approaching':'');
          ringed=aim.record;
        }else show(ring,false);
      }else show(ring,false);
      return;
    }
    const aim=glide.aim||glide.toPos;
    if(!aim||glide.returnView||glide.rotationOnly||glide.elapsed/glide.duration>.93){show(ring,false);return}
    target.copy(aim).applyMatrix4(camera.matrixWorldInverse);
    const behind=target.z>=0;
    target.z=-Math.max(Math.abs(target.z),1e-10);
    target.applyMatrix4(camera.projectionMatrix);
    if(behind&&Math.abs(target.x)+Math.abs(target.y)<1e-7)target.x=2;
    const dx=target.x*w*.5,dy=-target.y*h*.5;
    const limit=Math.max(1,Math.abs(dx)/Math.max(30,w*.5-21),Math.abs(dy)/Math.max(32,h*.5-(dy>0?(h<450?110:152):82)));
    const scale=behind||limit>1?1/Math.max(.000001,Math.abs(dx)/Math.max(30,w*.5-21),Math.abs(dy)/Math.max(32,h*.5-(dy>0?(h<450?110:152):82))):1;
    marker(w*.5+dx*scale,h*.5+dy*scale,w,h,glide.caption||'',behind||limit>1);
  }
  function dispose(){
    openers.delete(dialog);
    canvas.removeEventListener('pointerleave',left);
    canvas.removeEventListener('pointerdown',press);
    dismiss();actions.remove();dialog.remove();ring.remove();credit.remove();
  }
  return {
    get photographs(){return photosShown;},
    get hasSelected(){return !!(current&&!busy);},
    update,hover,pointerTarget,hideHover,forgetTap,dismiss,dispose,open,openSelected,centreHere
  };
}
