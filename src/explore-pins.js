// The projection is the anchor. Only the name can change sides to make room.
import { discoveryPick } from './discovery.js';
import { starThumbnail } from './stellar-preview.js';
import { isActiveNucleus } from './stellar-surface.js';
import { SOLAR_INFO } from './solar-info.js';
import { guardStarTap, measuredPreview } from './star-index.js';
import { shortTitle } from './star-title.js';

const places = {
  HOME: ['Milky Way', 'Our galaxy', 'The Sun lies in a minor arm of this barred spiral. Look for its thin, dark dust layer as you turn the disc on its side.', 'galaxy'],
  CMB: ['Oldest light', 'Planck · false colour', 'Tiny temperature differences in the early Universe. This sphere maps directions on our sky. It is not a wall in space.', 'cmb'],
  SUN: ['Sun', 'Our star · Orion Spur', 'A single yellow dwarf in the Galactic disc. Its light takes about eight minutes to reach Earth.', 'solar'],
  SGR_A: ['Sgr A*', 'Galactic centre', 'Sagittarius A* is the supermassive black hole at the centre of our Galaxy. Its close view is a simulation.'],
  M31: ['Andromeda', 'M31 · about 2.54 Mly', 'The tilted disc reveals two dusty rings. The bright centre holds a much older population of stars.', 'view:M31'],
  M33: ['Triangulum', 'M33 · about 2.73 Mly', 'Open spiral arms surround a small nucleus. The pink knot in one arm is the stellar nursery NGC 604.', 'view:M33'],
  LMC: ['Large Cloud', 'LMC · about 163 kly', 'The Large Magellanic Cloud has a bar offset from its centre. Young stars light up the Tarantula Nebula beside it.', 'view:LMC'],
  SMC: ['Small Cloud', 'SMC · about 200 kly', 'The Small Magellanic Cloud stretches far along our line of sight. Its wing points towards the Large Cloud.', 'view:SMC'],
  M32: ['M32', 'Compact elliptical galaxy', 'A small companion seen against Andromeda. Its distance is uncertain enough that its position in depth may change.', 'view:M32'],
  M110: ['M110', 'Dwarf elliptical galaxy', 'A diffuse companion of Andromeda. Its light spreads across a much wider area than the compact core of M32.', 'view:M110'],
  CL_VIRGO: ['Virgo', 'Galaxy cluster · about 54 Mly', 'The giant elliptical galaxy M87 lies near the heart of this cluster. Here the distance scale is compressed.', 'virgo_core'],
  CL_LOCAL_GRP: ['Local Group', 'Our galactic neighbourhood', 'The Milky Way and Andromeda dominate this group. Many of its smaller galaxies are too faint to see here.', 'local_group']
};
const byRank=(a,b)=>a.priority-b.priority || a.depth-b.depth || a.id.localeCompare(b.id);
const bound=(x,min,max)=>Math.max(min,Math.min(x,max));
const word=s=>s[0].toUpperCase()+s.slice(1).toLowerCase();
const fromLeft=['left','right','dot'],fromRight=['right','left','dot'];
const targetSize=44;
const radius=targetSize/2;
// Half of what can be seen of a mark, in CSS pixels.
const MARK=12;
const discoveryRanks=[-1,.1,.76,1.8];
const isStudy=item=>!!item?.source_id&&!item.isContext;

