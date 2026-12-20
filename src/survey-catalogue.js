// RGAL and RCLU are display catalogues, already compressed in radius.
// Preserve every packed word. Nothing in this reader infers missing objects.
const littleEndian=new Uint8Array(new Uint16Array([1]).buffer)[0]===1;
const specs={RGAL:{version:2,words:4},RCLU:{version:1,words:6}};

export function decodeSurvey(ab,magic){
  const spec=specs[magic];
  if(!spec||!(ab instanceof ArrayBuffer)||ab.byteLength<16)throw RangeError('Missing survey header');
  const view=new DataView(ab);
  if(String.fromCharCode(...new Uint8Array(ab,0,4))!==magic||view.getUint32(4,true)!==spec.version)
    throw RangeError('Unrecognised survey format');
  const count=view.getUint32(8,true),prefix=view.getUint32(12,true);
  if(!count||ab.byteLength!==16+2*count*spec.words||prefix>count)
    throw RangeError('Invalid survey length');
  const data=new Int16Array(ab,16);
  if(!littleEndian)for(let k=0;k<data.length;k++)data[k]=view.getInt16(16+k*2,true);
  const counts=[0,0,0,0,0];
  let earlyTypes=0;
  if(magic==='RGAL'){
    const flags=new Uint32Array(256);
    for(let i=3;i<data.length;i+=4)flags[data[i]&255]++;
    // Only the five source flags and the early-type flag on 2MRS are valid.
    earlyTypes=flags[129];
    counts[0]=flags[0];counts[1]=flags[1]+earlyTypes;
    counts[2]=flags[2];counts[3]=flags[3];counts[4]=flags[4];
    if(counts[0]+counts[1]+counts[2]+counts[3]+counts[4]!==count)
      throw RangeError('Unknown galaxy flag');
    if(counts[0]+counts[1]!==prefix)throw RangeError('Nearby survey total differs from its header');
  }else{
    if(prefix)throw RangeError('Invalid cluster header');
    // The high byte contains an undocumented flag (0 or 1 in the shipped
    // file). Preserve it verbatim. It does not participate in the rendering.
  }
  return {count,counts,earlyTypes,data,stride:spec.words};
}
