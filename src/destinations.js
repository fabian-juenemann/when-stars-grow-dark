import { DEEP_SKY_NEBULAE } from './scene-nebulae.js';

// Preserve a short path between scales, with individual views in a searchable index.
const groups=[
  ['Discover',[
    ['discover','Milky Way and Clouds','start Gaia dimming stars'],
    ['alpha_cen','Alpha Centauri','Proxima A B triple stars exoplanets'],
    ['giants','Giants of the Universe','sizes scales'],
    ['notes','Field notes','observatories telescopes images landmarks findings ideas science references'],
  ]],
  ['Across the Universe',[
    ['observable','Observable Universe','Observation horizon'],
    ['cmb','Oldest light','Planck CMB background'],
    ['web','Cosmic Web','surveys'],
    ['virgo','Virgo Cluster'],['virgo_core','Heart of Virgo','M87'],
    ['local_group','Local Group']
  ]],
  ['Milky Way',[
    ['galaxy','Galactic disc','Milky Way home'],
    ['galaxy_face','Spiral arms','top face'],
    ['galaxy_edge','Dust in profile','side edge'],
    ['galaxy_bar','Galactic bar','core'],
    ['galaxy_arm','Inside an arm','disc'],
    ['sun_gal','Solar neighbourhood','Sun'],
    ['solar_sky','Sky from the Sun','Earth'],
    ['sgr_a','Sagittarius A*','Sgr A black hole']
  ]],
  ['Nearby galaxies',[
    ['lmc','Magellanic Clouds','SMC'],
    ['view:LMC','Large Cloud','Large Magellanic Cloud Tarantula'],
    ['view:SMC','Small Cloud','Small Magellanic Cloud'],
    ['view:M31','Andromeda'],
    ['view:M31:pole','Andromeda from above','face'],
    ['view:M31:edge','Andromeda in profile','side'],
    ['view:M33','Triangulum'],
    ['view:M33:pole','Triangulum from above','face']
  ]],
  ['Dwarf galaxies',[
    ['view:M32','Messier 32','Andromeda'],
    ['view:M110','Messier 110','Andromeda'],
    ['view:NGC147','NGC 147','Andromeda'],
    ['view:NGC185','NGC 185','Andromeda'],
    ['view:SGR_D','Sagittarius Dwarf'],
    ['view:FORNAX_D','Fornax Dwarf'],
    ['view:SCULPTOR_D','Sculptor Dwarf']
  ]],
  ['In the film',[
    ['study','Locate the three stars','story Gaia measurements'],
    ['film_stars','See their light curves','dimming stars']
  ]],
  ['Nebulae',DEEP_SKY_NEBULAE.map(n=>['nebula:'+n.id,n.shortId,n.publicId+' '+n.shortName])],
  ['Solar System',[
    ['solar','Solar System','overview'],
    ['sun','The Sun','Sol'],['mercury','Mercury'],['venus','Venus'],['earth_solar','Earth'],
    ['mars','Mars'],['jupiter','Jupiter'],['saturn','Saturn'],['uranus','Uranus'],['neptune','Neptune'],
    ['pluto','Pluto'],['earth','ESA in Europe'],['gaia','Gaia at L2']
  ]]
];
const paths={
  cosmic:['observable','cmb','web','virgo','local_group','view:M31','view:M33','lmc','discover','galaxy','galaxy_arm','sun_gal','solar_sky'],
  solar:['solar','sun','mercury','venus','earth_solar','mars','jupiter','saturn','uranus','neptune','pluto','earth','gaia']
};
const labels={
  web:'Places',discover:'Places',galaxy:'Galactic disc',study:'Film stars',sky_direction:'Sky direction',located:'Selected star',observable:'Universe',solar:'Places',sun_gal:'Near the Sun',solar_sky:'Local sky',
  galaxy_face:'Spiral arms',galaxy_arm:'Inside an arm',galaxy_edge:'Dust lanes',galaxy_bar:'Galactic bar',
  'view:M31:pole':'M31 from above','view:M33:pole':'M33 from above','view:M31:edge':'M31 in profile',
  'view:SGR_D':'Sgr Dwarf',lmc:'Clouds'
};
// People can browse without knowing a catalogue name. Keep the vocabulary
// with each group so a category button and its search term agree.
const topics = [
  ['stars','Stars','Explore the stars in the study, see their light curves or visit our nearest neighbours.','star|stellar|suns|study stars|sterne|stern'],
  ['planets','Planets','Visit the eight planets around the Sun or compare them with smaller dwarf planets.','planet|world|worlds|planeten'],
  ['moons','Moons','These worlds orbit planets or dwarf planets. Choose one to see it up close.','moon|natural satellites|natural satellite|mond|monde'],
  ['nebulae','Nebulae','Clouds of gas and dust can hide newborn stars or trace the remains of dying ones.','nebula|nebulas|clouds of gas|gas cloud|gas clouds|nebel'],
  ['holes','Black holes','Visit the centre of our galaxy or see a star orbiting an unseen companion.','black hole|blackhole|blackholes|bh|schwarzes loch|schwarze löcher'],
  ['galaxies','Galaxies','Explore our galactic neighbours or browse distant galaxies by their shape.','galaxy|galaxies by type|galaxy types|galaxie|galaxien'],
  ['quasars','Quasars','A quasar is a dazzling galactic centre powered by matter falling towards a supermassive black hole.','quasar|qso|qsos|quasi stellar objects|quasare|quasaren|mquasar'],
  ['clusters','Galaxy clusters','Galaxies gather into groups and clusters. Larger patterns link many of these together.','cluster|clusters|galaxy cluster|cluster of galaxies|galaxienhaufen'],
  ['small','Comets and asteroids','Some of these small bodies grow a tail when they approach the Sun.','small body|small bodies|comets and asteroids'],
  ['milky','Milky Way','Turn our galaxy on its side, look down on the spiral arms or visit the Sun’s neighbourhood.','our galaxy|milkyway|milchstraße|milchstrasse'],
  ['cosmos','The Universe','Travel from nearby groups of galaxies to the oldest light we can see.','universe|cosmos|large scale structures|universum'],
  ['missions','Spacecraft','Follow a probe, find a space telescope or visit the International Space Station.','space craft|missions|mission|satellites|satellite|space missions|raumsonden']
];
const solarMoons = [
  ['Earth','moon'], ['Mars','phobos deimos'], ['Jupiter','io europa ganymede callisto'],
  ['Saturn','mimas enceladus tethys dione rhea titan iapetus'],
  ['Uranus','miranda ariel umbriel titania oberon'], ['Neptune','triton'], ['Pluto','charon']
];
const catalogue = [
  ['catalogue:all','Browse all galaxies','all types survey classifications catalogue catalog galaxies by shape','galaxies','Explore the full catalogue'],
  ['catalogue:quasars','Browse all quasars','quasar qso bright nuclei distant bright centres','quasars galaxies','Brilliant galactic centres'],
  ['catalogue:active','Active galaxies','active galaxy nuclei agn active galactic nucleus','galaxies','Light from matter around a black hole'],
  ['catalogue:spirals','Spiral galaxies','spiral spirals disc arms pinwheel','galaxies','Discs with curving arms'],
  ['catalogue:ellipticals','Elliptical galaxies','elliptical ellipticals oval round','galaxies','Rounded or oval shapes'],
  ['catalogue:irregulars','Irregular galaxies','irregular irregulars uneven','galaxies','No regular outline'],
  ['catalogue:lenticulars','Lenticular galaxies','lenticular lenticulars lens shaped','galaxies','Smooth discs without clear arms']
];
const extraTerms = {
  study:'three stars in the film story',film_stars:'film story study lightcurve lightcurves',
  alpha_cen:'nearest stars nearest star system',solar:'our planets solar system',
  sgr_a:'central supermassive black hole sagittarius a sgr a',
  galaxy:'the Milky Way our galaxy spiral',galaxy_face:'spiral arms',
  mars:'red planet terrestrial rocky',earth_solar:'home blue planet terrestrial rocky Earth',
  mercury:'terrestrial rocky',venus:'terrestrial rocky',
  jupiter:'gas giant',saturn:'gas giant rings',uranus:'ice giant',neptune:'ice giant',
  pluto:'dwarf planet',ceres:'dwarf planet asteroid belt',bennu:'asteroid rocky space rock',
  comet67p:'comet 67p',halley:'comet halley',solar_sky:'night sky constellations',
  parker:'space probe',voyager:'space probe',juno:'space probe',cassini:'space probe',rosetta:'space probe',
  jwst:'Webb telescope',roman:'Roman telescope',tess:'TESS telescope',gaia:'Gaia space telescope observatory',
  cmb:'cosmic microwave background afterglow',observable:'observable universe edge horizon',
  'nebula:M42_ORION':'star nursery star forming','nebula:NGC3324_CARINA':'star nursery stellar nursery',
  'nebula:M16_PILLARS':'star nursery stellar nursery star forming','nebula:NGC6543_CATEYE':'planetary nebula',
  'view:M31':'Messier 31 spiral', 'view:M33':'Messier 33 spiral',
  'view:SGR_D':'Sgr Sagittarius dwarf galaxy',web:'large scale structure universe'
};
const tags = {
  stars:'study film_stars sun alpha_cen',
  planets:'mercury venus earth_solar mars jupiter saturn uranus neptune pluto ceres',
  small:'ceres bennu halley comet67p',missions:'gaia',
  milky:'discover galaxy galaxy_face galaxy_edge galaxy_bar galaxy_arm sun_gal solar_sky sgr_a',
  cosmos:'observable cmb web virgo virgo_core local_group',
  holes:'sgr_a',clusters:'virgo virgo_core local_group',
  galaxies:'lmc galaxy galaxy_face galaxy_edge galaxy_bar galaxy_arm'
};
const clean = value => String(value || '').normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase()
  .replace(/[^a-z0-9]+/g,' ').trim();
