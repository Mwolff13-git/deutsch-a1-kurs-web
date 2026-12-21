import {reviewedEntries} from './skill-network-reviewed-round2.js?v=netz34';
import {entryKey} from './skill-network-catalog-model.js?v=netz14';
import {canOpenNetworkTarget,canShowNetworkConnection} from './exam-network-policy.js';

// Reviewed links between exact catalogue entries, independent of skill prerequisites.
export const originalEntryLinks=[
 [["a1-m07-l04", "m07-l04-listen"], ["a1-m10-l04", "m10-l04-write"], "Störung verstehen und melden", "听懂故障，再报修", false],
 [["a1-m08-l03", "m08-l03-listen"], ["a1-m11-l04", "m11-l04-write"], "Wetter in einen Plan umsetzen", "根据天气安排活动", false],
 [["a1-m12-l04", "m12-l04-listen"], ["a1-m01-l04", "m01-l04-write"], "Namen buchstabieren und berichtigen", "拼读并更正姓名", false],
 [["a1-m11-l02", "m11-l02-read"], ["a1-m04-l04", "m04-l04-listen"], "Erkennen, was mitzubringen ist", "分清需要带什么", false],
 [["a1-m07-l03", "m07-l03-listen"], ["a1-m09-l03", "m09-l03-read"], "Eine Aufforderung richtig ausführen", "按要求行动", false],
 [["a1-m05-l03", "m05-l03-listen"], ["a1-m10-l02", "m10-l02-write"], "Gegenstände genau beschreiben", "准确描述物品", false],
 [["a1-m02-l01", "m02-l01-read"], ["a1-m07-l04", "m07-l04-write"], "Die richtige Stelle für eine Störung finden", "找对报修渠道", false],
 [["extra-m04-l02-cafe", "extra-m04-l02-cafe-2"], ["pruefungstraining-gesamt", "a1-final-read-2"], "Zutaten gezielt ausschließen", "根据配料排除不合适的选择", true],
 [["a1-m08-l01", "m08-l01-listen"], ["a1-m08-l02", "m08-l02-write"], "Reise- und Hoteldaten auseinanderhalten", "区分往返日期和入住离店日期", false],
 [["a1-m02-l03", "m02-l03-listen"], ["a1-m10-l03", "m10-l03-write"], "Terminvorschlag verstehen und umplanen", "听懂预约时间，再写信请求改期", false],
 [["a1-m06-l02", "m06-l02-review"], ["finder-24", "a1-alltag-o05"], "Umstieg im Fahrplan und im Satz", "查找换乘站，再补全句子", false],
 [["extra-m06-l03-train-timetable", "extra-m06-l03-train-timetable-2"], ["module-verkehr", "verkehr-write"], "Ankunft und Abfahrt unterscheiden", "分清到达与出发，再写乘车消息", false],
 [["a1-m10-l02", "m10-l02-read"], ["a1-m10-l02", "m10-l02-write"], "Fundanzeige lesen und Verlust melden", "辨认招领线索，再写失物登记", false],
 [["finder-24", "a1-alltag-o04"], ["goethe-a1-schreiben-alltag", "r1-reparatur-verspaetung"], "Auf eine Verspätung reagieren", "听懂交通延误，再给修车店留言", false],
 [["goethe-a1-lesen-alltag", "a1-r2-anzeigen-zimmer"], ["pruefungstraining-gruppe-3", "pruefungstraining-gruppe-3-schreiben"], "Zimmerangebot lesen und Hotelanfrage schreiben", "读懂住宿时长，再给酒店写询问信", true],
 [["goethe-a1-lesen-alltag", "a1-r2-anzeigen-kochkurs"], ["pruefungstraining-modell-a", "modell-a-formular"], "Kurs auswählen und Anmeldung ausfüllen", "选合适的课程，再填写报名表", true],
 [["finder-06", "a1-alltag-f01"], ["pruefungstraining-modell-a", "modell-a-schreiben"], "Einladung verstehen und selbst schreiben", "读懂邀请中的安排，再自己写邀请", true],
 [["module-gesundheit", "gesundheit-read"], ["goethe-a1-schreiben-alltag", "r1-bibliothek-abholung"], "Öffnungszeiten verstehen und erfragen", "读懂开放时间，再询问取书条件", false],
 [["pruefungstraining-gruppe-1", "pruefungstraining-gruppe-1-schreiben"], ["pruefungstraining-modell-b", "modell-b-schreiben"], "Privat und formell absagen", "从私人取消短信过渡到正式请假邮件", true],
 ];
export const entryLinks=[...originalEntryLinks,...reviewedEntries.map(([,priority,a,b,de,zh])=>[a.split('/'),b.split('/'),de,zh,false,priority])];
const limit=3;
const neighbours=new Map();
for(const [a,b,de,zh,review,priority] of entryLinks){
 for(const [source,target] of [[a,b],[b,a]]){
   const key=entryKey(...source);
   const links=neighbours.get(key)??[];
   links.push({id:entryKey(...target),title:[de,zh],review,...(priority?{priority}:{})});
   neighbours.set(key,links);
 }
}
export const hasEntryLinks=id=>neighbours.has(id);
export function entryCrossLinks(id,{context,maximum=limit}={}){
 if(!canOpenNetworkTarget(id,context))return [];
 return (neighbours.get(id)??[]).filter(link=>canShowNetworkConnection(link,context)).slice(0,maximum);
}
export const hasAvailableEntryLinks=(id,context)=>entryCrossLinks(id,{context,maximum:1}).length>0;
// A focused catalogue entry is a parent with one direct exercise action and
// optional peer nodes. No raw answers or transcripts enter the link registry.
export function entryBranch(entry,context){
 if(!canOpenNetworkTarget(entry,context))return {item:null,items:[]};
 const item={...entry,href:null};
 const own={id:'open-'+entry.id,title:['Aufgabe öffnen','打开练习'],href:entry.href};
 return {item,items:[own,...entryCrossLinks(entry.id,{context}).map(x=>({
   ...x,relation:true
 }))]};
}
