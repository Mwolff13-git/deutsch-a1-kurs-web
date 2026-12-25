// Status and controls remain individually pronounceable after dynamic updates.
export function bilingualGraphText(el,de='',zh='',{append=false,separator=' · '}={}){
 const joined=[de,zh].filter(Boolean).join(separator);
 if(!append&&el.textContent===joined&&(!zh||el.querySelector('span[lang="zh-Hans"]')))return;
 if(!append)el.replaceChildren();
 if(append&&el.textContent)el.append(document.createTextNode(separator));
 if(de){
   const part=document.createElement('span');part.lang='de';part.textContent=de;el.append(part);
 }
 if(de&&zh)el.append(document.createTextNode(separator));
 if(zh){
   const part=document.createElement('span');part.lang='zh-Hans';part.textContent=zh;el.append(part);
 }
}
