import {devices,webkit} from '@playwright/test';
import { readFileSync as readMail } from 'node:fs';
import { test, expect } from '@playwright/test';

const pages=['/bulk','/categories','/categories/category-1','/design/1706831','/bulk/150091','/cart','/packages','/notifications','/orders','/downloads','/reviews','/favourites','/login','/register','/forgot-password','/reset-password','/privacy','/terms','/contact','/rate','/how-to-use','/telegram','/wallet','/profile','/delete-account','/admin','/payment/success','/payment/failure','/payment/cancelled','/payment/pending'];
const mainLinks=['Home','Favourite Designs'];
const viewports=[
  [320,740,2],[360,800,2],[375,812,2],[390,844,2],[425,900,2],[768,1024,3],[1023,768,3],
  [1024,900,4],[1366,900,5],[1440,1050,5],[1920,1080,5],
];
test.describe('Home catalog',()=>{
  test.use({serviceWorkers:'block'});
  test('Home lists the entire catalog and opens product details',async({page})=>{
    await page.setViewportSize({width:1100,height:900});
    const catalog=await (await page.request.get('/api/catalog')).json();
    const category={...catalog.categories[0],id:'new-browser-category',name:'Newly added category'};
    const product={...catalog.products[0],id:'new-browser-design',name:'Newly added design',category:category.id};
    const nav=page.getByRole('navigation',{name:'Main navigation'});
    await Promise.all([page.waitForResponse('**/api/catalog'),page.goto('/')]);
    await page.route('**/api/catalog',route=>route.fulfill({json:{...catalog,categories:[...catalog.categories,category],products:[...catalog.products,product]}}));
    await expect(nav.getByRole('link')).toHaveText(mainLinks);
    const homeNav=nav.getByRole('link',{name:'Home',exact:true});
    await nav.getByRole('link',{name:'Favourite Designs'}).click();
    await homeNav.click();
    await expect(homeNav).toHaveAttribute('aria-current','page');
    await expect(page.locator('a[href*="product-design"]')).toHaveCount(0);
    const categoryOptions=page.getByRole('region',{name:'Categories'});
    const allDesigns=categoryOptions.getByRole('button',{name:'All Designs',exact:true});
    await expect(allDesigns).toHaveAttribute('aria-pressed','true');
    await expect(categoryOptions.getByRole('button')).toHaveCount(catalog.categories.length+2);
    const cards=page.locator('.design-card');
    await expect(cards).toHaveCount(catalog.products.length+catalog.bulk.length+1);
    const urls=await cards.locator('.card-image').evaluateAll(links=>links.map(link=>link.getAttribute('href')));
    expect(urls.sort()).toEqual([...catalog.products,product,...catalog.bulk].map(design=>(design.items?'/bulk/':'/design/')+encodeURIComponent(design.id)).sort());
    const newCard=cards.filter({hasText:product.name});
    await expect(newCard.locator('img')).toHaveAttribute('src',product.image);
    await expect(newCard.locator('.card-caption')).toContainText(product.format);
    const newCategory=categoryOptions.getByRole('button',{name:category.name,exact:true});
    await expect(newCategory.locator('img')).toHaveAttribute('src',category.image);
    await newCategory.click();
    await expect(newCategory).toHaveAttribute('aria-pressed','true');
    await expect(page).toHaveURL('/?category='+category.id);
    await expect(cards).toHaveCount(1);
    await expect(newCard).toBeVisible();
    await allDesigns.click();
    await expect(cards).toHaveCount(catalog.products.length+catalog.bulk.length+1);
    await newCard.locator('.card-image').click();
    await expect(page).toHaveURL('/design/'+product.id);
    await expect(page.getByRole('heading',{name:product.name,exact:true})).toBeVisible();
    await expect(homeNav).toHaveAttribute('aria-current','page');
  });
  test('Home ranks products by sales and combines all five filters with categories',async({page})=>{
    await page.setViewportSize({width:1280,height:900});
    const catalog=await (await page.request.get('/api/catalog')).json();
    const [recent,bestseller]=catalog.products;
    const weekly=catalog.products.find(product=>product.category===recent.category&&product.id!==recent.id);
    const bestsellerPack=catalog.bulk.find(pack=>pack.category!==recent.category);
    const products=catalog.products.map(product=>product.id===recent.id?{...product,createdAt:'2026-01-01T00:00:00Z'}:product);
    await page.route('**/api/catalog',route=>route.fulfill({json:{...catalog,products}}));
    await page.route('**/api/storefront',route=>route.fulfill({json:{metrics:{
      [recent.id]:{sold:2,favourites:7},[bestseller.id]:{sold:22,weekly:4},[weekly.id]:{sold:9,weekly:3},[bestsellerPack.id]:{sold:23},
    }}}));
    await page.goto('/');
    await expect(page.locator('.design-grid .card-image')).toHaveCount(products.length+catalog.bulk.length);
    await page.getByRole('group',{name:'Product filters'}).getByRole('button',{name:'Top Selling'}).click();
    await expect(page.locator('.card-image').first()).toHaveAttribute('href','/bulk/'+bestsellerPack.id);
    await page.getByRole('navigation',{name:'Main navigation'}).getByRole('link',{name:'Home',exact:true}).click();
    const filters=page.getByRole('group',{name:'Product filters'});
    await expect(filters.getByRole('button')).toHaveText(['Top Selling','This Week','New Arrivals','Customer Favourites','Latest Collections']);
    await expect(filters.locator('[aria-pressed="true"]')).toHaveCount(0);
    const cards=page.locator('.design-grid .card-image');
    const firstDesign=id=>expect(cards.first()).toHaveAttribute('href','/design/'+id);
    await expect(cards).toHaveCount(products.length+catalog.bulk.length);
    await filters.getByRole('button',{name:'Top Selling'}).click();
    await expect(cards.first()).toHaveAttribute('href','/bulk/'+bestsellerPack.id);
    const selectedCategory=catalog.categories.find(category=>category.id===recent.category);
    await page.getByRole('region',{name:'Categories'}).getByRole('button',{name:selectedCategory.name,exact:true}).click();
    await firstDesign(weekly.id);
    await filters.getByRole('button',{name:'This Week'}).click();
    await expect(cards).toHaveCount(1);
    await firstDesign(weekly.id);
    await filters.getByRole('button',{name:'New Arrivals'}).click();
    await firstDesign(recent.id);
    await filters.getByRole('button',{name:'Customer Favourites'}).click();
    await expect(cards).toHaveCount(1);
    await firstDesign(recent.id);
    const collections=filters.getByRole('button',{name:'Latest Collections'});
    await collections.click();
    await expect(collections).toHaveAttribute('aria-pressed','true');
    expect(await cards.evaluateAll(links=>links.map(link=>link.getAttribute('href')).sort())).toEqual(catalog.bulk.filter(pack=>pack.category===selectedCategory.id).map(pack=>'/bulk/'+pack.id).sort());
    await collections.click();
    await expect(cards).toHaveCount([...products,...catalog.bulk].filter(product=>product.category===selectedCategory.id).length);
    await page.setViewportSize({width:320,height:740});
    expect(await filters.evaluate(row=>row.scrollWidth>row.clientWidth)).toBeTruthy();
    expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  });
});
test('old catalog links preserve search and filters with the service worker active',async({page})=>{
  await page.goto('/');
  await page.evaluate(()=>navigator.serviceWorker.ready.then(()=>true));
  const query='?q=1706831&category=category-1&filter=new';
  const response=await page.request.get('/product-design/'+query,{maxRedirects:0});
  expect(response.status()).toBe(308);
  expect(response.headers().location).toBe('/'+query);
  await page.goto('/product-design/'+query+'#designs');
  await expect(page).toHaveURL('/'+query+'#designs');
  expect(await page.evaluate(()=>!!navigator.serviceWorker.controller)).toBe(true);
  await expect(page.locator('.design-card')).toHaveCount(1);
  await expect(page.locator('.design-card')).toContainText('1706831');
  await expect(page.locator('a[href*="product-design"]')).toHaveCount(0);
  const footer=page.locator('footer');
  for(const [label,filter] of [['Top Selling','popular'],['Latest Collections','collections'],['New Arrivals','new']]){
    await footer.getByRole('link',{name:label,exact:true}).click();
    await expect(page).toHaveURL('/?filter='+filter);
    await expect(page.getByRole('button',{name:label,exact:true})).toHaveAttribute('aria-pressed','true');
    await expect.poll(()=>page.evaluate(()=>window.scrollY)).toBe(0);
  }
});

