// Run after cap copy android and :app:assembleDebug. Same Chrome setup as latency.mjs.
// Serve the actual APK assets in Chrome. This exercises the UI, not the native bridge.
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { readdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import express from 'express';
import JSZip from 'jszip';

const { chromium } = createRequire(resolve('build/latency-tools/package.json'))('playwright-core');
const apk = await JSZip.loadAsync(readFileSync('android/app/build/outputs/apk/debug/app-debug.apk'));
const assets = new Map();
for (const file of apk.file(/^assets\/public\//)) {
  assets.set(file.name.slice('assets/public'.length), await file.async('nodebuffer'));
}
const output = ['index.html', ...readdirSync('dist/assets').map(name => 'assets/' + name)];
for (const path of output) {
  assert.ok(assets.get('/' + path)?.equals(readFileSync('dist/' + path)), 'APK mismatch: ' + path);
}
assert.deepEqual([...assets.keys()].filter(p => p.startsWith('/assets/')).sort(),
  output.slice(1).map(p => '/' + p).sort());
console.log(output.length + ' production files match the APK byte for byte.');

const browser = await chromium.launch(process.env.CHROME_PATH
  ? { executablePath: process.env.CHROME_PATH } : { channel: 'chrome' });
const app = express();
app.get('/seed', (_, res) => res.send('<!doctype html><title>Seed</title>'));
app.use((req, res) => {
  const path = req.path === '/' ? '/index.html' : req.path;
  if (!assets.has(path)) return res.sendStatus(404);
  res.type(path.split('.').pop()).send(assets.get(path));
});
const server = app.listen(0, '127.0.0.1');
await once(server, 'listening');
const origin = 'http://127.0.0.1:' + server.address().port;
const errors = [];
async function fixture() {
  const page = await browser.newPage({ viewport: { width: 393, height: 851 } });
  page.setDefaultTimeout(12000);
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(origin + '/seed');
  return page;
}

try {
  const page = await fixture();
  await page.evaluate(() => {
    const items = Array.from({ length: 37 }, (_, i) => ({
      id: String(i), title: '第' + i + '条', content: '内容' + i,
      date: i % 2 ? '2026-04-06' : '2026-05-05', updatedAt: 1700000000000 - i, order: 100 - i,
    }));
    localStorage.setItem('app_notes', JSON.stringify(items));
    localStorage.setItem('app_diaries', JSON.stringify(items));
  });
  const gate = Promise.withResolvers();
  await page.route('**/Diary-*.js', async route => { await gate.promise; await route.continue(); });
  await page.goto(origin);
  const nav = label => page.locator('nav').getByText(label, { exact: true }).click();
  const title = name => page.getByRole('heading', { name, exact: true }).waitFor();
  await title('记事本');
  const list = page.locator('div.overflow-y-auto:visible').filter({ has: page.locator('h3') });
  assert.ok(await list.locator('h3').count() < 37);
  for (const n of [12, 24, 36]) {
    await list.evaluate(el => { el.scrollTop = el.scrollHeight; });
    await list.getByText('第' + n + '条', { exact: true }).waitFor();
  }
  assert.equal(await list.locator('h3').count(), 37);
  const scroll = await list.evaluate(el => el.scrollTop);
  assert.ok(scroll > 0);
  await nav('日记');
  await page.locator('[aria-label="正在切换页面"]').waitFor();
  assert.equal(await page.locator('[inert] h1:visible').textContent(), '记事本');
  await nav('作家');
  await title('作品');
  gate.resolve();
  await page.waitForFunction(() => [...document.querySelectorAll('[hidden] h1')].some(h => h.textContent === '岁月拾遗'));
  await title('作品');
  await nav('记事');
  await title('记事本');
  assert.equal(await list.evaluate(el => el.scrollTop), scroll);
  await nav('日记');
  await title('岁月拾遗');
  assert.equal(await page.locator('h2:visible').first().textContent(), '2026年05月');
  await page.reload();
  await title('岁月拾遗');
  assert.equal(await page.locator('nav [aria-current]').textContent(), '日记');
  console.log('PASS incremental scrolling, retained panel, interrupted switch, scroll restoration and last-tab reload');

  await nav('记事');
  await page.getByLabel('新建记事').click();
  await page.getByPlaceholder('标题').fill('打包回归');
  await page.getByLabel('返回列表').click();
  await page.getByText('打包回归', { exact: true }).waitFor();
  await page.reload();
  await page.getByText('打包回归', { exact: true }).waitFor();
  await page.getByRole('button', { name: '设置', exact: true }).click();
  await page.getByLabel('关闭设置').click();
  await page.close();
  console.log('PASS edit, immediate return, persistence and settings');

  const broken = await fixture();
  await broken.evaluate(() => {
    localStorage.setItem('app_notes__idb_only', '1');
    localStorage.setItem('app_notes__ts', '10');
  });
  await broken.goto(origin);
  await broken.getByRole('alert').waitFor();
  assert.equal(await broken.getByLabel('新建记事').count(), 0);
  assert.equal(await broken.locator('[aria-busy="true"]').count(), 0);
  assert.deepEqual(errors, []);
  console.log('PASS missing data blocks editing and clears loading');
} finally {
  server.close();
  await browser.close();
}
