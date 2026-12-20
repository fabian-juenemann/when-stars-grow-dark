// The survey stays uncluttered. Only a source under the pointer, a flight
// destination or an explicitly opened catalogue row gets a marker.
import { Vector3 } from 'three';
import { estimateTravel } from './light-travel.js';
import { surveyPose } from './charted-galaxies.js';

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
export function surveyName(row){
  if(row.nucleus)return row.nucleus==='quasar'?'Quasar':'Active nucleus';
  return row.family==='elliptical'?'Elliptical galaxy':row.family==='lenticular'?'Lenticular galaxy':
    row.family==='spiral'?'Spiral galaxy':row.family==='irregular'?'Irregular galaxy':'Galaxy';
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
export function createChartControls({chart,canvas,visit,back,stop,centre,covered}){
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
  const ribbon=byId('scaleRibbon'),desiChip=document.querySelector('#surveyLegend .sl-desi');
  let chosen=null,returnTo=null,hits=[],cursor=0,current=null,busy=false,enabled=false,epoch=0;
  let previous='',activeLabel='',plot=false,nearbyIds=[];
  const target=new Vector3(),hoverPoint=new Vector3();
  const fine=globalThis.matchMedia?.('(pointer:fine)')?.matches;
  const pointHint=fine?'T to centre':'Tap to fly',flyHint=fine?'Hold W to fly':'Tap to fly';
  let hoverX=0,hoverY=0,hovering=false;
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
      const ten=row.distanceKind==='comoving'?'Light travel time and distance today are estimates from the rounded map position and an expanding Universe. Local motions can affect nearby estimates. ':
        row.distanceKind==='virgo-adjusted'?'The map compresses the Virgo region further. This row alone gives no reliable light travel time. ':
        row.distanceKind==='survey-map'?'The map retains this position without a reliable individual travel time. ':'';
      label(caveat,ten+(row.nucleus?'The disc and its tilt are modelled. The host galaxy is not shown. No black hole mass is inferred.':
        row.semiMajorArcsec!=null?'Small galaxies are enlarged to help you navigate. The diameter follows a near infrared brightness contour in the Ks band. The tilt, dust and stars are models.':
        'The catalogue supplies a location. This view does not establish a shape, size or viewing angle.'));
    }
    dialog.scrollTop=0;
  }
  function dismiss(){
    epoch++;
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
        if(direct){dismiss();visit(row.id,'approach');return}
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
    dismiss();visit(row.id,pose);
  }
  close.addEventListener('click',dismiss);
  byId('chartSearch').addEventListener('submit',e=>{e.preventDefault();void find(lookup.value)});
  byId('chartPrev').addEventListener('click',()=>next(-1));
  byId('chartNext').addEventListener('click',()=>next(1));
  fly.addEventListener('click',()=>go(current?.record.id===chosen?.id?'earth':'approach'));
  dive.addEventListener('click',()=>go(chosen?.nucleus?'nucleus':'inside'));
  byId('chartCentre').addEventListener('click',()=>{
    if(chosen&&centre(chosen))dismiss();
  });
  byId('chartEdge').addEventListener('click',()=>go('edge'));
  byId('chartFace').addEventListener('click',()=>go('pole'));
  finder.addEventListener('click',()=>open(null,finder));
  enter.addEventListener('click',()=>{
    if(current)visit(current.record.id,current.record.nucleus?'nucleus':'inside');
  });
  halt.addEventListener('click',stop);
  leave.addEventListener('click',back);
  function intercept(e){
    if(!current||busy||ribbon.hidden)return;
    e.stopImmediatePropagation();
    open(current.record,ribbon,nearbyIds[0]===current.record.id?nearbyIds:[]);
  }
  ribbon.addEventListener('click',intercept,true);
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
  let hovered=null,hoverCaption='',canFly=false,hoverPx=8;
  function paintHover(x,y,w,h){
    marker(x,y,w,h,canFly?hoverCaption+'\nClick to fly · Hold W':hoverCaption,false,canFly?'ready':'');
  }
  function hoverTarget(){
    return canFly&&hovering&&!ring.hidden&&!dialog.open&&!chart.aim.current?.approaching?hovered:null;
  }
  function insideRing(point,x,y,w,h,camera,reach=10){
    target.copy(point).project(camera);
    const cx=(1+target.x)*.5*w,cy=(1-target.y)*.5*h;
    const dx=x-(reach>10?cx:Math.round(cx)),dy=y-(reach>10?cy:Math.round(cy));
    return Math.abs(target.z)<=1&&dx*dx+dy*dy<=reach*reach;
  }
  // Acquire on input only. After movement begins, the point passing under
  // a stationary mouse must never replace the one the visitor chose.
  function pointerTarget(x,y,camera,touch=false){
    if(!canFly||dialog.open||!Number.isFinite(x)||!Number.isFinite(y))return null;
    const aim=chart.aim.current;
    if(aim?.approaching)return aim.record;
    const rect=canvas.getBoundingClientRect();
    const w=rect.width,h=rect.height;
    x-=rect.left;y-=rect.top;
    if(!(w>0&&h>0)||x<0||y<0||x>w||y>h)return null;
    const active=hoverTarget();
    if(active&&insideRing(hoverPoint,x,y,w,h,camera,Math.max(10,hoverPx)))return active;
    if(!active&&aim&&(touch||!ring.hidden)&&insideRing(aim.centre,x,y,w,h,camera))return aim.record;
    const hit=chart.pick(camera,x,y,w,h,touch?19:8,true)[0];
    return hit?chart.record(hit.catalogue+':'+hit.index):null;
  }
  function centreHere(){
    return enabled&&!busy&&!dialog.open&&centre(hovering?hovered:chart.aim.current?.record);
  }
  function hover(x,y,camera,tap=false,touch=false,inspect=false){
    hovering=false;
    if(!enabled||busy||dialog.open)return false;
    if(!tap&&canFly&&chart.aim.current?.approaching)return false;
    const rect=canvas.getBoundingClientRect();
    const w=rect.width,h=rect.height;
    const best=chart.pick(camera,x-rect.left,y-rect.top,w,h,touch?19:8,!tap);
    if(!best.length){show(ring,false);return false}
    const p=best[0], row=chart.record(p.catalogue+':'+p.index);
    if(!row){show(ring,false);return false}
    if(tap){
      let ids=best.map(v=>v.catalogue+':'+v.index);
      const aim=(touch||chart.aim.current?.approaching)&&chart.aim.current;
      let picked=row;
      if(aim && aim.record.id!==row.id && insideRing(aim.centre,x-rect.left,y-rect.top,w,h,camera)){
        // Keep all the neighbours of a point covered by a fingertip.
        picked=aim.record;
        ids=[picked.id,...ids.filter(id=>id!==picked.id)];
      }
      if(canFly&&!inspect){
        nearbyIds=ids;
        show(ring,false);
        visit(picked.id,picked.nucleus?'approach':'inside');
      }else open(picked,finder,ids);
      return true;
    }
    hovered=row;hoverPx=p.hitPx||8;
    hoverCaption=surveyName(row)+' · '+(row.catalogue==='DESI'?'DESI DR1':row.source);
    hoverPoint.set(p.x,p.y,p.z);
    hoverX=x-rect.left;hoverY=y-rect.top;hovering=true;
    target.copy(hoverPoint).project(camera);
    paintHover((1+target.x)*.5*w,(1-target.y)*.5*h,w,h);
    return true;
  }
  function hideHover(){hovering=false;if(!busy)show(ring,false)}
  canvas.addEventListener('pointerleave',hideHover);
  canvas.addEventListener('pointerdown',hideHover);
  function update(active,pick,glide,hasBack,camera,w,h,channel,webFlightOn=true){
    canCentre=active;
    current=active?(chart.current||chart.aim.model):null;
    busy=!!(active&&glide);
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
      if(current){
        label(enter,current.record.nucleus?'See the core':'Fly inside');
        if(!busy){
          ribbon.disabled=false;ribbon.title='Catalogue details and viewpoints';
          ribbon.setAttribute('aria-label',surveyName(current.record)+'. '+ribbon.title);
        }
      }
      if(desiChip)show(desiChip,!!channel);
    }
    if(!busy){
      if(!enabled||dialog.open){hideHover();plot=false;return}
      const aim=chart.aim.current,approaching=canFly&&aim?.approaching;
      if(approaching)hovering=false;
      if(hovering){
        target.copy(hoverPoint).project(camera);
        const x=(1+target.x)*.5*w,y=(1-target.y)*.5*h;
        if(Math.abs(target.z)<=1&&Math.hypot(x-hoverX,y-hoverY)<=hoverPx){
          paintHover(x,y,w,h);
          return;
        }
        hideHover();
      }
      if(aim){
        target.copy(aim.centre).project(camera);
        if(Math.abs(target.x)<=1&&Math.abs(target.y)<=1&&Math.abs(target.z)<=1){
          const caption=approaching?(fine?'Hold S to reverse':'Pinch to go back'):
            canFly?(aim.centred?flyHint:pointHint):fine?'Click to inspect':'Tap to inspect';
          marker((1+target.x)*.5*w,(1-target.y)*.5*h,w,h,caption,false,approaching?'approaching':'');
        }else show(ring,false);
      }else if(plot)show(ring,false);
      plot=!!aim;
      return;
    }
    hovering=false;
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
    plot=true;
  }
  function dispose(){
    openers.delete(dialog);
    ribbon.removeEventListener('click',intercept,true);
    canvas.removeEventListener('pointerleave',hideHover);
    canvas.removeEventListener('pointerdown',hideHover);
    dismiss();actions.remove();dialog.remove();ring.remove();
  }
  return {update,hover,hoverTarget,pointerTarget,hideHover,dismiss,dispose,open,centreHere};
}