test('legacy category links open the merged catalog with mobile filters and product actions',async({page})=>{
  await page.setViewportSize({width:320,height:740});
  const category='category-1';
  const catalog=await (await page.request.get('/api/catalog')).json();
  await page.goto('/categories/'+category);
  await expect(page).toHaveURL('/?category='+category);
  const section=page.getByRole('region',{name:'Categories'});
  await expect(section.getByRole('button',{name:catalog.categories.find(item=>item.id===category).name})).toHaveAttribute('aria-pressed','true');
  const row=section.locator('.product-category-row');
  expect(await row.evaluate(element=>element.scrollWidth>element.clientWidth)).toBeTruthy();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  const cards=page.locator('.design-card');
  await expect(cards).toHaveCount([...catalog.products,...catalog.bulk].filter(design=>design.category===category).length);
  await expect(page.locator('.design-grid')).toHaveCSS('grid-template-columns',/^\S+ \S+$/);
  expect((await row.boundingBox()).y).toBeLessThan((await cards.first().boundingBox()).y);
  const card=cards.filter({has:page.locator('.card-image[href="/design/1706831"]')});
  await card.getByRole('button',{name:/Save .+ to favourites/}).click();
  await expect(card.getByRole('button',{name:/Remove .+ from favourites/})).toBeVisible();
  await card.getByRole('button',{name:'Add to Cart'}).click();
  await expect(card.getByRole('link',{name:'View Cart'})).toHaveAttribute('href','/cart');
  await card.getByRole('button',{name:'Buy Now'}).click();
  await expect(page).toHaveURL('/login?next=%2F%3Fcategory%3D'+category);
});
test('search supports name, design ID, category, format, clearing and Escape',async({page})=>{
  await page.goto('/');
  const openSearch=page.getByRole('button',{name:'Open search'});
  await openSearch.click();
  const dialog=page.getByRole('dialog',{name:'Search Designs'});
  await expect(dialog.getByRole('textbox')).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(openSearch).toBeFocused();
  const sample=page.locator('.card-image[href="/design/1706831"]');
  for (const term of ['Heritage Floral Neckline','1706831','PATCH DESIGN','EMB']) {
    await openSearch.click();
    const input=dialog.getByRole('textbox');
    await input.fill(term);
    await input.press('Enter');
    await expect(dialog).toBeHidden();
    await expect(sample).toBeVisible();
  }
  const search=page.getByRole('main').getByRole('search');
  await search.getByRole('textbox').fill('no-matching-design-id');
  await search.getByRole('textbox').press('Enter');
  await expect(page.getByRole('heading',{name:'No designs found'})).toBeVisible();
  await search.getByRole('button',{name:'Clear search'}).click();
  await expect(page).toHaveURL('/designs');
  await expect(sample).toBeVisible();
});

test('guest favourites sync across tabs and merge into a persistent signed-in session',async({page,context})=>{
  test.skip(!process.env.TEST_MANAGED_SERVER,'Uses an isolated customer account.');
  const second=await context.newPage();
  try {
    await second.goto('/favourites');
    await expect(second.getByRole('heading',{name:'No Favourite Designs Yet'})).toBeVisible();
    await page.goto('/design/1706831');
    await page.getByRole('button',{name:'Add favourite'}).click();
    await expect(second.locator('.card-image[href="/design/1706831"]')).toBeVisible();
    await page.goto('/register?next=%2Ffavourites');
    await page.getByLabel('Full name').fill('Session Check');
    await page.getByLabel('Email',{exact:true}).fill('session-browser@example.test');
    await page.getByLabel('Password',{exact:true}).fill('session-check-password');
    await page.getByRole('button',{name:'Create account',exact:true}).click();
    await expect(page.locator('.card-image[href="/design/1706831"]')).toBeVisible();
    await page.reload();
    await expect(page).toHaveURL('/');
    await page.getByRole('button',{name:'Open menu'}).click();
    const menu=page.getByRole('dialog',{name:'Account menu'});
    await expect(menu.getByRole('heading',{name:'Session Check'})).toBeVisible();
    await menu.getByRole('button',{name:'Logout',exact:true}).click();
    await expect(menu).toBeHidden();
    await page.goto('/favourites');
    await expect(page.getByRole('heading',{name:'No Favourite Designs Yet'})).toBeVisible();
    await page.goto('/login?next=%2Ffavourites');
    await page.getByLabel('Email',{exact:true}).fill('session-browser@example.test');
    await page.getByLabel('Password',{exact:true}).fill('session-check-password');
    await page.getByRole('button',{name:'Sign in',exact:true}).click();
    await expect(page.locator('.card-image[href="/design/1706831"]')).toBeVisible();
  } finally { await second.close(); }
});

