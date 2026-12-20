import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {skillPaths, skillsRoute} from '../modules/study/skill-tree-data.js';
test('the tree links the existing foundations and all four branches in DE/ZH', async () => {
  class Node {
    constructor(tag) {this.tag=tag;this.children=[];this.style={setProperty(){}};}
    append(...nodes){this.children.push(...nodes);}
    replaceChildren(...nodes){this.children=nodes;}
  }
  const root=new Node('section');
  globalThis.document={querySelector(sel){return sel==='#skill-diagram'?root:null},createElement(tag){return new Node(tag)}};
  try {
    await import('../modules/study/skill-diagram.js');
    const [tree]=root.children;
    const [foundation, branches]=tree.children;
    assert.equal(branches.tag,'ul');
    assert.equal(branches.children.length,4);
    const nodes=[foundation.children[0],...branches.children.map(item=>item.children[0])];
    for(const [index,node] of nodes.entries()){
      const path=skillPaths[index];
      assert.equal(node.tag,'a');
      assert.equal(node.href,'./'+skillsRoute(path.id));
      const title=node.children.find(x=>x.className==='tree-title');
      assert.equal(title.textContent,path.title[0]);
      assert.equal(title.children[0].lang,'zh-Hans');
      assert.equal(title.children[0].textContent,path.title[1]);
    }
  } finally {delete globalThis.document;}
});
test('old menu remains reachable and reduced motion disables all decorative animation',async()=>{
  const html=await readFile(new URL('../faehigkeiten-baum.html',import.meta.url),'utf8');
  const css=await readFile(new URL('../faehigkeiten-baum.css',import.meta.url),'utf8');
  assert.match(html,/href="\.\/#lernweg\/faehigkeiten"/);
  assert.match(html,/href="\.\/#ueben"/);
  assert.match(css,/prefers-reduced-motion:\s*reduce[\s\S]*animation:none/);
  assert.match(css,/@media\(max-width:56rem\)[\s\S]*grid-template-columns:minmax\(0,1fr\)/);
});
