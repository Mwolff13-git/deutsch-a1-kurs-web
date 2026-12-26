import {canOpenNetworkTarget,canUseNetwork} from './exam-network-policy.js';
import {capabilityVariants, learningCapabilities} from './learning-capabilities-v1.js';
import {canonicalTaskId, learningResult, recommendLearningNext, tracksSequenceActions} from './learning-progress-v2.js';
import {capabilityTarget, isFullSequencePreview, matchesAbilitySequence, sequenceStepDone, sequenceTaskHref} from './learning-sequence-navigation.js';

import {expandedStepCompletionRules} from './network-step-expansion.js';

const examples={
 "grundlagen-wochentage|menschen-transfer-geburtstag":["Wochentage helfen dir, den Geburtstag vom Tag der Feier zu unterscheiden.","看懂星期几，就能区分生日当天和聚会日期。"],
 "grundlagen-ziffern|menschen-transfer-rueckruf":["Genaues Lesen der Ziffern hilft dir, die neue Nummer statt der alten zu wählen.","仔细核对数字，就能拨对新号码，而不是旧号码。"],
 "grundlagen-bitte|einkaufen-transfer-ohne-milch":["Mit „bitte“ bestellst du höflich; mit „ohne Milch“ sagst du, was nicht in den Kaffee soll.","用 bitte 礼貌地点单，用 ohne Milch 说明咖啡不加奶。"],
 "unterwegs-links|einkaufen-transfer-marktstand":["Mit „links“ und „rechts“ folgst du dem Weg zum Obststand.","看懂“向左”和“向右”，就能按照指示找到水果摊。"],
 "unterwegs-rechts|einkaufen-transfer-marktstand":["Mit „links“ und „rechts“ folgst du dem Weg zum Obststand.","看懂“向左”和“向右”，就能按照指示找到水果摊。"],
 "einkaufen-transfer-preis|unterwegs-transfer-hotelnaechte":["Wie beim Stückpreis rechnest du hier Preis pro Nacht mal Anzahl der Nächte.","像算单价一样，用每晚价格乘以住宿晚数。"],
 "unterwegs-naechte|unterwegs-transfer-hotelnaechte":["Wer „pro Nacht“ versteht, kann den Gesamtpreis für zwei Nächte berechnen.","理解“每晚”的意思，就能算出住两晚的总价。"],
 "grundlagen-wochentage|unterwegs-transfer-dienstag":["Mit den Wochentagen findest du die passende Zeile im Fahrplan.","认识星期几，就能找到时刻表里对应的一行。"],
 "zug-gleis|unterwegs-transfer-dienstag":["Du brauchst aus derselben Fahrplanzeile die Abfahrtszeit und das Gleis.","要从时刻表的同一行找出发车时间和站台。"],
 "grundlagen-wohnort|organisation-transfer-kursformular":["Beim Formular hilft dir der Unterschied zwischen Wohnort und Straße.","填表时要区分居住的城市和街道。"],
 "grundlagen-bitte|organisation-transfer-schalter":["Eine höfliche Bitte hilft dir am Schalter, wenn du ein Wort nicht verstehst.","在柜台遇到不懂的词时，可以用礼貌的问句求助。"],
 'zug-halb|organisation-transfer-arztzeit':['Mit „halb elf“ kannst du die neue Uhrzeit beim Arzt richtig verstehen.','读懂“halb elf”（十点半），就能弄清改后的就诊时间。'],
 'organisation-zeitangaben|einkaufen-transfer-abholen':['Mit „ab“ und „bis“ erkennst du, ab wann und bis wann du eine Bestellung abholen kannst.','读懂 ab（从……起）和 bis（到……为止），就知道从几点起可以取货、最晚几点取。'],
 'organisation-zeitangaben|unterwegs-transfer-bibliothek':['Mit „ab“ und „bis“ findest du heraus, ob du vor der Schließzeit an der Bibliothek ankommst.','读懂 ab（从……起）和 bis（到……为止），就能判断能否在图书馆关门前到达。'],
 'unterwegs-rechts|menschen-transfer-besuch':['Mit „rechts“ findest du nach dem Klingeln den richtigen Weg im Haus.','读懂 rechts（右边），拜访时按完门铃就能找到进门后的路线。'],
 'einkaufen-transfer-preis|unterwegs-transfer-fahrkarte':['Mit Stückpreis und Menge berechnest du, ob dein Geld für alle Fahrkarten reicht.','用单价和数量算一算，你的钱够不够买所有车票。'],
 'unterwegs-richtung-und-ziel|organisation-transfer-praxisweg':['Mit Richtungs- und Ortsangaben findest du den Weg zur Praxis.','读懂方向和位置说明，就能找到去诊所的路。'],
 'grundlagen-volle-stunde|zug-volle-stunde':['Volle Stunden wie „elf Uhr“ helfen dir später beim Lesen der Abfahrtszeit.','读懂“十一点”等整点时间，有助于之后看懂发车时间。']
};
const label={
 relation:['Wissen anwenden','运用所学'],
 sequence:['Empfohlene Reihenfolge','建议顺序'],
 member:['Teil eines Lernzweigs','学习分支中的一步'],
 group:['Lernbereiche im Netz','学习网络中的领域']
};
export function explainEdge(edge){
 return {label:label[edge.kind],reason:examples[edge.a+'|'+edge.b]??({
   relation:['Wende etwas aus dem ersten Lernschritt in einer anderen Aufgabe wieder an.','把前一步学过的内容运用到另一道题里。'],
   sequence:['Der erste Schritt bereitet auf den zweiten vor. Du kannst beide jederzeit öffnen.','前一步为后一步做准备，两步都可以随时打开。'],
   member:['Der zweite Knoten ist ein Schritt im ersten Lernzweig. Die Linie zeigt keine Pflicht.','第二个节点是第一个学习分支中的一步。这条线不表示必须先学什么。'],
   group:['Die Linie zeigt, wie die Bereiche im Lernnetz zusammengehören.','这条线表示两个区域在学习网络中的归属关系。']
 })[edge.kind]};
}

