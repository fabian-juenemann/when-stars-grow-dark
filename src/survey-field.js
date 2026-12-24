// The survey supplies all positions. Where available, JHK isophote axes
// and K-band angular sizes anchor compact models of the galaxies' light.
// The depth of each profile, colour and apparent flux remain illustrative.
import { readDesi,create2MRSReader,desiPoints } from './survey-detail.js';
import { readDesiColour,showTones } from './desi-colour.js';
import * as T from 'three';
import { pointInFrame, sortPoints } from './picture-sight.js';
import { decodeSurvey } from './survey-catalogue.js';
import { CLUSTERS,DESI,PHOTOS,surveyProof } from './proof-cosmic.js';
import { createPhotoAtlas,HEART,loadPhotos,photoScale,PHOTO_SHAPE,PHOTO_SIZE } from './galaxy-photos.js';
import { DRAWN,JOURNEY,MEMBERS,ROW_LIGHT,rowShown } from './journey-light.js';
const px=n=>n.toFixed(2),px5=n=>n.toFixed(5);

const galaxyVertex=`
  #define SURVEY_CLIP 0
  attribute float aPacked;
  attribute vec4 aShape;
  attribute float aKs;
  attribute vec4 aPhoto;
  uniform int uFocusRow;
  uniform float uResolve;
  varying vec4 vProfile;
  uniform float uH,uGain,uSurvey,uLocal,uOverview;
  // 1 draws every row by the rule of light in journey-light.js. The film and
  // Survey Only keep their own light.
  uniform float uRule;
  uniform vec3 uNearby;
  uniform float uPassage,uGuide,uPixelScale;
  // 0 draws every galaxy with the modelled light, 1 uses the photographs.
  // They belong to the interactive map. The film keeps the modelled light.
  uniform float uPhoto,uPhotoShift;
  varying vec4 vPhoto,vTile;
  varying float vShown,vMirror,vRim;
  #ifdef VIRGO_PROFILES
    uniform ivec4 uVirgoRows;
    uniform vec4 uVirgoWeights;
  #endif
  varying vec3 vEnergy;
  varying vec3 vEllipse;
  void main(){
    vec4 mv=modelViewMatrix*vec4(position*600.,1.);
    float d=-mv.z;
    if(d<=.03||uGain<=0.){
      gl_PointSize=1.;gl_Position=vec4(2.,2.,2.,1.);return;
    }
    gl_Position=projectionMatrix*mv;
    #if SURVEY_CLIP
      // Allow for the largest resolved symbol as well as the point spread.
      // The projection diagonal accounts for portrait and landscape aspects.
      vec2 pad=vec2(abs(projectionMatrix[0][0]/projectionMatrix[1][1]),1.)*(${px(PHOTO_SIZE.most)}/uH);
      if(any(greaterThan(abs(gl_Position.xy),gl_Position.w*(1.+pad)))){
        gl_PointSize=1.;gl_Position=vec4(2.,2.,2.,1.);return;
      }
    #endif
    uint code=uint(int(aPacked))&65535u;
    uint kind=code&7u;
    float dn=float(code>>8u)/255.;
    bool early=(code&128u)!=0u;
    vec3 tone=early?vec3(1.,.84,.63):vec3(.81,.90,1.);
    vec3 source=vec3(.28,.70,1.);
    if(kind==2u){
      tone=vec3(.87,.91,1.);
      source=vec3(.24,1.,.63);
    }else if(kind==3u){
      tone=vec3(1.,.92-.18*dn,.77-.23*dn);
      source=vec3(1.,.61,.21);
    }else if(kind==4u){
      tone=vec3(1.,.77,.76);
      source=vec3(1.,.21,.56);
    }
    // A repeatable distribution of illustrative fluxes. The sub-pixel
    // floor integrates over a broad enough footprint to avoid sparkling.
    vec3 h=fract(position*vec3(125.91,419.61,309.13));
    h+=dot(h,h.yzx+13.19);
    vec3 noise=fract((h.xxy+h.yzz)*h.zyx);
    float bright=noise.x*noise.x;
    float seed=bright*bright*bright;
    // The total apparent near infrared light is compressed to its fifth
    // root. It does not measure optical colour or surface brightness.
    bool metered=kind==1u&&aKs<254.5&&uSurvey<.5;
    float photo=metered?exp2(.265754248*(aKs/31.-1.)):1.;
    // Under the rule a galaxy looks larger because it is brighter, never by chance.
    float peak=uRule<.5?seed:metered?clamp((photo-.87)/1.53,0.,1.):0.;
    float local=uLocal*(1.-uSurvey);
    float foreground=kind==0u?1.:1.-smoothstep(530.,3500.,dot(position*600.,position*600.));
    float dim=1.-.72*dn;
    float res=clamp(sqrt(uH/720.),.74,1.58);
    float raw=(.63+.55*dim+peak)*uH*.46/d;
    float psf=mix(2.15,3.55,uSurvey);
    float size=clamp(raw,psf*res,mix(9.,6.5,uSurvey)*res);
    float apparent=(2.16+peak*(2.3+4.4*dim))*res;
    float radius=mix(size,apparent,local);
    float gain=mix(.16+peak*.49,.56,uSurvey)*(.64+.36*dim);
    gain=mix(gain,(.007+peak*(.099+.632*peak*peak*peak))*dim*dim,local);
    gain*=1.-local*foreground;
    gain*=mix(1.,clamp(raw/(psf*res),.17,1.),.80*(1.-local));
    if(metered)gain=mix(gain,(.242+.13*dim)*min(photo,2.4),1.-local);
    float level=1.,shown=1.;
    if(uRule>.5){
      float home=dot(position,position)*360000.;
      level=metered?min(photo,2.4):${px5(ROW_LIGHT[0])};
      if(kind==2u)level=${px5(ROW_LIGHT[2])};
      else if(kind==3u)level=${px5(ROW_LIGHT[3])};
      else if(kind==4u)level=${px5(ROW_LIGHT[4])};
      gain=${px5(JOURNEY.base)}*level*clamp(pow(home/(d*d),.2),${px5(JOURNEY.least)},${px5(JOURNEY.most)});
      // Rows that would stand between the models of the neighbourhood, and
      // members of the Local Group that already stand there as models.
      shown=1.-local*(1.-smoothstep(uNearby.x,uNearby.y,home));
      shown*=1.-uNearby.z*(1.-smoothstep(${px5(MEMBERS[0]**2)},${px5(MEMBERS[1]**2)},home));
      if(shown<${px5(DRAWN)}){
        gl_PointSize=1.;gl_Position=vec4(2.,2.,2.,1.);return;
      }
    }
    // Resolve only the recorded JHK ellipses, in the camera basis.
    // At the survey origin the major axis follows celestial PA east of north.
    vEllipse=vec3(1.,0.,1.);
    vProfile=vec4(0.);
    vPhoto=vTile=vec4(0.);
    vShown=vMirror=vRim=0.;
    float detail=0.;
    if(kind==1u && aShape.x<254.5 && uSurvey<.5 && (d<135.||uGuide>0.) && (uLocal<.999||uGuide>0.)){
      float a=exp2(aShape.x*.051905126);
      vec3 r=position*600.;
      float range=length(r);
      float pixels=.5*uH*projectionMatrix[1][1]*range*(a/206264.806)/d;
      detail=smoothstep(.72,2.4,pixels)*(1.-uLocal)*(1.-smoothstep(104.,135.,d));
      float type=aShape.w>127.?aShape.w-256.:aShape.w;
      bool measured=aShape.y>0. && aShape.y<254.5 && aShape.z<254.5 &&
        ((type>=-7.&&type<=9.)||type==20.);
      // A soft minimum footprint makes the nearer measured profiles
      // recognisable. Positions, axes and physical camera distances stay
      // fixed. Fade cleanly back to ordinary points in dense, distant views.
      float guide=0.;
      float cue=pixels/uPixelScale*clamp(.5+.48*photo,.92,1.55);
      if(uGuide>0.&&measured)guide=uGuide*smoothstep(.14,.37,cue);
      detail=max(detail,guide);
      if(detail>.0001){
        float width=clamp(3.55*pixels,5.3,124.);
        float symbol=min(124.,min(48.,10.+28.*cue)*uPixelScale);
        // A photograph ends at its own radius, given in semi-major axes.
        if(measured&&aPhoto.z>.5)vShown=uPhoto*smoothstep(0.,.25,uGuide);
        if(vShown>0.){
          float reach=aPhoto.w*.01;
          float large=min(${px(PHOTO_SIZE.cap)},${px(PHOTO_SIZE.base)}+(${px(PHOTO_SIZE.slope)}+${px(PHOTO_SIZE.curve)}*cue)*cue)*uPixelScale*reach/1.75;
          width=mix(width,clamp(2.*reach*pixels,5.3,${px(PHOTO_SIZE.most)}),vShown);
          symbol=mix(symbol,min(${px(PHOTO_SIZE.most)},large),vShown);
          // A photograph brings its own colours. As it shrinks the point takes over again.
          tone=mix(tone,vec3(1.),vShown*uGuide);
        }
        float mark=mix(radius,max(symbol,radius),guide);
        radius=max(mark,mix(radius,max(width,radius),detail));
        // 2MASS J12320619+1110351, NGC 4503. ATLAS3D and S4G
        // identify a lenticular disc. Retain the survey's actual ellipse.
        if(uPassage>0. && gl_VertexID==72682 &&
           all(lessThan(abs(position*32767.-vec3(-277.,3353.,-959.)),vec3(.25))))type=0.;
        float late=(type>=1.&&type<=9.||type==20.)?1.:0.;
        vec3 dir=r/range;
        float axialRatio=1.;
        if(aShape.y<254.5&&aShape.z<254.5){
          vec3 east=normalize(cross(vec3(.4838350155,.4559837762,.7469822445),dir));
          vec3 north=cross(dir,east);
          float angle=3.14159265*aShape.z/254.;
          vec3 major=north*cos(angle)+east*sin(angle);
          vec3 shortAxis=cross(major,dir);
          float q=max(.1,aShape.y/254.);
          // A photograph also shows thickness and faint outer light. Tilt it
          // a little less than the bare ellipse, so that its light fits the
          // disc and an edge-on system is never drawn out into streaks.
          q=mix(q,clamp(${px(PHOTO_SHAPE.gain)}*q+${px(PHOTO_SHAPE.lift)},${px(PHOTO_SHAPE.least)},1.),vShown);
          // Lift a projected ellipse to an oblate model. The near side
          // is undetermined. The observer at the origin recovers q and PA.
          float q0=min(q,(type>=-7.&&type<=-4.)?.57:(type>=-3.&&type<=0.)?.25:.16);
          float inc=sqrt(max(0.,(q*q-q0*q0)/(1.-q0*q0)));
          vec3 normal=dir*inc+shortAxis*sqrt(max(0.,1.-inc*inc));
          // The survey is translated during the move to the Local Group.
          // Return the eye ray to catalogue axes before projecting the disc.
          vec3 viewDir=normalize(-mv.xyz * mat3(modelViewMatrix));
          float cosine=dot(viewDir,normal);
          axialRatio=sqrt(q0*q0+(1.-q0*q0)*cosine*cosine);
          vec2 n=(mat3(modelViewMatrix)*(normal-viewDir*cosine)).xy;
          n*=inversesqrt(max(dot(n,n),.0000001));
          vEllipse=vec3(n.x,-n.y,1./mix(1.,max(.1,axialRatio),detail));
          if(vShown>0.){
            // The photograph is the view from the origin. Lay it on the disc
            // and look at that disc from here: k and l span it on the screen,
            // major and minor span it on the photograph.
            vec3 minor=shortAxis*inc-dir*sqrt(max(0.,1.-inc*inc));
            vec3 up=normalize(normal-viewDir*cosine+.001*(major-viewDir*dot(viewDir,major)));
            vec3 l=cross(up,viewDir);
            vec3 k=up*cosine-viewDir*sqrt(max(0.,1.-cosine*cosine));
            float squash=min(axialRatio,q*${px(PHOTO_SHAPE.stretch)})*(cosine<0.?-1.:1.);
            vec4 disc=vec4(dot(l,major),dot(k,major)/squash,q*dot(l,minor),q*dot(k,minor)/squash);
            vec2 sl=(mat3(modelViewMatrix)*l).xy*vec2(1.,-1.);
            vec2 sk=(mat3(modelViewMatrix)*up).xy*vec2(1.,-1.);
            vPhoto=vec4(disc.x*sl+disc.y*sk,disc.z*sl+disc.w*sk);
            vTile=vec4((aPhoto.xy+.5*aPhoto.z)*32.,aPhoto.z*16.,0.);
            // The sign of squash turns the picture over at edge-on. Bring the
            // turned picture in over a few degrees. See photoMirror.
            vMirror=cosine<0.?0.:1.-smoothstep(0.,${px(PHOTO_SHAPE.turn)},cosine);
          }
        }
        vProfile.xy=vec2(detail,late);
        // The soft profile covers more pixels when the camera approaches.
        // Taper its brightest centres without making a large galaxy vanish.
        float intensity=aKs<254.5?(.58+.44*min(photo,2.7)):(.93+.37*peak);
        intensity=mix(intensity,PHOTO_LIGHT,vShown);
        gain=mix(gain,intensity,detail);
        // Do not infer a resolved structure for a point source or a
        // galaxy without a measured orientation and a usable class.
        if((uPassage>0.&&pixels>1.||guide>.0001)&&measured){
          float apparentPixels=max(pixels,guide*symbol/3.55);
          vProfile.zw=vec2(min(apparentPixels,35.),type+.97*noise.y);
          // Keep the larger symbols translucent in dense groups.
          gain*=1.-.24*guide*(1.-smoothstep(5.,14.,pixels/uPixelScale));
          // GL points are clipped at their centres. Taper only a
          // resolved body as its centre crosses a side of the image, and
          // every photograph, since its credit ends there.
          vec2 border=(1.-abs(gl_Position.xy/gl_Position.w))*.5*uH;
          border.x*=projectionMatrix[1][1]/projectionMatrix[0][0];
          gain*=mix(1.,smoothstep(0.,.42*radius,min(border.x,border.y)),
                     max(smoothstep(1.,3.,apparentPixels)*detail,min(1.,64.*vShown)));
          // Some drivers clip the square of a point instead of its centre.
          if(vShown>0.&&min(border.x,border.y)<=0.)gain=0.;
        }
      }
    }
    gain*=shown;
    // At great viewing distances a well sampled, energy limited point
    // preserves clustering without turning the inner surveys into a white core.
    float pitch=clamp(.5*projectionMatrix[1][1]*uH/d,.0,.58);
    float flux=mix(.16,1.,smoothstep(.10,.51,pitch));
    float glow=(.013+.18*seed)*flux;
    if(aKs<254.5)glow=.033*photo*flux;
    if(uRule>.5)glow=${px5(JOURNEY.crowd)}*level*(kind==4u?1.:flux);
    gain=mix(gain,glow,uOverview);
    if(gl_VertexID==uFocusRow)gain*=1.-uResolve;
    radius=mix(radius,(2.25+.75*mix(seed,peak,uRule))*res,uOverview);
    if(vShown>0.){
      float side=log2(aPhoto.z*32.)+uPhotoShift;
      vTile.w=clamp(side-log2(radius)+.5*log2(max(abs(vPhoto.x*vPhoto.w-vPhoto.y*vPhoto.z),.01))-PHOTO_CRISP,0.,side-3.);
      // The coarser of the two mip levels in use reads half of its texel around
      // each place. Ending that far from the rim keeps the neighbours out.
      vRim=vTile.z-.5*exp2(ceil(vTile.w)-uPhotoShift);
    }
    #ifdef VIRGO_PROFILES
      // The four resolved galaxies share these exact catalogue vertices.
      // A partial profile leaves the remaining light to the survey point.
      if(kind==1u && uSurvey<.5){
        bvec4 member=equal(ivec4(gl_VertexID),uVirgoRows);
        gain*=1.-dot(vec4(member),uVirgoWeights);
      }
    #endif
    // Keep only the approached point visible through the handover to
    // its seeded model. The same uResolve above fades the two together.
    float falloff=gl_VertexID==uFocusRow?smoothstep(.03,.065,d)
      :mix(smoothstep(.15,2.4,d),smoothstep(.055,.20,d),detail);
    vEnergy=mix(tone,source,uSurvey)*uGain*gain*falloff;
    gl_PointSize=radius;
  }`;

