import { test, expect } from '@playwright/test';

const pages=['/bulk','/categories','/categories/category-1','/design/1706831','/bulk/150091','/cart','/packages','/notifications','/downloads','/reviews','/favourites','/login','/register','/privacy','/terms','/contact','/rate','/how-to-use','/telegram','/wallet','/profile','/delete-account','/admin','/payment/success','/payment/failure'];
const viewports=[
  [320,740,2],[360,800,2],[390,844,2],[768,1024,3],
  [1024,900,4],[1366,900,4],[1440,1050,4],[1920,1080,4],
];
for (const [width,height,columns] of viewports) {
  const name=String(width);
  test(name+' renders the storefront and all supporting pages',async({page})=>{
    test.setTimeout(60000);
    await page.emulateMedia({reducedMotion:'reduce'});
    await page.setViewportSize({width,height});
    const errors=[];
    page.on('pageerror',error=>errors.push(error.message));
    await page.goto('/');
    await expect(page).toHaveTitle('M Tanish');
    const headerLogo=page.locator('.topbar-brand img');
    await expect(headerLogo).toHaveAttribute('alt','M Tanish');
    await expect(headerLogo).toHaveJSProperty('naturalWidth',2172);
    await expect(page.locator('.topbar-brand')).toHaveText('');
    await expect(page.locator('img[src="/media/m-tanish-logo-transparent.png"]')).toHaveCount(1);
    expect(Math.round((await page.locator('.topbar-logo').boundingBox()).width)).toBe(width<1024?112:150);
    await expect(page.getByRole('heading',{name:'Top Selling Designs'})).toBeVisible();
    await expect(page.locator('.design-card')).toHaveCount(8);
    const grid=await page.locator('.editorial-products').evaluate(el=>getComputedStyle(el).gridTemplateColumns.split(' ').length);
    expect(grid).toBe(columns);
    await page.locator('.design-card img').first().scrollIntoViewIfNeeded();
    await expect(page.locator('.design-card img').first()).toHaveJSProperty('complete',true);
    await page.evaluate(()=>window.scrollTo(0,0));
    expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width+1);
    await page.screenshot({path:'test-results/home-'+name+'.png',animations:'disabled'});
    if (width<1024) {
      const nav=page.getByRole('navigation',{name:'Mobile navigation'});
      await expect(page.locator('.home-reviews')).toBeHidden();
      await expect(page.locator('.editorial-footer')).toBeHidden();
      await expect(page.getByRole('button',{name:'Quick actions'})).toBeVisible();
      await expect(nav).toBeVisible();
      const original=await nav.boundingBox();
      const iconPositions=()=>nav.locator('a svg').evaluateAll(icons=>icons.map(icon=>icon.getBoundingClientRect().x));
      const positions=await iconPositions();
      await expect(nav.locator('a')).toHaveCount(4);
      await expect(nav).toHaveText('');
      for (const label of ['Categories','Download','Home','Bulk Design']) {
        const link=nav.getByRole('link',{name:label,exact:true});
        await link.click();
        await expect(link).toHaveAttribute('aria-current','page');
        await expect(link.locator('svg')).toHaveAttribute('fill','currentColor');
        await expect.poll(async()=>{
          const pill=await nav.locator('.bottom-nav-pill').boundingBox();
          const active=await link.boundingBox();
          return Math.abs(pill.x+pill.width/2-active.x-active.width/2);
        }).toBeLessThan(1);
        expect(await iconPositions()).toEqual(positions);
        expect((await nav.boundingBox()).width).toBe(original.width);
      }
    } else {
      await expect(page.locator('.home-reviews')).toBeVisible();
      await expect(page.locator('.editorial-footer')).toBeVisible();
      await expect(page.locator('.footer-about .brand')).toHaveText('M Tanish');
      await expect(page.getByRole('navigation',{name:'Main navigation'})).toBeVisible();
      const logo=await page.locator('.topbar-brand').boundingBox();
      expect(logo.x+logo.width/2).toBeCloseTo(width/2,0);
    }
    await page.getByRole('button',{name:'Open menu'}).click();
    await expect(page.getByRole('dialog',{name:'Account menu'})).toBeVisible();
    await expect(page.locator('.drawer-profile .brand')).toHaveText('M Tanish');
    await expect(page.locator('.drawer-scroll').getByRole('link')).toHaveText(['Home','My Balance','Favourites','Buy Packages','My Order With Telegram','Help/Contact','Delete Account']);
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog',{name:'Account menu'})).toBeHidden();
    for (const path of [...pages,'/designs','/not-found']) {
      await page.goto(path);
      await expect(page.locator('.main-shell').locator('h1,h2').first()).toBeVisible();
      expect(await page.evaluate(()=>document.documentElement.scrollWidth),path).toBeLessThanOrEqual(width+1);
    }
    expect(errors).toEqual([]);
  });
}
test('demo buyer can search, sign up, purchase and download',async({page})=>{
  test.setTimeout(90000);
  await page.setViewportSize({width:390,height:844});
  await page.goto('/');
  await page.getByRole('textbox',{name:'Search designs'}).fill('1706831 EMB');
  await page.getByRole('textbox',{name:'Search designs'}).press('Enter');
  await expect(page.locator('.design-card')).toHaveCount(1);
  await page.locator('.card-image').click();
  await page.getByRole('button',{name:'Zoom product image'}).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.getByRole('button',{name:'Close',exact:true}).click();
  await page.getByRole('button',{name:'Add favourite'}).click();
  await page.getByRole('button',{name:'Add to cart'}).click();
  await page.getByRole('link',{name:'Shopping bag, 1 items'}).click();
  await expect(page.getByText('₹225.00')).toBeVisible();
  await page.getByRole('button',{name:'Checkout'}).click();
  await page.getByRole('link',{name:'Create account'}).click();
  await page.getByLabel('Full name').fill('Browser Tester');
  await page.getByLabel('Email').fill('browser-'+Date.now()+'@mahalaxmi.test');
  await page.getByLabel('Password').fill('browser-test-password');
  await page.getByRole('button',{name:'Create account'}).click();
  await page.getByRole('button',{name:'Simulate failed payment'}).click();
  await expect(page.getByRole('heading',{name:'Payment unsuccessful'})).toBeVisible();
  await page.getByRole('link',{name:'Return to cart'}).click();
  await page.getByRole('button',{name:'Checkout'}).click();
  await page.getByRole('button',{name:'Simulate successful payment'}).click();
  await expect(page.getByRole('heading',{name:'Payment successful'})).toBeVisible();
  await page.getByRole('link',{name:'View Downloads'}).click();
  await expect(page.getByText('Demo payment verified')).toBeVisible();
  const downloaded=page.waitForEvent('download');
  await page.locator('main').getByRole('link',{name:'Download',exact:true}).click();
  expect((await downloaded).suggestedFilename()).toBe('M Tanish-1706831-demo.zip');
  await expect(page.getByRole('link',{name:'Download Again'})).toBeVisible();
  await page.goto('/packages');
  await page.getByRole('button',{name:'Buy Now'}).first().click();
  await page.getByRole('button',{name:'Simulate successful payment'}).click();
  await page.getByRole('link',{name:'View Packages'}).click();
  await expect(page.getByText('10 credits remaining')).toBeVisible();
  await page.goto('/design/1310789');
  await page.getByRole('button',{name:/Buy Design/}).click();
  await page.getByRole('button',{name:'Redeem 1 design credit'}).click();
  await expect(page.getByRole('heading',{name:'Payment successful'})).toBeVisible();
  await page.getByRole('link',{name:'View Packages'}).click();
  await expect(page.getByText('9 credits remaining')).toBeVisible();
  await page.goto('/profile');
  await page.getByRole('textbox',{name:'Name',exact:true}).fill('Updated Browser Tester');
  await page.getByRole('button',{name:'Save profile'}).click();
  await expect(page.getByRole('status').filter({hasText:'Profile saved.'})).toBeVisible();
  await page.goto('/notifications');
  await page.getByRole('button',{name:'Mark all read'}).click();
  await expect(page.getByRole('button',{name:'Mark all read'})).toBeHidden();
  for (const [width,height] of viewports) {
    await page.setViewportSize({width,height});
    for (const [path,title] of [['/profile','My Profile'],['/wallet','My Balance'],['/downloads','Downloads'],['/favourites','Favourite Designs'],['/packages','Buy Package'],['/delete-account','Delete Account']]) {
      await page.goto(path);
      await expect(page.getByRole('heading',{name:title,exact:true}).first()).toBeVisible();
      expect(await page.evaluate(()=>document.documentElement.scrollWidth),path+' at '+width).toBeLessThanOrEqual(width+1);
    }
  }
  await page.getByRole('button',{name:'Delete my account'}).click();
  await page.getByLabel('Enter your password').fill('wrong-test-password');
  await page.getByRole('button',{name:'Permanently delete account'}).click();
  await expect(page.getByRole('dialog').getByRole('alert')).toHaveText('Incorrect password.');
  await page.getByLabel('Enter your password').fill('browser-test-password');
  await page.getByRole('button',{name:'Permanently delete account'}).click();
  await expect(page.getByRole('status').filter({hasText:'Your account was deleted.'})).toBeVisible();
});

