// Spread positions, not the dots or text. Base camera coordinates stay stable.
export const spreadAt=z=>1+1.45*(1-Math.exp(-1.65*Math.max(0,z-1)));
export const spreadPoint=(p,k)=>({x:p.x*k,y:p.y*k});
export function fitSpreadZoom(effectiveZoom){
 let low=.75,high=4;
 for(let i=0;i<24;i++){
   const z=(low+high)/2;
   if(z*spreadAt(z)>effectiveZoom)high=z;else low=z;
 }
 return low;
}
