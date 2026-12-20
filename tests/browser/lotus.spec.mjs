import { test, expect } from '@playwright/test';

test('Lotus gallery, favourites and wallet purchase with an isolated original file',async({page,request})=>{
  test.skip(!process.env.TEST_MANAGED_SERVER,'Requires the disposable test catalog.');
  test.setTimeout(60000);
  const name='Lotus Embroidery Kurti';
  const product=(await (await request.get('/api/catalog')).json()).products.filter(row=>row.id==='00001');
  expect(product).toHaveLength(1);
  expect(product[0]).toMatchObject({name,price:200,colour:'Black',embroideryColour:'Pink and Silver'});
  await page.setViewportSize({width:375,height:812});
  await page.goto('/product-design?q=%2300001');
  const card=page.locator('article').filter({hasText:name});
  await expect(card).toContainText('#00001');
  await expect(card).toContainText('₹200');
  await expect(card.locator('.card-image img')).toHaveCSS('object-fit','contain');
  await card.getByRole('button',{name:'Save '+name+' to favourites'}).click();
  await card.locator('.card-image').click();
  await expect(page.getByRole('button',{name:'Remove favourite'})).toBeVisible();
  await page.reload();
  await expect(page).toHaveURL('/design/00001');
  await expect(page.getByRole('heading',{name})).toBeVisible();
  await expect(page.getByRole('button',{name:'Remove favourite'})).toBeVisible();
  const hero=page.locator('.product-gallery .zoom-target');
  await hero.dispatchEvent('touchstart',{touches:[{identifier:1,clientX:240,clientY:120}]});
  await hero.dispatchEvent('touchend',{changedTouches:[{identifier:1,clientX:50,clientY:124}]});
  await expect(hero.locator('img')).toHaveAttribute('src',/kurti\.png$/);
  await page.getByRole('button',{name:'Model wearing the black kurti with palazzo pants'}).click();
  await expect(hero.locator('img')).toHaveAttribute('src',/palazzo\.png$/);
  await hero.click();
  const viewer=page.getByRole('dialog');
  await expect(viewer).toBeVisible();
  await viewer.getByRole('button',{name:'Zoom in'}).click();
  await expect(viewer).toContainText('2×');
  await viewer.getByRole('button',{name:'Zoom out'}).click();
  await viewer.getByRole('button',{name:'Next image'}).click();
  await expect(viewer.locator('img')).toHaveAttribute('src',/panel.png$/);
  await viewer.getByRole('button',{name:'Close'}).click();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(375);

  const buyer=await page.request.post('/api/auth/register',{data:{name:'Lotus buyer',email:'lotus-buyer@example.test',password:'lotus-test-password'}});
  const {id}=await buyer.json();
  expect((await request.post('/api/auth/login',{data:{email:'browser-admin@mahalaxmi.test',password:'browser-admin-test-password'}})).ok()).toBeTruthy();
  expect((await request.patch('/api/admin/users/'+id,{data:{adjustment:500,description:'Test credit'}})).ok()).toBeTruthy();
  const upload=await request.post('/api/admin/catalog/products',{multipart:{
    data:JSON.stringify({...product[0],editing:true,format:'DST'}),
    original:{name:'fixture.dst',mimeType:'application/octet-stream',buffer:Buffer.from('isolated test download')}
  }});
  expect(upload.ok()).toBeTruthy();
  await page.setViewportSize({width:1366,height:900});
  await page.goto('/product-design');
  await card.getByRole('button',{name:'Buy Now'}).click();
  await expect(page.getByRole('button',{name:'Pay with wallet'})).toBeVisible();
  await page.goto('/design/00001');
  await expect(page.locator('.gallery-strip img')).toHaveCount(3);
  await page.getByRole('button',{name:/Buy Design/}).click();
  await page.getByRole('button',{name:'Pay with wallet'}).click();
  await expect(page.getByRole('heading',{name:'Payment successful'})).toBeVisible();
  await page.goto('/wallet');
  await expect(page.getByRole('region',{name:'Wallet balance'})).toContainText('₹300.00');
  await page.goto('/orders');
  await expect(page.getByRole('heading',{name})).toBeVisible();
  await expect(page.locator('.purchase-card')).toContainText('#00001');
  expect(await (await page.request.get('/api/download/00001')).text()).toBe('isolated test download');
});