test('hero advances every three seconds and respects reduced motion',async({page})=>{
  const start=new Date('2026-01-01T00:00:00Z');
  await page.clock.install({time:start});
  await page.clock.pauseAt(new Date(start.getTime()+1000));
  await page.goto('/');
  const indicator=index=>page.getByRole('button',{name:'Show promotion '+index});
  await expect(indicator(1)).toHaveAttribute('aria-current','true');
  await page.clock.runFor(2999);
  await expect(indicator(1)).toHaveAttribute('aria-current','true');
  await page.clock.runFor(1);
  await expect(indicator(2)).toHaveAttribute('aria-current','true');
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.clock.runFor(4000);
  await expect(indicator(2)).toHaveAttribute('aria-current','true');
});

test('homepage search, carousel, collection filters, QR, share and newsletter work',async({page,context,baseURL})=>{
  await page.setViewportSize({width:1440,height:1050});
  await context.grantPermissions(['clipboard-read','clipboard-write']);
  await page.addInitScript(()=>Object.defineProperty(navigator,'share',{value:undefined}));
  await page.goto('/');
  await expect(page.getByRole('heading',{name:'Discover Your Next Embroidery Design'})).toBeVisible();
  await expect.poll(()=>page.locator('.hero-model').evaluate(img=>img.naturalWidth)).toBeGreaterThan(0);
  await page.getByRole('button',{name:'Next banner'}).click();
  await expect(page.getByRole('link',{name:/more designs/i})).toHaveAttribute('href','/bulk');
  await page.getByRole('button',{name:'Open search'}).click();
  await page.getByRole('dialog').getByRole('textbox',{name:'Search designs'}).fill('1706831');
  await page.getByRole('dialog').getByRole('textbox',{name:'Search designs'}).press('Enter');
  await expect(page.locator('.design-card')).toHaveCount(1);
  await page.goto('/');
  await page.getByRole('button',{name:'QR code for 1706831'}).click();
  await expect(page.getByRole('dialog').locator('.qr svg')).toBeVisible();
  await page.getByRole('button',{name:'Close',exact:true}).click();
  await page.getByRole('button',{name:'Share design 1706831'}).click();
  await expect.poll(()=>page.evaluate(()=>navigator.clipboard.readText())).toBe(baseURL+'/design/1706831');
  await page.getByRole('button',{name:'Favourite design 1706831'}).click();
  await page.getByRole('button',{name:'Customer Favourites'}).click();
  await expect(page.locator('.featured-card')).toHaveCount(1);
  await page.getByRole('button',{name:'Latest Collections'}).click();
  await expect(page.locator('.featured-card')).toHaveCount(6);
  await page.getByRole('textbox',{name:'Newsletter email address'}).fill('newsletter-'+Date.now()+'@mahalaxmi.test');
  await page.getByRole('button',{name:'Subscribe'}).click();
  await expect(page.getByRole('status').filter({hasText:'You’re subscribed.'})).toBeVisible();
});

