import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { artifactFileRecords, fileTreeSha256 } from './familyBetaRelease.ts'

/** Only the canonical family package installs an offline shell. No API, auth,
 * curriculum, child data, or arbitrary navigation response enters this cache. */
export function packageOfflineShell(directory: string, revision: string) {
  const entries = [
    'index.html',
    'family-beta-preview.html',
    'kindergarten-learning-lab.html',
    'grade5-learning-hub.html',
    'family-game.html',
  ]
  writeFileSync(
    join(directory, 'offline-registration.js'),
    `
if ('serviceWorker' in navigator && window.parent === window) {
  const openBuild = ${JSON.stringify(revision)};
  const openVersion = openBuild.replace(/^rollback-/, '').slice(0, 7);
  const status = message => {
    if (document.documentElement.dataset.offlineShell === message) return;
    document.documentElement.dataset.offlineShell = message;
    window.dispatchEvent(new Event('family-offline-shell'));
  };
  status('Checking for an app update…');
  navigator.serviceWorker.register('./family-offline-sw.js', { updateViaCache: 'none' }).then(registration => {
    let publishedBuild = null;
    let checking = false;
    let installFailed = false;
    const savedVersion = 'Using saved version ' + openVersion + '.';
    const updateInstructions = 'Finish the activity, then close all Academy tabs and any open Home Screen copy. Reopen your usual link to update. Saved lessons are preserved.';
    function render() {
      if (!registration.installing && registration.waiting) {
        status('An app update is ready. ' + updateInstructions);
      } else if (navigator.onLine === false) {
        status(registration.active ? savedVersion + ' You’re offline. Connect to check for updates.' : 'Connect to the internet to save a copy for offline use.');
      } else if (registration.installing) {
        status(registration.active ? savedVersion + ' Downloading an app update…' : 'Saving a copy for offline use…');
      } else if (checking && !publishedBuild) {
        status('Checking for an app update…');
      } else if (installFailed) {
        status(registration.active ? savedVersion + ' The update couldn’t download. Reopen while online to retry.' : 'Offline preparation failed. Reopen while online to retry.');
      } else if (publishedBuild && publishedBuild !== openBuild) {
        status(savedVersion + ' An app update is available. Keep the app open online to download it.');
      } else if (registration.active && publishedBuild === openBuild) {
        status('Current version ' + openVersion + '. Offline app ready. Previously synced lessons can reopen offline; some voices need internet.');
      } else if (registration.active) {
        status(savedVersion + ' Couldn’t check for updates. Reconnect to retry.');
      } else {
        status('Saving a copy for offline use…');
      }
    }
    async function checkPublished() {
      if (checking || navigator.onLine === false) return;
      checking = true;
      render();
      const timeout = new AbortController();
      const timer = window.setTimeout(() => timeout.abort(), 10000);
      try {
        const response = await fetch(new URL('family-beta-manifest.json', registration.scope), {
          cache: 'no-store', credentials: 'omit', redirect: 'error', signal: timeout.signal,
        });
        if (!response.ok) throw new Error('App version unavailable');
        const version = await response.json();
        const validRevision = value => typeof value === 'string' && /^[a-f0-9]{40}$/.test(value);
        if (!validRevision(version.sourceRevision) ||
            (version.rollbackCompatibilityRevision !== undefined && !validRevision(version.rollbackCompatibilityRevision)))
          throw new Error('Invalid app version');
        publishedBuild = version.rollbackCompatibilityRevision
          ? 'rollback-' + version.sourceRevision + '-' + version.rollbackCompatibilityRevision
          : version.sourceRevision;
      } catch {
        publishedBuild = null;
      } finally {
        window.clearTimeout(timer);
        checking = false;
        render();
      }
      if (publishedBuild && (publishedBuild !== openBuild || installFailed) && !registration.installing && !registration.waiting) {
        try {
          await registration.update();
        } catch {
          installFailed = true;
          render();
        }
      }
    }
    const watch = () => {
      installFailed = false;
      const worker = registration.installing;
      worker?.addEventListener('statechange', () => {
        if (worker.state === 'redundant' && !registration.waiting) installFailed = true;
        render();
      });
      render();
    };
    const checkWhenVisible = () => {
      if (!document.hidden) void checkPublished();
    };
    registration.addEventListener('updatefound', watch);
    navigator.serviceWorker.addEventListener('controllerchange', render);
    window.addEventListener('online', checkWhenVisible);
    window.addEventListener('offline', render);
    window.addEventListener('pageshow', checkWhenVisible);
    document.addEventListener('visibilitychange', checkWhenVisible);
    window.setInterval(checkWhenVisible, 5 * 60_000);
    watch();
    navigator.serviceWorker.ready.then(render);
    void checkPublished();
  }).catch(() => status('Offline reopening is unavailable in this browser. Keep internet access while practicing.'));
}
`,
  )
  for (const entry of entries) {
    const file = join(directory, entry)
    writeFileSync(
      file,
      readFileSync(file, 'utf8')
        .replaceAll('<script defer src="./offline-registration.js"></script>', '')
        .replace('</head>', '<script defer src="./offline-registration.js"></script></head>'),
    )
  }
  const files = artifactFileRecords(directory).filter(
    (file) =>
      entries.includes(file.path) ||
      file.path === 'offline-registration.js' ||
      file.path === 'rollback-guard.js' ||
      file.path.startsWith('assets/') ||
      file.path.startsWith('audio/'),
  )
  writeFileSync(
    join(directory, 'family-offline-sw.js'),
    `
const revision = ${JSON.stringify(revision)};
const files = ${JSON.stringify(files)};
const scope = new URL(self.registration.scope);
const cachePrefix = 'ninja-dojo-shell-v1:' + encodeURIComponent(scope.pathname) + ':';
const cacheName = cachePrefix + revision + ':' + ${JSON.stringify(fileTreeSha256(files))};
const routes = new Map(files.map(file => [new URL(file.path, scope).pathname, file]));
const hex = buffer => [...new Uint8Array(buffer)].map(n => n.toString(16).padStart(2, '0')).join('');
self.addEventListener('install', event => event.waitUntil((async () => {
  const cache = await caches.open(cacheName);
  try {
    // Sequential requests keep installation bounded on tablets. Hash checks
    // reject a partial deployment or an unexpected clean-URL fallback page.
    for (const file of files) {
      const url = new URL(file.path, scope);
      const response = await fetch(url, { cache: 'no-store', credentials: 'omit' });
      if (!response.ok || new URL(response.url).origin !== scope.origin) throw new Error('Offline asset unavailable');
      const body = await response.arrayBuffer();
      if (hex(await crypto.subtle.digest('SHA-256', body)) !== file.sha256) throw new Error('Offline asset checksum mismatch');
      // fetch already decoded any transport compression. The cached body must
      // not retain headers describing the compressed wire representation.
      const headers = new Headers(response.headers);
      headers.delete('Content-Encoding'); headers.delete('Content-Length');
      await cache.put(url, new Response(body, { status: 200, headers }));
    }
  } catch (error) { await caches.delete(cacheName); throw error; }
})()));
// No skipWaiting or clients.claim: an update cannot replace an active lesson's
// engine, and the first install cannot take over an older uncontrolled page.
self.addEventListener('activate', event => event.waitUntil((async () => {
  for (const key of await caches.keys()) if (key.startsWith(cachePrefix) && key !== cacheName) await caches.delete(key);
})()));
self.addEventListener('fetch', event => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== scope.origin || !url.pathname.startsWith(scope.pathname)) return;
  let path = url.pathname;
  if (request.mode === 'navigate') {
    if (path === scope.pathname) path += 'index.html';
    else if (!path.split('/').pop().includes('.')) path += '.html';
  }
  const file = routes.get(path);
  if (!file) return;
  event.respondWith((async () => {
    const cached = await (await caches.open(cacheName)).match(new URL(file.path, scope));
    // Never substitute another build when this version's cache is unavailable.
    return cached || new Response('Offline app files are missing. Reconnect and close all Mandarin Ninja Academy tabs before reopening.', { status: 503 });
  })());
});
`,
  )
}
