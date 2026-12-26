const { chromium } = require('playwright');

(async () => {
  const browser = await chromium.launch({ headless: true, executablePath: '/usr/bin/chromium', args: ['--no-sandbox'] });
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  const errors = [];
  page.on('console', m => { if (m.type() === 'error') errors.push(`console: ${m.text()}`); });
  page.on('pageerror', e => errors.push(`page: ${e.message}`));

  await page.goto('http://localhost:3002', { waitUntil: 'networkidle' });
  await page.evaluate(() => localStorage.clear());
  await page.reload({ waitUntil: 'networkidle' });
  await page.fill('#heroName', 'Test Hero');
  await page.click('#beginBtn');
  await page.waitForSelector('#expeditionBtn');

  for (let chapter = 0; chapter < 4; chapter++) {
    await page.evaluate(id => { selectedChapter = id; hub(); }, chapter);
    await page.click('#expeditionBtn');
    await page.waitForSelector('[data-action="attack"]');

    for (let turn = 0; turn < 50; turn++) {
      if (await page.locator('#returnWorld').count()) break;
      if (await page.locator('#retryFight').count()) break;
      await page.evaluate(() => act('skill'));
    }

    const won = await page.locator('#returnWorld').count();
    if (!won) throw new Error(`Chapter ${chapter + 1} did not reach reward screen`);

    const hasBossReward = chapter === 3 ? await page.evaluate(() => game.inventory.includes('Crown of the Unwritten')) : true;
    await page.click('#returnWorld');
    await page.waitForSelector('#expeditionBtn');
    const state = await page.evaluate(() => ({ completed: [...game.completed], level: game.level, gold: game.gold, xp: game.xp }));
    console.log(`chapter ${chapter + 1}`, state, 'boss reward:', hasBossReward);
  }

  // Guaranteed defeat: set all HP to zero via the real loss path.
  await page.evaluate(() => { selectedChapter = 0; hub(); });
  await page.click('#expeditionBtn');
  await page.evaluate(() => { battle.members.forEach(m => m.hp = 1); act('guard'); });
  await page.evaluate(() => {
    battle.members.forEach(m => m.hp = 0);
    loseBattle();
  });
  await page.waitForSelector('#retryFight', { timeout: 5000 });
  await page.click('#retryFight');
  await page.waitForSelector('[data-action="attack"]');
  const retryState = await page.evaluate(() => ({ hp: battle.members[0].hp, chapter: battle.chapter, finished: battle.finished }));

  console.log('retry state', retryState);
  console.log('errors', JSON.stringify(errors));
  await browser.close();
})().catch(e => { console.error(e); process.exit(1); });
