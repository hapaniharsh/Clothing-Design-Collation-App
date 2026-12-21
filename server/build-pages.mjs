import { build } from 'vite';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import * as seeds from './catalog.mjs';
import { callbackPage } from './build-pages-callback.mjs';

const base='/Clothing-Design-Collation-App/';
const outDir='dist-pages';
const catalogOnly=process.argv.includes('--catalog-only');
const origin=catalogOnly ? '' : process.env.APP_ORIGIN?.trim().replace(/\/$/,'');
if(!catalogOnly && !origin) throw new Error('Set APP_ORIGIN to the hosted marketplace HTTPS origin. For local catalog tests use npm run build:catalog.');
if(origin && (!origin.startsWith('https://') || origin===new URL(base,'https://hapaniharsh.github.io').origin))
  throw new Error('APP_ORIGIN must point to a separate HTTPS marketplace host.');
const callback=origin && callbackPage(origin);
if(origin && process.argv.includes('--verify-host')) {
  const response=await fetch(origin+'/api/auth/readiness',{redirect:'error',signal:AbortSignal.timeout(90000)});
  const status=await response.json().catch(()=>null);
  if(!response.ok || status?.marketplaceOrigin!==origin)
    throw new Error('The hosted marketplace is not ready. Check the Render branch, Supabase configuration and secure cookies before publishing Pages.');
}
await build({base,define:{'import.meta.env.VITE_MARKETPLACE_ORIGIN':JSON.stringify(origin||'')},build:{outDir}});
const read=file=>readFileSync(outDir+'/'+file,'utf8');
const write=(file,data)=>writeFileSync(outDir+'/'+file,data);
// Upgrade already-open, disabled sign-in screens from the old Pages installation.
// Only the Pages build has this worker. Never reload a live marketplace form.
if(origin) write('sw.js',read('sw.js')+`
self.addEventListener('activate',event=>{
  event.waitUntil(self.clients.matchAll({type:'window',includeUncontrolled:true}).then(windows=>
    windows.forEach(client=>{
      const url=new URL(client.url);
      if(url.origin!==self.location.origin || !url.pathname.startsWith(base)) return;
      if(!['login','login/','register','register/'].includes(url.pathname.slice(base.length))) return;
      // The navigation fetch waits for activation. Never make activation wait for it.
      void client.navigate(client.url).catch(()=>undefined);
    })
  ));
});
`);

// Build from versioned public examples only. Never connect to a customer database.
const catalog={payment:'disabled'};
for(const [section,rows] of Object.entries(seeds)) {
  catalog[section]=rows.filter(row=>!row.hidden).map(({file,hidden,...row})=>{
    for(const key of ['image','preview']) {
      if(row[key]?.startsWith('/media/')) row[key]=base+row[key].slice(1);
    }
    if(row.gallery) row.gallery=row.gallery.map(photo=>({...photo,src:base+photo.src.slice(1)}));
    return row;
  });
}
write('catalog.json',JSON.stringify(catalog));
write('offline.html',read('offline.html').replaceAll('href="/','href="'+base));
const html=read('index.html');
const routes=[
  'designs','product-design','bulk','categories','orders','downloads','reviews','cart','packages',
  'notifications','favourites','login','register','forgot-password','reset-password','profile',
  'wallet','delete-account','telegram','privacy','terms','contact','rate','how-to-use','admin',
  'payment/success','payment/failure','payment/cancelled','payment/pending',
  ...catalog.categories.map(row=>'categories/'+row.id),
  ...catalog.products.map(row=>'design/'+row.id),
  ...catalog.bulk.map(row=>'bulk/'+row.id)
];
write('404.html',html);
for(const path of routes) {
  mkdirSync(outDir+'/'+path,{recursive:true});
  write(path+'/index.html',callback && path==='reset-password'?callback:html);
}
