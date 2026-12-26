export function node(tag,text,cls){const el=document.createElement(tag);if(text!=null)el.textContent=text;if(cls)el.className=cls;return el;}
export function dual(tag,de,zh,cls){
  const el=node(tag,de,cls);if(zh){const tr=node('span',zh);tr.lang='zh-Hans';el.append(' · ',tr);}return el;
}
export function btn(de,zh,fn,cls){const el=dual('button',de,zh,cls);el.type='button';el.addEventListener('click',fn);return el;}
export function focus(el){el.tabIndex=-1;el.focus();}
export function reveal(title,zh,...body){const el=node('details');el.append(dual('summary',title,zh),...body);return el;}
export function shuffled(items){const a=[...items];for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]];}return a;}
