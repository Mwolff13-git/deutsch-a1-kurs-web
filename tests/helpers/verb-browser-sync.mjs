// Join the same readwrite arbiter with a no-op, observing prior queued work.
// The arbiter itself has a bounded timeout; no arbitrary sleeps or state edits.
export async function waitVerbWrites(page) {
  const result=await page.evaluate(async()=>{
    if(!window.A1Flow)return {ok:true};
    const url=new URL(window.A1CourseVerbsStorage?'../modules/study/exam-storage-coordination.js':'./modules/verb-storage-coordination.js',location.href);
    const {examStorageCoordinator}=await import(url.href);
    return examStorageCoordinator()(()=>({ok:true}));
  });
  if(!result?.ok)throw Error('Verb progress transaction did not settle');
}
export async function tapSettled(locator) { await locator.tap(); await waitVerbWrites(locator.page()); }
export async function clickSettled(locator) { await locator.click(); await waitVerbWrites(locator.page()); }
