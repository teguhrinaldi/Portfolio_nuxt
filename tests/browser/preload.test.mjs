import { test } from 'node:test';
import assert from 'node:assert/strict';
import puppeteer from 'puppeteer-core';

const BASE = process.env.TEST_BASE_URL || 'http://127.0.0.1:3000';

test('inactive scenery never appears while the lazy About photo is pending', { timeout: 120000 }, async () => {
  const browser = await puppeteer.launch({ executablePath: process.env.TEST_BROWSER || '/usr/bin/chromium', headless: true,
    args: ['--no-sandbox', '--enable-unsafe-swiftshader'] });
  let photo;
  try {
    const page = await browser.newPage();
    await page.setViewport({ width: 974, height: 958, deviceScaleFactor: 0.25 });
    // Hold animation frames so a slow CPU/GPU cannot skip over the loading race.
    await page.evaluateOnNewDocument(() => {
      window.requestAnimationFrame = () => 1;
      window.cancelAnimationFrame = () => {};
    });
    await page.setRequestInterception(true);
    page.on('request', req => {
      if (new URL(req.url()).pathname === '/images/poto_teguh.jpeg') photo = req;
      else void req.continue();
    });
    await page.goto(`${BASE}/?capture=1`, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => window.__stage, { polling: 100 });
    await page.click('[data-testid="skip"]');
    await page.waitForFunction(() => window.__stage.character.group.parent.getObjectByName('productsSet'), { polling: 100 });
    assert.ok(photo, 'the About photo must still be waiting');
    const visible = await page.evaluate(() => {
      const scene = window.__stage.character.group.parent;
      return ['aboutSet', 'projectsSet', 'productsSet', 'contactSet', 'velvetCurtain']
        .filter(name => scene.getObjectByName(name)?.visible);
    });
    assert.deepEqual(visible, [], 'preloaded section sets must be hidden before attachment');
    await photo.continue(); photo = null;
    await page.waitForFunction(() => window.__stage.world, { polling: 100 });
    assert.equal(await page.evaluate(() => window.__stage.world.sets.products.group.visible), false);
    // Verify the same hidden set can still be activated by normal section navigation.
    await page.evaluate(() => window.__stage.world.director.jumpTo('products'));
    assert.equal(await page.evaluate(() => window.__stage.ui.section), 'products');
  } finally {
    if (photo) await photo.abort().catch(() => {});
    await browser.close();
  }
});

test('all 16 product screens stay above the floor and 13 project boards stay separated', { timeout: 120000 }, async () => {
  const browser = await puppeteer.launch({ executablePath: process.env.TEST_BROWSER || '/usr/bin/chromium', headless: true,
    args: ['--no-sandbox', '--enable-unsafe-swiftshader'] });
  try {
    const page = await browser.newPage();
    await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 0.25 });
    await page.evaluateOnNewDocument(() => {
      window.requestAnimationFrame = () => 1;
      window.cancelAnimationFrame = () => {};
    });
    await page.goto(`${BASE}/?capture=1`, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => window.__stage, { polling: 100 });
    await page.click('[data-testid="skip"]');
    await page.waitForFunction(() => window.__stage.world, { polling: 100 });
    const layout = await page.evaluate(() => {
      const { products, projects } = window.__stage.world.sets;
      products.reveal(true); products.update(0, 0);
      const tvs = Array.from({ length: products.count }, (_, i) => products.tvGroup(i));
      return { products: products.count, projects: projects.count,
        lowestFoot: Math.min(...tvs.map(g => g.position.y - 0.69 * g.scale.y)),
        top: Math.max(...tvs.map(g => g.position.y + 1.2 * g.scale.y)),
        boardClearance: 2 * projects.ring * Math.sin(Math.PI / projects.count) - 1.85 * projects.boards[0].parent.scale.x };
    });
    assert.equal(layout.products, 16);
    assert.equal(layout.projects, 13);
    assert.ok(layout.lowestFoot >= 0.1, `TV feet must clear the floor: ${layout.lowestFoot}`);
    assert.ok(layout.top < 4.6, `TVs must fit the original framing: ${layout.top}`);
    assert.ok(layout.boardClearance >= 0.04, `adjacent boards must not overlap: ${layout.boardClearance}`);
  } finally { await browser.close(); }
});

test('the cat keeps its world size across repeated visits to the scaled TV wall', { timeout: 120000 }, async () => {
  const browser = await puppeteer.launch({ executablePath: process.env.TEST_BROWSER || '/usr/bin/chromium', headless: true,
    args: ['--no-sandbox', '--enable-unsafe-swiftshader'] });
  try {
    const page = await browser.newPage();
    await page.setViewport({ width: 974, height: 958, deviceScaleFactor: 0.25 });
    await page.evaluateOnNewDocument(() => { window.requestAnimationFrame = () => 1; window.cancelAnimationFrame = () => {}; });
    await page.goto(`${BASE}/?capture=1`, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => window.__stage, { polling: 100 });
    await page.click('[data-testid="skip"]');
    await page.waitForFunction(() => window.__stage.world, { polling: 100 });
    const sizes = await page.evaluate(() => {
      const { world } = window.__stage;
      return ['projects', 'products', 'contact', 'products', 'contact', 'products'].map(section => {
        world.director.jumpTo(section);
        const scale = world.cat.group.scale.clone();
        world.cat.group.getWorldScale(scale);
        return scale.x;
      });
    });
    for (const size of sizes) assert.ok(Math.abs(size - 1) < 0.0001, `cat size changed to ${size}`);
  } finally { await browser.close(); }
});
