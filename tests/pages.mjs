import assert from 'node:assert/strict';
import express from 'express';
import { once } from 'node:events';
import { chromium } from '@playwright/test';

const base='/Clothing-Design-Collation-App/';
let legacy=false;
const server=process.env.PAGES_URL ? null : express()
  .get(base+'sw.js',(_req,res,next)=>legacy
    ? res.type('application/javascript').send('self.addEventListener("activate",event=>event.waitUntil(self.clients.claim()));')
    : next())
  .get(base+'login/',(_req,res,next)=>legacy
    ? res.send('<input type="password" disabled><script>navigator.serviceWorker.register("../sw.js",{updateViaCache:"none"})</script>')
    : next())
  .use(base,express.static('dist-pages')).listen(0,'127.0.0.1');
if(server) await once(server,'listening');
const root=process.env.PAGES_URL || 'http://127.0.0.1:'+server.address().port+base;
const browser=await chromium.launch({executablePath:process.env.TEST_CHROME||undefined});
try {
  for(const width of [375,1440]) {
    const page=await browser.newPage({viewport:{width,height:840}});
    if(process.env.APP_ORIGIN) {
      const host=new URL(process.env.APP_ORIGIN).origin;
      // Inspect the handoff without sending test tokens or requests to production.
      await page.route(host+'/**',route=>route.fulfill({contentType:'text/html',body:'Hosted app'}));
      if(server && width===375) {
        legacy=true;
        await page.goto(root+'login/');
        await page.waitForFunction(()=>!!navigator.serviceWorker.controller);
        assert.ok(await page.locator('input[type=password]').isDisabled());
        legacy=false;
        await page.evaluate(async()=>{await (await navigator.serviceWorker.ready).update();});
        await page.waitForURL(host+'/login',{timeout:15000});
        console.log('Already-open Pages sign-in upgraded successfully');
      }
      for(const [path,target] of [
        ['login/?next=%2Forders','login?next=%2Forders'],
        ['forgot-password/','forgot-password'],
        ['register/','register'],
        ['reset-password/#token='+'a'.repeat(64),'reset-password#token='+'a'.repeat(64)]
      ]) {
        await page.goto(root+path,{waitUntil:'commit'});
        await page.waitForURL(host+'/'+target,{timeout:10000});
      }
      console.log('Pages account redirects passed at '+width+'px');
      await page.close();
      continue;
    }
    const errors=[];
    page.on('pageerror',error=>errors.push(error.message));
    page.on('response',response=>{
      if(response.status()>=400) errors.push(response.status()+' '+new URL(response.url()).pathname);
    });
    const response=await page.goto(root);
    assert.equal(response.status(),200);
    assert.equal(await page.title(),'M Tanish');
    const assets=await page.locator('link[rel="icon"],link[rel="apple-touch-icon"],link[rel="manifest"]').evaluateAll(links=>links.map(link=>link.href));
    assert.ok(assets.includes(root+'manifest.json?v=6'));
    for(const url of assets) {
      assert.ok(url.startsWith(root));
      assert.equal((await page.request.get(url)).status(),200);
    }
    await page.locator('#launch-screen').waitFor({state:'detached'});
    await page.locator('a[href="'+base+'design/1706831"]').first().waitFor({state:'attached',timeout:12000});
    await page.evaluate(()=>navigator.serviceWorker.ready.then(reg=>reg.scope)).then(scope=>assert.equal(scope,root));
    for(const route of ['product-design','design/1706831','login','forgot-password','reset-password']) {
      const result=await page.goto(root+route+'/');
      assert.equal(result.status(),200);
      await page.locator('main').waitFor();
      if(route==='design/1706831') {
        await page.getByText('Heritage Floral Neckline',{exact:true}).first().waitFor();
        await page.reload();
        await page.getByText('Heritage Floral Neckline',{exact:true}).first().waitFor();
      }
      if(route==='login') {
        for(const type of ['email','password']) {
          const input=page.locator('input[type='+type+']');
          assert.ok(await input.isEditable());
          await input.click();
          assert.ok(await input.evaluate(el=>document.activeElement===el));
        }
        assert.ok(await page.locator('form button.primary').isDisabled());
      }
      if(route==='product-design') {
        await page.waitForURL(root);
        await page.locator('.design-grid .design-card').first().waitFor();
      } else assert.equal(new URL(page.url()).pathname,base+route);
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
    }
    assert.deepEqual(errors,[]);
    console.log('Pages navigation, refresh, assets and service worker passed at '+width+'px');
    await page.close();
  }
} finally {
  await browser.close();
  server?.close();
}
