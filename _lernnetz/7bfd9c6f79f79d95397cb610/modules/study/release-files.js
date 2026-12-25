export async function readReleaseFile(url, format = 'json', {recover = true, signal} = {}) {
  try {
    const response = await fetch(url, {credentials: 'same-origin', redirect: 'error', ...(signal ? {signal} : {})});
    if (!response.ok || /^text\/html\b/i.test(response.headers.get('content-type') ?? '')) {
      throw Error('Lerninhalt nicht verfügbar');
    }
    return await response[format]();
  } catch (error) {
    if(recover)globalThis.dispatchEvent?.(new Event('lernnetz-release-unavailable'));
    throw error;
  }
}