const galaxyFragment=`
  varying vec3 vEnergy,vEllipse;
  varying vec4 vProfile;
  varying vec4 vPhoto,vTile;
  varying float vShown,vMirror,vRim;
  uniform sampler2D uPhotos;
  uniform vec2 uPhotoTexel;
  vec2 photograph(vec2 q){
    vec2 at=vec2(dot(vPhoto.xy,q),dot(vPhoto.zw,q));
    // The turned picture can ask for places outside its square. Nothing is there.
    if(max(abs(at.x),abs(at.y))>1.)return vec2(0.);
    return textureLod(uPhotos,(vTile.xy+clamp(at*vTile.z,-vRim,vRim))*uPhotoTexel,vTile.w).rg;
  }
  // The K20 aperture fixes the physical scale. Separate an old
  // spheroid from a flatter disc and integrate the core over a pixel.
  // Light gradients and dust within that outline are illustrative.
  vec3 passageLight(vec2 q,float minorAxis,float r2){
    float px=vProfile.z;
    float kind=floor(vProfile.w);
    float phase=fract(vProfile.w)*6.2831853;
    float fine=smoothstep(3.,10.,px);
    float axis=1./vEllipse.z;
    vec2 p=vec2(dot(q,vec2(vEllipse.y,-vEllipse.x)),minorAxis*vEllipse.z);
    float footprint=.12/px;
    float r=sqrt(r2+footprint*footprint);
    float body=sqrt(mix(dot(q,q),r2,.32)+footprint*footprint);
    float edge=1.-smoothstep(.76,1.,r);
    float compact=exp2(-17.5*body);
    float young=kind==20.?.65:smoothstep(.2,6.,kind);
    float old=1.-young;
    vec3 spheroid=vec3(1.12,.98,.85)*compact*(.74+.78*old);
    if(kind<=-5.){
      // A smooth envelope with a warmer, rounder inner population.
      return edge*(spheroid+vec3(.69,.66,.63)*exp2(-6.3*r)
                  +vec3(.061,.067,.077)*exp2(-3.2*r));
    }
    float disc=exp2(-(6.55-.76*young)*r);
    float lens=exp2(-22.*r2);
    vec3 light=mix(vec3(.92,.9,.81),vec3(.64,.83,1.),young)*disc*(.51+.27*young);
    light+=vec3(.18,.16,.13)*lens*old;
    light+=vec3(.054,.06,.073)*exp2(-3.7*r);
    if(kind>0.&&fine>0.){
      // Allow only broad features above the sampling limit. Their phase
      // is fixed to the galaxy, independent of the frame and screen pixel.
      float bend=sin(9.*p.x+phase)*sin(7.*p.y-phase);
      float view=smoothstep(.24,.71,axis);
      float strand=log2(.22+r)*(2.7+.66*old)+.36*bend+phase;
      float arms=((p.x*p.x-p.y*p.y)*cos(strand)+2.*p.x*p.y*sin(strand))/(r2+.012);
      float structure=fine*view*(.12+.35*young);
      light*=1.+structure*(arms+.33*bend);
      light+=vec3(.11,.18,.21)*structure*disc*max(0.,arms*bend);
      // A lane near the projected midplane softens as it falls below
      // one pixel. In a face-on disc use the inner edge of the arm.
      float lane=p.y+.026*bend;
      float breadth=.006+.068/max(1.,px*px*axis*axis);
      float dust=mix(.52*exp2(-lane*lane/breadth),.20*max(0.,-arms),view);
      float cover=fine*dust*(1.-smoothstep(.31,.77,r));
      vec3 transmit=1.-cover*vec3(.74,.90,1.);
      light*=transmit;
      spheroid*=mix(vec3(1.),transmit,.61);
    }
    return edge*(spheroid+light);
  }
  void main(){
    vec2 q=gl_PointCoord*2.-1.;
    float t=dot(q,vEllipse.xy);
    float r2=dot(q,q)+t*t*(vEllipse.z*vEllipse.z-1.);
    float psf=exp2(-11.*r2)+.18*exp2(-3.9*r2)*max(0.,1.-r2);
    if(vProfile.x>.001){
      vec3 model=vec3(0.);
      if(vShown<1.){
        float r=sqrt(max(r2,.000001));
        float nucleus=exp2(-132.*r);
        float disc=exp2(-8.8*r);
        float bulge=exp2(-16.*r);
        float envelope=exp2(-4.75*r)*max(0.,1.-r2);
        vec3 starColour=mix(vec3(1.,.88,.75),vec3(.69,.86,1.),vProfile.y);
        model=(nucleus*1.52+bulge*.99)*vec3(1.09,.98,.89)+
           starColour*(disc*(.51+.27*vProfile.y)+.109*envelope);
        if(vProfile.z>1.)model=mix(model,passageLight(q,t,r2),smoothstep(1.,3.2,vProfile.z));
      }
      if(vShown>0.){
        float inside=1.-smoothstep(.72,1.,dot(q,q));
        vec3 light=vec3(0.);
        // The corners of the square stay black and read nothing.
        if(inside>0.){
          vec2 two=photograph(q);
          // Only close to edge-on: the same disc with its short axis reversed.
          if(vMirror>.002)two=mix(two,photograph(q-2.*dot(q,vEllipse.xy)*vEllipse.xy),vMirror);
          float middle=two.r*two.g;
          light=inside*(PHOTO_DISC+PHOTO_CORE*middle)*vec3(two.r*two.r,PHOTO_GREEN*middle,two.g*two.g);
        }
        model=mix(model,light,vShown);
      }
      gl_FragColor=vec4(vEnergy*mix(vec3(psf),model,vProfile.x),1.);
    }else{
      gl_FragColor=vec4(vEnergy*psf,1.);
    }
  }`;

