// Local Group reconstructions. The host frame and the directions of the
// named complexes are observational anchors. All individual clouds, light
// levels, colours and depths are illustrative. No survey images are sampled.
import { random, smooth, clamp } from '/saltkit/engine/math.js';

const {floor, ceil, cos, sin, sqrt, abs, atan2, exp, log, max, min} = Math;
const sq = x => x*x;
const ridge = t => 1/sq(1+t*t);
const byte = n => min(255,255*n+.5);

function turbulence(next) {
  const field = new Float32Array(128*128);
  for (let i=0;i<field.length;i++) field[i]=next()*2-1;
  return (x,y) => {
    const i=floor(x),j=floor(y);
    let u=x-i,v=y-j;
    u=u*u*(3-2*u);v=v*v*(3-2*v);
    const a=i&127,b=(i+1)&127,c=(j&127)<<7,d=((j+1)&127)<<7;
    const top=field[c+a]*(1-u)+field[c+b]*u;
    return top+(field[d+a]*(1-u)+field[d+b]*u-top)*v;
  };
}

// The two spiral discs have opposite winding senses in the host frames.
// Only the broad components and the smooth shear field need evaluating at
// this spacing. The same physical lattice is used for both quality levels.
function profiles(spec,noise,next,sites) {
  const andromeda=spec.id==='M31', triangulum=spec.id==='M33', large=spec.id==='LMC';
  // The fallback patterns were drawn in frames that differ from the adopted planes by an angle.
  const ct=cos(spec.turn??0),st=sin(spec.turn??0),turned=(x,y)=>({x:ct*x+st*y,y:ct*y-st*x});
  const point=spec.complex&&{...turned(spec.complex.x,spec.complex.y),width:spec.complex.width};
  const phase=triangulum&&point ? atan2(point.y,point.x)+2.27*log(max(.08,Math.hypot(point.x,point.y))) : .39;
  const q=spec.radiusKpc;
  const width=andromeda ? .009 : triangulum ? .015 : large ? .017 : .020;
  return (row,cells,y0) => {
    for(let i=0,k=0;i<=cells;i++,k+=6){
      const x0=2*i/cells-1;
      const {x,y}=turned(x0,y0);
      const r2=x0*x0+y0*y0;
      if(r2>=1){
        row[k]=row[k+1]=row[k+2]=row[k+3]=row[k+4]=row[k+5]=0;
        continue;
      }
      const r=sqrt(r2);
      const n0=noise(3.1*x-.84*y,2.7*y+.81*x);
      const n1=noise(7.8*x+41,7.4*y+25);
      const n2=noise(15.7*x-4.1*y-17,14.2*y+4.4*x+57);
      const n3=noise(29.1*x+98,30.4*y+49);
      const radial=r+.013*n0+.012*n1+.005*n2;
      const mist=max(.12,.92+.23*n1+.21*n2+.16*n3);
      const border=(1-smooth(.57,.98,radial+.037*n1))*(1-smooth(.89,1,r));
      let old,young,dust,spin;
      if(andromeda) {
        // HELGA VI, section 5.2, gives 10.3 and 15.5 kpc at 77 degrees.
        // Retain 10.5 kpc as a model radius for the adopted 77.5 degree
        // plane. The centres, southern fork near M32 and widths are models.
        const X=x*q,Y=y*q;
        const split=smooth(.08,.31,-.50*x-.866*y)*(1-smooth(.055,.20,abs(.866*x-.50*y)));
        const ripples=.18*n1+.125*n2+.07*n3;
        const inner=sqrt(sq(X-1.4)+sq(Y+.30))-10.5+ripples;
        const outer=sqrt(sq(X-.30)+sq(Y+.30))-15.5+.43*n0+ripples;
        const fork=inner+.94*split;
        const band=ridge(fork/1.16)*(1-.70*split)+.70*split*ridge((inner-1.11)/.81);
        const outerBand=ridge(outer/1.22)*(.79+.33*n0+.24*n1);
        const arc=ridge((radial*q-5.3+.39*n0)/.69);
        const turn=6.38*log(max(.065,r)*q/6.6);
        const p=atan2(y,x)-turn+.29*n0+.16*n1+.09*n2;
        const arm=ridge(sin(p)*3.95)*(.69+.40*n1+.18*n2)*smooth(.052,.15,r);
        const bands=band+.67*outerBand+.33*arc;
        // PHAT resolves a surplus of older stars in the main ring too.
        const older=exp(-r*q/5.28);
        old=older*(.72+.17*mist+.24*band+.16*outerBand+.20*arm);
        young=(.016+.247*bands+.104*arm)*smooth(.081,.20,r)*(1-smooth(.49,.81,r));
        const skirts=ridge((fork+.63)/.42)*(1-.51*split)+.61*ridge((outer+.60)/.5);
        dust=(.037+.68*bands+.59*ridge(sin(p-.25)*7.4)+.45*arc+.95*skirts)
          *smooth(.027,.16,r)*(1-smooth(.46,.79,r))
          +.25*ridge((r-.078+.012*n2)/.013);
        spin=-.30*turn;
      } else if(triangulum) {
        // PHATTER V. Old light traces a weak bar and two main arms.
        // The younger population breaks into shorter, less regular arcs.
        // Guide the north-eastern arm through the direction of NGC 604.
        // The inner slope follows Fig. 6, with roughly 22 degrees of
        // asymmetry between the main arms. The outer arcs are a model.
        const turn=2.27*log(max(.08,r));
        const p=atan2(y,x)+turn-phase;
        const bend=.19*n0+.13*n1+.06*n2-.26*(1-smooth(.085,.29,r));
        const asymmetry=cos(p);
        const along=p+bend+.19*(1-asymmetry);
        const arms=(.95-.17*asymmetry)*ridge(sin(along)*2.92)*smooth(.061,.131,r);
        const branch=ridge(sin(p+.68+.42*n0+.20*n1+.64*turn)*3.92);
        const secondary=ridge(sin(p-.86-.37*n0-.25*turn)*4.75);
        const activity=arms*(.69+.39*n0+.27*n1)+branch*(.61+.36*n2)+secondary*(.52-.34*n1);
        const bar=exp(-sq((y-.24*x)/.105)-sq((x+.24*y)/.040));
        old=exp(-r*4.55)*(.42+.24*mist+.45*arms)+.18*bar;
        young=(.032+.397*activity)*(.93-.55*r)*smooth(.012,.104,r);
        dust=(.060+.46*ridge(sin(along-.26)*5.5)+.23*branch+.15*secondary)
          *(1-.86*r)*smooth(.028,.115,r);
        spin=.67*turn;
      } else if(large) {
        // The LMC bar lies close to the line of nodes. Relative size and
        // displacement follow the Gaia DR3 red clump morphology. The broad
        // asymmetric disc continues beyond the ends of the bar.
        const px=x-.009+.009*n1,py=y+.018-.026*x+.009*n2;
        const bar=exp(-sq(sq(px/.274))-.91*sq(py/.102));
        const oval=exp(-sq((x+.015)/.46)-sq((y-.081)/.437));
        let az=atan2(y-.019,x)+.09*n1;
        if(az<-.95)az+=2*Math.PI;
        const span=smooth(-.79,.32,az)*(1-smooth(3.47,5.25,az));
        const sweep=radial-.187-.09*az-.040*n1;
        const arm=span*ridge(sweep/.139);
        const hook=ridge((radial-.26-.071*n0)/.080)*smooth(.02,.23,-y);
        const knots=ridge((py+.081-.038*n1)/.069)*exp(-sq(px/.357));
        old=(.69*bar+.196*oval+.113*arm+.083*hook)*(.40+.61*mist);
        young=(.079*oval+.296*arm+.173*hook+.115*knots+.053*bar)*(.90+.31*n0);
        dust=(.19*bar+.33*arm+.11*oval+.14*knots+.11*hook)*max(.1,.77+.47*n1+.24*n3);
        spin=.095*n0;
      } else {
        // The SMC's old population is much rounder than the young bar.
        // The latter runs from south-west to north-east. The wing
        // extends towards the Large Cloud (+X).
        const px=x+.044,py=y+.048;
        const body=exp(-sq(px/.348)-sq(py/.41));
        const spine=px-.31*py+.031*n1+.022*n2;
        const bar=exp(-sq((py+.22*px)/.439)-sq(spine/.136));
        const wing=exp(-sq((x-.25)/.331)-sq((y-.043+.065*sin(6*x)+.028*n2)/.098));
        const tail=exp(-sq((py+.24)/.208)-sq((spine+.098)/.105));
        old=(.284*body+.088*bar+.035*wing+.054*tail)*(.43+.61*mist);
        young=(.258*wing+.271*bar+.161*tail+.028*body)*(.94+.31*n0);
        dust=(.246*bar+.217*wing+.053*body+.105*tail)*(.83+.31*n2);
        spin=.125*n0;
      }
      const a=cos(spin),b=sin(spin);
      row[k]=old*border;
      row[k+1]=young*border;
      row[k+2]=dust*border;
      row[k+3]=x*a-y*b+.010*n2+.006*n3;
      row[k+4]=x*b+y*a+.011*n1+.004*n3;
      row[k+5]=.22*n1+.34*n2+.29*n3;
      // Sample the same sites for either atlas size. Keep the named
      // region free of synthetic foreground knots.
      if(r2<.64&&young>.025&&next()<.70*sq(young*border)&&
         (!point||sq(point.x-x)+sq(point.y-y)>sq(3.75*point.width))){
        sites.push(x0+(next()-.5)/cells,y0+(next()-.5)/cells,width*(.38+.96*sq(next())),.27+.68*sq(next()));
      }
    }
  };
}