test.describe('checkout status screens',()=>{
  test.use({serviceWorkers:'block'});
  test('pending verification survives refresh and a dismissal shows cancellation',async({page})=>{
    test.skip(!process.env.TEST_MANAGED_SERVER,'Uses isolated accounts and a mocked Razorpay checkout.');
    const registration=await page.request.post('/api/auth/register',{data:{name:'Gateway UI',email:'gateway-ui@example.test',password:'gateway-test-password'}});
    expect(registration.ok()).toBeTruthy();
    const catalog=await (await page.request.get('/api/catalog')).json();
    const reference='a'.repeat(32);
    let paid=false;
    await page.route('**/api/catalog',route=>route.fulfill({json:{...catalog,payment:'test'}}));
    await page.route('**/api/payments',route=>route.fulfill({json:{id:reference,key:'rzp_test_fixture',order:'order_fixture',amount:22500}}));
    await page.route('**/api/payments/'+reference+'/verify',route=>route.fulfill({status:202,json:{pending:true}}));
    await page.route('**/api/payments/'+reference,route=>route.fulfill({json:{status:paid?'paid':'pending'}}));
    await page.addInitScript(()=>{
      window.Razorpay=class {
        constructor(options){this.options=options;}
        on(){}
        open(){
          if(sessionStorage.getItem('cancel-checkout')) this.options.modal.ondismiss();
          else void this.options.handler({});
        }
      };
    });
    const buy=async()=>{
      await page.goto('/design/1706831');
      await page.getByRole('button',{name:/Buy Design/}).click();
      await page.getByRole('button',{name:'Test UPI or card payment'}).click();
    };
    await buy();
    await expect(page).toHaveURL('/payment/pending?ref='+reference);
    await page.reload();
    await expect(page.getByRole('heading',{name:'Payment pending'})).toBeVisible();
    paid=true;
    await expect(page.getByRole('heading',{name:'Payment successful'})).toBeVisible({timeout:9000});
    await page.evaluate(()=>sessionStorage.setItem('cancel-checkout','true'));
    await buy();
    await expect(page.getByRole('heading',{name:'Payment cancelled'})).toBeVisible();
  });
});