const titles={
 'grundlagen-name':['Den Namen sagen','说出姓名'],
 'grundlagen-volle-stunde':['Volle Stunden verstehen','理解整点时间'],
 'zug-halb':['Halbe Stunden verstehen','理解半点时间'],
 'zug-abfahrt-lesen':['Die Abfahrtszeit im Fahrplan finden','在时刻表里找发车时间'],
 'zug-gleiswechsel-lesen':['Einen Gleiswechsel lesen','看懂站台变更'],
};
export const guidanceTitle=node=>titles[node.id]??node.title;
export function guidanceCandidates(network,catalogue,courseRows=[],projection=null){
 const nodes=new Map(network.nodes.map(node=>[node.id,node]));
 const candidates=new Map(),canonical=new Map();
 function add(id,title,href,group){
   const key=canonicalTaskId(id);
   if(!key||!href)return null;
   const candidate={id,title,href,group,contexts:new Map()};
   candidates.set(id,candidate);
   if(!canonical.has(key))canonical.set(key,candidate);
   return candidate;
 }
 for(const item of nodes.values()){
   if((item.kind==='step'||item.kind==='pilot')&&canOpenNetworkTarget(item)){
     add(item.id,guidanceTitle(item),'./'+item.href,item.group);
   }
 }
 for(const ability of learningCapabilities){
   const variations=(ability.variantIds??[]).map(targetId=>{
     const variant=capabilityVariants.get(targetId);
     return {targetId,context:variant?.title,reason:ability.transferHint};
   });
   for(const step of [...ability.steps,...(ability.optionalSteps??[]),...variations]){
     const id=step.targetId,key=canonicalTaskId(id);
     if(!canOpenNetworkTarget(id))continue;
     const candidate=candidates.get(id)??canonical.get(key)??add(id,step.context,capabilityTarget(id,nodes,catalogue));
     if(candidate)candidate.contexts.set(ability.id,step);
   }
 }
 for(const row of courseRows){
   const id=canonicalTaskId(row.id);
   if(!id||canonical.has(id)||!canOpenNetworkTarget(row))continue;
   const href=capabilityTarget(id,nodes,catalogue);
   add(id,row.title,href,row.path?.[0]);
 }
 const projected=new Set();
 for(const row of projection?.nodes??[]){
   if(!['skill','entry'].includes(row.kind)||!row.stage||!canOpenNetworkTarget(row))continue;
   const id=canonicalTaskId(row.progressId??row.id);
   if(!id||!Object.hasOwn(expandedStepCompletionRules,id))continue;
   projected.add(id);
   if(!canonical.has(id))add(id,row.title,row.href.startsWith('#')?'./'+row.href:row.href,'stage:'+row.stage);
 }
 // The old railway portal is a navigation node, not an additional learning
 // goal. Exclude it and any non-projected candidates in the expanded map.
 if(projection){
   for(const [key] of canonical)if(!projected.has(key))canonical.delete(key);
   for(const [key] of candidates)if(!projected.has(canonicalTaskId(key)))candidates.delete(key);
 }
 return {candidates:[...candidates.values()],canonical,projected};
}