// Smaller associations are sampled from the smooth young population.
// Place these before the named complexes, leaving their sightlines clear.
function associations(data,size,sites,noise){
  for(let n=0;n<sites.length;n+=4){
    const x=sites[n],y=sites[n+1],scale=sites[n+2],gain=sites[n+3];
    const half=.5*size*scale;
    const cx=.5*size*(1+x)-.5,cy=.5*size*(1+y)-.5;
    const reach=2.1*half;
    for(let j=max(0,ceil(cy-reach));j<=min(size-1,cy+reach);j++){
      for(let i=max(0,ceil(cx-reach));i<=min(size-1,cx+reach);i++){
        const u=(i-cx)/half,v=(j-cy)/half;
        const r2=u*u+v*v;
        if(r2>=4)continue;
        const f=noise(101*x+1.48*u,93*y+1.65*v);
        const g=noise(233*x+2.56*v,217*y+2.92*u);
        const d2=sq(u+.42*f+.23*g+.48*x*v)+sq(v+.33*g-.32*y*u);
        const shell=ridge((d2+.42*g-.74)*2.67)*max(0,.58+.74*g);
        const core=ridge(1.64*d2);
        const light=gain*(1-.25*r2)*max(0,.93+1.10*f+.61*g);
        const k=4*(i+size*j);
        data[k]=byte(sqrt(sq(data[k]/255)+light*(.072*core+.030*shell)));
        data[k+1]=byte(sqrt(sq(data[k+1]/255)+light*(.346*core+.16*shell)));
        data[k+2]=byte(data[k+2]/255*(1-.76*core)+.14*shell*light);
        data[k+3]=byte(data[k+3]/255+.077*shell*light);
      }
    }
  }
}

