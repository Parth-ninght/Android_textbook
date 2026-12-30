// Run after building, with the same Playwright installation as reader.mjs.
// Uses an isolated browser profile and synthetic entries only.
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import express from 'express';

const { chromium } = createRequire(resolve('build/latency-tools/package.json'))('playwright-core');
const browser = await chromium.launch(process.env.CHROME_PATH
  ? { executablePath: process.env.CHROME_PATH } : { channel: 'chrome' });
const app = express();
app.use(express.static(process.argv[2] || 'dist'));
const server = app.listen(0, '127.0.0.1');
await once(server, 'listening');
const page = await browser.newPage({ viewport: { width: 320, height: 640 } });
page.setDefaultTimeout(10000);
const errors = [];
page.on('pageerror', error => errors.push(error.message));
const button = name => page.getByRole('button', { name, exact: true });
const nav = name => page.locator('nav').getByText(name, { exact: true }).click();

// Intentional horizontal scrolling is limited to the folders and format tools.
async function checkLayout() {
  const overflow = await page.evaluate(() => {
    const elements = document.querySelectorAll(
      'main, header, nav, .library-scroll, .entry-meta, .book-tabs, .book-layout, .reference-panel, .settings-body'
    );
    return [...elements].filter(el => el.clientWidth && el.scrollWidth - el.clientWidth > 2)
      .map(el => el.className);
  });
  assert.deepEqual(overflow, []);
}

try {
  await page.goto('http://127.0.0.1:' + server.address().port);
  await button('新建文件夹').click();
  const folder = '周末旅行计划与沿途拍摄的照片';
  await page.getByPlaceholder('文件夹名称').fill(folder);
  await button('创建').click();
  await button(folder).click();
  await button('新建记事').click();
  await page.getByPlaceholder('标题', { exact: true }).fill('行李清单');
  await button('源码').click();
  await page.locator('textarea').fill('- [ ] 带相机');
  await button('预览').click();
  await page.getByLabel('切换待办状态').check();
  await checkLayout();
  await button('返回列表').click();
  await page.getByLabel('记事排序').selectOption('newest');
  await button('批量管理').click();
  await page.getByText('行李清单', { exact: true }).click();
  await page.getByText('已选择 1 项').waitFor();
  await checkLayout();
  await button('取消选择').click();
  await page.reload();
  await page.getByText('行李清单', { exact: true }).click();
  assert.equal(await page.getByLabel('切换待办状态').isChecked(), true);
  await button('返回列表').click();
  console.log('PASS folder, Markdown, selection, reload and checklist');

  await button('设置').click();
  await page.getByRole('dialog').waitFor();
  await checkLayout();
  await button('关闭设置').click();
  await nav('日记');
  await button('新建日记').click();
  await page.getByTitle('切换天气').click();
  await page.getByTitle('切换心情').click();
  await page.locator('[contenteditable]:visible').fill('沿海散步');
  await checkLayout();
  await button('返回列表').click();
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.getByText('沿海散步', { exact: true }).waitFor();
  await checkLayout();
  console.log('PASS settings and diary in dark mode');

  await nav('作家');
  await button('新建作品').click();
  await button('新建章节').click();
  await page.getByPlaceholder('开始创作...').fill('长街的尽头就是大海。');
  await checkLayout();
  await page.getByTitle('快捷查看').click();
  await button('关闭快捷查看').waitFor();
  await checkLayout();
  await page.setViewportSize({ width: 1280, height: 800 });
  const sheet = await page.locator('.writing-paper:visible').boundingBox();
  const panel = await page.locator('.reference-panel').boundingBox();
  assert.ok(sheet.x + sheet.width <= panel.x + 1);
  await button('关闭快捷查看').click();
  await button('返回作品').click();
  await page.getByTitle('全书搜索').click();
  await page.getByPlaceholder('搜索关键词...').fill('大海');
  await page.locator('mark').getByText('大海').click();
  await page.getByPlaceholder('开始创作...').waitFor();
  await button('返回作品').click();
  await page.getByTitle('阅读模式').click();
  await page.locator('[data-reader-block]').first().waitFor();
  await page.mouse.click(640, 400);
  await button('深色').click();
  await page.locator('[data-reader-theme="dark"]').waitFor();
  await button('浅色').click();
  await page.locator('[data-reader-theme="light"]').waitFor();
  await page.getByTitle('退出阅读').click();
  await page.setViewportSize({ width: 680, height: 360 });
  await button('新建章节').waitFor();
  await checkLayout();
  console.log('PASS chapter, reference panel, full-book search, reader themes and landscape');
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
  server.close();
}