function describe(id,p,solar) {
  const item=p.caseObj||p.lm||p;
  const place=places[id];
  const info=SOLAR_INFO[solar?p.stopKey:id];
  let title,meta,summary,stop,action;
  if(solar){
    title=info?.name||word(p.name);
    meta=info?.badge||word(p.kind);
    const stat=info?.stats?.[0];
    summary=stat?stat.k+' · '+stat.v:(p.sub||word(p.kind));
    if(info?.summary){
      const first=info.summary.split(/(?<=\.)\s+(?=[A-Z])/)[0];
      if(first.length<=133)summary=first;
    }
    // A stand-in is called that before anything is said about the real body.
    if(p.missing)summary=p.sub+'.';
    stop=p.stopKey;
  } else if(place) {
    [title,meta,summary,stop]=place;
  } else if(item.kind==='dwarf'){
    title=item.name;
    meta='Dwarf galaxy · '+item.kpc+' ± '+item.errorKpc+' kpc';
    summary='The distance and apparent shape come from observations. The depth and individual stars are modelled.';
    stop='view:'+id;
  } else if(item.kind==='cluster'){
    title=item.publicId;
    meta='Compressed scale · '+item.headlineMetric;
    summary=info?.tagline||item.shortName;
    stop=id;
    action='Explore';
  } else if(item.kind==='giant'){
    title=item.shortId;meta='Scale model';
    summary=item.publicId+' · '+item.headlineMetric;
    stop=id;action='View details';
  } else if(item.kind==='nebula'){
    title=item.shortId;meta='Nebula · '+item.distLabel;
    summary=item.publicId+' · '+item.telescope+' · '+item.wavelength;
    stop='nebula:'+id;action='Fly to nebula';
  } else if(item.kind==='black-hole'){
    title=item.shortId;meta='Black hole · '+item.distLabel;
    summary=item.shortName+' · '+item.headlineMetric;
  } else {
    const artefact=item.is_artefact||item.showcase_group==='artefact_lesson';
    title=item.isShowcase&&item.shortName?shortTitle(item.shortName):item.shortId||id;
    meta=artefact?'Instrumental artefact':('Gaia · '+(item.distShort||item.distLabel||'Light curve'));
    const change=item.headlineMetric?.includes('%')?item.headlineMetric+(item.event_sign==='brightening'?' rise':' dip'):'';
    summary=[item.publicId,change].filter(Boolean).join(' · ');
    action=isStudy(item)?(isActiveNucleus(item)?'Visit source':'Fly to star'):'Visit star';
  }
  return {title,meta,summary,stop,more:!!(place&&info)||item.kind==='nebula',action:action||(stop?'Fly closer':'View details')};
}

