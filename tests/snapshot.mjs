/* Снимок вёрстки для безопасного рефакторинга.
   npm run snapshot           — снять эталон в tests/baseline/
   npm run snapshot -- --compare — снять заново и сравнить с эталоном

   Для каждой ширины и каждого состояния цены сохраняет вычисленные стили
   и геометрию всех отрисованных элементов (вместе с ::before/::after)
   и полностраничный скриншот. Движение выключено (prefers-reduced-motion),
   поэтому снимки детерминированы. */
import { chromium } from 'playwright';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { gzipSync, gunzipSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { startServer } from './server.mjs';

const OUT = fileURLToPath(new URL('./baseline/', import.meta.url));
const WIDTHS = [1440, 1280, 1024, 768, 390, 360];
const STATES = { early: '?now=2026-10-10T12:00:00%2B07:00', late: '?now=2026-10-11T00:00:00%2B07:00' };
const compare = process.argv.includes('--compare');

function collect() {
  const pathOf = (el) => {
    const parts = [];
    for (let n = el; n && n !== document.documentElement; n = n.parentElement) {
      const i = Array.prototype.indexOf.call(n.parentElement.children, n) + 1;
      parts.unshift(n.tagName.toLowerCase() + (n.className && typeof n.className === 'string'
        ? '.' + n.className.trim().split(/\s+/).join('.') : '') + ':' + i);
    }
    return parts.join(' > ');
  };
  const styleOf = (el, pseudo) => {
    const cs = getComputedStyle(el, pseudo);
    const out = {};
    for (let i = 0; i < cs.length; i++) out[cs[i]] = cs.getPropertyValue(cs[i]).split(location.origin).join('');
    return out;
  };
  const result = {};
  for (const el of document.querySelectorAll('html, html *')) {
    if (el.tagName === 'SCRIPT' || el.tagName === 'HEAD' || el.closest('head')) continue;
    if (el !== document.documentElement && !el.getClientRects().length) continue;
    const r = el.getBoundingClientRect();
    const entry = {
      rect: [r.x, r.y + scrollY, r.width, r.height].map((v) => Math.round(v * 100) / 100).join(' '),
      style: styleOf(el, null)
    };
    for (const p of ['::before', '::after']) {
      const s = styleOf(el, p);
      if (s.content && s.content !== 'none' && s.content !== 'normal') entry[p] = s;
    }
    result[pathOf(el)] = entry;
  }
  return result;
}

function diff(before, after) {
  const lines = [];
  for (const key of new Set([...Object.keys(before), ...Object.keys(after)])) {
    const a = before[key], b = after[key];
    if (!a) { lines.push(`+ ${key}`); continue; }
    if (!b) { lines.push(`- ${key}`); continue; }
    if (a.rect !== b.rect) lines.push(`~ ${key}\n    rect: ${a.rect} → ${b.rect}`);
    for (const part of ['style', '::before', '::after']) {
      const sa = a[part] || {}, sb = b[part] || {};
      for (const prop of new Set([...Object.keys(sa), ...Object.keys(sb)])) {
        // свои переменные (--*) — не результат, а средство: сравниваем только итоговые свойства
        if (!prop.startsWith('--') && sa[prop] !== sb[prop]) lines.push(`~ ${key} ${part === 'style' ? '' : part}\n    ${prop}: ${sa[prop]} → ${sb[prop]}`);
      }
    }
  }
  return lines;
}

const server = await startServer();
const browser = await chromium.launch();
await mkdir(OUT, { recursive: true });
let failed = 0;

try {
  for (const width of WIDTHS) {
    for (const [state, query] of Object.entries(STATES)) {
      const name = `${width}-${state}`;
      const page = await browser.newPage({ viewport: { width, height: 900 }, reducedMotion: 'reduce', deviceScaleFactor: 1 });
      await page.goto(server.url + query, { waitUntil: 'load' });
      // ленивые картинки грузим сразу, чтобы скриншот был полным
      await page.evaluate(async () => {
        document.querySelectorAll('img[loading="lazy"]').forEach((img) => { img.loading = 'eager'; });
        await Promise.all([...document.images].map((img) => img.complete ? null : new Promise((r) => { img.onload = img.onerror = r; })));
        await document.fonts.ready;
      });
      await page.waitForTimeout(300);
      const data = await page.evaluate(collect);
      const shot = await page.screenshot({ fullPage: true });
      await page.close();

      const jsonFile = `${OUT}${name}.json.gz`, pngFile = `${OUT}${name}.png`;
      if (!compare) {
        await writeFile(jsonFile, gzipSync(JSON.stringify(data)));
        await writeFile(pngFile, shot);
        console.log(`снят ${name}: ${Object.keys(data).length} элементов`);
        continue;
      }
      const base = JSON.parse(gunzipSync(await readFile(jsonFile)));
      const lines = diff(base, data);
      const sameShot = Buffer.compare(shot, await readFile(pngFile)) === 0;
      if (!lines.length && sameShot) { console.log(`✓ ${name}`); continue; }
      failed++;
      console.log(`✗ ${name}: ${lines.length} расхождений в стилях${sameShot ? '' : ', скриншот отличается'}`);
      lines.slice(0, 40).forEach((l) => console.log('  ' + l));
      if (lines.length > 40) console.log(`  … ещё ${lines.length - 40}`);
      if (!sameShot) await writeFile(`${OUT}${name}.actual.png`, shot);
    }
  }
} finally {
  await browser.close();
  server.close();
}
if (failed) process.exit(1);
