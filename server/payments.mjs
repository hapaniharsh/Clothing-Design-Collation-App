import express from 'express';
import { createHmac } from 'node:crypto';
import { all, one, run, tx, find } from './database.mjs';
import { key, secret, webhookSecret, gateway, demo, gatewaySource } from './config.mjs';
import { now, id, hash, clean, fail, safeEqual, product, visible, publicItem } from './marketplace.mjs';
import { walletPaymentName } from './wallet.mjs';

const signed = (data, signature, key) => typeof signature === 'string' && safeEqual(createHmac('sha256',key).update(data).digest('hex'),signature);
async function hasPurchased(user, items) {
  for (const {id} of items) {
    if (await one('SELECT id FROM purchases WHERE user=? AND item=?',user,id)) return true;
  }
  return false;
}

function finishPayment(payment, method) {
  return tx(async () => {
    const current = await one('SELECT * FROM payments WHERE id=?',payment.id);
    if (current.status === 'paid') return current.id;
    if (current.status === 'failed') fail(409,'This payment is closed.');
    const account = current.user && await one('SELECT * FROM users WHERE id=?',current.user);
    if (!account) fail(409,'The customer account no longer exists.');
    const data = JSON.parse(current.data);
    let source = method;
    if (method !== 'razorpay' && method !== 'razorpay-test' && await hasPurchased(account.id,data.items)) {
      fail(409,'One or more designs have already been purchased.');
    }
    if (method === 'wallet') {
      if (account.wallet < current.amount) fail(409,'Insufficient wallet balance.');
      await run('UPDATE users SET wallet=wallet-? WHERE id=?',current.amount,account.id);
    }
    if (method === 'credits') {
      const credit = await one("SELECT * FROM entitlements WHERE user=? AND expires>? AND remaining>0 AND (source NOT IN ('demo','razorpay-test') OR source=?) ORDER BY CASE WHEN source IN ('demo','razorpay-test') THEN 1 ELSE 0 END, expires LIMIT 1",account.id,now(),demo ? 'demo' : gatewaySource === 'razorpay-test' ? 'razorpay-test' : '');
      if (!credit) fail(409,'No active design credits are available.');
      if (credit.source==='demo') source='credits-demo';
      if (credit.source==='razorpay-test') source='credits-test';
      await run('UPDATE entitlements SET remaining=remaining-1 WHERE id=?',credit.id);
    }
    if (data.package) {
      const expiry = new Date();
      const day = expiry.getUTCDate();
      expiry.setUTCDate(1);
      expiry.setUTCMonth(expiry.getUTCMonth()+data.package.months);
      const end = new Date(Date.UTC(expiry.getUTCFullYear(), expiry.getUTCMonth()+1, 0)).getUTCDate();
      expiry.setUTCDate(Math.min(day,end));
      await run('INSERT INTO entitlements (id,user,name,remaining,expires,source) VALUES (?,?,?,?,?,?)',id(),account.id,data.package.name,data.package.quantity,expiry.toISOString(),source);
    }
    for (const item of data.items) {
      await run('INSERT INTO purchases (id,user,item,title,image,format,source,amount,created) VALUES (?,?,?,?,?,?,?,?,?) ON CONFLICT(user,item) DO NOTHING',id(),account.id,item.id,item.name,item.image,item.format,source,method === 'credits' ? 0 : item.price,now());
      await run("DELETE FROM lists WHERE user=? AND kind='cart' AND item=?",account.id,item.id);
    }
    await run('INSERT INTO transactions (id,user,description,amount,method,date,product_name) VALUES (?,?,?,?,?,?,?)',
      method==='wallet' ? current.id : id(),account.id,data.package?.name || 'Design purchase',
      method==='credits' ? 0 : -current.amount,method,now(),method==='wallet' ? walletPaymentName(data) : '');
    await run("UPDATE payments SET status='paid' WHERE id=?",current.id);
    return current.id;
  });
}

