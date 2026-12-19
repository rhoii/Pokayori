import { spawn } from 'node:child_process';
import { mkdtemp, mkdir, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

// Run on Windows with Chrome installed, or set CHROME_PATH.
const chromePath = process.env.CHROME_PATH || 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const profile = await mkdtemp(join(tmpdir(), 'pokayori-docs-'));
const port = 3198;
const debugPort = 9398;
const server = spawn(process.execPath, ['node_modules/next/dist/bin/next', 'dev', '--port', String(port)], { stdio: 'ignore' });
const chrome = spawn(chromePath, ['--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check',
  `--remote-debugging-port=${debugPort}`, `--user-data-dir=${profile}`, 'about:blank'], { stdio: 'ignore' });
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
async function waitFor(url) {
  for (let i = 0; i < 180; i++) {
    try { const response = await fetch(url); if (response.ok) return response; } catch {}
    await delay(1000);
  }
  throw new Error(`Timed out waiting for ${url}`);
}
let socket;
try {
  await waitFor(`http://127.0.0.1:${port}`);
  await waitFor(`http://127.0.0.1:${debugPort}/json/version`);
  const target = await (await fetch(`http://127.0.0.1:${debugPort}/json/new?about:blank`, { method: 'PUT' })).json();
  socket = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => { socket.onopen = resolve; socket.onerror = reject; });
  let seq = 0;
  const pending = new Map();
  socket.onmessage = event => {
    const message = JSON.parse(event.data);
    if (!message.id) return;
    const request = pending.get(message.id);
    if (!request) return;
    pending.delete(message.id);
    if (message.error) request.reject(new Error(message.error.message)); else request.resolve(message.result);
  };
  const send = (method, params = {}) => new Promise((resolve, reject) => {
    const id = ++seq;
    pending.set(id, { resolve, reject });
    socket.send(JSON.stringify({ id, method, params }));
  });
  const evaluate = async expression => (await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })).result.value;
  await send('Page.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
  const base = `http://127.0.0.1:${port}`;
  async function navigate(path) {
    await send('Page.navigate', { url: base + path });
    for (let i = 0; i < 90; i++) {
      const ready = await evaluate(`location.href.startsWith(${JSON.stringify(base + path)}) && document.readyState === 'complete' && !!document.querySelector('main')`).catch(() => false);
      if (ready) break;
      await delay(1000);
    }
    await delay(2500);
    await evaluate('document.fonts.ready.then(() => true)');
    await delay(1500);
    const info = await evaluate(`({title: document.title, text: document.body.innerText.slice(0, 180), images: [...document.images].filter(i => i.complete && i.naturalWidth > 0).length})`);
    console.log(path, info);
    if (!info?.text || /Application error|Internal Server Error/i.test(info.text)) throw new Error('Page did not render');
  }
  async function capture(name) {
    await evaluate(`document.querySelectorAll('nextjs-portal').forEach(el => el.style.display = 'none'); true`);
    const image = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
    await writeFile(`docs/screenshots/${name}.png`, Buffer.from(image.data, 'base64'));
  }
  await mkdir('docs/screenshots', { recursive: true });
  await navigate('/');
  await capture('home');
  await navigate('/explore');
  await capture('explore');
  await navigate('/story/frieren-anime');
  await capture('story-details');
  const found = await evaluate(`(() => { const h = [...document.querySelectorAll('h2,h3')].find(e => /continue the story|from screen to page/i.test(e.textContent)); if (!h) return false; h.scrollIntoView({block:'center'}); return true; })()`);
  if (found) { await delay(1200); await capture('cross-media'); }
  // Populate an isolated browser profile with real catalog covers for the shelf example.
  const catalog = await readFile('src/data/curatedCatalog.ts', 'utf8');
  const examples = [
    ['frieren-anime', "Frieren: Beyond Journey's End", 'anime', 'eps', 28],
    ['solo-leveling-manhwa', 'Solo Leveling', 'manhwa', 'ch', 201],
    ['frieren-manga', "Frieren: Beyond Journey's End", 'manga', 'ch', null],
  ].map(([storyId, title, mediaType, unitLabel, totalUnits]) => {
    const block = catalog.split(`id: '${storyId}'`)[1] || '';
    const coverImage = block.match(/coverImage: '([^']+)'/)?.[1] || null;
    return { storyId, title, mediaType, unitLabel, totalUnits, coverImage, progress: 3,
      status: 'in_progress', rating: null, note: '', customListIds: [], updatedAt: new Date().toISOString() };
  });
  await evaluate(`localStorage.setItem('pokayori_shelf_v1', ${JSON.stringify(JSON.stringify({ version: 1, entries: examples, customLists: [] }))}); true`);
  await navigate('/shelf');
  await capture('my-shelf');
  const clicked = await evaluate(`(() => { const b = [...document.querySelectorAll('button[aria-haspopup="dialog"]')].find(e => e.getAttribute('aria-label')?.includes('Solo Leveling')); if (!b) return false; b.scrollIntoView({block:'center'}); b.click(); return true; })()`);
  if (clicked) { await delay(1200); await capture('shelf-preview'); }
} finally {
  socket?.close();
  chrome.kill();
  server.kill();
}