const compact = value => clean(value).replace(/ /g,'');
const aliases = new Map();
for (const [id,label,,terms] of topics) {
  for (const word of [label,...terms.split('|')]) aliases.set(compact(word),id);
}
const singular = new Map(Object.entries({
  galaxies:'galaxy',moons:'moon',nebulae:'nebula',nebulas:'nebula',stars:'star',holes:'hole',
  planets:'planet',comets:'comet',asteroids:'asteroid',clusters:'cluster',missions:'mission',
  quasars:'quasar',telescopes:'telescope',probes:'probe',giants:'giant',spirals:'spiral',
  clouds:'cloud',superclusters:'supercluster',satellites:'satellite',dwarfs:'dwarf',nurseries:'nursery'
}));
const normal = value => clean(value).replace(/\b(m|ngc|bh|ic)\s+(\d+)/g,'$1$2')
  .replace(/\b(near us|close to us)\b/g,'nearby').split(' ').map(w=>singular.get(w)||w).join(' ');
const smallBodies = new Set(tags.small.split(' '));

function sectionsFor(missions, objects, solar) {
  const links = [['Study stars',[
    ['star_index','Browse the study stars','Gaia study research light curves measured variability brightness','stars']
  ]]];
  const systems = objects.filter(o=>o.kind==='black-hole' && o.id.startsWith('GAIA_BH') && !o.nonClickable)
    .map(o=>['case:'+o.id,o.shortId,o.shortName+' black hole binary system','holes',o.featuredBh ? o.shortName : '']);
  const clusters = Object.entries(solar)
    .filter(([id])=>id.startsWith('CL_') && !['CL_LOCAL_GRP','CL_VIRGO','CL_BOOTES_VOID','CL_SLOAN','CL_NGC6505'].includes(id))
    .map(([id,o])=>[id,o.name,o.badge,'clusters']);
  const moons = solarMoons.map(([planet,ids])=>[planet==='Earth'?'Earth’s moon':'Moons of '+planet,
    ids.split(' ').filter(id=>solar[id]).map(id=>[id,solar[id].name,planet+' '+solar[id].badge,'moons'])]);
  const craft = missions.map(m=>[m.id,m.label,[m.title,solar[m.id]?.name,solar[m.id]?.badge].join(' '),
    smallBodies.has(m.id)?'small':'missions']);
  const main = groups.map(([name,entries])=>[name,entries.filter(([id])=>id!=='pluto')]);
  return [
    ...links,['Galaxy catalogue',catalogue],...main,
    ['More distant views',[
      ['CL_NGC6505','NGC 6505','gravitational lens Einstein ring Euclid','galaxies'],
      ['CL_SLOAN','Sloan Great Wall','wall galaxies filament','cosmos'],
      ['CL_BOOTES_VOID','Boötes Void','void empty space','cosmos']
    ]],
    ['Black hole systems',systems],['Clusters and larger structures',clusters],
    ['Dwarf planets',[['pluto','Pluto'],...craft.filter(([k])=>k==='ceres')]],
    ...moons,['Comets and asteroids',craft.filter(([k])=>k!=='ceres'&&smallBodies.has(k))],
    ['Spacecraft',craft.filter(([k])=>!smallBodies.has(k))]
  ];
}