test('production build installs its offline fallback',async({page,context})=>{
  test.skip(!process.env.TEST_MANAGED_SERVER,'Run this check against the production test server.');
  await page.goto('/');
  await page.evaluate(()=>navigator.serviceWorker.ready.then(()=>true));
  await page.waitForFunction(()=>Boolean(navigator.serviceWorker.controller));
  const manifest=await (await page.request.get('/manifest.webmanifest')).json();
  expect(manifest.name).toBe('M Tanish');
  expect(manifest.short_name).toBe('M Tanish');
  expect(manifest.display).toBe('standalone');
  await context.setOffline(true);
  await page.reload();
  await expect(page).toHaveTitle('M Tanish | Offline');
  await expect(page.locator('main .brand')).toHaveText('M Tanish');
  await expect(page.getByRole('heading',{name:'You’re offline'})).toBeVisible();
});

test('administrator can create, edit, and delete a category',async({page})=>{
  test.skip(!process.env.TEST_MANAGED_SERVER,'Run this check against the isolated administrator account.');
  test.setTimeout(90000);
  await page.goto('/login?next=%2Fadmin');
  await page.getByLabel('Email').fill('browser-admin@mahalaxmi.test');
  await page.getByLabel('Password').fill('browser-admin-test-password');
  await page.getByRole('button',{name:'Sign in',exact:true}).click();
  await expect(page.getByRole('heading',{name:'Admin Dashboard'})).toBeVisible();
  await page.getByRole('button',{name:'Categories',exact:true}).click();
  await page.getByRole('button',{name:'Add new'}).click();
  const category='Browser category '+Date.now();
  await page.getByLabel('Record ID').fill('browser-'+Date.now());
  await page.getByLabel('Name',{exact:true}).fill(category);
  await page.getByRole('button',{name:'Save changes'}).click();
  const row=page.locator('.admin-record').filter({hasText:category});
  await expect(row).toBeVisible();
  await row.getByRole('button',{name:'Edit'}).click();
  await page.getByLabel('Name',{exact:true}).fill(category+' updated');
  await page.getByRole('button',{name:'Save changes'}).click();
  await expect(row.getByText(category+' updated')).toBeVisible();
  await row.getByRole('button',{name:'Delete'}).click();
  await page.getByRole('button',{name:'Delete record'}).click();
  await expect(row).toHaveCount(0);
  const navigation=page.getByRole('navigation',{name:'Dashboard sections'});
  for(const [width,height] of viewports) {
    await page.setViewportSize({width,height});
    for(const tab of ['Overview','Designs','Bulk packs','Categories','Banners','Packages','Notifications','Users','Orders','Wallet','Company settings']) {
      await navigation.getByRole('button',{name:tab,exact:true}).click();
      await expect(page.getByRole('heading',{name:tab,exact:true})).toBeVisible();
      expect(await page.evaluate(()=>document.documentElement.scrollWidth),tab+' at '+width).toBeLessThanOrEqual(width+1);
    }
  }
  await page.locator('.admin-content').getByRole('button',{name:'Edit'}).click();
  await page.getByLabel('Telegram group URL').fill('https://t.me/m_tanish_test');
  await page.getByRole('button',{name:'Save changes'}).click();
  await expect(page.getByRole('dialog')).toBeHidden();
  await page.goto('/telegram');
  await expect(page.getByRole('link',{name:'Telegram group'})).toHaveAttribute('href','https://t.me/m_tanish_test');
});
