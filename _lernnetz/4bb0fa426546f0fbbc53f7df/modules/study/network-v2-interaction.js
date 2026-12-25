// The gesture preference is independent of the opt-in semantic pilot:
// A retains the existing strong-pinch navigation, B is optical-only.
const gestureKey='a1-kurs-lernnetz-zoomart-v1';
const validGesture=value=>value==='a'||value==='b';
export function readZoomGesturePreference(storage){
 try{const value=(storage??globalThis.localStorage)?.getItem(gestureKey);return validGesture(value)?value:null;}catch{return null;}
}
export function writeZoomGesturePreference(value,storage){
 if(!validGesture(value))return false;
 try{const target=storage??globalThis.localStorage;if(!target)return false;target.setItem(gestureKey,value);return true;}catch{return false;}
}
export function readPilotInteraction(params,scope,preference=null){
 const pick=params?.get('netz-gesten');
 const explicitGroups=['v2','v2-voll'].includes(params?.get('netz-gruppen'));
 const compare=explicitGroups||scope==='pilot'&&validGesture(pick);
 return {compare,variant:validGesture(pick)?pick:validGesture(preference)?preference:'a',panThreshold:compare?8:5};
}

export function opticalZoomState(camera,fit){
 const min=fit?.z;
 if(!(camera?.z>0)||!(min>0))return {canIn:false,canOut:false};
 return {canIn:camera.z<8-1e-6,canOut:camera.z>min*(1+1e-6)};
}

export function pilotCanvasHeight(visibleHeight,controlsHeight,navHeight){
 if(![visibleHeight,controlsHeight,navHeight].every(Number.isFinite)||visibleHeight<=0)return null;
 // On exceptionally small viewports the document may scroll. Never shrink
 // touch targets to fill a tiny remainder underneath the toolbar.
 return Math.round(Math.max(144,Math.min(592,visibleHeight-controlsHeight-navHeight-24)));
}

// Stable IDs, kept in the branch's original order. Drawing priority and
// screen position must not affect Tab order or the corresponding list.
export function orderedBranchRows(rows,permitted=()=>true){
 const seen=new Set(),ordered=[];
 for(const item of rows??[]){
   if(!item?.id||seen.has(item.id)||!permitted(item))continue;
   seen.add(item.id);ordered.push(item);
 }
 return ordered;
}

// The renderer has already assigned labels, positions, and hits in visual
// priority order. DOM order must instead be tied to the canonical projection:
// a focusin repaint must not move the currently focused mark ahead of all
// other groups and thereby skip the next group on Tab.
export function orderNetworkMarks(marks,source,permitted=()=>true){
 const order=new Map(orderedBranchRows(source,permitted).map((node,index)=>[node.id,index]));
 return marks.sort((a,b)=>(order.get(a.id)??Number.MAX_SAFE_INTEGER)-(order.get(b.id)??Number.MAX_SAFE_INTEGER)||a.id.localeCompare(b.id));
}

export function squaredPilotHit(point,row){
 return row?.square===true&&Math.abs(point.x-row.x)<=row.hit&&Math.abs(point.y-row.y)<=row.hit;
}

// Measured labels only. Try wide columns before making extra rows; if the
// complete section cannot fit, keep the existing map and offer its full list.
// The caller provides the same bounded page of read-only canonical targets
// to the grid and the list. This function never removes a target.
export function pilotTargetGrid(rows,anchor,frame,measure,{hit=22}={}){
 if(!rows?.length||rows.length>6||!anchor?.id||!frame||!Number.isFinite(hit)||hit<22)return null;
 const {width,height}=frame;
 if(!Number.isFinite(width)||!Number.isFinite(height)||width<110||height<100)return null;
 const margin=8,gap=8,head=30;
 const all=orderedBranchRows(rows);
 if(all.length!==rows.length||all.some(n=>n.id===anchor.id))return null;
 for(let cols=Math.min(all.length,width>=485?3:2);cols>=1;cols--){
   const cellW=(width-2*margin-(cols-1)*gap)/cols;
   if(cellW<2*hit+gap)continue;
   const metrics=all.map(node=>measure(node,cellW-gap));
   if(metrics.some(m=>!m||!Number.isFinite(m.w)||!Number.isFinite(m.h)||m.w>cellW-gap||m.h<=0))continue;
   const bands=[];
   for(let i=0;i<all.length;i+=cols){
     const group=metrics.slice(i,i+cols);
     bands.push(Math.max(2*hit,Math.max(...group.map(m=>m.h))+12+hit)+gap);
   }
   if(head+bands.reduce((a,b)=>a+b,0)>height-margin)continue;
   const positions=new Map([[anchor.id,{x:width/2,y:14}]]), labels=new Map();
   let y=head;
   for(const [row,h] of bands.entries()){
     const slice=all.slice(row*cols,row*cols+cols);
     const offset=(width-slice.length*cellW-(slice.length-1)*gap)/2;
     slice.forEach((node,i)=>{
       const m=metrics[row*cols+i],x=offset+i*(cellW+gap)+cellW/2;
       positions.set(node.id,{x,y:y+h-gap-hit});
       labels.set(node.id,m);
     });
     y+=h;
   }
   return {positions,labels,columns:cols,camera:{x:width/2,y:height/2,z:1},
     bounds:{minX:0,minY:0,maxX:width,maxY:height}};
 }
 return null;
}
