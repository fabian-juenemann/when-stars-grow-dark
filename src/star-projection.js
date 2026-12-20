import { Matrix3, Vector3 } from 'three';

// Capture the camera when Stars opens. The catalogue scan runs only on demand.
// The label pass deliberately considers fewer sources and includes a 40 px margin.
export function captureStarView({mode,freeDomain,activeSceneKey,realGalaxiesVisible,
  inFlight,sightline,viewingNebula,distanceToSun,entries,camera,position}){
  if(mode!=='free'||freeDomain!=='cosmic'||activeSceneKey!=='cosmic'||
     realGalaxiesVisible||inFlight||sightline||viewingNebula||!(distanceToSun<3.8)||!entries?.length)return null;
  const {x,y,z}=position;
  const {near,aspect}=camera;
  const rotation=new Matrix3().setFromMatrix4(camera.matrixWorldInverse);
  const projection=camera.projectionMatrix.clone();
  return ()=>{
    const point=new Vector3(),hits=[];
    for(const entry of entries){
      const source=entry.caseObj;
      if(!source?.source_id||source.isContext)continue;
      point.set(entry.x-x,entry.y-y,entry.z-z).applyMatrix3(rotation);
      if(point.z>=-near)continue;
      point.applyMatrix4(projection);
      if(!(Math.abs(point.x)<=1&&Math.abs(point.y)<=1&&Math.abs(point.z)<=1))continue;
      hits.push({source,distance:(point.x*aspect)**2+point.y**2});
    }
    // Rank by distance from the centre of the image, retaining catalogue order
    // for coincident points. Keep the original objects for search and navigation.
    return hits.sort((a,b)=>a.distance-b.distance).map(hit=>hit.source);
  };
}
