import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';

test('the service worker refreshes artwork, retains versioned assets and bypasses private data',async()=>{
  const origin='https://marketplace.example';
  const stored=new Map();
  const handlers=new Map();
  let offline=false;
  let navigationCache;
  let artwork='updated artwork';
  const cache={
    match:async request=>stored.get(request.url)?.clone(),
    put:async(request,response)=>{stored.set(request.url,response.clone());},
  };
  runInNewContext(readFileSync('public/sw.js','utf8'),{
    self:{registration:{scope:origin+'/'},location:{origin},addEventListener:(name,handler)=>handlers.set(name,handler)},
    caches:{open:async()=>cache},
    fetch:async(request,options)=>{
      if(request.mode==='navigate') navigationCache=options?.cache;
      if(offline) throw new Error('Offline');
      return new Response(artwork);
    },
    Response,URL,
  });
  const fetchResource=path=>{
    let response;
    handlers.get('fetch')({request:new Request(origin+path),respondWith:result=>{response=result;}});
    return response;
  };
  const media='/media/banner.png';
  let navigation;
  handlers.get('fetch')({request:{url:origin+'/login',method:'GET',mode:'navigate'},respondWith:value=>{navigation=value;}});
  await navigation;
  assert.equal(navigationCache,'no-cache');
  const asset='/assets/app-fingerprint.js';
  stored.set(origin+media,new Response('stale artwork'));
  stored.set(origin+asset,new Response('cached asset'));
  assert.equal(await (await fetchResource(media)).text(),'updated artwork');
  assert.equal(await (await fetchResource(asset)).text(),'cached asset');
  artwork='newer artwork';
  assert.equal(await (await fetchResource(media)).text(),'newer artwork');
  offline=true;
  assert.equal(await (await fetchResource(media)).text(),'newer artwork');
  for(const path of ['/api/me','/api/download/1706831','/uploads/new.png']) assert.equal(fetchResource(path),undefined);
});
