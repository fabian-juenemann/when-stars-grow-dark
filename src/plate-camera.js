import * as T from 'three';
import { SOLAR_X, SOLAR_Y, SOLAR_Z, equToGal, galToSunLy } from './config.js';

function ray(ra,dec){
  return new T.Vector3().fromArray(galToSunLy(...equToGal(ra,dec),1)).normalize();
}

// A gnomonic field rotates celestial north clockwise by northRightDeg.
// The line of sight starts at the Sun. East is left when north is up.
export function plateCamera(field){
  const {raDeg,decDeg,northRightDeg,fovDeg,width,height}=field;
  const sight=ray(raDeg,decDeg),east=ray(raDeg+90,0);
  const a=northRightDeg*Math.PI/180;
  const camera=new T.PerspectiveCamera(fovDeg,width/height,.05,160);
  camera.position.set(SOLAR_X,SOLAR_Y,SOLAR_Z);
  camera.up.crossVectors(sight,east).multiplyScalar(Math.cos(a)).addScaledVector(east,Math.sin(a)).normalize();
  camera.lookAt(sight.add(camera.position));
  camera.updateMatrixWorld(true);
  return camera;
}

// One read per deliberate comparison. Borrow the existing volume textures
// and vertex buffers, without moving the visitor's camera or creating another
// WebGL context. The working target is short lived even on cancellation.
// The answer says whether this plate shows the measured map of its galaxy.
export async function renderPlate(renderer,localGroup,field,canvas,signal){
  if(signal.aborted)return;
  const {width:w,height:h}=field;
  const eye=plateCamera(field);
  const target=new T.WebGLRenderTarget(w,h,{depthBuffer:false,stencilBuffer:false,
    minFilter:T.LinearFilter,magFilter:T.LinearFilter,generateMipmaps:false});
  const old=renderer.getRenderTarget(),face=renderer.getActiveCubeFace(),mip=renderer.getActiveMipmapLevel();
  const colour=renderer.getClearColor(new T.Color()),alpha=renderer.getClearAlpha(),auto=renderer.autoClear;
  const pixels=new Uint8Array(4*w*h);
  try{
    let result;
    // A map that is ready changes places at once. A plate never shows a fade, and it reports what it shows:
    // another map may arrive while the pixels travel.
    localGroup.settle();
    const measured=!localGroup.part(field.id);
    try{
      localGroup.update(1,SOLAR_X,SOLAR_Y,SOLAR_Z,0,eye,h);
      renderer.autoClear=false;
      renderer.setRenderTarget(target);
      renderer.setClearColor(0,1);
      renderer.clear(true,false,false);
      renderer.render(localGroup.group,eye);
      if(renderer.readRenderTargetPixelsAsync)result=renderer.readRenderTargetPixelsAsync(target,0,0,w,h,pixels);
      else renderer.readRenderTargetPixels(target,0,0,w,h,pixels);
    }finally{
      renderer.setRenderTarget(old,face,mip);
      renderer.setClearColor(colour,alpha);
      renderer.autoClear=auto;
    }
    await result;
    if(signal.aborted)return;
    const ctx=canvas.getContext('2d',{alpha:false});
    const frame=ctx.createImageData(w,h),out=frame.data;
    const display=Uint8Array.from({length:256},(_,i)=>{
      const x=1-Math.exp(-2.2*i/255);
      return Math.round(255*(x<.0031308?12.92*x:1.055*x**(1/2.4)-.055));
    });
    let signalPixels=0;
    for(let y=0;y<h;y++){
      let i=4*w*(h-1-y),j=4*w*y;
      for(let x=0;x<w;x++,i+=4,j+=4){
        if(pixels[i]||pixels[i+1]||pixels[i+2])signalPixels++;
        out[j]=display[pixels[i]];out[j+1]=display[pixels[i+1]];
        out[j+2]=display[pixels[i+2]];out[j+3]=255;
      }
    }
    if(signalPixels<64)throw Error('Missing telescope model');
    ctx.putImageData(frame,0,0);
    return {measured};
  }finally{target.dispose()}
}