// Apply the compact regions in their own footprints. Webb's NIRCam views
// guide the shapes only. The physical atlas resolution cannot resolve the
// individual stars, filaments or cavities in those images.
function complex(data,size,spec,noise) {
  const point=spec.complex;
  if(!point)return;
  const {x,y,width}=point;
  const cx=.5*size*(1+x)-.5,cy=.5*size*(1+y)-.5;
  const reach=1.65*size*width;
  for(let j=max(0,ceil(cy-reach));j<=min(size-1,cy+reach);j++){
    for(let i=max(0,ceil(cx-reach));i<=min(size-1,cx+reach);i++){
      const u=(i-cx)*2/(size*width),v=(j-cy)*2/(size*width);
      const n=noise(1.63*u,1.67*v),m=noise(3.21*u+15,3.83*v);
      const a=u+.104*n,b=v+.089*m;
      const r2=a*a+b*b;
      const veil=1-smooth(3,9,r2);
      if(!veil)continue;
      let stars,gas;
      if(spec.id==='M31'){
        // NGC 206. A loose blue stellar association in the southern ring,
        // with a window through the dust and little nebular emission.
        stars=.43*exp(-sq((a+.21*b)/.60)-sq((b-.18*a)/1.15))
          +.22*exp(-4*(sq(a-.24)+sq(b+.55)));
        gas=.087*ridge((.98*a*a+.48*b*b-.92)*2.35);
      }else if(spec.id==='LMC'){
        // R136 in a cavity, with a bright, open rim on one side.
        stars=.83*exp(-9*r2)+.27*exp(-1.6*r2);
        gas=ridge((sq(a+.38)+sq(b-.12)-1.04-.18*n)*2.1)*(.60+.39*a)
          +.37*ridge((sq(a-.38)+sq(b+.79)-.39)*2.9);
      }else if(spec.id==='M33'){
        // NGC 604 has several overlapping cavities and dispersed OB stars.
        stars=.50*exp(-sq((a+.18)/.47)-sq((b-.08)/.63))+.36*exp(-4*(sq(a-.54)+sq(b+.31)));
        gas=.63*ridge((sq(a+.55)+sq(b-.18)-.44)*2.85)
          +.51*ridge((sq(a-.48)+sq(b+.34)-.70)*2.37);
      }else{
        // NGC 346. An open fan of gas surrounds the central association.
        stars=.52*exp(-sq((a-.34*b)/.46)-sq(b/.75))+.19*exp(-.90*r2);
        gas=ridge(3.2*(b+.66-.55*a*a))*(.92-.32*b)
          +.36*ridge(4*(b+.98-.32*a*a));
      }
      // The broken walls show a bright face and denser, cooler pockets.
      // Keep old stars visible behind gaps in the dust around each cavity.
      const light=veil*(.89+.54*n+.32*m);
      const wall=max(0,gas)*veil;
      const cloud=wall*(.82+.49*n+.29*m);
      const dust=wall*max(0,.68-.58*n-.41*m);
      const k=4*(i+size*j);
      data[k]=byte(sqrt(sq(data[k]/255)+.15*stars*light+.024*cloud));
      data[k+1]=byte(sqrt(sq(data[k+1]/255)+1.11*stars*light+.26*cloud));
      const clearing=spec.id==='M31' ? 1.42 : .82;
      data[k+2]=byte(data[k+2]/255*(1-clearing*stars*veil)+.39*dust);
      data[k+3]=byte((1-veil)*data[k+3]/255+.152*cloud+.023*stars*light);
    }
  }
}

