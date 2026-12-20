import assert from 'node:assert/strict';
import express from 'express';
import { once } from 'node:events';
import { chromium } from '@playwright/test';

const base='/Clothing-Design-Collation-App/';
const server=process.env.PAGES_URL ? null : express().use(base,express.static('dist-pages')).listen(0,'127.0.0.1');
if(server) await once(server,'listening');
const root=process.env.PAGES_URL || 'http://127.0.0.1:'+server.address().port+base;
const browser=await chromium.launch({executablePath:process.env.TEST_CHROME||undefined});
try {
  for(const width of [375,1440]) {
    const page=await browser.newPage({viewport:{width,height:840}});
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
      if(route==='login') assert.equal(await page.locator('input[type=password]').isDisabled(),true);
      assert.equal(new URL(page.url()).pathname,base+route);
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