export function recommendNext(network,progress,{selected,selectedTargets=[],catalogue,courseRows,now,index,projection,full=isFullSequencePreview()}={}){
 if(!canUseNetwork()||progress?.warnings?.some(w=>['storage','damaged'].includes(w)))return null;
 const {candidates,canonical,projected}=index??guidanceCandidates(network,catalogue,courseRows,projection);
 // The released graph counts completion against the reviewed goal rule.
 // A mismatched legacy/imported result is practice, not completion.
 const records=new Map(progress?.records??[]);
 for(const id of projected??[]){
   const record=records.get(id);
   if(record&&record.result!==expandedStepCompletionRules[id])records.set(id,{...record,result:'attempted'});
 }
 const recommendationProgress=progress?{...progress,records}:progress;
 const mapped=new Map(candidates.map(task=>[task.id,task]));
 const state=id=>learningResult(progress,id);
 const last=canonical.get(progress?.lastPracticed?.taskId);
 const selectedGroup=network.nodes.find(item=>item.id===selected)?.group??mapped.get(selected)?.group;
 const group=selectedGroup??last?.group;
 const advanced=new Set(['correct','learned','reviewed']);
 const successor=network.edges.filter(edge=>edge.kind==='sequence'&&mapped.has(edge.a)&&mapped.has(edge.b)&&
   advanced.has(state(edge.a))&&state(edge.b)==='neu');
 const branchNext=[
   ...(selectedTargets??[]),
   ...successor.filter(edge=>mapped.get(edge.b).group===group).map(edge=>edge.b),
   ...candidates.filter(task=>group&&task.group===group).map(task=>task.id),
   ...successor.map(edge=>edge.b),
 ];
 const foundations=candidates.filter(task=>task.group==='grundlagen').map(task=>task.id)
   .concat(candidates.filter(task=>task.group).map(task=>task.id))
   .concat([...(projected??[])]);
 const sequenceDone=(snapshot,sequence,id)=>{
   if(full||tracksSequenceActions(snapshot,sequence)){
     return !matchesAbilitySequence(sequence)||sequenceStepDone(snapshot,sequence,id,{full:true});
   }
   const record=snapshot?.records.get(canonicalTaskId(id));
   return record?.at!=null&&record.at>=sequence.startedAt&&record.result!=='attempted';
 };
 const options={progress:recommendationProgress,candidates,branchNext,foundations,now,sequenceDone:(_snapshot,sequence,id)=>sequenceDone(progress,sequence,id)};
 let advice=recommendLearningNext(options);
 const themeScope=projected?.size&&Array.isArray(selectedTargets)&&/^(?:t:|sub:|package:set:)/.test(selected??'')
   ?new Set(selectedTargets.map(canonicalTaskId).filter(id=>projected.has(id))):null;
 // A chosen theme controls ordinary new work. Active sequences, due
 // repetitions and retries keep their established global priority.
 // If the theme has no pending goals, use the normal global recommendation
 // but label it explicitly as beyond the focused theme.
 if(themeScope&&!['sequence','due','unsure'].includes(advice?.kind)){
   const local=recommendLearningNext({...options,
     candidates:candidates.filter(task=>themeScope.has(canonicalTaskId(task.id))),
     branchNext:[...themeScope],foundations:[]});
   if(local)advice=local;
 }
 if(!advice)return null;
 const {task,kind,sequenceSkillId}=advice;
 let reason=advice.reason;
 if(themeScope&&!themeScope.has(canonicalTaskId(task.id)))reason=[
   reason[0]+' Empfehlung aus dem gesamten Lernnetz (außerhalb des gewählten Themenbereichs).',
   reason[1]+' 这是整个学习网络中的推荐（不在当前主题范围内）。'
 ];
 const sequence=(progress?.sequences??[progress?.activeSequence]).find(row=>row?.skillId===sequenceSkillId);
 const href=sequenceSkillId?sequenceTaskHref(task.href,sequenceSkillId,
   {full:full||tracksSequenceActions(progress,sequence)}):task.href;
 return {node:{...task,href},kind,reason};
}

export const entryQuestions=[
 {id:'volle-stunde',target:'grundlagen-volle-stunde',question:['Ein Termin ist um neun Uhr morgens. Wann ist der Termin?','预约时间是几点？请阅读德语句子。'],options:['09:00','19:00','21:00'],correct:0},
 {id:'halb',target:'zug-halb',question:['Der Zug fährt um halb elf. Welche Uhrzeit ist das?','火车在 halb elf 发车，这是几点？'],options:['11:30','10:30','11:00'],correct:1},
 {id:'fahrplan',target:'zug-abfahrt-lesen',question:['Fahrplan: Abfahrt 10:40 · Ankunft 11:15 · Gleis 3. Wann fährt der Zug ab?','请读德语时刻表：火车几点发车？'],options:['11:15','03:00','10:40'],correct:2},
];
export function evaluateEntry(answers,nodes){
 if(!entryQuestions.every(q=>Number.isInteger(answers?.[q.id])&&answers[q.id]>=0&&answers[q.id]<q.options.length))return null;
 const firstGap=entryQuestions.find(q=>answers[q.id]!==q.correct);
 const target=firstGap?.target??'zug-gleiswechsel-lesen';
 const node=nodes.find(n=>n.id===target&&canOpenNetworkTarget(n));
 if(!node)return null;
 return {node,reason:firstGap?['Beginne mit der ersten Aufgabe, bei der sich Wiederholen lohnt.','建议从第一道需要复习的题所对应的步骤开始。']:['Diese drei Aufgaben waren richtig. Probiere als Nächstes einen Gleiswechsel.','三题都答对了。接下来可以试试读懂站台变更。']};
}