export function registerPaymentWebhook(app) {
  app.post('/api/webhooks/razorpay',express.raw({type:'application/json',limit:'250kb'}),async (req,res) => {
    if (!gateway || !Buffer.isBuffer(req.body) || !signed(req.body,req.get('x-razorpay-signature'),webhookSecret)) fail(401,'Invalid webhook signature.');
    let event;
    try {event=JSON.parse(req.body);}
    catch {fail(400,'Invalid webhook payload.');}
    if (!event || typeof event !== 'object' || Array.isArray(event)) fail(400,'Invalid webhook payload.');
    const entity = event.payload?.payment?.entity;
    if (event.event === 'payment.captured' && entity?.status === 'captured') {
      const payment = await one('SELECT * FROM payments WHERE provider=?',entity.order_id);
      if (payment && entity.amount === payment.amount * 100 && entity.currency === 'INR') await finishPayment(payment,gatewaySource);
    }
    res.sendStatus(204);
  });
}

export function registerPayments(app,auth) {
  app.get('/api/payments/:id',auth,async (req,res)=>{
    const payment=await one('SELECT status FROM payments WHERE id=? AND user=?',req.params.id,req.user.id);
    if (!payment) fail(404,'Payment not found.');
    res.json({status:payment.status});
  });
  async function completeWalletPayment(payment, target, res) {
    if (JSON.parse(payment.data).walletTarget!==target) fail(409,'This payment reference belongs to a different checkout.');
    try { await finishPayment(payment,'wallet'); }
    catch (error) {
      await run("UPDATE payments SET status='failed' WHERE id=? AND status='pending'",payment.id);
      throw error;
    }
    return res.json({id:payment.id,amount:payment.amount*100});
  }
  async function razorpay(path,body) {
    const response = await fetch('https://api.razorpay.com/v1/' + path,{
      method:body ? 'POST' : 'GET',
      headers:{Authorization:'Basic '+Buffer.from(key+':'+secret).toString('base64'),'Content-Type':'application/json'},
      body:body ? JSON.stringify(body) : undefined,
      signal:AbortSignal.timeout(12000)
    }).catch(()=>null);
    if (!response?.ok) fail(502,'The payment provider could not complete this request.');
    return response.json();
  }
  app.post('/api/payments',auth,async (req,res)=>{
    const {method, packageId, walletAttempt} = req.body;
    if (!['demo','razorpay','wallet','credits'].includes(method)) fail(400,'Choose a payment method.');
    if (method==='demo' && !demo || method==='razorpay' && !gateway) fail(403,'This payment method is unavailable.');
    const walletTarget = method==='wallet' ? JSON.stringify([typeof req.body.item==='string'?req.body.item:null,typeof packageId==='string'?packageId:null]) : undefined;
    let paymentId = id();
    if (method==='wallet' && walletAttempt!==undefined) {
      if (typeof walletAttempt!=='string' || !/^[a-f0-9-]{36}$/.test(walletAttempt)) fail(400,'Invalid wallet payment reference.');
      paymentId = hash('wallet:'+req.user.id+':'+walletAttempt).slice(0,32);
      const prior = await one('SELECT * FROM payments WHERE id=? AND user=?',paymentId,req.user.id);
      if (prior) return completeWalletPayment(prior,walletTarget,res);
    }
    const plan = typeof packageId==='string' ? await find('packages',packageId) : null;
    if (packageId && !visible(plan)) fail(404,'Package not found.');
    const requested = typeof req.body.item === 'string' ? [req.body.item] : (await all("SELECT item FROM lists WHERE user=? AND kind='cart'",req.user.id)).map(row=>row.item);
    if (requested.length>100) fail(400,'Check out with up to 100 designs at a time.');
    const items = plan ? [] : await Promise.all(requested.map(async item => {
      const design=await product(item);
      if (!visible(design)) fail(409,'A design is unavailable. Update your cart.');
      if (!design.demo && !design.file) fail(409,'A design file is unavailable.');
      return publicItem(design);
    }));
    if (!plan && !items.length) fail(400,'Your cart is empty.');
    if (method==='credits' && (plan || items.length!==1 || items[0].format==='ZIP')) fail(400,'A credit can redeem one individual design.');
    const amount = plan?.price ?? items.reduce((sum,item)=>sum+item.price,0);
    if (!Number.isSafeInteger(amount) || amount<=0) fail(409,'The amount could not be calculated.');
    const payment = {id:paymentId,user:req.user.id,amount,data:JSON.stringify({package:plan,items,method,walletTarget}),status:'pending'};
    const existing = await tx(async () =>{
      const prior=await one('SELECT * FROM payments WHERE id=? AND user=?',payment.id,payment.user);
      if (prior) return prior;
      if (await hasPurchased(payment.user,items)) fail(409,'Remove previously purchased designs from your cart.');
      const pending=await all("SELECT * FROM payments WHERE user=? AND status='pending' AND date>? ORDER BY date DESC",payment.user,new Date(Date.now()-30*60000).toISOString());
      const requestedIds=new Set(items.map(item=>item.id));
      const related=pending.find(row=>{
        const previous=JSON.parse(row.data);
        return ['razorpay','wallet','credits'].includes(previous.method) && (plan ? previous.package?.id===plan.id : previous.items.some(item=>requestedIds.has(item.id)));
      });
      if (related) {
        if (method==='razorpay' && related.data===payment.data && related.provider) return related;
        fail(409,'A payment for these designs or this package is already pending. Check your orders before trying again.');
      }
      await run('INSERT INTO payments VALUES (?,?,?,?,?,?,?)',payment.id,payment.user,payment.data,payment.amount,null,'pending',now());
      return null;
    });
    if (method==='wallet') return completeWalletPayment(existing??payment,walletTarget,res);
    if (existing) return res.json({id:existing.id,key,order:existing.provider,amount:existing.amount*100});
    let provider = null;
    if (method==='razorpay') {
      try {
        provider = (await razorpay('orders',{amount:amount*100,currency:'INR',receipt:payment.id})).id;
        if(typeof provider!=='string'||!provider) fail(502,'The payment provider returned an invalid order.');
        await run('UPDATE payments SET provider=? WHERE id=?',provider,payment.id);
      } catch (error) {
        await run("UPDATE payments SET status='failed' WHERE id=?",payment.id);
        throw error;
      }
    }
    if (method==='credits') {
      try { await finishPayment(payment,method); }
      catch (error) {
        await run("UPDATE payments SET status='failed' WHERE id=? AND status='pending'",payment.id);
        throw error;
      }
    }
    res.json({id:payment.id,key:provider ? key : undefined,order:provider,amount:amount*100});
  });
  app.post('/api/payments/:id/verify',auth,async (req,res)=>{
    const payment = await one('SELECT * FROM payments WHERE id=? AND user=?',req.params.id,req.user.id);
    if (!payment) fail(404,'Payment not found.');
    const info = JSON.parse(payment.data);
    if (payment.status==='paid') return res.json({id:payment.id});
    if (payment.status!=='pending') fail(409,'This payment is closed.');
    if (demo && info.method==='demo') {
      if (req.body.result==='fail') {
        const failed=(await run("UPDATE payments SET status='failed' WHERE id=? AND status='pending'",payment.id)).changes;
        return res.json({id:payment.id,failed:Boolean(failed)});
      }
      if (req.body.result!=='success') fail(400,'Choose a demonstration result.');
      await finishPayment(payment,'demo');
    } else if (gateway && info.method==='razorpay') {
      const paymentId=clean(req.body.razorpay_payment_id);
      if (!/^pay_[a-zA-Z0-9]+$/.test(paymentId) || req.body.razorpay_order_id!==payment.provider || !signed(payment.provider+'|'+paymentId,req.body.razorpay_signature,secret)) fail(403,'Could not verify payment signature.');
      const record = await razorpay('payments/'+paymentId);
      if (record.order_id!==payment.provider || record.amount!==payment.amount*100 || record.currency!=='INR') fail(409,'The payment does not match this order.');
      if (record.status==='failed') return res.json({id:payment.id,failed:true});
      if (record.status!=='captured') return res.status(202).json({id:payment.id,pending:true});
      await finishPayment(payment,gatewaySource);
    } else fail(403,'This payment cannot be confirmed.');
    res.json({id:payment.id});
  });
}
