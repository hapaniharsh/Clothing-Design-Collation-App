import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { createHash, createHmac, randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { resolve } from 'node:path';
import { createServer } from 'node:net';
import { DatabaseSync } from 'node:sqlite';
import pg from 'pg';
import { setTimeout as delay } from 'node:timers/promises';

const postgresTestUrl = process.env.TEST_POSTGRES_URL;
const testStorage = process.env.TEST_STORAGE === 'mock';

async function launchServer(directory,options={},mock='') {
  const listener=createServer();
  await new Promise((done)=>listener.listen(0,'127.0.0.1',done));
  const port=listener.address().port;
  await new Promise((done)=>listener.close(done));
  const origin='http://127.0.0.1:'+port;
  const env={...process.env,SUPABASE_DATABASE_URL:'',SUPABASE_STORAGE_BUCKET:'',PORT:String(port),HOST:'127.0.0.1',DATA_DIR:directory,DEMO_PAYMENTS:'true',ADMIN_EMAIL:'admin@mahalaxmi.test',ADMIN_PASSWORD:'admin-test-password',RAZORPAY_KEY_ID:'',RAZORPAY_KEY_SECRET:'',RAZORPAY_WEBHOOK_SECRET:'',APP_ORIGIN:origin,RESEND_API_KEY:'',PASSWORD_RESET_FROM:'',...options};
  const child=spawn(process.execPath,['--import','data:text/javascript,'+encodeURIComponent(mock),'server/index.mjs'],{env,stdio:['ignore','pipe','pipe']});
  let output='';
  child.stderr.on('data',data=>{output+=data;});
  try {
    await new Promise((done,reject)=>{
      const timer=setTimeout(()=>reject(new Error('Server startup timed out '+output)),12000);
      child.stdout.on('data',data=>{if(String(data).includes('is running')){clearTimeout(timer);done();}});
      child.on('exit',()=>{clearTimeout(timer);reject(new Error('Server stopped '+output));});
      child.once('error',error=>{clearTimeout(timer);reject(error);});
    });
  } catch(error) {
    await stopServer(child);
    throw error;
  }
  return {child,origin};
}
async function stopServer(child) {
  if(child?.pid&&child.exitCode===null&&!child.signalCode) await new Promise(done=>{child.once('exit',done);child.kill();});
}
let child, origin, directory;
before(async()=>{
  mkdirSync('data',{recursive:true});
  directory=mkdtempSync(resolve('data','test-'));
  const mailMock=`
    import { appendFileSync } from 'node:fs';
    import { resolve } from 'node:path';
    const fetchOriginal = globalThis.fetch;

    const objects = new Map();
    globalThis.fetch = async (url,options) => {
      if (url === 'https://api.resend.com/emails') {
        appendFileSync(resolve(process.env.DATA_DIR,'reset-mail.jsonl'),options.body+'\\n');
        return new Response(null,{status:200});
      }
      const {origin,pathname} = new URL(url);
      if (origin !== 'https://storage-fixture.test') return fetchOriginal(url,options);
      if (new Headers(options.headers).get('apikey') !== 'test-storage-secret') return Response.json({message:'Unauthorized'},{status:401});
      if (pathname === '/storage/v1/bucket/test-files') return Response.json({id:'test-files',public:false});
      const prefix = '/storage/v1/object/test-files';
      if (options.method === 'DELETE' && pathname === prefix) {
        for (const key of JSON.parse(options.body).prefixes) objects.delete(key);
        return Response.json([]);
      }
      if (!pathname.startsWith(prefix+'/')) throw new Error('Unexpected test storage endpoint');
      const key = pathname.slice(prefix.length+1);
      if (options.method === 'POST') {
        objects.set(key,options.body);
        return Response.json({Key:'test-files/'+key});
      }
      const data = objects.get(key);
      return data ? new Response(data) : Response.json({code:'NoSuchKey',message:'Missing test object'},{status:404});
    };
  `;
  const storage = testStorage ? {
    SUPABASE_URL:'https://storage-fixture.test',SUPABASE_SECRET_KEY:'test-storage-secret',SUPABASE_STORAGE_BUCKET:'test-files'
  } : {};
  ({child,origin}=await launchServer(directory,{...storage,SUPABASE_DATABASE_URL:postgresTestUrl ?? '',RESEND_API_KEY:'test-only',PASSWORD_RESET_FROM:'accounts@mahalaxmi.test'},mailMock));
});
after(async()=>{
  await stopServer(child);
  if(directory) rmSync(directory,{recursive:true,force:true});
});
function session(base=origin) {
  let cookie='';
  return async(path,{method='GET',body,status=200,headers={}}={})=>{
    const isForm=body instanceof FormData;
    const response=await fetch(base+path,{method,headers:{cookie,...headers,...(body&&!isForm?{'Content-Type':'application/json'}:{})},body:body ? isForm ? body : JSON.stringify(body) : undefined});
    if(response.headers.has('set-cookie')) cookie=response.headers.get('set-cookie').split(';')[0];
    const copy=response.clone();
    assert.equal(response.status,status,await copy.text());
    return response;
  };
}
async function openFixtureDatabase() {
  if (postgresTestUrl) {
    const client = new pg.Client({connectionString:postgresTestUrl});
    await client.connect();
    await client.query('SET search_path TO mtanish_private');
    return {
      get:async (sql,...params)=>(await client.query(sql,params)).rows[0],
      run:(sql,...params)=>client.query(sql,params),
      close:()=>client.end()
    };
  }
  const db = new DatabaseSync(resolve(directory,'marketplace.sqlite'));
  return {
    get:(sql,...params)=>db.prepare(sql).get(...params),
    run:(sql,...params)=>db.prepare(sql.replace('$1','?')).run(...params),
    close:()=>db.close()
  };
}

const register={name:'Test Customer',email:'customer@mahalaxmi.test',password:'unique-test-password'};
test('payment capture and retries keep provider test orders private and fulfil them once',async()=>{
  const gatewayDirectory=mkdtempSync(resolve('data','test-gateway-'));
  const secret='local-gateway-test-secret',webhook='local-webhook-test-secret';
  const mock=`
    const originalFetch=globalThis.fetch;
    let order;
    globalThis.fetch=(url,options)=>{
      if(url==='https://api.razorpay.com/v1/orders') {
        const {amount,receipt}=JSON.parse(options.body);
        order={id:'order_'+receipt,amount,currency:'INR'};
        return Promise.resolve(Response.json(order));
      }
      if(url==='https://api.razorpay.com/v1/payments/pay_Authorized') {
        return Promise.resolve(Response.json({order_id:order.id,amount:order.amount,currency:'INR',status:'authorized'}));
      }
      if(String(url).startsWith('https://api.razorpay.com/')) throw new Error('Unexpected mocked provider request');
      return originalFetch(url,options);
    };
  `;
  let gatewayServer;
  try {
    gatewayServer=await launchServer(gatewayDirectory,{RAZORPAY_KEY_ID:'rzp_test_fixture',RAZORPAY_KEY_SECRET:secret,RAZORPAY_WEBHOOK_SECRET:webhook},mock);
    const customer=session(gatewayServer.origin),administrator=session(gatewayServer.origin),guest=session(gatewayServer.origin),other=session(gatewayServer.origin);
    await administrator('/api/auth/login',{method:'POST',body:{email:'admin@mahalaxmi.test',password:'admin-test-password'}});
    await customer('/api/auth/register',{method:'POST',body:register});
    await other('/api/auth/register',{method:'POST',body:{...register,email:'other@example.test'}});
    const listing=new FormData();
    listing.append('data',JSON.stringify({id:'gateway-design',name:'Gateway test design',category:'category-1',price:100,original:100,format:'DST'}));
    listing.append('image',new File([Buffer.from('not an image')],'fixture.png'));
    listing.append('original',new File([Buffer.from('private original')],'fixture.dst'));
    await administrator('/api/admin/catalog/products',{method:'POST',body:listing,status:400});
    listing.set('image',new File([readFileSync('public/icon-192.png')],'fixture.png'));
    await administrator('/api/admin/catalog/products',{method:'POST',body:listing});
    const payment=await (await customer('/api/payments',{method:'POST',body:{method:'razorpay',item:'gateway-design'}})).json();
    const repeated=await (await customer('/api/payments',{method:'POST',body:{method:'razorpay',item:'gateway-design'}})).json();
    assert.deepEqual(repeated,payment);
    await guest('/api/payments/'+payment.id,{status:401});
    await other('/api/payments/'+payment.id,{status:404});
    const signature=(key,value)=>createHmac('sha256',key).update(value).digest('hex');
    const verification={razorpay_order_id:payment.order,razorpay_payment_id:'pay_Authorized',razorpay_signature:signature(secret,payment.order+'|pay_Authorized')};
    const pending=await (await customer('/api/payments/'+payment.id+'/verify',{method:'POST',body:verification,status:202})).json();
    assert.equal(pending.pending,true);
    assert.deepEqual(await (await customer('/api/payments/'+payment.id)).json(),{status:'pending'});
    await customer('/api/download/gateway-design',{status:403});
    const event={event:'payment.captured',payload:{payment:{entity:{status:'captured',order_id:payment.order,amount:payment.amount,currency:'INR'}}}};
    const headers={'x-razorpay-signature':signature(webhook,JSON.stringify(event))};
    await guest('/api/webhooks/razorpay',{method:'POST',body:event,headers,status:204});
    await guest('/api/webhooks/razorpay',{method:'POST',body:event,headers,status:204});
    assert.deepEqual(await (await customer('/api/payments/'+payment.id)).json(),{status:'paid'});
    const account=await (await customer('/api/me')).json();
    assert.equal(account.orders.length,1);
    assert.equal(account.orders[0].source,'razorpay-test');
    await other('/api/download/gateway-design',{status:403});
    const download=await customer('/api/download/gateway-design');
    assert.match(download.headers.get('content-disposition'),/demo\.zip/);
    assert.equal(Buffer.from(await download.arrayBuffer()).includes('private original'),false);
  } finally {
    await stopServer(gatewayServer?.child);
    rmSync(gatewayDirectory,{recursive:true,force:true});
  }
});
test('password recovery emails a single-use link and revokes old sessions',async()=>{
  const guest=session(),customer=session();
  const email='recovery@mahalaxmi.test';
  const forgot=email=>guest('/api/auth/forgot-password',{method:'POST',body:{email},status:204});
  const password='replacement-test-password';
  const reset=(token,status)=>guest('/api/auth/reset-password',{method:'POST',body:{token,password},status});
  const mailFile=resolve(directory,'reset-mail.jsonl');
  const messages=()=>existsSync(mailFile) ? readFileSync(mailFile,'utf8').trim().split('\n').filter(Boolean).map(line=>JSON.parse(line)) : [];
  const waitForMail=async index=>{
    const deadline=Date.now()+3000;
    while(Date.now()<deadline) {
      const mail=messages()[index];
      if(mail) return mail;
      await delay(25);
    }
    assert.fail('Timed out waiting for the password reset email');
  };

  await customer('/api/auth/register',{method:'POST',body:{...register,email}});
  assert.equal(await (await forgot('unknown@mahalaxmi.test')).text(),'');
  assert.deepEqual(messages(),[]);
  assert.equal(await (await forgot(email)).text(),'');
  const mail=await waitForMail(0);
  await forgot(email);
  assert.equal(messages().length,1);
  assert.deepEqual(mail.to,[email]);
  const link=new URL(mail.text.split('\n\n')[1]);
  assert.equal(link.origin,origin);
  assert.equal(link.pathname,'/reset-password');
  assert.equal(link.search,'');
  const token=new URLSearchParams(link.hash.slice(1)).get('token');
  assert.match(token,/^[a-f0-9]{64}$/);

  const database=await openFixtureDatabase();
  try {
    const stored=await database.get('SELECT token,expires FROM password_resets');
    assert.equal(stored.token,createHash('sha256').update(token).digest('hex'));
    assert.ok(stored.expires>Date.now());
    await database.run('UPDATE password_resets SET expires=$1',Date.now()-1);
    await reset(token,400);
  } finally {
    await database.close();
  }
  await forgot(email);
  const freshLink=new URL((await waitForMail(1)).text.split('\n\n')[1]);
  const freshToken=new URLSearchParams(freshLink.hash.slice(1)).get('token');
  await reset(freshToken,204);
  await reset(freshToken,400);
  await customer('/api/profile',{method:'PATCH',body:{name:register.name},status:401});
  await guest('/api/auth/login',{method:'POST',body:{email,password:register.password},status:401});
  await guest('/api/auth/login',{method:'POST',body:{email,password}});
  await guest('/api/profile',{method:'DELETE',body:{password},status:204});
});
test('entitlement, demo payment, cart, ZIP, credits, admin and account flows',async()=>{
  const guest=session(),customer=session(),other=session(),administrator=session();
  const catalog=await (await guest('/api/catalog')).json();
  assert.equal(catalog.products[0].id,'1706831');
  assert.equal(catalog.payment,'demo');
  assert.ok(catalog.banners.length>=3);
  assert.ok(!('file' in catalog.products[0]));
  assert.equal(catalog.notifications.find(item=>item.id==='welcome').title,'Welcome to M Tanish');
  const database=await openFixtureDatabase();
  try {
    const legacyTitle='Welcome to Mahalaxmi Design';
    const query="SELECT data FROM catalog WHERE section='notifications' AND id='welcome'";
    const stored=JSON.parse((await database.get(query)).data);
    await database.run("UPDATE catalog SET data=$1 WHERE section='notifications' AND id='welcome'",JSON.stringify({...stored,title:legacyTitle}));
    const existing=await (await guest('/api/catalog')).json();
    assert.equal(existing.notifications.find(item=>item.id==='welcome').title,'Welcome to M Tanish');
    assert.equal(JSON.parse((await database.get(query)).data).title,legacyTitle);
  } finally {
    await database.close();
  }
  await guest('/api/download/1706831',{status:401});
  await guest('/api/auth/register',{method:'POST',body:register,headers:{origin:'https://different-origin.example'},status:403});
  await customer('/api/auth/register',{method:'POST',body:register});
  await other('/api/auth/register',{method:'POST',body:{...register,email:'another@mahalaxmi.test'}});
  await customer('/api/admin',{status:403});
  await customer('/api/download/1706831',{status:403});
  await customer('/api/lists/cart/1706831',{method:'PUT',body:{active:true},status:204});
  await customer('/api/lists/favourites/1706831',{method:'PUT',body:{active:true},status:204});
  await customer('/api/lists/read/launch',{method:'PUT',body:{active:true},status:204});
  const start=async body=>(await customer('/api/payments',{method:'POST',body})).json();
  const verify=async(order,result)=>(await customer('/api/payments/'+order.id+'/verify',{method:'POST',body:{result}})).json();
  const failed=await start({method:'demo'});
  assert.equal(failed.amount,22500);
  assert.equal((await verify(failed,'fail')).failed,true);
  await customer('/api/download/1706831',{status:403});
  const payment=await start({method:'demo'});
  await verify(payment,'success');
  await verify(payment,'success');
  await other('/api/download/1706831',{status:403});
  const purchased=await customer('/api/download/1706831');
  assert.match(purchased.headers.get('content-disposition'),/demo.zip/);
  const archive=Buffer.from(await purchased.arrayBuffer());
  assert.equal(archive.readUInt32LE(0),0x04034b50);
  assert.equal(archive.readUInt32LE(archive.length-22),0x06054b50);
  assert.ok(archive.includes('Sample-1706831.dst'));
  await verify(await start({method:'demo',packageId:'24'}),'success');
  await start({method:'credits',item:'1310789'});
  await customer('/api/download/1310789');
  const bulk=await start({method:'demo',item:'150091'});
  await verify(bulk,'success');
  const bulkArchive=Buffer.from(await (await customer('/api/download/150091')).arrayBuffer());
  assert.equal(bulkArchive.readUInt16LE(bulkArchive.length-12),5);
  const me=await (await customer('/api/me')).json();
  assert.equal(me.credits[0].remaining,9);
  assert.equal(me.orders.length,3);
  assert.equal(me.orders.find(order=>order.item==='1706831').downloaded,1);
  assert.deepEqual(me.cart,[]);
  assert.deepEqual(me.favourites,['1706831']);
  assert.deepEqual(me.read,['launch']);
  await administrator('/api/auth/login',{method:'POST',body:{email:'admin@mahalaxmi.test',password:'admin-test-password'}});
  await administrator('/api/admin/users/'+me.user.id,{method:'PATCH',body:{adjustment:500,description:'Test wallet credit'},status:204});
  await administrator('/api/admin/users/'+me.user.id,{method:'PATCH',body:{adjustment:-501,description:'Would overdraw test wallet'},status:400});
  assert.equal((await (await customer('/api/me')).json()).user.wallet,500);
  const upload=new FormData();
  upload.append('image',new File([readFileSync('public/icon-192.png')],'sample.png',{type:'image/png'}));
  upload.append('original',new File([Buffer.from('paid original')],'sample.dst',{type:'application/octet-stream'}));
  upload.append('data',JSON.stringify({id:'test123',name:'Uploaded design',original:200,price:150,format:'DST',type:'Test',category:'category-1'}));
  const uploaded = await (await administrator('/api/admin/catalog/products',{method:'POST',body:upload})).json();
  const image = await guest(uploaded.image);
  assert.equal(image.headers.get('content-type'),'image/png');
  assert.deepEqual(Buffer.from(await image.arrayBuffer()),readFileSync('public/icon-192.png'));
  if (testStorage) assert.equal(existsSync(resolve(directory,'images',uploaded.image.split('/').at(-1))),false);
  await customer('/api/download/test123',{status:403});
  const otherPayment=await (await other('/api/payments',{method:'POST',body:{method:'demo',item:'test123'}})).json();
  await other('/api/payments/'+otherPayment.id+'/verify',{method:'POST',body:{result:'success'}});
  const otherDownload=await other('/api/download/test123');
  assert.match(otherDownload.headers.get('content-disposition'),/demo.zip/);
  assert.equal(Buffer.from(await otherDownload.arrayBuffer()).includes('paid original'),false);
  const walletPurchase={method:'wallet',item:'test123',walletAttempt:randomUUID()};
  const [walletOrder,retry]=await Promise.all([start(walletPurchase),start(walletPurchase)]);
  assert.equal(retry.id,walletOrder.id);
  assert.equal(await (await customer('/api/download/test123')).text(),'paid original');
  await customer('/api/payments',{method:'POST',body:{method:'wallet',item:'150087',walletAttempt:randomUUID()},status:409});
  await administrator('/api/admin/users/'+me.user.id,{method:'PATCH',body:{adjustment:50,description:'Refund for wallet purchase'},status:204});
  const wallet=await (await customer('/api/me')).json();
  assert.equal(wallet.user.wallet,400);
  assert.deepEqual(wallet.walletTransactions.map(({kind,status,remainingBalance,productName})=>[kind,status,remainingBalance,productName]),[
    ['refund','successful',400,''],['purchase','failed',350,'Heritage Necklines'],
    ['purchase','successful',350,'Uploaded design'],['added','successful',500,'']
  ]);
  assert.equal(wallet.walletTransactions.filter(transaction=>transaction.id===walletOrder.id).length,1);
  assert.deepEqual((await (await other('/api/me')).json()).walletTransactions,[]);
  const review={rating:5,body:'The stitching turned out well on my hoop.'};
  await other('/api/reviews/test123',{method:'PUT',body:review,status:403});
  await customer('/api/reviews/1706831',{method:'PUT',body:review,status:403});
  await customer('/api/reviews/test123',{method:'PUT',body:review,status:204});
  const avatarUpload=new FormData();
  const avatarBytes=readFileSync('public/icon-192.png');
  avatarUpload.append('avatar',new File([avatarBytes],'avatar.png',{type:'image/png'}));
  await customer('/api/profile/avatar',{method:'PUT',body:avatarUpload,status:204});
  const reviews=await (await guest('/api/reviews')).json();
  assert.equal(reviews.length,1);
  assert.equal(reviews[0].body,review.body);
  assert.equal(reviews[0].email,undefined);
  const reviewAvatar=await guest(reviews[0].avatar);
  assert.equal(reviewAvatar.headers.get('content-type'),'image/png');
  assert.deepEqual(Buffer.from(await reviewAvatar.arrayBuffer()),avatarBytes);
  const storefront=await (await guest('/api/storefront')).json();
  assert.equal(storefront.metrics.test123.sold,1);
  assert.equal(storefront.metrics.test123.weekly,1);
  assert.equal(storefront.metrics.test123.rating,5);
  await guest('/api/newsletter',{method:'POST',body:{email:'missing-at-sign'},status:400});
  await guest('/api/newsletter',{method:'POST',body:{email:'News@mahalaxmi.test'},status:204});
  await guest('/api/newsletter',{method:'POST',body:{email:'news@mahalaxmi.test'},status:204});
  await guest('/api/admin/newsletter.csv',{status:401});
  const csv=await (await administrator('/api/admin/newsletter.csv')).text();
  assert.equal(csv.match(/news@mahalaxmi\.test/g).length,1);
  const report=await (await administrator('/api/admin')).json();
  assert.equal(report.report.customers,2);
  assert.equal(report.orders.length,5);
  assert.ok(report.catalog.products.some(item=>item.id==='test123'&&item.hasFile));
  const uploadedOrder=report.orders.find(item=>item.item==='test123'&&item.source==='wallet');
  await administrator('/api/admin/orders/'+uploadedOrder.id,{method:'PATCH',body:{revoked:true},status:204});
  await customer('/api/download/test123',{status:403});
  assert.deepEqual(await (await guest('/api/reviews')).json(),[]);
  await guest(reviews[0].avatar,{status:404});
  await administrator('/api/admin/orders/'+uploadedOrder.id,{method:'PATCH',body:{revoked:false},status:204});
  await customer('/api/profile/avatar',{method:'DELETE',status:204});
  await guest(reviews[0].avatar,{status:404});
  await customer('/api/download/test123');
  await customer('/api/profile',{method:'PATCH',body:{name:'Updated name',phone:'1234567890'},status:204});
  await customer('/api/auth/logout',{method:'POST',status:204});
  assert.equal(await (await customer('/api/me')).json(),null);
  await customer('/api/auth/login',{method:'POST',body:register});
  assert.equal((await (await customer('/api/me')).json()).user.name,'Updated name');
  const saveRecord=(section,record,files={},status=200)=>{
    const form=new FormData();
    form.append('data',JSON.stringify(record));
    for(const [name,file] of Object.entries(files)) form.append(name,file);
    return administrator('/api/admin/catalog/'+section,{method:'POST',body:form,status});
  };
  const photo=new File([avatarBytes],'fixture.png',{type:'image/png'});
  const bulkRecord={id:'fixture-bulk',name:'Fixture pack',category:'category-1',price:400,original:500,format:'ZIP',items:['1706831','1310789']};
  const bulkFiles={image:photo,original:new File([bulkArchive],'fixture.zip',{type:'application/zip'})};
  await saveRecord('bulk',{...bulkRecord,id:'test123'},bulkFiles,409);
  await saveRecord('bulk',bulkRecord,bulkFiles);
  await saveRecord('packages',{id:'fixture-package',name:'Fixture package',price:1000,quantity:10,months:3});
  await saveRecord('banners',{id:'fixture-banner',title:'Fixture banner',link:'/bulk'},{image:photo});
  await saveRecord('notifications',{id:'fixture-notice',title:'Fixture notice',link:'https://t.me/m_tanish_test'});
  await saveRecord('settings',{id:'company',editing:true,telegram:'https://t.me/m_tanish_test'},{image:photo});
  const updatedCatalog=await (await guest('/api/catalog')).json();
  assert.deepEqual(updatedCatalog.bulk.find(item=>item.id===bulkRecord.id).items,bulkRecord.items);
  assert.equal(updatedCatalog.packages.find(item=>item.id==='fixture-package').quantity,10);
  assert.equal(updatedCatalog.banners.find(item=>item.id==='fixture-banner').link,'/bulk');
  assert.equal(updatedCatalog.notifications.find(item=>item.id==='fixture-notice').link,updatedCatalog.settings[0].telegram);
  assert.match(updatedCatalog.settings[0].logo,/^\/uploads\//);
  for(const [section,record] of [['bulk','fixture-bulk'],['packages','fixture-package'],['banners','fixture-banner'],['notifications','fixture-notice']]) {
    await administrator('/api/admin/catalog/'+section+'/'+record,{method:'DELETE',status:204});
  }
  await customer('/api/profile',{method:'DELETE',body:{password:register.password},status:204});
  assert.equal(await (await customer('/api/me')).json(),null);
});


test('SQLite import preserves existing sessions, wallet, favourites and purchased downloads', {
  skip: !process.env.TEST_POSTGRES_IMPORT_URL
}, async () => {
  const target = process.env.TEST_POSTGRES_IMPORT_URL;
  const fixtureDirectory = mkdtempSync(resolve('data','test-import-'));
  const account = {...register,email:'migration@mahalaxmi.test'};
  let server;
  try {
    server = await launchServer(fixtureDirectory);
    const customer = session(server.origin);
    const administrator = session(server.origin);
    const registered = await customer('/api/auth/register',{method:'POST',body:account});
    const cookie = registered.headers.get('set-cookie').split(';')[0];
    const user = await registered.json();
    await administrator('/api/auth/login',{method:'POST',body:{email:'admin@mahalaxmi.test',password:'admin-test-password'}});
    await administrator('/api/admin/users/'+user.id,{method:'PATCH',body:{adjustment:500,description:'Migration test credit'},status:204});
    await customer('/api/lists/favourites/1706831',{method:'PUT',body:{active:true},status:204});
    await customer('/api/payments',{method:'POST',body:{method:'wallet',item:'1706831',walletAttempt:randomUUID()}});
    await stopServer(server.child);

    const command = ['server/setup-postgres.mjs','--from-sqlite',resolve(fixtureDirectory,'marketplace.sqlite')];
    const env = {...process.env,SUPABASE_DATABASE_URL:target};
    execFileSync(process.execPath,command,{env,stdio:'pipe'});
    assert.throws(()=>execFileSync(process.execPath,command,{env,stdio:'pipe'}),/requires an empty destination/);

    server = await launchServer(fixtureDirectory,{SUPABASE_DATABASE_URL:target});
    const restored = session(server.origin);
    const me = await (await restored('/api/me',{headers:{cookie}})).json();
    assert.equal(me.user.id,user.id);
    assert.equal(me.user.wallet,275);
    assert.deepEqual(me.favourites,['1706831']);
    assert.equal(me.orders[0].item,'1706831');
    assert.equal(me.walletTransactions.length,2);
    await restored('/api/auth/login',{method:'POST',body:{email:account.email,password:account.password}});
    const download = await restored('/api/download/1706831');
    assert.match(download.headers.get('content-disposition'),/demo.zip/);
  } finally {
    await stopServer(server?.child);
    rmSync(fixtureDirectory,{recursive:true,force:true});
  }
});