test('Favourite Designs keeps saved products after refresh and removes them with the heart',async({page})=>{
  await page.setViewportSize({width:320,height:740});
  await page.goto('/downloads');
  await expect(page).toHaveURL('/favourites');
  await expect(page.getByText('Your saved embroidery designs, all in one place.')).toBeVisible();
  await expect(page.getByRole('heading',{name:'No Favourite Designs Yet'})).toBeVisible();
  await expect(page.locator('.empty-icon .lucide-heart')).toBeVisible();
  await page.getByRole('link',{name:'Explore Designs'}).click();
  await expect(page).toHaveURL('/');
  await page.locator('.card-image[href="/design/1706831"]').click();
  await page.getByRole('button',{name:'Add favourite'}).click();
  await expect(page.getByRole('button',{name:'Remove favourite'})).toBeVisible();
  await page.goBack();
  const mobileFavourites=page.getByRole('navigation',{name:'Mobile navigation'}).getByRole('link',{name:'Favourite Designs'});
  await mobileFavourites.click();
  await expect(mobileFavourites).toHaveAttribute('aria-current','page');
  const savedDesign=page.locator('.card-image[href="/design/1706831"]');
  await expect(savedDesign).toBeVisible();
  await page.reload();
  await expect(page).toHaveURL('/');
  await page.setViewportSize({width:1280,height:820});
  const desktopFavourites=page.getByRole('navigation',{name:'Main navigation'}).getByRole('link',{name:'Favourite Designs'});
  await desktopFavourites.click();
  await expect(desktopFavourites).toHaveAttribute('aria-current','page');
  await expect(savedDesign).toBeVisible();
  await page.getByRole('button',{name:/Remove .+ from favourites/}).click();
  await expect(page.getByRole('heading',{name:'No Favourite Designs Yet'})).toBeVisible();
  await page.reload();
  await expect(page).toHaveURL('/');
  await desktopFavourites.click();
  await expect(page.getByRole('heading',{name:'No Favourite Designs Yet'})).toBeVisible();
});
test('the hamburger precedes the logo and the existing sidebar slides open',async({page})=>{
  await page.emulateMedia({reducedMotion:'no-preference'});
  for (const width of [300,320,1440]) {
    await page.setViewportSize({width,height:820});
    await page.goto('/design/1706831');
    const header=page.getByRole('banner');
    const menu=header.getByRole('button',{name:'Open menu'});
    const left=await header.locator('.topbar-left').boundingBox();
    const logo=await header.locator('.topbar-logo').boundingBox();
    const icon=await menu.locator('svg').boundingBox();
    expect(icon.x).toBe(left.x);
    expect(logo.x+logo.width).toBe(left.x+left.width);
    expect(icon.width).toBe(24);
    expect(icon.height).toBe(24);
    expect(logo.x-icon.x-icon.width).toBeCloseTo(16,0);
    expect(icon.y+icon.height/2).toBeCloseTo(logo.y+logo.height/2,0);
    const actions=await header.locator('.topbar-actions').boundingBox();
    expect(logo.x+logo.width).toBeLessThanOrEqual(actions.x);
    expect(actions.x+actions.width).toBeLessThanOrEqual(width);
    const drawer=page.locator('#account-menu');
    const pauseEntry=await page.addStyleTag({content:'.drawer[open] { animation-play-state: paused; }'});
    await menu.click();
    await expect(page.getByRole('dialog',{name:'Account menu'})).toBeVisible();
    await expect.poll(async()=>(await drawer.boundingBox()).x).toBeLessThan(0);
    await pauseEntry.evaluate(element=>element.remove());
    await expect.poll(async()=>(await drawer.boundingBox()).x).toBe(0);
    await page.keyboard.press('Escape');
    await expect(drawer).toBeHidden();
    await expect(menu).toBeFocused();
  }
});
test('My Balance shows real wallet activity, filters it, and keeps the sidebar in sync',async({page,browser})=>{
  test.skip(!process.env.TEST_MANAGED_SERVER,'Uses the isolated wallet and administrator.');
  await page.setViewportSize({width:320,height:800});
  await page.goto('/');
  const paymentCard=page.getByRole('link',{name:/Payment Options/});
  await expect(paymentCard).toHaveCSS('cursor','pointer');
  await paymentCard.locator('svg').click();
  await expect(page).toHaveURL('/wallet');
  await expect(page.getByRole('dialog',{name:'Account menu'})).toBeHidden();
  await expect(page.getByRole('link',{name:'Sign in',exact:true})).toHaveAttribute('href','/login?next=%2Fwallet');
  const created=await page.request.post('/api/auth/register',{data:{name:'Wallet Customer',email:'wallet-browser@example.com',password:'wallet-test-password'}});
  expect(created.ok()).toBeTruthy();
  const {id}=await created.json();
  await page.setViewportSize({width:1280,height:900});
  await page.goto('/');
  await paymentCard.getByText('Pay online or use your design credits.').click();
  await expect(page).toHaveURL('/wallet');
  await expect(page.getByRole('dialog',{name:'Account menu'})).toBeHidden();
  const balance=page.getByRole('region',{name:'Wallet balance'});
  await expect(balance).toContainText('₹0.00');
  await expect(balance).toContainText('Wallet Customer');
  await expect(balance).toContainText(id);
  await expect(page.getByRole('heading',{name:'No Transactions Yet'})).toBeVisible();
  await expect(balance.getByRole('link',{name:'Add Balance'})).toHaveAttribute('href','/packages');
  const admin=await browser.newContext({baseURL:new URL(page.url()).origin});
  try {
    expect((await admin.request.post('/api/auth/login',{data:{email:'browser-admin@mahalaxmi.test',password:'browser-admin-test-password'}})).ok()).toBeTruthy();
    expect((await admin.request.patch('/api/admin/users/'+id,{data:{adjustment:500,description:'Wallet balance added'}})).ok()).toBeTruthy();
    await page.goto('/design/1706831');
    await page.getByRole('button',{name:/Buy Design/}).click();
    await page.getByRole('button',{name:'Pay with wallet'}).click();
    await expect(page.getByRole('heading',{name:'Payment successful'})).toBeVisible();
    expect((await admin.request.patch('/api/admin/users/'+id,{data:{adjustment:25,description:'Refund for design'}})).ok()).toBeTruthy();
    await page.goto('/wallet');
    await expect(balance).toContainText('₹300.00');
    const table=page.getByRole('table',{name:'Wallet transactions'});
    await expect(table.getByRole('row')).toHaveCount(4);
    await expect(table.getByText('Heritage Floral Neckline')).toBeVisible();
    await expect(table.getByText('−₹225.00')).toBeVisible();
    await expect(table.getByText('+₹25.00')).toBeVisible();
    await page.getByLabel('Transaction type').selectOption('refund');
    await expect(table.getByRole('row')).toHaveCount(2);
    await page.getByLabel('Search by Transaction ID').fill('no-such-transaction');
    await expect(page.getByRole('heading',{name:'No Matching Transactions'})).toBeVisible();
    await page.getByRole('button',{name:'Clear filters'}).click();
    await page.getByLabel('From',{exact:true}).fill('2000-01-01');
    await page.getByLabel('To',{exact:true}).fill('2000-12-31');
    await expect(page.getByRole('heading',{name:'No Matching Transactions'})).toBeVisible();
    await page.getByRole('button',{name:'Clear filters'}).click();
    await page.setViewportSize({width:320,height:800});
    expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
    await page.setViewportSize({width:1280,height:900});
    await expect(table.getByRole('columnheader',{name:'Remaining balance'})).toBeVisible();
    await page.reload();
    await page.getByRole('button',{name:'Open menu'}).click();
    const menu=page.getByRole('dialog',{name:'Account menu'});
    await expect(menu.getByRole('link',{name:/Wallet balance/})).toContainText('₹300.00');
    await menu.getByRole('link',{name:'My Balance',exact:true}).click();
    await expect(table.getByText('Heritage Floral Neckline')).toBeVisible();
  } finally {
    await admin.close();
  }
});
test('cart quantities and rupee totals update when products are removed',async({page})=>{
  await page.setViewportSize({width:375,height:812});
  await page.goto('/');
  for (const id of ['1706831','1310789']) {
    const card=page.locator('.design-card').filter({has:page.locator('.card-image[href="/design/'+id+'"]')});
    await card.getByRole('button',{name:'Add to Cart'}).click();
    await expect(card.getByRole('link',{name:'View Cart'})).toBeVisible();
  }
  await page.getByRole('link',{name:'Shopping cart, 2 items'}).click();
  const bill=page.locator('.billing-total');
  await expect(bill).toContainText('₹475.00');
  await page.getByRole('button',{name:'Remove Heritage Floral Neckline'}).click();
  await expect(page.getByRole('link',{name:'Shopping cart, 1 item'})).toBeVisible();
  await expect(bill).toContainText('₹250.00');
  await page.reload();
  await page.getByRole('link',{name:'Shopping cart, 1 item'}).click();
  await expect(bill).toContainText('₹250.00');
  await page.getByRole('button',{name:'Remove Gulab Vine'}).click();
  await expect(page.getByRole('link',{name:'Shopping cart, 0 items'})).toBeVisible();
  await expect(page.getByRole('heading',{name:'Your cart is empty'})).toBeVisible();
  await expect(page.getByRole('button',{name:'Checkout'})).toBeDisabled();
});
test('My Orders prompts guests to sign in',async({page})=>{
  await page.setViewportSize({width:320,height:740});
  await page.goto('/');
  await page.getByRole('button',{name:'Open menu'}).click();
  const orders=page.getByRole('dialog',{name:'Account menu'}).getByRole('link',{name:'My Orders'});
  await expect(orders.locator('.lucide-shopping-bag')).toBeVisible();
  await orders.click();
  await expect(page.getByRole('heading',{name:'My Orders'})).toBeVisible();
  await expect(page.getByText('View and manage your purchased designs.')).toBeVisible();
  await expect(page.getByRole('heading',{name:'No Orders Yet'})).toBeVisible();
  await expect(page.getByText('Your purchased designs will appear here.')).toBeVisible();
  await expect(page.locator('.empty-icon .lucide-shopping-bag')).toBeVisible();
  await page.getByRole('link',{name:'Sign In',exact:true}).click();
  await expect(page).toHaveURL('/login?next=%2Forders');
});
test('header actions open search, cart, and notifications on mobile',async({page})=>{
  await page.setViewportSize({width:320,height:740});
  await page.goto('/');
  const header=page.getByRole('banner');
  const search=header.getByRole('button',{name:'Open search'});
  const cart=header.getByRole('link',{name:/^Shopping cart/});
  const notifications=header.getByRole('link',{name:/^Notifications/});
  await expect(cart.locator('.count')).toHaveCount(0);
  await search.click();
  const panel=page.getByRole('dialog',{name:'Search Designs'});
  const input=panel.getByRole('textbox',{name:'Search designs'});
  await expect(input).toBeFocused();
  await input.fill('1706831 EMB');
  await input.press('Enter');
  await expect(panel).toBeHidden();
  await page.locator('.card-image').click();
  await page.getByRole('button',{name:'Add to cart'}).click();
  await expect(cart.locator('.count')).toHaveText('1');
  await cart.click();
  await expect(page).toHaveURL('/cart');
  await expect(notifications.locator('.count')).toBeVisible();
  await notifications.click();
  await expect(page.getByRole('heading',{name:'Notifications'})).toBeVisible();
  await page.getByRole('button',{name:'Mark all read'}).click();
  await expect(notifications.locator('.count')).toHaveCount(0);
  await header.getByRole('button',{name:'Open menu'}).click();
  await page.getByRole('link',{name:'Sign in / Register'}).click();
  await expect(page.getByRole('link',{name:'Create account'})).toBeVisible();
});
test('refresh returns to the homepage while direct links still open',async({page})=>{
  await page.goto('/contact?source=help#help-contact-title');
  await expect(page.getByRole('heading',{name:'Help / Contact',exact:true})).toBeVisible();
  await page.reload();
  await expect(page).toHaveURL('/');
  await expect(page.getByRole('heading',{name:'Products',exact:true})).toBeVisible();
  await page.locator('footer').getByRole('link',{name:'Help & Contact',exact:true}).click();
  await expect(page).toHaveURL('/contact');
  await expect(page.getByRole('heading',{name:'Help / Contact',exact:true})).toBeVisible();
  await page.reload();
  await expect(page).toHaveURL('/');
  await expect(page.getByRole('heading',{name:'Products',exact:true})).toBeVisible();
  await page.evaluate(()=>window.scrollTo(0,document.body.scrollHeight));
  await expect.poll(()=>page.evaluate(()=>window.scrollY)).toBeGreaterThan(0);
  await page.reload();
  await expect.poll(()=>page.evaluate(()=>window.scrollY)).toBe(0);
});
test('contact form submits a message to the admin dashboard',async({page})=>{
  test.skip(!process.env.TEST_MANAGED_SERVER,'Uses the isolated browser test database and administrator.');
  await page.setViewportSize({width:390,height:844});
  await page.goto('/contact');
  await expect(page.getByRole('heading',{level:2})).toHaveText(['How to use','Contact information']);
  await expect(page.getByRole('region',{name:'How to use'}).getByRole('paragraph')).toHaveCount(3);
  expect((await page.request.get('/api/admin/contact-messages')).status()).toBe(401);
  const form=page.getByRole('form',{name:'Contact support'});
  const name=form.getByRole('textbox',{name:'Name',exact:true});
  const email=form.getByRole('textbox',{name:'Email',exact:true});
  await expect(page.locator('html')).toHaveCSS('background-color','rgb(243, 251, 230)');
  await expect(name).toHaveCSS('background-color','rgb(199, 233, 165)');
  await expect(form.getByRole('button',{name:'Submit'})).toHaveCSS('background-color','rgb(27, 59, 26)');
  expect((await email.boundingBox()).y).toBeGreaterThan((await name.boundingBox()).y);
  await page.setViewportSize({width:1000,height:800});
  expect((await email.boundingBox()).y).toEqual((await name.boundingBox()).y);
  await name.fill('Support Test');
  await email.fill('support-test@example.com');
  await form.getByRole('textbox',{name:'Phone (optional)'}).fill('+91 98765 43210');
  const comment='Can you help with this design?';
  await form.getByRole('textbox',{name:'Comment'}).fill(comment);
  await form.getByRole('button',{name:'Submit'}).click();
  await expect(form.getByRole('status')).toHaveText('Your message was sent.');
  await expect(name).toHaveValue('');
  await page.goto('/login?next=%2Fadmin');
  await page.getByLabel('Email',{exact:true}).fill('browser-admin@mahalaxmi.test');
  await page.getByLabel('Password',{exact:true}).fill('browser-admin-test-password');
  await page.getByRole('button',{name:'Sign in',exact:true}).click();
  await page.getByRole('button',{name:'Contact messages'}).click();
  await expect(page.getByText(comment,{exact:true})).toBeVisible();
  await expect(page.getByRole('link',{name:'support-test@example.com'})).toBeVisible();
});
test('expired recovery at the site URL stays on reset and clears the fragment',async({page})=>{
  await page.goto('/#error=access_denied&error_code=otp_expired');
  await expect(page).toHaveURL('/reset-password');
  await expect(page.getByRole('alert')).toContainText('expired');
  await page.reload();
  await expect(page).toHaveURL('/reset-password');
  await page.getByRole('link',{name:'Resend reset link'}).click();
  await page.getByRole('link',{name:'Back to sign in'}).click();
  await expect(page).toHaveURL('/login');
});

