// npm install --prefix build/latency-tools --no-save playwright-core
// npm run build && node tests/browser/latency.mjs build/latency-before dist
import express from 'express';
import { createRequire } from 'node:module';
import { once } from 'node:events';
import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const { chromium } = createRequire(resolve('build/latency-tools/package.json'))('playwright-core');
const builds = process.argv.slice(2);
if (!builds.length) builds.push('dist');
const rounds = Number(process.env.ROUNDS || 7);
const cpu = Number(process.env.CPU || 4);
const size = Number(process.env.ENTRIES ?? 80);
const app = express();
app.get('/seed', (_, res) => res.send('<!doctype html><title>Fixture</title>'));
builds.forEach((dir, i) => app.use('/v' + i, express.static(resolve(dir), { cacheControl: false })));

// Each cold start gets a fresh context with only synthetic data, never a user profile.
async function seed(count) {
  if (!count) return;
  const ts = 1700000000000;
  const list = (n, create) => Array.from({ length: n }, (_, i) => ({
    id: String(i), order: ts - i, updatedAt: ts - i, folderId: null, ...create(i),
  }));
  const values = {
    app_notes: list(count, i => ({ title: '笔记' + i, content: '一段**文字**与列表\n- 笔记正文\n'.repeat(8) })),
    app_diaries: list(count, i => ({
      date: new Date(ts - i * 86400000).toISOString().slice(0, 10),
      content: '日记正文' + i + '\n周末在公园散步。'.repeat(12), mood: 'smile', weather: 'sun',
    })),
    app_books: list(10, i => ({
      title: '作品' + i, chapters: list(10, j => ({ title: '章节' + j, content: '文字'.repeat(500) })),
    })),
  };
  await new Promise((ok, fail) => {
    const open = indexedDB.open('suishouji_idb', 1);
    open.onupgradeneeded = () => open.result.createObjectStore('kv');
    open.onerror = () => fail(open.error);
    open.onsuccess = () => {
      const tx = open.result.transaction('kv', 'readwrite');
      for (const [key, value] of Object.entries(values)) tx.objectStore('kv').put({ ts, value }, key);
      tx.onabort = () => fail(tx.error);
      tx.oncomplete = () => { open.result.close(); ok(); };
    };
  });
}

function probe(count) {
  if (location.pathname === '/seed') return;
  const titles = ['记事本', '岁月拾遗', '作品'];
  const markers = count ? ['笔记0', '日记正文0', '作品0'] : ['暂无记事', '写下第一篇日记吧', '暂无作品'];
  const frame = () => new Promise(resolve => requestAnimationFrame(resolve));
  const visible = el => el.getClientRects().length && getComputedStyle(el).opacity > 0;
  async function measure(tab, cold = false) {
    const start = cold ? 0 : performance.now();
    if (!cold) document.querySelectorAll('nav button')[tab].click();
    let loading = 0, blank = 0;
    while (performance.now() - start < 10000) {
      await frame();
      const heading = [...document.querySelectorAll('h1')].find(visible);
      if (heading?.textContent.trim() === titles[tab] &&
          heading.parentElement.parentElement.textContent.includes(markers[tab])) {
        return { ms: Math.round(performance.now() - start), loading, blank };
      }
      if ([...document.querySelectorAll('[role="status"]')].some(el =>
        (el.classList.contains('loading-placeholder') || el.textContent.includes('正在加载')) && visible(el))) loading++;
      else if (!heading && document.querySelector('#root')?.childElementCount) blank++;
    }
    throw Error('Timed out waiting for ' + titles[tab] + ' ' + document.body.innerText.slice(0, 120));
  }
  window.results = (async () => {
    const records = { startup: await measure(0, true) };
    for (const [step, tab] of [['diary', 1], ['writer', 2], ['notesAgain', 0], ['diaryAgain', 1], ['writerAgain', 2]]) {
      await new Promise(resolve => setTimeout(resolve, 250));
      records[step] = await measure(tab);
    }
    return records;
  })();
}

const browser = await chromium.launch(process.env.CHROME_PATH
  ? { executablePath: process.env.CHROME_PATH } : { channel: 'chrome' });
const server = app.listen(0, '127.0.0.1');
await once(server, 'listening');
const origin = 'http://127.0.0.1:' + server.address().port;
const runs = Object.fromEntries(builds.map(dir => [dir, []]));
try {
  for (let round = 0; round < rounds; round++) {
    for (let offset = 0; offset < builds.length; offset++) {
      const i = (round + offset) % builds.length;
      const page = await browser.newPage({ viewport: { width: 393, height: 851 } });
      const errors = [];
      page.on('pageerror', error => errors.push(error.message));
      const cdp = await page.context().newCDPSession(page);
      await page.goto(origin + '/seed');
      await page.evaluate(seed, size);
      await cdp.send('Emulation.setCPUThrottlingRate', { rate: cpu });
      await page.addInitScript(probe, size);
      await page.goto(origin + '/v' + i + '/');
      const result = await page.evaluate(() => window.results);
      if (errors.length) throw Error(errors.join('\n'));
      runs[builds[i]].push(result);
      console.log(round + 1, builds[i], Object.values(result).map(v => v.ms).join(' / '));
      await page.close();
    }
  }
  const summary = {};
  for (const [dir, rows] of Object.entries(runs)) {
    for (const step of Object.keys(rows[0])) {
      const samples = rows.map(row => row[step]).sort((a, b) => a.ms - b.ms);
      summary[dir + ' ' + step] = {
        medianMs: samples[Math.floor(samples.length / 2)].ms,
        withLoader: samples.filter(s => s.loading).length,
        withBlank: samples.filter(s => s.blank).length,
      };
    }
  }
  console.table(summary);
  writeFileSync('build/latency-' + size + '-' + cpu + 'x.json', JSON.stringify({
    browser: browser.version(), rounds, cpu, size, summary, runs,
  }, null, 2));
} finally {
  server.close();
  await browser.close();
}