const clusterVertex=`
  attribute vec3 aPacked;
  uniform float uH,uGain,uSurvey;
  varying vec3 vEnergy;
  void main(){
    vec4 mv=modelViewMatrix*vec4(position*600.,1.);
    float d=-mv.z;
    if(d<=.1||uGain<=0.){
      gl_PointSize=1.;gl_Position=vec4(2.,2.,2.,1.);return;
    }
    vec2 profile=mod(aPacked.xy,65536.)/65535.;
    float redshift=mod(aPacked.z,256.)/255.;
    float extent=3.1+profile.x*14.+profile.y*4.;
    gl_PointSize=clamp(extent*uH*.57/d,3.5,mix(84.,46.,uSurvey));
    vec3 colour=mix(vec3(1.,.86-.14*redshift,.59-.11*redshift),vec3(1.,.84,.30),uSurvey);
    vEnergy=colour*uGain*(.44+profile.x)*smoothstep(.2,5.,d);
    gl_Position=projectionMatrix*mv;
  }`;
const clusterFragment=`
  varying vec3 vEnergy;
  void main(){
    vec2 q=gl_PointCoord*2.-1.;
    float r2=dot(q,q);
    float a=exp2(-32.*r2)*.24+exp2(-5.4*r2)*.063*max(0.,1.-r2);
    gl_FragColor=vec4(vEnergy*a,1.);
  }`;

