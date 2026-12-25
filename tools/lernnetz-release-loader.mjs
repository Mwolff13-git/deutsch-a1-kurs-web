export async function loadRelease(version, base, browser = window, importModule = url => import(url)) {
  const {document, location, history} = browser;
  const retryParam = 'lernnetz-neu';
  const current = new URL(location.href);
  const retried = current.searchParams.has(retryParam);
  const guarded = Boolean(document.querySelector('[data-exam-shield]'));
  let recovering = false;

  function reload() {
    const target = new URL(location.href);
    target.searchParams.set(retryParam, String(Date.now()));
    location.replace(target.href);
  }

  function recover() {
    if (recovering) return;
    recovering = true;
    if (guarded) document.body.setAttribute('data-exam-blocked', '');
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

  browser.addEventListener('lernnetz-release-unavailable', recover);
  try {
    // HTML already names its immutable version. The mutable deployment pointer
    // is diagnostic only: do not gate a coherent cached document on it.
    if (!/^[a-f0-9]{24}$/.test(version) || base.origin !== current.origin) {
      throw Error('Invalid Lernnetz release');
    }
    const snapshot = new URL('_lernnetz/' + version + '/', base);
    function releaseAsset(path) {
      if (typeof path !== 'string' || !path.split('/').every(part =>
        /^[a-zA-Z0-9_.-]+$/.test(part) && part !== '.' && part !== '..')) {
        throw Error('Invalid Lernnetz asset path');
      }
      return new URL(path, snapshot).href;
    }
    const styles = [...document.querySelectorAll('[data-release-style]')];
    if (!styles.length || styles.some(link => !link.sheet ||
      link.href !== releaseAsset(link.dataset.releaseStyle))) {
      throw Error('Lernnetz stylesheet unavailable or mismatched');
    }
    const moduleType = 'application/lernnetz-module';
    const classicType = 'application/lernnetz-script';
    const entries = [...document.querySelectorAll('[data-release-script]')];
    const first = entries[0];
    if (!first || (guarded && (first.type !== moduleType ||
      first.dataset.releaseScript !== 'modules/study/exam-page-shield.js'))) {
      throw Error('Mandatory Lernnetz entry unavailable');
    }
    const scripts = entries.map(entry => {
      if (entry.type !== moduleType && entry.type !== classicType) {
        throw Error('Invalid Lernnetz entry type');
      }
      return {type: entry.type, url: releaseAsset(entry.dataset.releaseScript)};
    });
    for (const {type, url} of scripts) {
      if (type === moduleType) {
        const loaded = await importModule(url);
        await loaded.startup;
      } else {
        await classicScript(url);
      }
      if (recovering) return;
    }
    if (retried) {
      try {
        const latest = new URL(location.href);
        latest.searchParams.delete(retryParam);
        history.replaceState(history.state, '', latest.href);
      } catch { /* optional URL cleanup */ }
    }
    // On a bfcache restore, retain the document and its pinned dependencies;
    // the exam shield owns its own pageshow/focus/storage revalidation.
  } catch {
    recover();
  }
}
