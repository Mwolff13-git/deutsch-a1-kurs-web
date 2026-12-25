// Four titles changed in the independently reviewed V5 ordinary-course
// overlay (course-qa-overlay-v5.json, SHA256
// 4a81611a35e3a5527e11e5e8ed5aefa1eec547aedcce1e622085a4c65ea7246f).
// The historical catalogue and its routes are not rewritten. Only exact
// approved source identities and old labels can receive these corrections.
const reviewed=new Map([
 ['extra-m04-l02-cafe-payment/extra-m04-l02-cafe-payment-1',['ueben',['Drei verschiedene Situationen.','以下是三种不同的情况。'],['Was bezahlt Tom?','汤姆付哪些饮品的钱？']]],
 ['lernweg-tag-14/d14-redaktion-03-a',['lernweg',['Die Ankunft ist das Ende der Fahrt.','到达是行程的终点。'],['Ankunft: Der Zug kommt am Bahnhof an.','到达：火车到达一个车站。']]],
 ['lernweg-tag-14/d14-redaktion-03-b',['lernweg',['Die Abfahrt ist der Beginn der Fahrt.','出发是行程的起点。'],['Abfahrt: Der Zug fährt am Bahnhof ab.','出发：火车从一个车站开走。']]],
 ['lernweg-tag-27/d27-web-write',['lernweg',['Wähle einen schwierigen Hinweis. Schreibe, was du jetzt tun sollst.','选一条难懂的提示，用自己的话写出现在该做什么。'],['Lies den Hinweis. Schreibe mit eigenen Worten, was du jetzt tun sollst.','阅读这条提示，用自己的话写出现在该做什么。']]],
]);
export function correctedCourseTitle({id,kind,title,setId,entryId,href,progressId}){
 const row=reviewed.get(id);
 if(!row||kind!=='entry'||id!==setId+'/'+entryId||progressId!==id||href!=='#'+row[0]+'/'+id||!row[1].every((word,i)=>title[i]===word))return null;
 return row[2];
}
