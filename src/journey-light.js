// One rule of light for the whole way from the edge of the map to the Sun.
//
//   light = E · flux^(1/5) · (r / d)^(2/5)
//
// flux is what the survey measured here, r is the distance of the galaxy from home on
// the map and d its distance from the camera. Light thins out with the square of the
// distance, so the same galaxy seen from elsewhere has the flux · (r / d)². The fifth
// root keeps faint and bright galaxies in one picture, as it always did for 2MRS.
// E is the exposure, one number for a view. Nothing here knows which scene it is in.
const clamp=(x,a,b)=>x<a?a:x>b?b:x;
const smooth=(a,b,x)=>{const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t)};

// A galaxy of 11.0 mag in Ks has the light 1. Only 2MRS comes with a flux for every
// row. The other files hold positions, so each of their rows gets the light of the
// faintest galaxy its survey set out to measure, in magnitudes below the limit of 2MRS
// (Ks 11.75): 6dFGS Ks 12.65, SDSS main sample r 17.77, SDSS quasars i 19.1 and DESI
// BGS Bright r 19.5, with r - Ks = 2.7 for a galaxy and i - Ks = 2.5 for a quasar.
const limit=10**(-.08*.75),fainter=mag=>limit*10**(-.08*mag);
export const ROW_LIGHT=[limit,1,fainter(.9),fainter(3.3),fainter(4.85)];
export const DESI_LIGHT=fainter(5.05);
// The light of level 1 at exposure 1, and how far the camera may change it. Beside a
// galaxy its point is a mark, not a flood. Far away a crowd still has to add up.
// crowd is the light of level 1 from outside the map, where many points share a pixel.
export const JOURNEY={base:.372,least:.35,most:2.2,crowd:.04};
export const travelled=(r,d)=>clamp((r/d)**.4,JOURNEY.least,JOURNEY.most);
export const rowLight=(kind,photo,r,d)=>JOURNEY.base*(kind===1?photo:ROW_LIGHT[kind])*travelled(r,d);
// From outside, the light no longer follows the distance but the size of the map on
// the screen: pitch is half the screen height over the distance, times the focal
// length. The quasars stand apart, outside all other surveys, and keep their share.
export const crowdLight=(kind,photo,pitch)=>JOURNEY.crowd*(kind===1?photo:ROW_LIGHT[kind])*
  (kind===4?1:.16+.84*smooth(.10,.51,Math.min(.58,pitch)));

// The exposure follows the brightest thing in the view: it is very short beside the Milky
// Way, so that the far galaxies do not pass for its stars, longer between the galaxies of
// the Local Group and longest in the open map.
// Close to the Sun the stars and the measured sky light up the picture.
export const skyVeil=sun=>1-smooth(.012,.24,sun);
export const exposure=(c,sun=9)=>(.09+.53*smooth(2.5,11,c)+.22*smooth(9,55,c)+.38*smooth(52,127,c))*(1-.65*skyVeil(sun));

// A DESI galaxy against the other rows of the same exposure. From outside a whole
// sphere of them falls on few pixels, so each gives less where they crowd together.
// pitch is the size of one map unit on the screen at the centre, in pixels.
export function shellLight(c,pitch,height,sun=9){
  const crowd=clamp(pitch*pitch/(.307*clamp(height/720,.61,2.25)),.06,1.3);
  // The stars of the measured sky outshine these faintest galaxies.
  return (.42+(.24*crowd-.42)*smooth(360,1348,c))*(1-skyVeil(sun));
}

// The neighbourhood is linear and the survey map is compressed. While the linear
// models stand, rows nearer than the camera would float between them at a wrong
// place. They wait behind this edge and are back as the map takes over. The members
// of the Local Group wait for as long as their own models are in the picture.
export const nearEdge=c=>{const at=Math.min(c,50);return [.46*at,.46*at+Math.max(1,.72*at)]};
export const MEMBERS=[16,18];
// The share of its light that a row keeps in this view. One rule for all who ask: the
// shader leaves a row out below DRAWN, the credits name it from there on, and a pointer
// or a key takes it from CHOSEN on, where it stands out more than the model before it.
export const DRAWN=.001,CHOSEN=.5;
export function rowShown(r,[a,b],local,members){
  const share=(1-local*(1-smooth(a*a,b*b,r*r)))*(1-members*(1-smooth(MEMBERS[0]**2,MEMBERS[1]**2,r*r)));
  return share<DRAWN?0:share;
}

// On the map the measured galaxies are drawn larger than they are, so that their
// photographs can be recognised. Beside the true sizes of the Local Group they are
// points. The glow of the hot gas in the clusters is such a mark as well. Both follow
// the distance alone, so that nothing jumps where the scale changes at 77 units.
const marks=c=>smooth(52,81,c);
export const enlarged=(c,charted=0)=>(marks(c)+(1-marks(c))*charted)*(1-smooth(445,560,c));
export const glows=(c,charted=0)=>marks(c)+(bodies(c)-marks(c))*charted;
// The measured profiles of four galaxies in Virgo and the jet of M87 have their true size.
// They stand 57 to 64 units from home and must keep all of their light there.
export const bodies=c=>smooth(24,56,c);

// The model of the Milky Way stays for as long as its disc covers some pixels. Then
// one point of light is left at home. A galaxy with the absolute magnitude -24 in Ks,
// about that of the Milky Way, reaches the light 1 at 326 million light years, which
// is 193 units on the map. From there on the point follows the rule of all others.
const HOME=193;
export const homeDisc=(c,focal)=>smooth(1.4,3,focal/c);
// At rest the disc gains samples for 32 more frames. They sharpen its dust lanes, which
// a disc of a few pixels does not show. focal/c is the radius of the disc in pixels.
export const refines=(c,focal)=>focal/c>=8;
export const homeLight=(c,focal)=>JOURNEY.base*travelled(HOME,c)*(1-homeDisc(c,focal));

// Everything the layers need for one view. c is the distance of the camera from home,
// sun from the Sun, compression the present scale (1 on the map), focal the pixels
// that one unit covers at the distance of one unit. A chosen galaxy of the survey
// keeps the map around it, however close to home it lies. charted is the weight of
// this view, from 0 to 1. The disc and the point of the Milky Way do not depend on it.
export function journeyLight({c,sun,compression,focal,height,charted=0}){
  const d=Math.max(c,1e-4),open=1-charted,mix=(a,b)=>a+(b-a)*charted;
  return {
    local:open*(1-compression*smooth(24,76,c)),
    exposure:mix(exposure(c,sun),Math.max(.42,exposure(c))),
    shell:mix(shellLight(c,focal/d,height,sun),shellLight(c,focal/d,height)),
    near:nearEdge(c),
    enlarged:enlarged(c,charted),
    glows:glows(c,charted),
    bodies:bodies(c),
    members:open*(1-smooth(112,205,c)),
    disc:homeDisc(d,focal),
    home:homeLight(d,focal)
  };
}

// Where the way into the Cosmic Web ends, eye and aim. From below the disc of the
// Milky Way the DESI galaxies stand behind the nearer surveys. From above, all of
// them lay outside the picture.
export const WEB_VIEW=[18,-141,138,-8,6,-12];
