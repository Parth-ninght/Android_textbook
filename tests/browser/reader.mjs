// Run after a Vite build. Uses the same Chrome setup as latency.mjs.
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import express from 'express';
import JSZip from 'jszip';

const { chromium } = createRequire(resolve('build/latency-tools/package.json'))('playwright-core');
const browser = await chromium.launch(process.env.CHROME_PATH
  ? { executablePath: process.env.CHROME_PATH } : { channel: 'chrome' });
const app = express();
app.use(express.static(process.argv[2] || 'dist'));
const server = app.listen(0, '127.0.0.1');
await once(server, 'listening');
const url = 'http://127.0.0.1:' + server.address().port;
const errors = [];
async function start() {
  const page = await browser.newPage({ viewport: { width: 393, height: 851 } });
  page.setDefaultTimeout(10000);
  page.on('pageerror', e => { errors.push(e.message); console.error(e.message); });
  page.on('dialog', d => {
    console.log(d.type(), d.message().slice(0, 90));
    return d.accept();
  });
  await page.goto(url);
  await page.locator('nav').getByText('作家').click();
  await page.getByRole('heading', { name: '作品', exact: true }).waitFor();
  return page;
}

const read = async page => {
  await page.getByTitle('阅读模式').click();
  await page.locator('[data-reader-block]').first().waitFor();
};
const files = async (page, ext, buffer) => {
  await page.locator('[title="更多"]:visible').click();
  await page.locator('input[accept=".' + ext + '"]:visible, [title="更多"] ~ div input[accept=".' + ext + '"]').last()
    .setInputFiles({ name: '样本.' + ext, mimeType: ext === 'txt' ? 'text/plain' : 'application/zip', buffer });
};
const center = page => page.mouse.click(195, 425);
const slider = page => page.getByLabel('阅读进度');
const progress = page => slider(page).evaluate(e => [e.valueAsNumber, Number(e.max)]);
const section = page => page.locator('[data-reader-block]').first();
const waitBlock = (page, index) => page.locator('[data-reader-block="' + index + '"]').waitFor();
const container = page => section(page).locator('..');
const seekEnd = async page => {
  await slider(page).press('End');
  await page.waitForFunction(() => {
    const el = document.querySelector('[aria-label="阅读进度"]');
    return el.value === el.max;
  });
};

try {
  const page = await start();
  const source = Array.from({ length: 210 }, (_, i) =>
    '第' + (i + 1) + '章 旅途\n' + '山'.repeat(4999) + '终').join('\n');
  await files(page, 'txt', Buffer.from(source));
  await page.getByText('样本', { exact: true }).first().click();
  await page.getByText('显示更多章节').waitFor();
  await page.getByPlaceholder('搜索章节...').fill('第210章');
  await page.getByText('第210章 旅途', { exact: true }).waitFor();
  await page.getByPlaceholder('搜索章节...').fill('');
  await read(page);
  assert.ok((await section(page).textContent()).length < 13000);
  assert.equal((await progress(page))[0], 1);
  await page.mouse.click(360, 425);
  assert.equal((await progress(page))[0], 2);
  await center(page);
  await page.getByTitle('章节目录').click();
  await page.getByRole('button', { name: /第205章 旅途/ }).click();
  await page.getByText('第205章 旅途', { exact: true }).waitFor();
  const idx = Number(await section(page).getAttribute('data-reader-block'));
  await page.mouse.click(22, 425);
  await waitBlock(page, idx - 1);
  await page.mouse.click(360, 425);
  await waitBlock(page, idx);
  await page.mouse.click(360, 425);
  const before = await container(page).evaluate(e => e.scrollLeft);
  assert.ok(before > 0);
  await center(page);
  await page.getByTitle('退出阅读').click();
  await read(page);
  await waitBlock(page, idx);
  assert.equal(await container(page).evaluate(e => e.scrollLeft), before);
  await center(page);
  await seekEnd(page);
  await page.getByText('第210章 旅途', { exact: true }).waitFor();
  console.log('PASS 1,050,000 characters, filtered list, jump, horizontal crossing, resume and end');
  await page.getByText('上下连贯滚动').click();
  await slider(page).press('Home');
  await waitBlock(page, 0);
  await center(page);
  const scroller = container(page);
  await scroller.evaluate(el => { el.scrollTop = el.children[1].offsetHeight + 100; });
  await waitBlock(page, 2);
  await scroller.evaluate(el => { el.scrollTop = el.scrollHeight; });
  await waitBlock(page, 3);
  assert.ok(await page.locator('[data-reader-block]').count() <= 3);
  await scroller.evaluate(el => { el.scrollTop = 0; });
  await waitBlock(page, 0);
  console.log('PASS continuous forward and backward scrolling');
  await page.close();

  const raw = '山'.repeat(1050000) + '终点';
  const old = { id: 'old', title: '原稿', updatedAt: 1, description: '',
    chapters: [{ id: 'one', title: '旧章节', content: raw, wordCount: raw.length, updatedAt: 1 }] };
  const zip = new JSZip();
  zip.file('backup.json', JSON.stringify({ data: { books: [old] } }));
  const restored = await start();
  await files(restored, 'zip', await zip.generateAsync({ type: 'nodebuffer' }));
  await restored.getByText('原稿', { exact: true }).first().click();
  await read(restored);
  assert.ok((await section(restored).textContent()).length < 13000);
  await center(restored);
  await seekEnd(restored);
  assert.ok((await section(restored).textContent()).endsWith('终点'));
  await restored.getByTitle('退出阅读').click();
  await read(restored);
  assert.ok((await section(restored).textContent()).endsWith('终点'));
  await restored.close();
  console.log('PASS oversized legacy ZIP chapter end and resume');

  const plain = await start();
  await files(plain, 'txt', Buffer.from(raw));
  await plain.getByText('样本', { exact: true }).first().click();
  await plain.getByText('样本（续1）', { exact: true }).waitFor();
  await plain.reload();
  await plain.getByText('样本', { exact: true }).first().click();
  await plain.getByText('样本（续1）', { exact: true }).click();
  assert.ok((await plain.getByPlaceholder('开始创作...').inputValue()).length <= 24000);
  console.log('PASS auto-split plain text, reload and open editor');
  assert.deepEqual(errors, []);
} finally {
  server.close();
  await browser.close();
}
