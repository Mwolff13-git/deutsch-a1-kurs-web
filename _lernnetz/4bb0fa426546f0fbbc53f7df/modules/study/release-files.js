export async function readReleaseFile(url, format = 'json', {recover = true, signal, timeoutMs = 8000} = {}) {
  // Include both headers and body parsing in one deadline. A fetch adapter
  // that ignores AbortSignal must not leave a learner on a loading screen.
  const controller=new AbortController();
  let timer, cancel;
  let interrupted=false;
  const deadline=new Promise((_,reject)=>{
    const abort=(error)=>{
      interrupted=true;
      controller.abort(error);
      reject(error);
    };
    cancel=()=>abort(signal?.reason??new DOMException('Aborted','AbortError'));
    if(signal?.aborted)cancel();
    else signal?.addEventListener('abort',cancel,{once:true});
    timer=setTimeout(()=>abort(new DOMException('Lerninhalt konnte nicht rechtzeitig geladen werden','TimeoutError')),
      timeoutMs);
  });
  try {
    const read=async()=>{
      const response = await fetch(url, {credentials: 'same-origin', redirect: 'error', signal:controller.signal});
      if (!response.ok || /^text\/html\b/i.test(response.headers.get('content-type') ?? '')) {
        throw Error('Lerninhalt nicht verfügbar');
      }
      return await response[format]();
    };
    return await Promise.race([read(),deadline]);
  } catch (error) {
    // Timeouts and caller cancellation are recoverable locally. The global
    // release loader may replace the whole page on a genuine required-asset
    // failure, but must not do so for ordinary slow requests or optional data.
    if(recover&&!interrupted)globalThis.dispatchEvent?.(new Event('lernnetz-release-unavailable'));
    throw error;
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort',cancel);
  }
}
