// The catalogue is chronological and immutable once decoded. Validate each
// pair of arrays once and preserve the original row numbers, including
// repeated timestamps. Imported curves with gaps use a defensive scan.
const checked=new WeakMap();
function ordered(t,g){
  const check=checked.get(t);
  if(check?.g===g&&check.n===t.length)return check.ok;
  let ok=g.length===t.length;
  for(let i=0;ok&&i<t.length;i++){
    ok=Number.isFinite(t[i])&&Number.isFinite(g[i])&&g[i]>0&&(i===0||t[i]>=t[i-1]);
  }
  checked.set(t,{g,n:t.length,ok});
  return ok;
}
function upper(t,day){
  let a=0,b=t.length;
  while(a<b){
    const mid=(a+b)>>>1;
    if(t[mid]<=day)a=mid+1;else b=mid;
  }
  return a;
}
function visit(curve,day,start,end){
  const t=curve?.t_day,g=curve?.flux_g;
  if(!t?.length||!g?.length||typeof t!=='object'||typeof g!=='object'||
     !Number.isFinite(day)||typeof start!=='number'||typeof end!=='number'||!(end>=start))return -1;
  if(!ordered(t,g)){
    let best=-1,dist=Infinity;
    for(let i=0;i<t.length;i++){
      if(!Number.isFinite(t[i])||t[i]<start||t[i]>end||!Number.isFinite(g[i])||g[i]<=0)continue;
      const d=Math.abs(day-t[i]);
      if(best<0||d<dist||(d===dist&&t[i]<=t[best])){best=i;dist=d}
    }
    return best;
  }
  const j=upper(t,Math.min(end,Math.max(start,day))),i=j-1;
  const before=i>=0&&t[i]>=start;
  if(j===t.length||t[j]>end)return before?i:-1;
  if(before&&day-t[i]<=t[j]-day)return i;
  // The earlier timestamp wins a distance tie. For duplicate times use
  // the last available row by default. Manual controls can visit them all.
  return j+1<t.length&&t[j+1]===t[j]?upper(t,t[j])-1:j;
}
export function lastG(curve,day,start=-Infinity){
  if(curve?.markedOnly)return null;
  const i=visit(curve,day,start,day);
  return i<0?null:curve.flux_g[i];
}
export function closestVisit(curve,day,start=-Infinity,end=Infinity){
  return visit(curve,day,start,end);
}
