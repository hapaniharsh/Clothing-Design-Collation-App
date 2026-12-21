import {test,expect,devices,webkit} from '@playwright/test';

for(const device of ['Pixel 7','iPhone 13','Desktop Chrome']) {
  test('account inputs and navigation on '+device,async({browser,baseURL})=>{
    const engine=device==='iPhone 13' ? await webkit.launch({executablePath:webkit.executablePath()}) : browser;
    const context=await engine.newContext({...devices[device],baseURL});
    try {
      const page=await context.newPage();
      const address='mobile-'+device.replaceAll(' ','').toLowerCase()+'@example.test';
      const registration=await context.request.post('/api/auth/register',{data:{name:'Mobile Test',email:address,password:'sample-password'}});
      expect(registration.ok()).toBeTruthy();
      await context.request.post('/api/auth/logout');
      await page.goto('/');
      await page.evaluate(()=>navigator.serviceWorker.ready.then(()=>true));
      await page.goto('/login?next=%2Forders');
      expect(await page.evaluate(()=>!!navigator.serviceWorker.controller)).toBe(true);
      await page.locator('#launch-screen').waitFor({state:'detached'});
      const press=locator=>devices[device].hasTouch ? locator.tap() : locator.click();
      const email=page.locator('input[name=email]');
      const password=page.locator('input[name=password]');
      await expect(page.getByText(/supports browsing only/)).toHaveCount(0);
      await expect(password).toHaveAttribute('type','password');
      for(const [field,value] of [[email,address],[password,'sample-password']]) {
        await expect(field).toBeEditable();
        await press(field);
        await expect(field).toBeFocused();
        await page.keyboard.type(value);
        await page.evaluate(()=>window.dispatchEvent(new Event('focus')));
        await expect(field).toBeFocused();
        await expect(field).toHaveValue(value);
      }
      await expect(page.getByRole('button',{name:'Sign in',exact:true})).toBeEnabled();
      await press(page.getByRole('button',{name:'Sign in',exact:true}));
      await expect(page).toHaveURL('/orders');
      expect((await (await context.request.get('/api/me')).json()).user.email).toBe(address);
      await context.request.post('/api/auth/logout');
      await page.goto('/login');
      await press(page.getByRole('link',{name:'Forgot password?'}));
      await expect(email).toBeEditable();
      await press(page.getByRole('link',{name:'Back to sign in'}));
      await press(page.getByRole('link',{name:'Create account'}));
      await expect(page.getByLabel('Full name')).toBeEditable();
    } finally {
      await context.close();
      if(engine!==browser) await engine.close();
    }
  });
}
