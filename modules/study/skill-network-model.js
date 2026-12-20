import {skillPaths, skillsRoute, skillsTitle} from './skill-tree-data.js?v=netz11';
import {pilotSteps, pilotTitle, pilotRoute} from './rail-pilot-data.js';

export const palette=['#86efd3','#f3a9c6','#ffc179','#8cbdff','#c6abff','#82e3ec'];
const polar=(r,a)=>[r*Math.cos(a),r*Math.sin(a)];
const branchAngle=i=>-Math.PI/2+i*Math.PI/3;
const clamp=(x,min,max)=>Math.max(min,Math.min(max,x));
function keepInBranch(n,angles){
 const center=angles.get(n.group), a=Math.atan2(n.y,n.x);
 const offset=Math.atan2(Math.sin(a-center),Math.cos(a-center));
 const angle=center+clamp(offset,-.423,.423);
 const maxRadius=Math.min(440/Math.abs(Math.cos(angle)),373/Math.abs(Math.sin(angle)));
 [n.x,n.y]=polar(clamp(Math.hypot(n.x,n.y),117,maxRadius),angle);
}
const candidates=[
 ['grundlagen-wohnort','menschen-wohnort'],
 ['grundlagen-bitte','einkaufen-zutat-erfragen'],
 ['grundlagen-ziffern','zug-ziffern'],
 ['grundlagen-ziffern','einkaufen-groesse'],
 ['grundlagen-volle-stunde','zug-volle-stunde'],
 ['grundlagen-wochentage','organisation-zusage-schreiben'],
 ['grundlagen-wochentage','menschen-treffpunkt'],
 ['grundlagen-volle-stunde','organisation-zeitangaben'],
 ['zug-viertel-vor','organisation-viertelstunde-vor'],
 ['zug-gleiswechsel-hoeren','unterwegs-transfer'],
 ['organisation-geaenderten-termin-lesen','menschen-neuer-plan'],
 ['einkaufen-stueck-und-gewicht','einkaufen-transfer-marktbestellung']
];
function spreadLearningNodes(nodes,angles){
 const freeze=n=>n.kind==='root'||n.kind==='hub';
 const clearance=52;
 // Relax collisions between neighboring branches as well as within each ring;
 // keep the root and six hubs fixed to the radial overview.
 for(let pass=0;pass<140;pass++){
   let adjusted=false;
   for(let i=0;i<nodes.length;i++)for(let j=i+1;j<nodes.length;j++){
     const a=nodes[i],b=nodes[j],fa=freeze(a),fb=freeze(b);
     if(fa&&fb)continue;
     const dx=b.x-a.x,dy=b.y-a.y,distance=Math.hypot(dx,dy);
     if(distance>=clearance-.02)continue;
     const x=distance?dx/distance:1,y=distance?dy/distance:0,push=(clearance-distance)/(fa||fb?1:2);
     if(!fa){a.x-=x*push;a.y-=y*push;}
     if(!fb){b.x+=x*push;b.y+=y*push;}
     adjusted=true;
   }
   for(const n of nodes)if(!freeze(n)){
     keepInBranch(n,angles);
   }
   if(!adjusted)break;
 }
}
export function createNetwork(){
 const groups=[...skillPaths.map(p=>({...p,route:step=>skillsRoute(p.id,step)})),{
    id:'zug',title:pilotTitle,steps:pilotSteps,route:pilotRoute
 }];
 const nodes=[{id:'a1-root',kind:'root',title:skillsTitle,x:0,y:0,color:'#e8fff8',href:'#lernweg/faehigkeiten'}];
 const edges=[];
 const edge=(a,b,kind)=>edges.push({a,b,kind});
 groups.forEach((g,i)=>{
   const angle=branchAngle(i);
   const [x,y]=polar(252,angle);
   const hub={id:g.id,kind:'hub',title:g.title,description:g.description,x,y,color:palette[i],href:g.route(),group:g.id,order:i};
   nodes.push(hub);
   edge(g.id==='zug'?'unterwegs-zugpilot':'a1-root',g.id,'group');
   let previous=null;
   g.steps.forEach((step,j)=>{
      const band=j<8?0:1,k=band?j-8:j;
      const count=band?g.steps.length-8:Math.min(g.steps.length,8);
      const [dx,dy]=polar(band?129:82,angle+2*Math.PI*(k+.23*band)/count);
      const id=g.id==='zug'?'zug-'+step.id:step.id;
      const short=(g.id==='zug'?step.id:id.replace(g.id+'-','')).replace(/-/g,' ');
      const role=step.pilot?'pilot':'step';
      nodes.push({id,kind:role,title:step.transferTitle??(step.entry?[step.entry.prompt,step.entry.zh]:[short,'']),x:x+dx,y:y+dy,
         color:palette[i],href:step.pilot?pilotRoute():g.route(step.id),group:g.id,position:j+1,step});
      edge(g.id,id,'member');
      if(previous)edge(previous,id,'sequence');
      previous=id;
   });
 });
 const ids=new Set(nodes.map(n=>n.id));
 const transfers=groups.flatMap(g=>g.steps.flatMap(step=>(step.from??[]).map(source=>[source,step.id])));
 for(const [a,b] of [...candidates,...transfers]){if(!ids.has(a)||!ids.has(b))throw Error('Missing linked skill: '+a+' / '+b);edge(a,b,'relation')}
 spreadLearningNodes(nodes,new Map(groups.map((g,i)=>[g.id,branchAngle(i)])));
 return {nodes,edges,groups};
}