function prepareRow([key,text,terms='',extra='',note=''],section) {
  const types = extra ? extra.split(' ') : [];
  for (const [tag,keys] of Object.entries(tags)) if(keys.split(' ').includes(key)&&!types.includes(tag)) types.push(tag);
  if (key.startsWith('view:')) types.push('galaxies');
  if (key.startsWith('nebula:')) types.push('nebulae');
  const kinds = topics.filter(([id])=>id!=='small' && types.includes(id)).map(([,label])=>label).join(' ');
  const field = key.startsWith('nebula:') && DEEP_SKY_NEBULAE.find(n=>n.id===key.slice(7));
  const hay = normal([key,text,terms,extraTerms[key],kinds,field?.telescope,note,key.startsWith('view:') ? section : ''].join(' '));
  return {key,text,types,hay,words:new Set(hay.split(' ')),name:compact(text.replace(/^The\s+/i,'')),
    code:compact(key),label:field?.publicId||text,note};
}

function request(value, chosen='') {
  const raw = compact(value);
  const topic = chosen || aliases.get(raw) || '';
  const terms = normal(value);
  return {topic,raw,terms:terms.split(' '),joined:terms.replace(/ /g,'')};
}

function includes(row, query) {
  if(query.topic) return row.types.includes(query.topic);
  if(!query.raw) return row.key!=='notes' && !row.key.startsWith('catalogue:') && row.key!=='star_index';
  if(query.raw===row.name || query.joined===row.code) return true;
  return query.terms.every(word=>word.length<=2 || /\d$/.test(word) ? row.words.has(word) : row.hay.includes(word));
}

