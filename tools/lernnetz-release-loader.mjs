export async function loadRelease(version, base, browser = window, importModule = url => import(url)) {
  const {document, location, history} = browser;
  const retryParam = 'lernnetz-neu';
  const current = new URL(location.href);
  const retried = current.searchParams.has(retryParam);
  const snapshot = new URL('_lernnetz/' + version + '/', base);
  let recovering = false;

  function reload() {
    const target = new URL(location.href);
    target.searchParams.set(retryParam, String(Date.now()));
    location.replace(target.href);
  }

  function recover() {
    if (recovering) return;
    recovering = true;
    if (!retried) {
      reload();
      return;
    }
    const notice = document.createElement('div');
    notice.setAttribute('role', 'alert');
    notice.setAttribute('data-release-error', '');
    const message = document.createElement('p');
    message.lang = 'de';
    message.textContent = 'Die Lerninhalte konnten nicht vollständig geladen werden.';
    const translation = document.createElement('span');
    translation.lang = 'zh-Hans';
    translation.textContent = ' 学习内容未能完整加载。';
    message.append(translation);
    const button = document.createElement('button');
    button.type = 'button';
    button.lang = 'de';
    button.textContent = 'Erneut laden';
    const buttonTranslation = document.createElement('span');
    buttonTranslation.lang = 'zh-Hans';
    buttonTranslation.textContent = ' · 重新加载';
    button.append(buttonTranslation);
    button.addEventListener('click', reload);
    notice.append(message, button);
    document.body.prepend(notice);
    button.focus();
  }

  function classicScript(url) {
    return new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.onload = resolve;
      script.onerror = reject;
      script.src = url;
      document.head.append(script);
    });
  }

  async function checkVersion() {
    const response = await browser.fetch(new URL('lernnetz-release.json', base), {
      cache: 'no-store', credentials: 'same-origin', redirect: 'error',
    });
    if (!response.ok || (await response.json()).version !== version) {
      throw Error('Lernnetz release mismatch');
    }
  }

  browser.addEventListener('lernnetz-release-unavailable', recover);
  try {
    await checkVersion();
    for (const link of document.querySelectorAll('[data-release-style]')) {
      if (!link.sheet) throw Error('Lernnetz stylesheet unavailable');
    }
    if (retried) {
      current.searchParams.delete(retryParam);
      history.replaceState(history.state, '', current.href);
    }
    for (const entry of document.querySelectorAll('[data-release-script]')) {
      const url = new URL(entry.dataset.releaseScript, snapshot).href;
      if (entry.type === 'application/lernnetz-module') {
        const loaded = await importModule(url);
        await loaded.startup;
      } else {
        await classicScript(url);
      }
      if (recovering) return;
    }
    browser.addEventListener('pageshow', event => {
      if (event.persisted) void checkVersion().catch(recover);
    });
  } catch {
    recover();
  }
}