test('forgot password is reachable from sign in',async({browser,baseURL})=>{
  test.skip(!process.env.TEST_MAIL_FILE,'Requires isolated test mailbox');
  const device=process.env.RECOVERY_DEVICE||'Pixel 7';
  const engine=device==='iPhone 13'?await webkit.launch({executablePath:webkit.executablePath()}):browser;
  const context=await engine.newContext({...devices[device],baseURL});
  try {
  const page=await context.newPage();
  const email='browser-recovery@example.com';
  const signup=await page.request.post('/api/auth/register',{data:{name:'Recovery',email,password:'original-password'}});
  expect(signup.ok()).toBeTruthy();
  await page.request.post('/api/auth/logout');
  await page.setViewportSize({width:375,height:760});
  await page.goto('/login?next=%2Fdownloads');
  await page.getByRole('link',{name:'Forgot password?'}).click();
  await expect(page.getByRole('link',{name:'Back to sign in'})).toHaveAttribute('href','/login?next=%2Fdownloads');
  const address=page.getByLabel('Email',{exact:true});
  await address.fill('bad@example');
  await page.getByRole('button',{name:'Send reset link'}).click();
  await expect(page.getByRole('alert')).toContainText('valid email');
  await address.fill(email);
  await page.getByRole('button',{name:'Send reset link'}).click();
  await expect(page.getByText('If an account exists for that email',{exact:false})).toBeVisible();
  await expect(page.getByRole('button',{name:/Resend in/})).toBeDisabled();
  const {link}=JSON.parse(readMail(process.env.TEST_MAIL_FILE,'utf8').trim());
  const callback='https://mtanish-marketplace.onrender.com/reset-password';
  expect(link.split('#')[0]).toBe(callback);
  expect(link).toContain('type=recovery');
  const local=link.replace(callback,new URL(page.url()).origin+'/reset-password');
  await page.evaluate(()=>navigator.serviceWorker.ready.then(()=>true));
  await page.goto(local);
  expect(await page.evaluate(()=>!!navigator.serviceWorker.controller)).toBe(true);
  await expect(page).toHaveURL('/reset-password');
  await page.getByRole('button',{name:'Show new password'}).click();
  await expect(page.getByLabel('New password',{exact:true})).toHaveAttribute('type','text');
  await page.getByRole('button',{name:'Hide new password'}).click();
  await page.getByLabel('New password',{exact:true}).fill('replacement-password');
  await page.getByLabel('Confirm new password',{exact:true}).fill('different-password');
  await page.getByRole('button',{name:'Update password'}).click();
  await expect(page.getByRole('alert')).toHaveText('The passwords must match.');
  await page.getByLabel('Confirm new password',{exact:true}).fill('replacement-password');
  await page.getByRole('button',{name:'Update password'}).click();
  await expect(page.getByText('Your password was updated.',{exact:false})).toBeVisible();
  await expect(page).toHaveURL('/login');
  await expect(page.getByRole('heading',{name:'Welcome back'})).toBeVisible();
  await page.setViewportSize({width:1280,height:800});
  await page.getByLabel('Email',{exact:true}).fill(email);
  await page.getByLabel('Password',{exact:true}).fill('replacement-password');
  await page.getByRole('button',{name:'Sign in',exact:true}).click();
  await expect(page).toHaveURL('/');
  await page.goto(local);
  await page.getByLabel('New password',{exact:true}).fill('another-password');
  await page.getByLabel('Confirm new password',{exact:true}).fill('another-password');
  await page.getByRole('button',{name:'Update password'}).click();
  await expect(page.getByRole('alert')).toContainText('already used');
  await page.getByRole('link',{name:'Resend reset link'}).click();
  await expect(page).toHaveURL('/forgot-password');
  } finally {
    await context.close();
    if(engine!==browser)await engine.close();
  }
});
for (const [width,height,columns] of viewports) {
  const name=String(width);
  test(name+' renders the storefront and all supporting pages',async({page})=>{
    test.setTimeout(60000);
    await page.emulateMedia({reducedMotion:'reduce'});
    await page.setViewportSize({width,height});
    const errors=[];
    page.on('pageerror',error=>errors.push(error.message));
    page.on('console',entry=>{if(entry.type()==='error') errors.push(entry.text());});
    page.on('response',response=>{
      if(response.request().resourceType()==='image'&&response.status()>=400) errors.push('Image failed: '+response.url());
    });
    await page.goto('/');
    await expect(page).toHaveTitle('M Tanish');
    await expect(page.locator('a[href*="product-design"]')).toHaveCount(0);
    const primary=page.locator(width<1024?'.bottom-nav':'.desktop-nav');
    const widths=await primary.locator('a').evaluateAll(links=>links.map(link=>link.getBoundingClientRect().width));
    expect(widths).toHaveLength(2);
    expect(widths[0]).toBeCloseTo(widths[1],0);
    await expect(page.locator('main').getByRole('search')).toBeVisible();
    await expect(page.getByRole('group',{name:'Product filters'})).toBeVisible();
    await expect(page.locator('.editorial-home,.carousel,.service-grid,.featured-card,.home-reviews,.quick-wrap')).toHaveCount(0);
    const catalog=await (await page.request.get('/api/catalog')).json();
    const headerLogo=page.locator('.topbar-brand img');
    await expect(headerLogo).toHaveAttribute('alt','M Tanish');
    await expect(headerLogo).toHaveJSProperty('naturalWidth',2172);
    await expect(page.locator('.topbar-brand')).toHaveText('');
    await expect(page.locator('img[src="/media/m-tanish-logo-transparent.png"]')).toHaveCount(1);
    expect(Math.round((await page.locator('.topbar-logo').boundingBox()).width)).toBe(width<1024?112:150);
    const header=page.getByRole('banner');
    await expect(header.locator('a[href="/login"], a[href="/register"]')).toHaveCount(0);
    const actions=header.locator('.topbar-actions');
    const icons=actions.locator('svg');
    await expect(actions.locator('button, a').nth(0)).toHaveAccessibleName('Open search');
    await expect(actions.locator('button, a').nth(1)).toHaveAccessibleName(/^Shopping cart/);
    await expect(actions.locator('button, a').nth(2)).toHaveAccessibleName(/^Notifications/);
    const iconBounds=await icons.evaluateAll(elements=>elements.map(icon=>icon.getBoundingClientRect().toJSON()));
    expect(iconBounds).toHaveLength(3);
    expect(iconBounds.map(icon=>[icon.width,icon.height])).toEqual([[24,24],[24,24],[24,24]]);
    expect(iconBounds.map(icon=>icon.y)).toEqual([iconBounds[0].y,iconBounds[0].y,iconBounds[0].y]);
    expect(iconBounds[1].left-iconBounds[0].right).toBeCloseTo(20,0);
    expect(iconBounds[2].left-iconBounds[1].right).toBeCloseTo(20,0);
    await expect(page.getByRole('heading',{name:'Products',exact:true})).toBeVisible();
    await expect(page.locator('.design-card')).toHaveCount(catalog.products.length+catalog.bulk.length);
    const grid=await page.locator('.design-grid').evaluate(el=>getComputedStyle(el).gridTemplateColumns.split(' ').length);
    expect(grid).toBe(columns);
    await page.locator('.design-card img').first().scrollIntoViewIfNeeded();
    await expect(page.locator('.design-card img').first()).toHaveJSProperty('complete',true);
    await page.evaluate(()=>window.scrollTo(0,0));
    expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width+1);
    await page.screenshot({path:'test-results/home-'+name+'.png',animations:'disabled'});
    if (width<1024) {
      const nav=page.getByRole('navigation',{name:'Mobile navigation'});
      await expect(page.locator('.editorial-footer')).toBeHidden();
      await expect(page.locator('.newsletter')).toBeHidden();
      await page.evaluate(()=>window.scrollTo(0,document.documentElement.scrollHeight));
      const gap=await page.evaluate(()=>document.querySelector('.bottom-nav').getBoundingClientRect().top-
        document.querySelector('.design-grid').getBoundingClientRect().bottom);
      expect(gap).toBeGreaterThanOrEqual(10);
      await expect(nav).toBeVisible();
      const original=await nav.boundingBox();
      const iconPositions=()=>nav.locator('a svg').evaluateAll(icons=>icons.map(icon=>icon.getBoundingClientRect().x));
      const positions=await iconPositions();
      await expect(nav.locator('a')).toHaveCount(mainLinks.length);
      expect(await nav.getByRole('link').evaluateAll(links=>links.map(link=>link.getAttribute('aria-label')))).toEqual(mainLinks);
      await expect(nav).toHaveText('');
      for (const label of ['Favourite Designs','Home']) {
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
      await expect(page.locator('.newsletter')).toBeVisible();
      await expect(page.locator('.editorial-footer')).toBeVisible();
      await expect(page.locator('.footer-about .brand')).toHaveText('M Tanish');
      const nav=page.getByRole('navigation',{name:'Main navigation'});
      await expect(nav.getByRole('link')).toHaveText(mainLinks);
      const left=await header.locator('.topbar-left').boundingBox();
      const menu=await nav.boundingBox();
      expect(left.x+left.width).toBeLessThanOrEqual(menu.x);
      expect(menu.x+menu.width/2).toBeCloseTo(width/2,0);
      expect(menu.x+menu.width).toBeLessThanOrEqual((await actions.boundingBox()).x);
    }
    await page.getByRole('button',{name:'Open menu'}).click();
    await expect(page.getByRole('dialog',{name:'Account menu'})).toBeVisible();
    await expect(page.locator('.drawer-profile .brand')).toHaveText('M Tanish');
    await expect(page.locator('.drawer-scroll').getByRole('link')).toHaveText(['Home','My Balance','My Orders','Help/Contact','Delete Account']);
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
  await page.getByRole('button',{name:'Open search'}).click();
  const search=page.getByRole('dialog',{name:'Search Designs'}).getByRole('textbox',{name:'Search designs'});
  await search.fill('1706831 EMB');
  await search.press('Enter');
  await expect(page.locator('.design-card')).toHaveCount(1);
  await page.locator('.card-image').click();
  await page.getByRole('button',{name:'Zoom product image'}).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.getByRole('button',{name:'Close',exact:true}).click();
  await page.getByRole('button',{name:'Add favourite'}).click();
  await page.getByRole('button',{name:'Add to cart'}).click();
  await page.getByRole('link',{name:'Shopping cart, 1 item'}).click();
  await expect(page.getByText('₹225.00')).toBeVisible();
  await page.getByRole('button',{name:'Checkout'}).click();
  await page.getByRole('link',{name:'Create account'}).click();
  await page.getByLabel('Full name').fill('Browser Tester');
  await page.getByLabel('Email').fill('browser-'+Date.now()+'@mahalaxmi.test');
  await page.getByLabel('Password').fill('browser-test-password');
  await page.getByRole('button',{name:'Create account'}).click();
  await page.getByRole('button',{name:'Simulate failed payment'}).click();
  await expect(page.getByRole('heading',{name:'Payment unsuccessful'})).toBeVisible();
  await page.getByRole('link',{name:'Check my orders'}).click();
  await expect(page.getByRole('heading',{name:'No Orders Yet'})).toBeVisible();
  await expect(page.getByRole('link',{name:'Explore Designs',exact:true})).toHaveAttribute('href','/');
  await page.getByRole('link',{name:'Shopping cart, 1 item'}).click();
  await page.getByRole('button',{name:'Checkout'}).click();
  await page.getByRole('button',{name:'Simulate successful payment'}).click();
  await expect(page.getByRole('heading',{name:'Payment successful'})).toBeVisible();
  await page.getByRole('link',{name:'View Downloads'}).click();
  await expect(page).toHaveURL('/orders');
  await expect(page.getByRole('heading',{name:'My Orders'})).toBeVisible();
  await expect(page.getByRole('heading',{name:'Heritage Floral Neckline'})).toBeVisible();
  await expect(page.getByText('Demo payment verified')).toBeVisible();
  await expect(page.locator('.purchase-card time')).toHaveAttribute('datetime',/^\d{4}-\d{2}-\d{2}T/);
  await expect(page.locator('.purchase-card')).toContainText('₹225.00');
  await page.getByRole('button',{name:'View Details'}).click();
  const orderDetails=page.getByRole('dialog',{name:'Heritage Floral Neckline'});
  await expect(orderDetails.getByText('1706831',{exact:true})).toBeVisible();
  await expect(orderDetails.getByText('Order ID',{exact:true})).toBeVisible();
  await expect(orderDetails.getByText('EMB',{exact:true})).toBeVisible();
  await orderDetails.getByRole('button',{name:'Close',exact:true}).click();
  const downloadDesign=page.getByRole('link',{name:'Download Design',exact:true});
  const downloaded=page.waitForEvent('download');
  await downloadDesign.click();
  expect((await downloaded).suggestedFilename()).toBe('M Tanish-1706831-demo.zip');
  await page.getByRole('navigation',{name:'Mobile navigation'}).getByRole('link',{name:'Favourite Designs'}).click();
  await expect(page.locator('.card-image[href="/design/1706831"]')).toBeVisible();
  await page.getByRole('button',{name:'Open menu'}).click();
  await page.getByRole('dialog',{name:'Account menu'}).getByRole('link',{name:'My Orders'}).click();
  const downloadedAgain=page.waitForEvent('download');
  await downloadDesign.click();
  expect((await downloadedAgain).suggestedFilename()).toBe('M Tanish-1706831-demo.zip');
  await page.goto('/packages');
  await page.getByRole('button',{name:'Buy Now'}).first().click();
  await page.getByRole('button',{name:'Simulate successful payment'}).click();
  await page.getByRole('link',{name:'View Packages'}).click();
  await expect(page.getByText('10 credits remaining')).toBeVisible();
  await page.goto('/design/1310789');
  await page.getByRole('button',{name:/Buy Design/}).click();
  await page.getByRole('button',{name:'Redeem 1 design credit'}).click();
  await expect(page.getByRole('heading',{name:'Payment successful'})).toBeVisible();
  await page.getByRole('link',{name:'View Downloads'}).click();
  const purchasedDesigns=page.locator('.purchase-card h2');
  await expect(purchasedDesigns).toHaveText(['Gulab Vine','Heritage Floral Neckline']);
  await page.reload();
  await expect(page).toHaveURL('/');
  await page.getByRole('button',{name:'Open menu'}).click();
  await page.getByRole('dialog',{name:'Account menu'}).getByRole('link',{name:'My Orders'}).click();
  await expect(purchasedDesigns).toHaveText(['Gulab Vine','Heritage Floral Neckline']);
  await page.goto('/packages');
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
    for (const [path,title] of [['/profile','My Profile'],['/wallet','My Balance'],['/orders','My Orders'],['/favourites','Favourite Designs'],['/packages','Buy Package'],['/delete-account','Delete Account']]) {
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

test('desktop newsletter clears the last product row as the catalog changes',async({page})=>{
  const catalog=await (await page.request.get('/api/catalog')).json();
  let products=catalog.products;
  await page.route('**/api/catalog',route=>route.fulfill({json:{...catalog,products}}));
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.goto('/');
  const cards=page.locator('.design-grid .design-card');
  await expect(cards).toHaveCount(products.length+catalog.bulk.length);
  await page.locator('#launch-screen').waitFor({state:'detached'});
  for(const width of [1024,1120,1269,1270,1440,1920]){
    await page.setViewportSize({width,height:900});
    for(const count of [catalog.products.length-1,catalog.products.length]){
      products=catalog.products.slice(0,count);
      await page.evaluate(()=>window.dispatchEvent(new Event('focus')));
      await expect(cards).toHaveCount(count+catalog.bulk.length);
      await cards.last().evaluate(card=>card.scrollIntoView({block:'center'}));
      const clearance=await cards.evaluateAll(items=>{
        const top=document.querySelector('.newsletter').getBoundingClientRect().top;
        return top-Math.max(...items.map(card=>card.getBoundingClientRect().bottom));
      });
      expect(clearance,'gap at '+width+'px').toBeGreaterThanOrEqual(50);
      const lastRow=cards.locator('.product-card-actions button:enabled');
      await lastRow.last().click({trial:true});
    }
  }
});

test('Home refreshes additions, edits and removals on focus',async({page})=>{
  const catalog=await (await page.request.get('/api/catalog')).json();
  let products=catalog.products;
  await page.route('**/api/catalog',route=>route.fulfill({json:{...catalog,products}}));
  await page.goto('/');
  const cards=page.locator('.design-card');
  await expect(cards).toHaveCount(catalog.products.length+catalog.bulk.length);
  const extra={...products[0],id:'focus-check',name:'Added design'};
  const card=cards.filter({hasText:extra.id});
  const sync=()=>page.evaluate(()=>window.dispatchEvent(new Event('focus')));
  products=[...catalog.products,extra];
  await sync();
  await expect(card).toContainText(extra.name);
  products=[...catalog.products,{...extra,name:'Edited design'}];
  await sync();
  await expect(card).toContainText('Edited design');
  products=catalog.products;
  await sync();
  await expect(card).toHaveCount(0);
});

test('Legacy catalog link opens Home with the same card order, details and actions',async({page})=>{
  const catalog=await (await page.request.get('/api/catalog')).json();
  const cards=page.locator('.design-card');
  const snapshot=async()=>{
    await expect(cards).toHaveCount(catalog.products.length+catalog.bulk.length);
    return cards.evaluateAll(items=>items.map(card=>[card.textContent,card.querySelector('a').pathname,
      ...Array.from(card.querySelectorAll('img'),img=>img.src)]));
  };
  await page.goto('/product-design');
  await expect(page).toHaveURL('/');
  const expected=await snapshot();
  await page.goto('/');
  expect(await snapshot()).toEqual(expected);
  await page.getByRole('combobox',{name:'Sort designs'}).selectOption('low');
  const prices=await page.locator('.card-price').allTextContents();
  const amounts=prices.map(text=>Number(text.replace(/[^0-9.]/g,'')));
  expect(amounts).toEqual([...amounts].sort((a,b)=>a-b));
  await page.locator('.category-card').nth(1).click();
  const input=page.locator('main').getByRole('textbox',{name:'Search designs'});
  await input.fill('1706831');
  await input.press('Enter');
  await expect(page).toHaveURL('/?category=category-1&q=1706831');
  await expect(cards).toHaveCount(1);
  await cards.locator('.card-image').click();
  await expect(page).toHaveURL('/design/1706831');
  await page.goto('/');
  const first=cards.filter({hasText:'1706831'});
  await first.getByRole('button',{name:'Add to Cart'}).click();
  await expect(first.getByRole('link',{name:'View Cart'})).toHaveAttribute('href','/cart');
  await first.getByRole('button',{name:'Buy Now'}).click();
  await expect(page).toHaveURL(/\/login/);
});

test('homepage search, favourites, QR, share and newsletter work',async({page,context,baseURL})=>{
  await page.setViewportSize({width:1440,height:1050});
  await context.grantPermissions(['clipboard-read','clipboard-write']);
  await page.addInitScript(()=>Object.defineProperty(navigator,'share',{value:undefined}));
  await page.goto('/');
  await page.getByRole('button',{name:'Open search'}).click();
  await page.getByRole('dialog').getByRole('textbox',{name:'Search designs'}).fill('1706831');
  await page.getByRole('dialog').getByRole('textbox',{name:'Search designs'}).press('Enter');
  await expect(page.locator('.design-card')).toHaveCount(1);
  await page.goto('/');
  await expect(page.locator('[title="QR code for design 1706831"] svg')).toBeVisible();
  await page.getByRole('button',{name:'Share design 1706831'}).click();
  await expect.poll(()=>page.evaluate(()=>navigator.clipboard.readText())).toBe(baseURL+'/design/1706831');
  const card=page.locator('.design-card').filter({hasText:'1706831'});
  await card.getByRole('button',{name:/Save .+ to favourites/}).click();
  await expect(card.getByRole('button',{name:/Remove .+ from favourites/})).toBeVisible();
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