const $=id=>document.getElementById(id);
export function createDestinations(container,missions,navigate,objects=[],solar={}){
  const dialog=$('destinations'),search=$('destSearch'),list=$('destGroups');
  const stops=new Map(), sections=[];
  let realm='cosmic',current='galaxy';
  const controls=document.createElement('div');
  controls.className='flight-steps';
  controls.innerHTML=`<button id="previousStop" type="button" aria-label="Previous destination"><svg width="8" height="14" viewBox="0 0 8 14" aria-hidden="true"><path d="M7 1L1 7l6 6"/></svg></button>
    <button id="chooseStop" type="button" aria-haspopup="dialog" aria-controls="destinations">
      <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="6.8"/><path d="M11 5L9 9l-4 2 2-4z"/></svg>
      <span></span><svg width="10" height="6" viewBox="0 0 10 6" aria-hidden="true"><path d="M1 1l4 4 4-4"/></svg>
    </button>
    <button id="nextStop" type="button" aria-label="Next destination"><svg width="8" height="14" viewBox="0 0 8 14" aria-hidden="true"><path d="M1 1l6 6-6 6"/></svg></button>`;
  container.appendChild(controls);
  const open=$('chooseStop'),label=open.querySelector('span'),prev=$('previousStop'),next=$('nextStop');
  const pane=$('destBrowse'), kinds=$('destKinds'), home=$('destAll'), help=$('destHelp');
  const topicButtons = new Map(), index = new Map(topics.map(t=>[t[0],t]));
  let chosen='', lastTopic='', first=null;
  for(const [id,title] of topics) {
    const button=document.createElement('button');
    button.type='button';
    button.dataset.kind=id;
    button.textContent=title;
    button.setAttribute('aria-controls','destGroups');
    button.addEventListener('click',()=>{
      chosen=lastTopic=id;
      search.value='';
      filter();
      home.focus({preventScroll:true});
    });
    topicButtons.set(id,button);
    kinds.appendChild(button);
  }
  for(const [name,entries] of sectionsFor(missions, objects, solar)){
    const section=document.createElement('section'),title=document.createElement('h3');
    title.textContent=name;section.appendChild(title);
    const rows=[];
    for(const entry of entries){
      const item=prepareRow(entry,name);
      const b=document.createElement('button');b.type='button';b.dataset.stop=item.key;
      b.textContent=item.label;
      if(item.note){
        const note=document.createElement('small');note.textContent=item.note;
        b.appendChild(note);
      }
      if(item.key.startsWith('catalogue:')||item.key==='star_index'||item.key==='film_stars'||item.key==='notes'){
        b.setAttribute('aria-haspopup','dialog');
      }
      item.b=b;
      rows.push(item);stops.set(item.key,item);section.appendChild(b);
    }
    sections.push({section,rows});list.appendChild(section);
  }
  function filter(){
    const query=request(search.value,chosen), topic=index.get(query.topic);
    const browsing=!!(query.raw||topic);
    kinds.hidden=browsing;
    $('destKindsTitle').hidden=browsing;
    $('destReturn').hidden=!browsing;
    first=null;
    let count=0;
    for(const {section,rows} of sections){
      let visible=0;
      for(const row of rows){
        const show=includes(row,query);
        if(row.b.hidden===show)row.b.hidden=!show;
        if(!show)continue;
        if(!first || (row.name===query.raw && first.name!==query.raw))first=row;
        visible++;
      }
      if(section.hidden===!!visible)section.hidden=!visible;
      count+=visible;
    }
    $('destTitle').textContent=topic?topic[1]:'Places';
    help.hidden=!topic&&!count;
    help.textContent=topic?topic[2]:count===1?'One match':count+' matches';
    $('destEmpty').hidden=count>0;
    pane.scrollTop=0;
  }
  function reset(){
    chosen='';
    search.value='';
    filter();
    (topicButtons.get(lastTopic)||topicButtons.get('stars')).focus({preventScroll:true});
  }
  function show(){
    search.value='';chosen=lastTopic='';filter();
    dialog.showModal();
    pane.scrollTop=0;
    if(matchMedia('(pointer: fine)').matches)search.focus({preventScroll:true});
  }
  home.addEventListener('click',reset);
  dialog.addEventListener('cancel',e=>{
    if(!chosen&&!search.value)return;
    e.preventDefault();reset();
  });
  function go(key){
    if(!stops.has(key))return;
    if(dialog.open)dialog.close();
    navigate(key);
  }
  $('openNotes').addEventListener('click',()=>go('notes'));
  open.addEventListener('click',show);
  prev.addEventListener('click',()=>go(prev.dataset.key));
  next.addEventListener('click',()=>go(next.dataset.key));
  list.addEventListener('click',e=>go(e.target.closest('[data-stop]')?.dataset.stop));
  $('closeDestinations').addEventListener('click',()=>dialog.close());
  dialog.addEventListener('click',e=>{if(e.target===dialog){
    const r=dialog.getBoundingClientRect();
    if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dialog.close();
  }});
  search.addEventListener('input',()=>{chosen='';filter()});
  search.addEventListener('keydown',e=>{
    if(e.isComposing || (e.key!=='ArrowDown' && e.key!=='Enter'))return;
    e.preventDefault();
    if(!compact(search.value)&&!chosen){topicButtons.get('stars').focus();return}
    if(!first)return;
    if(e.key==='Enter')go(first.key);
    else first.b.focus();
  });
  function set(key,domain){
    const full=stops.get(key);
    stops.get(current)?.b.removeAttribute('aria-current');
    full?.b.setAttribute('aria-current','location');
    current=key;realm=domain;
    const path=paths[realm];
    const parent=key.startsWith('view:M31')?'view:M31':key.startsWith('view:M33')?'view:M33'
      :key==='view:SMC'||key==='view:LMC'?'lmc':key.startsWith('view:')?'local_group'
      :key.startsWith('galaxy')||key==='study'?'galaxy':key==='virgo_core'?'virgo'
      :key==='located'||key.startsWith('nebula:')?'sun_gal':path[0];
    const idx=path.indexOf(path.includes(key)?key:parent);
    for(const [btn,delta,action] of [[prev,-1,'Previous'],[next,1,'Next']]){
      const target=stops.get(path[(idx+delta+path.length)%path.length]);
      btn.dataset.key=target.key;
      btn.title=action+' · '+target.text;
      btn.setAttribute('aria-label',btn.title);
    }
    label.textContent=labels[key]||full?.text||'Destinations';
    open.setAttribute('aria-label',label.textContent==='Places'
      ?'Places. Current view, '+full.text
      :'Choose destination. '+(full?.text||'Free flight'));
    open.title='Choose a destination';
  }
  return {set,close(){if(dialog.open)dialog.close()}};
}
