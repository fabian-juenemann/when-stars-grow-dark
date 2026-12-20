// A thumbnail of the stellar model, never a resolved photograph.
// Work is proportional to the visible list page. No animation or image request.
import { generateStellarSurface, isActiveNucleus, writeStellarPoint } from './stellar-surface.js';

const size=36,n=size*size;
const disc=new Float32Array(2*n);
let ready=false;
function initialise(){
  if(ready)return;
  for(let i=0;i<n;i++){
    const x=(i%size+.5)*2/size-1,y=(Math.floor(i/size)+.5)*2/size-1;
    const r2=x*x+y*y;
    disc[i*2]=Math.sqrt(Math.max(0,1-r2));
    disc[i*2+1]=Math.min(1,Math.max(0,.5+(1-Math.sqrt(r2))*size*.5));
  }
  ready=true;
}

function noise(seed,index){
  const u=Math.imul(seed^Math.imul(index+7,0x6da5972d),0x837aab5d);
  return ((Math.imul(u^(u>>>16),0x85ebca6b)>>>24)/255-.5);
}

export function paintStar(record,pixels){
  if(isActiveNucleus(record))return false;
  initialise();
  const {model:m,observed}=generateStellarSurface(record);
  const c=observed.bpRp==null?[.88,.925,1]:writeStellarPoint(record,[0,0,0]);
  const r=268*Math.sqrt(c[0]),g=268*Math.sqrt(c[1]),b=268*Math.sqrt(c[2]);
  const limb=.45+m.limbRGB[1]*.83;
  const scale=m.giantMix>.5?4:2;
  for(let i=0;i<n;i++){
    const k=4*i,a=disc[2*i+1];
    if(!a){pixels[k]=pixels[k+1]=pixels[k+2]=pixels[k+3]=0;continue}
    const mu=disc[2*i],x=i%size,y=Math.floor(i/size);
    const cell=(x/scale|0)+size*(y/scale|0);
    const coarse=noise(m.seed,cell);
    const fine=noise(m.seed^0x7d1,i);
    const texture=(coarse*.21+fine*.18)*m.contrast;
    const t=(1-limb*(1-mu))*(.96+texture);
    pixels[k]=r*t; pixels[k+1]=g*t; pixels[k+2]=b*t; pixels[k+3]=255*a;
  }
  return true;
}

export function starThumbnail(record){
  if(!record||isActiveNucleus(record))return null;
  const view=document.createElement('canvas');
  view.width=view.height=size;
  const ctx=view.getContext?.('2d',{alpha:true,willReadFrequently:true});
  if(!ctx?.createImageData||!ctx.putImageData)return null;
  const bitmap=ctx.createImageData(size,size);
  if(!paintStar(record,bitmap.data))return null;
  ctx.putImageData(bitmap,0,0);
  view.className='stellar-preview';
  view.setAttribute('aria-hidden','true');
  return view;
}