// A single vertex buffer wraps the data portion of the downloaded file.
// Position uses normalised signed integers. The other words are read intact.
export function attachSurvey(data,stride,material,order){
  const packed=new T.InterleavedBuffer(data,stride);
  const geom=new T.BufferGeometry();
  geom.setAttribute('position',new T.InterleavedBufferAttribute(packed,3,0,true));
  geom.setAttribute('aPacked',new T.InterleavedBufferAttribute(packed,stride-3,3,false));
  geom.boundingSphere=new T.Sphere(new T.Vector3(),601);
  const item=new T.Points(geom,material);
  item.name=material.name;
  item.renderOrder=order;
  item.visible=false;
  return item;
}

export function createSurveyField(scene,url,{details=false,photos=0,photoRest=6000,maxTextureSize=4096,virgo=null,colours=false,invalidate=null,pointTriangles=null,steady=null,even=null,reducedMotion=null}={}){
  let controller=null;
  // A parked scene can stay in the compositor while the network is busy.
  // Request a frame only when a catalogue layer or its status has changed.
  const changed=()=>{if(!closed)invalidate?.()};
  // Sorting the rows by place takes a few milliseconds. It runs in slices and asks for a frame at the end.
  // Until then a layer draws nothing, so nobody can point at it and no picture of it is finished.
  const drawers=new Map(),sorted=points=>{const d=drawers.get(points);return !d||d.ready||!d.waiting};
  const triangles=pointTriangles&&((points,options)=>drawers.set(points,pointTriangles(points,{...options,sliceMs:2,ready:changed})));
  const status={count:0,cf4:0,twoMrs:0,sixDf:0,sdss:0,quasars:0,earlyTypes:0,clusters:0,
    loaded:false,loading:false,failed:false,bytes:0,desi:0,profiles:0,partial:false,photos:0};
  const flag={value:0},height={value:720};
  const material=(name,vertexShader,fragmentShader)=>new T.ShaderMaterial({
    name,depthWrite:false,transparent:true,blending:T.AdditiveBlending,vertexShader,fragmentShader,
    uniforms:{uH:height,uSurvey:flag,uGain:{value:0},uLocal:{value:0},uOverview:{value:0}}
  });
  const gal=material('Survey galaxies and quasars',galaxyVertex,galaxyFragment);
  const clu=material('MCXC X-ray clusters',clusterVertex,clusterFragment);
  // Both keep their light while the camera pans. The clusters read each pixel four times. For the many galaxies that took 40 per cent
  // more time, so their vertex shader evens out the light. Two Gaussians describe a galaxy: its core with its faint halo.
  steady?.(clu,{core:.15});
  even?.(gal,{light:'vEnergy',core:[[.57,.252],[.43,.31]]});
  gal.defaultAttributeValues.aShape=[255,255,255,127];
  gal.defaultAttributeValues.aKs=[255];
  gal.uniforms.uFocusRow={value:-1};
  gal.uniforms.uResolve={value:0};
  gal.uniforms.uPassage={value:0};
  gal.uniforms.uRule={value:0};
  gal.uniforms.uNearby={value:new T.Vector3()};
  gal.uniforms.uGuide={value:0};
  gal.uniforms.uPixelScale={value:1};
  gal.defaultAttributeValues.aPhoto=[0,0,0,0];
  gal.uniforms.uPhoto={value:0};
  gal.uniforms.uPhotos={value:null};
  gal.uniforms.uPhotoTexel={value:new T.Vector2(1,1)};
  gal.uniforms.uPhotoShift={value:0};
  Object.assign(gal.defines,{PHOTO_LIGHT:'.62',PHOTO_DISC:'.5',PHOTO_CORE:'2.',PHOTO_CRISP:'.9',PHOTO_GREEN:'1.005'});
  const tables={rgal:null,desi:null,shapes:null,ks:null,photos:null,desiColour:null};
  if(virgo){
    gal.defines.VIRGO_PROFILES=1;
    gal.uniforms.uVirgoWeights={value:virgo.weights};
  }
  // The colours count from the frame on that can read them. The triangles copy them into a
  // texture in slices, and until uSaltOn1 is 1 every galaxy would have the first, reddest tone.
  const tone=()=>{
    const u=deep.material.uniforms;
    u.uMeasured.value=tables.desiColour&&u.uSaltOn1?.value!==0?1:0;
  };
  let sources,clusters,deep,pending,photoLayer=null,closed=false,ready=0,localStart=0;
  let nearby=null;
  let album=null,atlas=null,shown=-1,held=0,idle=null,wanted=false,refused=false,needed=true;
  // Two choices switch at once, also at a fixed radius: the navigation scale when a
  // destination changes, and the map around a galaxy when it is chosen. Ease each of
  // them and leave the radial curves intact. With reduced motion they change once.
  function eased(){
    let from=null,to=null,started=0;
    const weigh=(on,active,now)=>{
      const next=on?1:0;
      if(!active||!status.loaded||closed||reducedMotion?.()){
        from=to=null;
        return next;
      }
      if(to===null)from=to=next;
      if(from===to&&to===next)return to;
      now??=performance.now();
      const t=Math.max(0,Math.min(1,(now-started)/600));
      const weight=t===1?to:from+(to-from)*t*t*(3-2*t);
      if(next!==to){
        // Reversing mid-flight starts at the light currently on screen.
        from=weight;to=next;started=now;
      }else if(t===1)from=to;
      return weight;
    };
    return {weigh,get moving(){return !closed&&from!==to}};
  }
  const scale=eased(),choice=eased();
  async function read(name){
    const signal=controller.signal;
    const res=await fetch(url+name+'.bin',{signal});
    if(!res.ok)throw Error('Survey unavailable');
    return res.arrayBuffer();
  }
  async function load(name,magic){
    return decodeSurvey(await read(name),magic);
  }
  // Core positions may be drawn while a large optional table is still on
  // the wire. Retrying an incomplete survey retains all working layers.
  function ensure(retry=false){
    if(retry){
      refused=false;
      if(atlas?.failed)release();
    }
    if(closed||status.loading||(status.failed&&!retry)||
      (status.loaded&&(!retry||!status.partial))){
      if(retry)openAlbum();
      return pending;
    }
    status.loading=true;
    status.failed=false;
    const pass=controller=new AbortController();
    const timeout=setTimeout(()=>pass.abort(),18000);
    const core=status.loaded?Promise.resolve():Promise.all([
      load('real-galaxies','RGAL'),load('real-clusters','RCLU')
    ]).then(([a,b])=>{
      if(closed)return;
      if(virgo)gal.uniforms.uVirgoRows={value:virgo.surveyRows(a.data,a.stride)};
      sources=attachSurvey(a.data,a.stride,gal,-8);
      triangles?.(sources,{extent:600,maxDiameterPx:PHOTO_SIZE.most,later:{
        aShape:{type:Uint8Array,itemSize:4},aKs:{type:Uint8Array,itemSize:1},aPhoto:{type:Uint8Array,itemSize:4}}});
      clusters=attachSurvey(b.data,b.stride,clu,-7);
      clusters.userData.shows=camera=>pointInFrame(camera,clusters,{scale:600,nearest:.1})&&{light:clu.uniforms.uGain.value,data:'MCXC',proof:CLUSTERS};
      scene.add(sources,clusters);
      tables.rgal=a.data;
      const [cf4,twoMrs,sixDf,sdss,quasars]=a.counts;
      // Each row names its own catalogue. The last two codes are the galaxies and quasars of SDSS.
      const names=['Cosmicflows-4','2MRS','6dFGS','SDSS','SDSS'],nameOf=i=>names[a.data[i*a.stride+3]&7];
      sortPoints(sources);
      sources.userData.shows=camera=>{
        if(!sorted(sources))return null;
        const seen=new Set(),light=HEART*gal.uniforms.uGain.value,photo=photoLayer?.(camera);
        // One look finds them all. A catalogue that is found needs no second point, and a row that waits for the map is not there.
        pointInFrame(camera,sources,{scale:600,nearest:.03,wanted:i=>!seen.has(nameOf(i)),drawn:(i,at)=>share(at.length())>0&&seen.add(nameOf(i)).size===4});
        const data=names.slice(0,4).filter(name=>seen.has(name));
        // still: the mesh of the triangles is never left out by the renderer, and it has the ball of its points.
        return [data.length&&{still:true,light,data,proof:surveyProof(data)},photo&&{still:true,...photo,light:light*gal.uniforms.uPhoto.value,proof:PHOTOS}];
      };
      while(localStart<cf4&&(a.data[localStart*a.stride+3]&7)===0)localStart++;
      Object.assign(status,{count:a.count,cf4,twoMrs,sixDf,sdss,quasars,earlyTypes:a.earlyTypes,
        clusters:b.count,bytes:a.data.byteLength+b.data.byteLength,loaded:true});
      ready=performance.now();
      changed();
    });
    // The colours travel beside the positions and never hold them back. Without
    // this file the points keep their neutral light, and a retry asks again.
    const hues=colours&&!tables.desiColour?read('desi-colour').then(readDesiColour).catch(()=>null):null;
    const more=details?['2mrs-shapes','desi-bright','2mrs-ks'].map((name,i)=>
      [tables.shapes,tables.desi,tables.ks][i]?null:read(name).catch(()=>null)):[];
    let measurements;
    const extra=more.map((promise,i)=>promise&&Promise.all([core,promise]).then(async ([,bytes])=>{
      if(closed||!bytes)return;
      if(i===0){
        const m=await (measurements??=create2MRSReader(tables.rgal,pass.signal)).shapes(bytes);
        if(closed)return;
        sources.geometry.setAttribute('aShape',new T.BufferAttribute(m,4));
        status.profiles=status.twoMrs;
        status.bytes+=m.byteLength;
        tables.shapes=m;
      }else if(i===1){
        const xyz=readDesi(bytes);
        deep=desiPoints(xyz,triangles,even);
        sortPoints(deep);
        deep.userData.shows=camera=>{
          const {uGain,uFocusGain,uMeasured,uPure}=deep.material.uniforms;
          if(!sorted(deep)||!pointInFrame(camera,deep,{scale:600,nearest:.02}))return null;
          // The colours were corrected for redshift with the spectra of Brown et al. Survey Only does not show them.
          return {still:true,light:Math.max(uGain.value,uFocusGain.value),data:['DESI DR1 (CC BY 4.0)',
            ...uMeasured.value&&uPure.value<.5?['Galaxy spectra: Brown et al. (2014), MAST, CC BY 4.0']:[]],proof:DESI};
        };
        scene.add(deep);
        status.desi=xyz.length/3;
        status.bytes+=xyz.byteLength;
        tables.desi=xyz;
      }else{
        const values=await (measurements??=create2MRSReader(tables.rgal,pass.signal)).ks(bytes);
        if(closed)return;
        sources.geometry.setAttribute('aKs',new T.BufferAttribute(values.levels,1));
        tables.ks=values.table;
        status.bytes+=values.levels.byteLength;
        status.measurementBytes=values.table.byteLength;
        status.photometry=status.twoMrs;
      }
      changed();
    }).catch(()=>{}));
    extra.push(hues&&Promise.all([hues,extra[1]]).then(([found])=>{
      if(closed||!found||!deep)return;
      deep.geometry.setAttribute('aTone',new T.BufferAttribute(found.levels,1,true));
      showTones(deep.material.uniforms,found.tones);
      tables.desiColour=found.levels;
      tone();
      status.bytes+=found.levels.byteLength;
      changed();
    }));
    pending=Promise.all([core,...extra]).then(()=>{
      if(!closed)status.partial=!!(details&&(!tables.shapes||!tables.desi||!tables.ks||colours&&!tables.desiColour));
    }).catch(error=>{
      // Release all other requests in this attempt before allowing a retry.
      pass.abort();
      if(!closed){
        status.failed=true;
        console.warn('Catalogue layer unavailable',error.name);
      }
    }).finally(()=>{
      clearTimeout(timeout);
      if(controller===pass)controller=null;
      status.loading=false;
      openAlbum();
      changed();
    });
    return pending;
  }
  // Photographs come last, once somebody opens the map, and never hold back
  // a measured layer. A failed download keeps the modelled light. The next
  // retry of the survey asks for the photographs again.
  function openAlbum(){
    if(!photos||!wanted||refused||closed||album||atlas||!tables.shapes||typeof createImageBitmap!=='function')return;
    const pass=album=new AbortController();
    const timeout=setTimeout(()=>pass.abort(),60000);
    void loadPhotos(url,tables.rgal,pass.signal).then(found=>{
      if(closed)return;
      const scale=photoScale(found,photos,maxTextureSize);
      if(!scale)throw Error('Photographs exceed the texture limit');
      atlas=createPhotoAtlas(found,{scale,changed});
      gal.uniforms.uPhotoTexel.value.set(1/found.width,1/found.height);
      gal.uniforms.uPhotoShift.value=Math.log2(scale);
      tables.photos=found.table;
      status.photos=found.count;
      status.bytes+=found.table.byteLength;
    }).catch(()=>{refused=true}).finally(()=>{
      clearTimeout(timeout);
      album=null;
      changed();
    });
  }
  function release(){
    clearTimeout(idle);idle=null;
    atlas.dispose();atlas=null;
    sources?.geometry.deleteAttribute('aPhoto');
    if(tables.photos){status.bytes-=tables.photos.byteLength;tables.photos=null;status.photos=0}
    gal.uniforms.uPhoto.value=0;
    gal.uniforms.uPhotos.value=null;
  }
  // The texture makes room when nobody sees the photographs. On return the
  // modelled light shows until every strip is back, then the photographs appear
  // as they did the first time.
  function vacate(){
    clearTimeout(idle);idle=null;
    atlas?.free();
    shown=-1;
    gal.uniforms.uPhoto.value=0;
    gal.uniforms.uPhotos.value=null;
  }
  const interactive=()=>gal.uniforms.uGuide.value>0&&!!sources?.visible&&!flag.value;
  const developing=()=>!!atlas&&!atlas.failed&&shown!==Infinity&&needed&&interactive();
  // By the rule of journey-light.js. The film and Survey Only draw every row in full.
  const share=r=>nearby?rowShown(r,nearby.near,nearby.local,nearby.members):1;
  return {
    status,ensure,tables,
    // The weight of the compressed map, and of the map around a chosen galaxy.
    compression:scale.weigh,around:choice.weigh,
    // Move one strip of the photographs to the graphics card per frame, then
    // let them appear. After that uPhoto stays untouched: 0 shows the
    // modelled light again, for comparison and timing. The caller says whether
    // a photograph can be drawn in this view, whatever the card holds now.
    prepare(renderer,inView=true){
      needed=inView;
      if(!atlas)return;
      if(atlas.failed){
        // Give the reserved texture back. A retry of the survey starts again.
        release();refused=true;
        return;
      }
      // A film shot never pays for this. Without the open map nothing is
      // decoded or copied.
      const active=needed&&interactive(),{uPhoto,uPhotos}=gal.uniforms;
      // The same holds inside the map for the Milky Way, for the view from far
      // outside, for Survey Only and for every direction without a photograph. A
      // short look at them keeps the finished strips, a longer stay frees the
      // texture. A timer does it, because a resting view draws no more frames.
      if(!active){
        // No galaxy may read the texture while it is not bound.
        if(uPhotos.value){held=uPhoto.value;uPhoto.value=0;uPhotos.value=null}
        atlas.pause();
        idle??=setTimeout(vacate,photoRest);
        return;
      }
      clearTimeout(idle);idle=null;
      if(sources.geometry.attributes.aPhoto?.array!==tables.photos)sources.geometry.setAttribute('aPhoto',new T.BufferAttribute(tables.photos,4));
      // The triangles copy aPhoto into a texture in slices. Until uSaltOn3 is 1 no galaxy finds its photograph.
      if(!atlas.upload(renderer)||gal.uniforms.uSaltOn3?.value===0){
        shown=-1;
        uPhoto.value=0;
        uPhotos.value=null;
        return;
      }
      // Drawing with a texture reserves its memory without a look at errors, so
      // it is bound only when every strip has arrived.
      if(!uPhotos.value){uPhotos.value=atlas.map;if(shown===Infinity)uPhoto.value=held}
      if(shown===Infinity)return;
      const now=performance.now();
      if(shown<0)shown=now;
      // Growing symbols are motion. With reduced motion they change once.
      const t=reducedMotion?.()?1:Math.min(1,(now-shown)/900);
      uPhoto.value=t*t*(3-2*t);
      if(t===1){
        shown=Infinity;
        // The pointer target and the panel read the state before a frame is
        // drawn. One more frame lets them see the finished photographs.
        changed();
      }
    },
    // The map closes: the film or another scene takes the screen, and prepare may
    // no longer be called.
    leave:vacate,
    get developing(){return developing()},
    get photoGain(){return gal.uniforms.uPhoto.value},
    // The caption of a saved picture asks what it shows of the photographs. Only
    // the module that places them in a view can tell.
    describePhotos(layer){photoLayer=layer},
    // True only while photographs are really on the screen.
    get photographs(){return interactive()&&!!atlas?.ready&&gal.uniforms.uPhoto.value>0},
    // What the shader leaves of the light of one row in this view. The wide
    // overview, the close model of a chosen galaxy and the resolved profiles in
    // Virgo each take their share. Follows the end of galaxyVertex. `complete`
    // asks for the share under photographs that have fully appeared.
    remains(index,depth,detail,complete=false){
      const u=gal.uniforms,chosen=u.uFocusRow.value===index;
      const mix=(a,b,t)=>a+(b-a)*t,step=T.MathUtils.smoothstep;
      const left=chosen?step(depth,.03,.065)*(1-u.uResolve.value)
        :mix(step(depth,.15,2.4),step(depth,.055,.20),detail);
      const at=index*4,{rgal}=tables,row=nearby?share(Math.hypot(rgal[at],rgal[at+1],rgal[at+2])*600/32767):1;
      return row*left*(1-this.resolved(index,complete))*(1-u.uOverview.value);
    },
    // The weight of the resolved profile that stands in Virgo for this row.
    resolved(index,complete=false){
      const at=virgo?gal.uniforms.uVirgoRows?.value.indexOf(index)??-1:-1;
      return at<0?0:virgo[complete?'settled':'weights'].getComponent(at);
    },
    select(record,weight=0){
      gal.uniforms.uFocusRow.value=record?.catalogue==='RGAL'?record.index:-1;
      gal.uniforms.uResolve.value=weight;
      if(deep){
        deep.material.uniforms.uFocusRow.value=record?.catalogue==='DESI'?record.index:-1;
        deep.material.uniforms.uResolve.value=weight;
      }
    },
    get desiVisible(){return !!deep?.visible&&sorted(deep)&&deep.material.uniforms.uGain.value>1e-4},
    get catalogueVisible(){return !!sources?.visible&&sorted(sources)},
    get guideGain(){return gal.uniforms.uGuide.value},
    get guideHeight(){return height.value},
    get guideScale(){return gal.uniforms.uPixelScale.value},
    get guideLocal(){return gal.uniforms.uLocal.value},
    // The share of its light that a row at this distance from home has in this view.
    shown:share,
    get changingScale(){return scale.moving||choice.moving},
    // Rows or late measurements are still on their way into a layer.
    get sorting(){return [...drawers.values()].some(d=>d.waiting)},
    get fade(){return status.loaded?Math.min(1,(performance.now()-ready)/520):0},
    draw(h,galaxyGain,clusterGain,pure,local,overview=0,farWeight=1,passage=false,guide=0,cssHeight=h,journey=null){
      if(!sources||closed)return;
      height.value=h;flag.value=pure?1:0;
      if(guide>0&&!wanted){wanted=true;openAlbum()}
      gal.uniforms.uLocal.value=local;
      gal.uniforms.uOverview.value=overview;
      gal.uniforms.uPassage.value=passage&&!pure?1:0;
      // The state of journey-light.js turns on its rule for the points.
      const ruled=!!journey&&!pure;
      gal.uniforms.uRule.value=ruled?1:0;
      nearby=ruled?journey:null;
      if(ruled)gal.uniforms.uNearby.value.set(journey.near[0]**2,journey.near[1]**2,journey.members);
      gal.uniforms.uGuide.value=pure||passage?0:guide;
      gal.uniforms.uPixelScale.value=h>0&&cssHeight>0?h/cssHeight:1;
      gal.uniforms.uGain.value=galaxyGain;
      clu.uniforms.uGain.value=clusterGain;
      // Only a fully local view of the film gives CF4 exactly zero weight. Survey Only,
      // the journey and every intermediate frame must restore the complete catalogue.
      const start=!pure&&!ruled&&local===1?localStart:0;
      sources.geometry.setDrawRange(start,status.count-start);
      sources.visible=galaxyGain>1e-5;
      clusters.visible=clusterGain>1e-4;
      if(deep){
        const u=deep.material.uniforms;
        tone();
        u.uPure.value=flag.value;
        u.uSize.value=Math.min(1.5,Math.max(.78,Math.sqrt(h/720)));
        u.uGain.value=galaxyGain*(pure?1:farWeight);
        u.uNear.value=ruled?1-.7*overview:1;
        // Keep the selected DESI position through the local fade. The
        // measured background still follows the normal survey selection.
        const context=u.uGain.value>1e-4;
        u.uFocusGain.value=!pure&&u.uFocusRow.value>=0?galaxyGain*.42:0;
        const single=!context&&u.uFocusGain.value>1e-4&&u.uResolve.value<1;
        deep.geometry.setDrawRange(single?u.uFocusRow.value:0,single?1:Infinity);
        deep.visible=context||single;
      }
    },
    dispose(){
      if(closed)return;
      closed=true;controller?.abort();album?.abort();
      if(atlas)release();
      drawers.clear();
      for(const obj of [sources,clusters])if(obj){obj.removeFromParent();obj.geometry.dispose()}
      if(deep){deep.removeFromParent();deep.geometry.dispose();deep.material.dispose()}
      gal.dispose();clu.dispose();sources=clusters=deep=pending=null;
      tables.rgal=tables.desi=tables.shapes=tables.ks=tables.photos=tables.desiColour=null;
    }
  };
}
