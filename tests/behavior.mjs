/* Проверка поведения страницы (assets/js/main.js) с включённым движением.
   npm run behavior */
import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { startServer } from './server.mjs';

const server = await startServer();
const browser = await chromium.launch();
const errors = [];
let failed = 0;

async function open(width) {
  const page = await browser.newPage({ viewport: { width, height: 900 } });
  page.on('pageerror', (e) => errors.push(`${width}px: ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`${width}px: ${m.text()}`); });
  await page.goto(server.url, { waitUntil: 'load' });
  await page.waitForTimeout(300);
  return page;
}

async function test(name, width, fn) {
  const page = await open(width);
  try {
    await fn(page);
    console.log(`✓ ${name}`);
  } catch (e) {
    failed++;
    console.log(`✗ ${name}\n  ${e.message.split('\n').join('\n  ')}`);
  } finally {
    await page.close();
  }
}

const attr = (page, sel, name) => page.locator(sel).getAttribute(name);
const hasClass = (page, sel, cls) => page.locator(sel).evaluate((el, c) => el.classList.contains(c), cls);
const positions = (page) => page.$$eval('.deck__card', (cs) => cs.map((c) => c.dataset.pos).join(','));

try {
  await test('цена: до 11 октября ранняя, после — поздняя', 1440, async (page) => {
    await page.goto(server.url + '?now=2026-10-10T23:59:59%2B07:00');
    assert.equal(await page.evaluate(() => document.documentElement.classList.contains('is-late')), false);
    await page.goto(server.url + '?now=2026-10-11T00:00:00%2B07:00');
    assert.equal(await page.evaluate(() => document.documentElement.classList.contains('is-late')), true);
  });

  await test('анимации: js-anim включён, блоки проявляются при прокрутке', 1440, async (page) => {
    assert.equal(await page.evaluate(() => document.documentElement.classList.contains('js-anim')), true);
    await page.locator('#expect .lead').scrollIntoViewIfNeeded();
    await page.waitForTimeout(1600);
    assert.equal(await page.locator('#expect .lead').getAttribute('data-reveal'), null);
  });

  await test('якорь: клик по «Билеты» прокручивает к #tickets', 1440, async (page) => {
    await page.click('.nav a[href="#tickets"]');
    await page.waitForTimeout(1800);
    const top = await page.locator('#tickets').evaluate((el) => el.getBoundingClientRect().top);
    assert.ok(Math.abs(top) < 5, `top = ${top}`);
    assert.ok(page.url().endsWith('#tickets'));
  });

  await test('меню: открывается бургером, Esc закрывает, фокус на бургере', 390, async (page) => {
    await page.click('.burger');
    await page.waitForTimeout(100);
    assert.equal(await page.locator('#menu').isVisible(), true);
    assert.equal(await attr(page, '.burger', 'aria-expanded'), 'true');
    assert.equal(await page.evaluate(() => document.activeElement.className), 'menu__close');
    await page.keyboard.press('Escape');
    await page.waitForTimeout(600);
    assert.equal(await page.locator('#menu').isHidden(), true);
    assert.equal(await page.evaluate(() => document.activeElement.className), 'burger');
  });

  await test('меню: пункт закрывает меню и прокручивает к разделу', 390, async (page) => {
    await page.click('.burger');
    await page.waitForTimeout(300);
    await page.click('.menu__nav a[href="#place"]');
    await page.waitForTimeout(2000);
    assert.equal(await page.locator('#menu').isHidden(), true);
    const top = await page.locator('#place').evaluate((el) => el.getBoundingClientRect().top);
    assert.ok(Math.abs(top) < 5, `top = ${top}`);
  });

  await test('колода: вперёд, назад, свайп влево', 1440, async (page) => {
    assert.equal(await positions(page), '0,1,2,hidden,hidden,hidden');
    await page.locator('.deck').scrollIntoViewIfNeeded();
    await page.click('.deck__btn--next');
    await page.waitForTimeout(800);
    assert.equal(await positions(page), 'hidden,0,1,2,hidden,hidden');
    await page.click('.deck__btn--prev');
    await page.waitForTimeout(600);
    assert.equal(await positions(page), '0,1,2,hidden,hidden,hidden');
    const box = await page.locator('.deck__cards').boundingBox();
    const y = box.y + box.height / 2;
    await page.mouse.move(box.x + box.width / 2, y);
    await page.mouse.down();
    for (let i = 1; i <= 10; i++) await page.mouse.move(box.x + box.width / 2 - i * 20, y);
    await page.mouse.up();
    await page.waitForTimeout(800);
    assert.equal(await positions(page), 'hidden,0,1,2,hidden,hidden');
  });

  await test('видео: окно с плеером Rutube, при закрытии плеер убирается', 1440, async (page) => {
    await page.locator('.player--big').scrollIntoViewIfNeeded();
    await page.click('.player--big');
    await page.waitForTimeout(200);
    assert.equal(await page.locator('.vmodal').evaluate((d) => d.open), true);
    const src = await attr(page, '.vmodal__frame iframe', 'src');
    assert.equal(src, 'https://rutube.ru/play/embed/180534f54021fcfbeaecfc8f907921e2/?autoplay=1');
    await page.click('.vmodal__close');
    await page.waitForTimeout(200);
    assert.equal(await page.locator('.vmodal').evaluate((d) => d.open), false);
    assert.equal(await page.locator('.vmodal__frame iframe').count(), 0);
    assert.equal(await page.evaluate(() => document.activeElement.classList.contains('player--big')), true);
  });

  await test('панель покупки и кнопки связи: скрыты на первом экране и в «Билетах»', 1440, async (page) => {
    assert.equal(await hasClass(page, '.dock', 'is-visible'), false);
    assert.equal(await page.evaluate(() => document.documentElement.classList.contains('fab-on')), false);
    await page.locator('#expect').scrollIntoViewIfNeeded();
    await page.waitForTimeout(1500);
    assert.equal(await hasClass(page, '.dock', 'is-visible'), true);
    assert.equal(await attr(page, '.dock', 'aria-hidden'), 'false');
    assert.equal(await attr(page, '.dock__btn', 'tabindex'), '0');
    assert.equal(await page.evaluate(() => document.documentElement.classList.contains('fab-on')), true);
    await page.locator('.ticket').scrollIntoViewIfNeeded();
    await page.waitForTimeout(1500);
    assert.equal(await hasClass(page, '.dock', 'is-visible'), false);
  });

  await test('кнопки связи: открытие, Esc, клик мимо', 1440, async (page) => {
    await page.locator('#expect').scrollIntoViewIfNeeded();
    await page.waitForTimeout(1500);
    await page.click('.fab__toggle');
    assert.equal(await hasClass(page, '[data-fab]', 'is-open'), true);
    assert.equal(await attr(page, '.fab__toggle', 'aria-expanded'), 'true');
    assert.equal(await attr(page, '.fab__item >> nth=0', 'tabindex'), '0');
    await page.keyboard.press('Escape');
    assert.equal(await hasClass(page, '[data-fab]', 'is-open'), false);
    assert.equal(await attr(page, '.fab__item >> nth=0', 'tabindex'), '-1');
    await page.click('.fab__toggle');
    await page.mouse.click(300, 450);
    assert.equal(await hasClass(page, '[data-fab]', 'is-open'), false);
  });

  if (errors.length) {
    failed++;
    console.log('✗ ошибки в консоли:\n  ' + errors.join('\n  '));
  }
} finally {
  await browser.close();
  server.close();
}
if (failed) process.exit(1);
