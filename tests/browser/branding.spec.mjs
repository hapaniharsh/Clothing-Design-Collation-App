import { test, expect, devices } from '@playwright/test';

for (const profile of ['Pixel 7','iPhone 13','iPhone 13 landscape']) {
  test('launch branding and deep links on '+profile, async ({browser,baseURL})=>{
    const page=await browser.newPage({...devices[profile],baseURL});
    let release;
    const gate=new Promise(resolve=>{release=resolve;});
    await page.route('**/api/catalog',async route=>{await gate; await route.continue();});
    try {
      await page.goto('/forgot-password',{waitUntil:'domcontentloaded'});
      const screen=page.locator('#launch-screen');
      await expect(screen).toHaveCSS('background-color','rgb(27, 59, 26)');
      await expect(screen).toBeVisible();
      const logo=screen.locator('img');
      await expect(logo).toHaveJSProperty('naturalWidth',1000);
      await expect(logo).toHaveCSS('opacity','1');
      const box=await logo.boundingBox();
      const viewport=page.viewportSize();
      expect(Math.abs(box.x+box.width*.488-viewport.width/2)).toBeLessThan(2);
      expect(Math.abs(box.y+box.height*.528-viewport.height/2)).toBeLessThan(2);
      expect(box.width).toBeCloseTo(box.height,0);
      release();
      await expect(screen).toHaveCount(0);
      await expect(page).toHaveURL('/forgot-password');
      await expect(page.getByRole('heading',{name:'Forgot your password?'})).toBeVisible();
    } finally {
      release();
      await page.close();
    }
  });
}

test('installed display and reduced motion',async({page,context})=>{
  const session=await context.newCDPSession(page);
  await session.send('Emulation.setEmulatedMedia',{features:[
    {name:'display-mode',value:'standalone'},
    {name:'prefers-reduced-motion',value:'reduce'}
  ]});
  await page.goto('/login');
  await expect(page).toHaveTitle('M Tanish');
  await expect(page.locator('#launch-screen')).toHaveCount(0);
  await expect(page.locator('link[rel="manifest"]')).toHaveAttribute('href','/manifest.json?v=6');
  const manifest=await (await page.request.get('/manifest.json')).json();
  expect(manifest).toEqual(await (await page.request.get('/manifest.webmanifest')).json());
  expect(manifest.name).toBe('M Tanish');
  expect(manifest.background_color).toBe('#1B3B1A');
  expect(manifest.theme_color).toBe('#1B3B1A');
  for(const icon of manifest.icons){
    const png=await (await page.request.get('/'+icon.src.slice(2))).body();
    expect(png.readUInt32BE(16)+'x'+png.readUInt32BE(20)).toBe(icon.sizes);
  }
  const ico=await (await page.request.get('/favicon.ico')).body();
  expect([ico[6],ico[22],ico[38]]).toEqual([16,32,48]);
});