export function paintGalaxy(spec,size) {
  const data = new Uint8Array(4*size*size);
  const next=random(spec.seed),noise=turbulence(next),sites=[];
  const fill=profiles(spec,noise,next,sites);
  // A coarse cell covers 3.2 full-size texels or two lean texels.
  const cells=min(size,ceil((spec.size||size)*.3125));
  // Three scanlines hold the two adjacent profiles and their interpolation.
  // Discard each row as soon as the last pixel has used it.
  let lo=new Float32Array(6*(cells+1)),hi=new Float32Array(lo.length);
  const row=new Float32Array(lo.length);
  let current=-1;
  fill(hi,cells,-1);
  const scale=2/size, step=cells/size;
  for(let j=0;j<size;j++){
    const y=(j+.5)*scale-1;
    const h=(j+.5)*step;
    if(floor(h)!==current){
      const swap=lo;lo=hi;hi=swap;current=floor(h);
      fill(hi,cells,(current+1)*2/cells-1);
    }
    const t=h-current;
    for(let a=0;a<row.length;a++)row[a]=lo[a]+(hi[a]-lo[a])*t;
    for(let i=0,k=j*size*4;i<size;i++,k+=4){
      const x=(i+.5)*scale-1;
      if(x*x+y*y>=1)continue;
      const w=(i+.5)*step;
      const cell=floor(w),s=w-cell,a=cell*6;
      const old=row[a]+(row[a+6]-row[a])*s;
      const young=row[a+1]+(row[a+7]-row[a+1])*s;
      const dust=row[a+2]+(row[a+8]-row[a+2])*s;
      const u=row[a+3]+(row[a+9]-row[a+3])*s;
      const v=row[a+4]+(row[a+10]-row[a+4])*s;
      const groups=row[a+5]+(row[a+11]-row[a+5])*s;
      // Dust follows narrow ridges with cavities between them. The hotter
      // stars collect into knots on several scales along the sheared field.
      const f=noise(32*u+15,34*v+78);
      const g=noise(71*u+40,68*v-23);
      const m=noise(111*x+.78*f,119*y+.83*g);
      const n=noise(211*x+11,227*y+63);
      const clouds=.327*f+.283*g+.304*m+.277*n;
      const knots=sq(max(0,.44+groups+clouds));
      const hot=young*(.17+1.10*knots);
      const wisps=.22+.93*ridge(3.32*(f+.58*groups+.37*g+.21*m))+.29*ridge(4*(groups+.51*g));
      const obscuration=dust*wisps*max(.06,.85+groups+.39*g+.23*m+.22*n);
      const gas=hot*sq(clamp(2.3*(m+.54*groups+.42*g+.36*n-.82)));
      data[k]=byte(sqrt(old*(.98+.36*clouds+.15*groups)+.071*hot));
      data[k+1]=byte(sqrt(hot));
      data[k+2]=byte(obscuration);
      data[k+3]=byte(.34*gas);
    }
  }
  associations(data,size,sites,noise);
  complex(data,size,spec,noise);
  return data;
}