export function createExplorePins(layer,callbacks) {
  const panel=document.createElement('section');
  panel.className='pin-reader';panel.id='pinReader';panel.hidden=true;
  panel.innerHTML=`<button class="pin-close" type="button" aria-label="Close object information">×</button>
    <div class="pin-meta" id="pinMeta"></div><h3 id="pinName"></h3><p id="pinDescription"></p>
    <div class="pin-curve" id="pinCurve" hidden></div>
    <div class="pin-hint"></div><div class="pin-actions"><button type="button" class="pin-fly"></button>
    <button type="button" class="pin-more">Details</button></div>`;
  panel.setAttribute('aria-labelledby','pinName');panel.setAttribute('aria-describedby','pinMeta pinDescription');
  const get=sel=>panel.querySelector(sel);
  const closeButton=get('.pin-close'), heading=get('h3'), meta=get('.pin-meta'), summary=get('p');
  const curvePanel=get('.pin-curve');
  let activeCurve;
  const hint=get('.pin-hint'), fly=get('.pin-fly'), more=get('.pin-more'), actions=get('.pin-actions');
  const nodes=new Map(), slots=[], ordered=[], nearby=[], used=[], active=new Set();
  const bar=document.getElementById('freeBar'), solarCard=document.getElementById('solarCard');
  const ribbon=document.getElementById('scaleRibbon'), head=document.querySelector('.topbar');
  const obstacles=[bar,solarCard,document.getElementById('visitCard'),ribbon,head,document.getElementById('nebulaCard'),document.getElementById('mwBeacon'),document.getElementById('exploreIntro'),document.getElementById('exploreHint'),document.getElementById('qRow'),document.getElementById('qTools')];
  const avoid=[];
  let levels=null;
  let dirty=true,domain='',reader=null,locked=false,timer,quiet=false,stamp=0;
  const allowTap=guardStarTap(layer);
  // chosen: the visitor picked one kind of star. keep: its gold stars, while there are only a few of them.
  let points=[],pointed=null,pendingPin=false,filmOnly=false,chosen=false,keep=[];
  let panelWidth=0,panelHeight=0,top=0,bottom=0,width=0,height=0;
  const invalidate=()=>{
    // A view at rest draws no picture of its own accord, and only a picture can use the new room.
    if(!dirty&&domain==='cosmic'&&!layer.hidden)callbacks.onRoom?.();
    dirty=true;
  };
  obstacles.push(...['proofLine','storyBar','qDepth','qHint','viewInfoPanel','qAsk','flightCard','mapDock','hrPanel'].map(id=>document.getElementById(id)));
  const observer=new ResizeObserver(invalidate), moved=new MutationObserver(invalidate);
  for(const node of obstacles)if(node){observer.observe(node);moved.observe(node,{attributes:true,attributeFilter:['class','style','hidden']})}
  const app=document.getElementById('app');
  if(app)moved.observe(app,{attributes:true,attributeFilter:['class']});
  // A change of the view can push a bar aside without a new size or class of its own, and some bars still slide when they are measured.
  if(document.body)moved.observe(document.body,{attributes:true,attributeFilter:['class']});
  const slid=e=>{if(!/color|shadow|opacity|visibility|filter/.test(e.propertyName||'')&&obstacles.some(node=>node&&e.target?.contains?.(node)))invalidate()};
  for(const type of ['transitionend','animationend'])document.addEventListener?.(type,slid);
  observer.observe(panel);
  window.addEventListener('resize',invalidate,{passive:true});
  layer.append(panel);
  function measure(){
    dirty=false;
    width=window.innerWidth;height=window.innerHeight;
    top=8;bottom=height-8;avoid.length=0;levels=null;
    for(const node of obstacles){
      if(!node||node.hidden||node.classList?.contains('gone'))continue;
      const r=node.getBoundingClientRect();
      if(!r.width||!r.height)continue;
      if(node===bar)bottom=r.top-6;
      else if(node===head)top=r.bottom+4;
      else avoid.push(r);
      // The names of the levels reach far into the picture. While they stand there, nothing else is written over them.
      if(node.id==='qDepth'){
        const words=[...node.querySelectorAll('span')].map(n=>n.getBoundingClientRect());
        levels=words.length?{left:r.left,right:Math.max(...words.map(b=>b.right)),top:Math.min(...words.map(b=>b.top)),bottom:Math.max(...words.map(b=>b.bottom))}:null;
        if(levels&&(node.classList.contains('told')||app?.classList.contains('practise-line')))avoid.push(levels);
      }
    }
    if(!panel.hidden){
      if(reader?.study)panel.style.setProperty('--pin-space',Math.max(80,bottom-top)+'px');
      panelWidth=panel.offsetWidth;panelHeight=panel.offsetHeight;
    }
  }
  function position(){
    if(!reader)return;
    if(dirty)measure();
    const w=panelWidth,h=panelHeight,x=reader.x,y=reader.y;
    const clampX=a=>bound(a,8,width-w-8),clampY=a=>bound(a,top,bottom-h);
    const options=[[x+32,y-h*.5],[x-32-w,y-h*.5],[x-w*.5,y-30-h],[x-w*.5,y+30]];
    let cost=Infinity,left=0,y0=0;
    for(const [a,b] of options){
      const l=clampX(a), t=clampY(b);
      let c=Math.abs(l-a)+Math.abs(t-b);
      for(const r of avoid)if(l+w>r.left&&l<r.right&&t+h>r.top&&t<r.bottom)c+=1000;
      for(const q of used)if(q!==reader&&l+w>q.l&&l<q.r&&t+h>q.y-radius&&t<q.y+radius)c+=140;
      if(x+radius>l&&x-radius<l+w&&y+radius>t&&y-radius<t+h)c+=500;
      if(c<cost){cost=c;left=l;y0=t}
    }
    const v='translate3d('+Math.round(left)+'px,'+Math.round(y0)+'px,0)';
    if(panel.dataset.placement!==v){panel.style.transform=v;panel.dataset.placement=v}
  }
  function dismiss(restore=false){
    clearTimeout(timer);
    if(!reader)return false;
    const b=reader.button,wasStudy=reader.study;
    if(reader.study){
      curvePanel.hidden=true;
      if(activeCurve)curvePanel.replaceChildren();
      panel.classList.remove('has-curve');
      panel.setAttribute('aria-describedby','pinMeta pinDescription');
      activeCurve=undefined;
    }
    reader=null;locked=false;
    panel.hidden=true;
    b.classList.remove('is-open');
    if(!wasStudy)b.setAttribute('aria-expanded','false');
    b.removeAttribute('aria-describedby');
    if(restore&&!b.hidden){quiet=true;b.focus({preventScroll:true});quiet=false}
    return true;
  }
  // The hover or keyboard preview reuses its chart as the camera moves.
  function refreshCurve(){
    if(!reader?.study)return;
    const curve=callbacks.resolveLc?.(reader.item)||null;
    if(curve===activeCurve)return;
    activeCurve=curve;
    const chart=measuredPreview(curve,240,40);
    const intro=callbacks.starIntro?.(reader.item);
    summary.textContent=intro||reader.copy.summary;
    curvePanel.hidden=!chart;
    panel.classList.toggle('has-curve',!!chart);
    panel.setAttribute('aria-describedby',chart?'pinMeta pinDescription pinCurve':'pinMeta pinDescription');
    if(!locked)reader.button.setAttribute('aria-describedby',chart?'pinDescription pinCurve':'pinDescription');
    if(chart){
      const caption=document.createElement('span');
      const count=chart.dataset.visits;
      caption.textContent='Brightness · '+(curve.markedOnly?'Marked visits only':count+' Gaia '+(count==='1'?'visit':'visits'));
      curvePanel.replaceChildren(chart,caption);
    }else curvePanel.replaceChildren();
    dirty=true;
    if(!panel.hidden)position();
  }
  function open(q,pin=false,keyboard=false){
    if(quiet||q.button.hidden||layer.hidden)return;
    clearTimeout(timer);
    if(!pin&&(locked||reader===q))return;
    if(reader!==q)dismiss();
    reader=q;locked=pin;
    const copy=q.copy;
    q.button.classList.add('is-open');
    if(!q.study)q.button.setAttribute('aria-expanded',String(pin));
    if(!pin)q.button.setAttribute('aria-describedby','pinDescription');
    else q.button.removeAttribute('aria-describedby');
    panel.setAttribute('role',pin?'dialog':q.study?'region':'tooltip');
    panel.classList.toggle('is-study',q.study);
    heading.textContent=copy.title;meta.textContent=copy.meta;
    if(!q.study)summary.textContent=copy.summary;
    else if(activeCurve===undefined)refreshCurve();
    hint.textContent=keyboard?'Press Enter for options':'Click to keep open';
    actions.hidden=!pin&&!q.study;
    closeButton.hidden=!pin;
    hint.hidden=pin||q.study;
    fly.textContent=copy.action;
    if(q.study&&fly.prepend){
      const icon=starThumbnail(q.item);
      if(icon)fly.prepend(icon);
    }
    more.hidden=q.study||!copy.more&&!q.read;
    more.textContent=q.read?'How we know':copy.stop?.startsWith('nebula:')?'View image':'Details';
    panel.classList.toggle('is-held',pin);
    panel.hidden=false;dirty=true;
    position();
    if(keyboard&&pin)fly.focus({preventScroll:true});
  }
  function leave(){
    clearTimeout(timer);
    if(!locked)timer=setTimeout(()=>{
      if(!locked&&reader&&!panel.matches(':hover, :focus-within')&&!reader.button.matches(':hover, :focus-visible'))dismiss();
    },200);
  }
  function visitStar(id){
    if(domain!=='cosmic'||layer.hidden)return;
    // Remove the hit targets immediately. A compatibility click cannot
    // restart the flight, and no queued hover can reopen a preview.
    hide('cosmic');
    callbacks.onUiSfx?.('filter');
    callbacks.onWarpToCase(id);
  }
  function visit(details){
    if(!reader)return;
    const {id,copy,button,item,read}=reader;
    dismiss();callbacks.onUiSfx?.('filter');
    if(details&&read&&callbacks.onReadPin?.(id,item,copy.title,button))return;
    if(details)callbacks.onDetails(id);
    else if(copy.stop)callbacks.onFreeStop(copy.stop);
    else callbacks.onWarpToCase(id);
  }
  closeButton.addEventListener('click',()=>dismiss(true));
  fly.addEventListener('click',ev=>{
    if(reader?.study){
      ev.stopPropagation();
      if(allowTap(ev))visitStar(reader.id);
    }else visit(false);
  });
  more.addEventListener('click',()=>visit(true));
  panel.addEventListener('click',ev=>{
    if(!reader||locked)return;
    if(reader.study){
      ev.stopPropagation();
      if(allowTap(ev))visitStar(reader.id);
    }else open(reader,true);
  });
  panel.addEventListener('pointerenter',()=>{
    clearTimeout(timer);
    // A hover queued on the way to the button must not swap the target.
    if(!pendingPin)pointed=null;
  });
  panel.addEventListener('pointerleave',leave);
  document.addEventListener('pointerdown',ev=>{
    if(reader&&!panel.contains(ev.target)&&!reader.button.contains(ev.target))dismiss();
  },true);
  document.addEventListener('focusin',ev=>{
    if(reader&&!panel.contains(ev.target)&&!reader.button.contains(ev.target))dismiss();
  });
  function setLabel(q,value){
    const label=String(value??'');
    if(q.label===label)return;
    q.label=label;
    q.button.lastElementChild.textContent=label;
    q.textWidth=Math.min(142,Math.ceil(label.length*6.8)+15);
  }
  function announce({button,copy,study,missing}){
    button.setAttribute('aria-label',copy.title+'. '+copy.meta+'. '+(missing?copy.summary+' ':'')+(study?copy.action+'. View light curve':'Show information'));
    button.classList.toggle('is-missing',!!missing);
  }
  // A map or a model can fail or arrive while its label is on screen, even while its panel is open.
  function follow(q,data){
    const missing=data.missing||'';
    if(q.missing===missing)return;
    q.missing=missing;
    q.copy=describe(q.id,data,true);
    announce(q);
    if(reader===q)summary.textContent=q.copy.summary;
  }
  function make(p,solar) {
    const button=document.createElement('button');
    const copy=describe(p.id,p.data,solar);
    const item=p.data.caseObj||p.data.lm||p.data;
    const study=!solar&&isStudy(p.data.caseObj);
    const read=!!(study&&callbacks.starIntro||!solar&&(item.kind==='black-hole'||item.kind==='dwarf'||['SGR_A','SUN'].includes(p.id)));
    const q={id:p.id,button,copy,x:0,y:0,stamp,item,study,read,missing:p.data.missing||''};
    button.type='button';button.className='sky-pin';button.dataset.object=p.id;
    announce(q);
    if(study)button.setAttribute('aria-controls','caseDrawer');
    else{
      button.setAttribute('aria-haspopup','dialog');button.setAttribute('aria-controls',panel.id);
      button.setAttribute('aria-expanded','false');
    }
    button.innerHTML='<i aria-hidden="true"></i><span aria-hidden="true"></span>';
    const pick=discoveryPick(p.data.caseObj);
    setLabel(q,p.data.isFilm?'Story star '+p.data.isFilm:pick?.label||copy.title);
    if(p.data.isFilm)button.classList.add('is-film');
    button.classList.toggle('is-star',!!p.data.caseObj);
    button.hidden=true;
    button.classList.toggle('is-home',['HOME','SUN','sun','SGR_A'].includes(q.id));
    // A pin can pass under a stationary cursor during a flight. Only an
    // intentional pointer movement should open its preview on arrival.
    button.addEventListener('pointermove',ev=>{if(ev.pointerType!=='touch'&&!ev.buttons)open(q)});
    button.addEventListener('pointerleave',leave);
    button.addEventListener('focus',()=>{if(button.matches(':focus-visible'))open(q,false,true)});
    button.addEventListener('blur',leave);
    button.addEventListener('click',ev=>{
      ev.stopPropagation();
      if(study){
        if(!button.hidden&&active.has(q)&&allowTap(ev))visitStar(q.id);
        return;
      }
      if(reader===q&&locked)dismiss();else open(q,true,!ev.detail);
    });
    layer.insertBefore(button,panel);return q;
  }
  function hide(which){
    if(which&&which!==domain)return;
    if(!layer.hidden){dismiss();layer.hidden=true}
    domain='';
    points=[];keep=[];pointed=null;pendingPin=false;
  }
  function candidate(id,data,priority,depth=0){
    if(!Number.isFinite(data.x)||!Number.isFinite(data.y))return;
    const i=ordered.length+nearby.length;
    const s=slots[i]||(slots[i]={});
    s.id=id;s.data=data;s.priority=priority;s.depth=depth;
    // The nearby clean sample always follows every other label priority.
    if(priority===7)nearby.push(s);
    else ordered.push(s);
  }
  function bMark(q,on){
    if(q.chosen===!!on)return;
    q.chosen=!!on;q.button.classList.toggle('is-located',!!on);
  }
  function blocked(l,r,y,id){
    for(let i=0;i<avoid.length;i++){
      const b=avoid[i];
      if(r>b.left-5&&l<b.right+5&&y+radius>b.top-4&&y-radius<b.bottom+4)return true;
    }
    for(let i=0;i<used.length;i++){
      const b=used[i];
      if(r>b.l-6&&l<b.r+6&&Math.abs(y-b.y)<targetSize+4)return true;
    }
    // A kept star does not stand in its own way.
    for(const p of keep)if(p.id!==id&&r>p.x-radius-6&&l<p.x+radius+6&&Math.abs(y-p.y)<targetSize+4)return true;
    return false;
  }
  function roomForTarget(x,y,id){
    return x>=radius+3&&x<=width-radius-3&&y>=top+radius&&y<=bottom-radius&&!blocked(x-radius,x+radius,y,id);
  }
  function render(next,studyOnly=false,discovering=false){
    if(domain!==next){dismiss();domain=next;dirty=true}
    if(dirty)measure();
    const solar=next==='solar',small=width<620||height<480;
    const limit=small?5:solar?12:8;
    active.clear();used.length=0;stamp++;
    ordered.sort(byRank);
    for(let i=0;i<ordered.length+nearby.length;i++){
      if(used.length>=limit)break;
      // Only sort this final group if a slot remains after collision checks.
      if(i===ordered.length){
        // Narrow dense fields before sorting. A higher ranked label that
        // already occupies the hit target cannot move again this frame.
        if(nearby.length>32&&used.length){
          let count=0;
          for(let j=0;j<nearby.length;j++){
            const item=nearby[j];
            const x=Math.round(item.data.x*2)*.5,y=Math.round(item.data.y*2)*.5;
            if(roomForTarget(x,y,item.id))nearby[count++]=item;
          }
          nearby.length=count;
          if(!count)break;
        }
        nearby.sort(byRank);
      }
      const c=i<ordered.length?ordered[i]:nearby[i-ordered.length];
      const x=Math.round(c.data.x*2)*.5,y=Math.round(c.data.y*2)*.5;
      // Every placement includes the same 44 px hit target. An overlap
      // here rules out both labels and the dot before creating a button.
      if(!roomForTarget(x,y,c.id))continue;
      const key=next+'/'+c.id;
      let q=nodes.get(key);
      if(!q){q=make(c,solar);nodes.set(key,q)}
      else if(solar)follow(q,c.data);
      const text=q.textWidth;
      let side='';let l,r;
      const sides=((reader===q&&q.side==='left')||c.id==='M31'&&ordered.some(entry=>entry.id==='M33'&&entry.data.x>x)||c.data.isFilm&&x>width*.55)?fromLeft:fromRight;
      for(const option of sides){
        if(option!=='dot'&&!c.data.chosen&&!c.data.focus){
          if(c.data.isFilm&&!studyOnly)continue;
          if(!c.data.isFilm&&(used.length>=(small?3:discovering?6:5)||c.data.caseObj&&used.length>=(small?2:3)&&c.priority>=0))continue;
        }
        l=x-radius-(option==='left'?text+4:0);r=x+radius+(option==='right'?text+4:0);
        if(l<3||r>width-3)continue;
        if(option!=='dot'&&blocked(l,r,y,c.id))continue;
        side=option;break;
      }
      if(!side||active.has(q))continue;
      bMark(q,c.data.chosen);
      if(q.isFilm!==!!c.data.isFilm||q.inStudy!==studyOnly){
        q.isFilm=!!c.data.isFilm;q.inStudy=studyOnly;
        q.button.classList.toggle('is-film',q.isFilm&&studyOnly);
        setLabel(q,q.isFilm&&studyOnly?'Story star '+c.data.isFilm:
          discoveryPick(c.data.caseObj)?.label||q.copy.title);
      }
      const b=q.button;
      q.l=l;q.r=r;q.stamp=stamp;used.push(q);active.add(q);
      if(b.hidden)b.hidden=false;
      if(q.side!==side){b.dataset.side=q.side=side}
      if(q.x!==x||q.y!==y){
        q.x=x;q.y=y;b.style.transform='translate3d('+(x-radius)+'px,'+(y-radius)+'px,0)';
      }
    }
    for(const [id,q] of nodes){
      if(active.has(q))continue;
      if(reader===q)dismiss();
      if(!q.button.hidden)q.button.hidden=true;
      if(nodes.size>64&&stamp-q.stamp>120){q.button.remove();nodes.delete(id)}
    }
    if(layer.hidden)layer.hidden=false;
    if(reader)position();
  }
  return {
    dismiss,hide,refreshCurve,
    coversCaption(l,r,y){
      if(domain!=='cosmic'||layer.hidden)return false;
      if(y<top+13||y>bottom-13)return true;
      for(let i=0;i<used.length;i++){
        const b=used[i];
        if(l<b.r&&r>b.l&&Math.abs(y-b.y)<26)return true;
      }
      return false;
    },
    /** What the names of the gold stars have to leave free: the rows at the top and bottom, the panels and the other names. A star that
     *  the visitor looked up already has its name, and the gold one would lie on top of it. Of a mark only what can be seen counts, not its
     *  whole click area: many gold stars stand close to the Sun. */
    room(){
      if(dirty)measure();
      // On a wide screen they also keep clear of the place where the names of the levels come back under the pointer. Beside the open list of
      // stars that would be the middle of the picture, so there they make room only while the levels are named.
      const keep=levels&&width>=620&&height>=480&&!document.body?.classList.contains('stars-open')&&!avoid.includes(levels)?[...avoid,levels]:avoid;
      return {top,bottom,taken:[...keep.map(b=>[b.left,b.top,b.right,b.bottom]),...layer.hidden?[]:used.filter(q=>!q.study||q.chosen).flatMap(q=>[[q.x-MARK,q.y-MARK,q.x+MARK,q.y+MARK],[q.side==='left'?q.l:q.x-MARK,q.y-13,q.side==='right'?q.r:q.x+MARK,q.y+13]])]};
    },
    /** A panel or a line came or went, so there may be room for another name. */
    get moved(){return dirty&&!layer.hidden&&domain==='cosmic'},
    pointAtStar(x,y,activate=false){
      if(domain!=='cosmic'||layer.hidden||!points.length||locked)return false;
      let target=null,score=activate?14*14:8*8;
      // A click can visit a visible source even when no label fits.
      // Only a preview needs a DOM anchor on the next frame.
      for(let i=0;i<points.length;i++){
        const s=points[i];
        const dx2=(s.x-x)**2;
        if(!s.visible||dx2>=score||(filmOnly&&!s.isFilm))continue;
        // Among several stars under the pointer the gold one is meant. It can be chosen from any distance.
        const d=(dx2+(s.y-y)**2)*(s.gold?.25:1);
        if(!(d<score))continue;
        if(!s.gold&&!chosen&&s.depth>(s.isFilm||discoveryPick(s.caseObj)?3.6:s.caseObj.isShowcase?1.95:1.04))continue;
        score=d;target=s;
      }
      if(activate&&isStudy(target?.caseObj)){
        visitStar(target.id);
        return true;
      }
      pointed=target?.id||null;
      pendingPin=activate&&!!target;
      if(!target&&reader&&!locked)leave();
      return !!target;
    },
    /** kind.chosen: only one kind of star is on screen. kind.told: the gold stars in the view. */
    cosmos(projected,sun,context,radius,nearSun,studyOnly=false,discovering=false,kind={}){
      points=projected;filmOnly=studyOnly;chosen=!!kind.chosen;
      const told=kind.told??[];
      // A mark of the Sun or of a galaxy may hide a gold star among many, but not the only one of its kind.
      keep=chosen&&told.length<4?told:[];
      ordered.length=nearby.length=0;
      let selected='';
      if(sun?.visible)candidate('SUN',sun,discovering?.4:0);
      for(const p of context){
        if(!p.visible)continue;
        if(p.chosen){selected=p.id;candidate(p.id,p,-2);continue}
        if(p.focus){candidate(p.id,p,-1.7);continue}
        const k=p.lm.kind;
        let rank=p.id==='HOME'?0:places[p.id]?1:k==='dwarf'?2:k==='cluster'?3:k==='nebula'?4:6;
        if(k==='nebula'&&p.depth<(p.lm.viewDist||.05)*2)rank=1;
        if(k==='black-hole'&&p.id!=='SGR_A'&&(!p.lm.featuredBh||!nearSun))continue;
        if(k==='giant'&&radius>4)continue;
        if(discovering){
          if(p.id==='LMC')rank=-.5;
          else if(p.id==='SMC')rank=.2;
          else if(p.id==='SGR_A')rank=.65;
        }
        candidate(p.id,p,rank,p.depth);
      }
      const readerId=reader?.id;
      for(const p of projected){
        if(!p.visible||p.id===selected)continue;
        // The gold stars have names of their own (story-names.js). Here only the star under the pointer opens its card, once and not twice.
        if(callbacks.goldNames&&!(chosen&&!told.length)){if(p.id===readerId||p.id===pointed&&!callbacks.named?.(p.id))candidate(p.id,p,-1.5,p.depth);continue}
        if(p.isFilm&&p.depth<3.6&&!discovering){
          candidate(p.id,p,studyOnly?-1:1.55,p.depth);
          continue;
        }
        if(studyOnly)continue;
        // A kind without a gold star keeps the plain names of its own.
        if(callbacks.goldNames){candidate(p.id,p,p.id===pointed||p.id===readerId?-1.5:1.5,p.depth);continue}
        // Keep the discovery rank while the card is open. A lower pointer
        // priority would let a nearby Sun take its slot and dismiss the card.
        const pick=p.isShowcase&&discoveryPick(p.caseObj);
        if(pick&&p.depth<3.6)candidate(p.id,p,discovering?discoveryRanks[pick.order]:1.2+.04*pick.order,p.depth);
        else if(p.id===pointed||p.id===readerId)candidate(p.id,p,1.5,p.depth);
        else if(!discovering&&p.isShowcase&&p.depth<1.6)candidate(p.id,p,nearSun?3:4,p.depth);
        else if(!discovering&&nearSun&&p.depth<.14&&p.in_417_clean)candidate(p.id,p,7,p.depth);
      }
      render('cosmic',studyOnly,discovering);
      if(pointed){
        const q=nodes.get('cosmic/'+pointed);
        if(q&&active.has(q))open(q,pendingPin);
        pendingPin=false;pointed=null;
      }
    },
    solar(labels){
      ordered.length=nearby.length=0;keep=[];
      for(const p of labels){
        if(p.stopKey)candidate(p.id,p,p.kind==='sun'?0:p.kind==='planet'?1:p.kind==='moon'?3:2,p.dist);
      }
      render('solar');
    }
  };
}
