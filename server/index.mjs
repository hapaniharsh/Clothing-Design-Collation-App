import express from 'express';
import helmet from 'helmet';
import multer from 'multer';
import { randomBytes, scrypt } from 'node:crypto';
import { promisify } from 'node:util';
import { existsSync } from 'node:fs';
import { resolve, extname } from 'node:path';
import * as seeds from './catalog.mjs';
import { originals, images, all, one, run, tx, find, list, save } from './database.mjs';
import { key, gateway, demo, secure, appOrigin } from './config.mjs';
import { brandName, withBrandCopy, now, id, hash, clean, email, validEmail, fail, safeEqual, product, visible, publicItem } from './marketplace.mjs';
import { registerPaymentWebhook, registerPayments } from './payments.mjs';
import { registerAdmin } from './admin.mjs';
import { sampleStitch, zip } from './archive.mjs';
import { resetEmailEnabled, sendPasswordReset } from './password-email.mjs';
import { walletHistory } from './wallet.mjs';
import { imageMediaType } from './image.mjs';

const dev = process.argv.includes('--dev');
const roles = ({id,email,name,phone,role,wallet,disabled}) => ({id,email,name,phone,role,wallet,disabled});
const deriveKey=promisify(scrypt);
const passHash = async(password, salt = randomBytes(16).toString('hex')) => salt+':'+(await deriveKey(password,salt,64)).toString('hex');
const adminEmail = email(process.env.ADMIN_EMAIL);
const adminPassword = process.env.ADMIN_PASSWORD;
if (adminEmail || adminPassword) {
  if (!validEmail(adminEmail) || !adminPassword || adminPassword.length < 12) throw new Error('Configure a valid ADMIN_EMAIL and an ADMIN_PASSWORD of at least 12 characters.');
  const account = one('SELECT * FROM users WHERE email=?',adminEmail);
  if (!account) run('INSERT INTO users (id,email,name,phone,password,role) VALUES (?,?,?,?,?,?) ON CONFLICT(email) DO NOTHING',id(),adminEmail,'Store Administrator','',await passHash(adminPassword),'admin');
  if (one('SELECT role FROM users WHERE email=?',adminEmail)?.role !== 'admin') throw new Error('ADMIN_EMAIL is already a customer account.');
}
const app = express();
app.disable('x-powered-by');
if (process.env.TRUST_PROXY) app.set('trust proxy',Number(process.env.TRUST_PROXY));
app.use(helmet({
  strictTransportSecurity: secure ? undefined : false,
  crossOriginEmbedderPolicy:false,
  contentSecurityPolicy: dev ? false : { directives: {
    scriptSrc:["'self'",'https://checkout.razorpay.com'],
    frameSrc:['https://api.razorpay.com','https://checkout.razorpay.com'],
    connectSrc:["'self'",'https://api.razorpay.com','https://checkout.razorpay.com'],
    imgSrc:["'self'",'data:','blob:','https://*.razorpay.com'],
    upgradeInsecureRequests: secure ? [] : null
  }}
}));
registerPaymentWebhook(app);
app.use('/api',express.json({limit:'100kb'}));
app.use('/api',(req,res,next) => {
  res.set('Cache-Control','no-store');
  req.body ??= {};
  if (!['GET','HEAD','OPTIONS'].includes(req.method)) {
    const origin = req.get('origin');
    const expected = appOrigin || (req.protocol + '://' + req.get('host'));
    if (origin && origin !== expected || req.get('sec-fetch-site') === 'cross-site') fail(403,'This request must come from the marketplace.');
  }
  const token = /(?:^|;\s*)mahalaxmi_session=([a-f0-9]{64})(?:;|$)/.exec(req.get('cookie') || '')?.[1];
  if (token) {
    req.session = hash(token);
    req.user = one('SELECT users.* FROM sessions JOIN users ON sessions.user=users.id WHERE sessions.id=? AND sessions.expires>? AND users.disabled=0',req.session,Date.now());
  }
  next();
});
const auth = (req,_res,next) => { if (!req.user) fail(401,'Sign in to continue.'); next(); };
const admin = (req,_res,next) => { if (req.user?.role !== 'admin') fail(403,'Administrator access is required.'); next(); };
const cookieOptions = {httpOnly:true,sameSite:'lax',secure,path:'/'};
const DAY = 24*60*60*1000;
const dummy = await passHash('invalid');
function authenticate(req,res,user) {
  const token = randomBytes(32).toString('hex');
  tx(() => {
    if (!one('SELECT id FROM users WHERE id=? AND password=? AND disabled=0',user.id,user.password)) fail(401,'The email or password is incorrect.');
    if (req.session) run('DELETE FROM sessions WHERE id=?',req.session);
    run('DELETE FROM sessions WHERE expires<=?',Date.now());
    run('INSERT INTO sessions VALUES (?,?,?)',hash(token),user.id,Date.now()+14*DAY);
  });
  res.cookie('mahalaxmi_session',token,{...cookieOptions,maxAge:14*DAY}).json(roles(user));
}
function limit(req, scope = 'auth') {
  const time = Date.now();
  const entry = hash(scope + ':' + (req.ip || 'local'));
  run('DELETE FROM auth_attempts WHERE expires<=?',time);
  const attempt=run(`INSERT INTO auth_attempts VALUES (?,?,?)
    ON CONFLICT(key) DO UPDATE SET count=count+1 WHERE auth_attempts.count<15`,entry,1,time+900000);
  if (!attempt.changes) fail(429,'Too many attempts. Try again in 15 minutes.');
}
const passwordInput = (value, register) => {
  if (typeof value !== 'string' || value.length > 128 || value.length < (register ? 10 : 1)) fail(400,register ? 'Enter a password of 10 to 128 characters.' : 'Enter your password.');
  return value;
};
app.post('/api/auth/register',async(req,res) => {
  limit(req);
  const address=email(req.body.email), name=clean(req.body.name,80), phone=clean(req.body.phone,25), password=passwordInput(req.body.password,true);
  if (!validEmail(address)||!name||phone&&!/^\+?[\d\s-]{7,25}$/.test(phone)) fail(400,'Enter a valid name, email, and optional mobile number.');
  if (one('SELECT id FROM users WHERE email=?',address)) fail(409,'An account already exists for this email.');
  const user = id();
  const result=run('INSERT INTO users (id,email,name,phone,password,role) VALUES (?,?,?,?,?,?) ON CONFLICT(email) DO NOTHING',user,address,name,phone,await passHash(password),'customer');
  if (!result.changes) fail(409,'An account already exists for this email.');
  authenticate(req,res,one('SELECT * FROM users WHERE id=?',user));
});
app.post('/api/auth/login',async(req,res) => {
  limit(req);
  const user = one('SELECT * FROM users WHERE email=?',email(req.body.email));
  const stored = user?.password || dummy;
  const result=safeEqual(await passHash(passwordInput(req.body.password,false),stored.split(':')[0]),stored);
  if (!result || !user || user.disabled) fail(401,'The email or password is incorrect.');
  authenticate(req,res,user);
});
const resetLifetime = 30 * 60 * 1000;
const resetCooldown = 2 * 60 * 1000;
app.post('/api/auth/forgot-password',(req,res) => {
  limit(req,'forgot-password');
  const address = email(req.body.email);
  if (!validEmail(address)) fail(400,'Enter a valid email address.');
  if (!resetEmailEnabled) return res.status(503).json({error:'Password reset email is unavailable. Please contact support.'});

  const time = Date.now();
  const token = randomBytes(32).toString('hex');
  const issued = tx(() => {
    run('DELETE FROM password_resets WHERE expires<=?',time);
    return run(`INSERT INTO password_resets (token,user,expires)
      SELECT ?,id,? FROM users WHERE email=? AND disabled=0 AND NOT EXISTS (
        SELECT 1 FROM password_resets WHERE user=users.id AND expires>?
      )`,hash(token),time+resetLifetime,address,time+resetLifetime-resetCooldown).changes;
  });
  res.sendStatus(204);
  if (issued) void sendPasswordReset(address,token);
});
app.post('/api/auth/reset-password',async(req,res) => {
  limit(req,'reset-password');
  const invalid = 'This reset link is invalid or has expired. Request a new link.';
  const { token } = req.body;
  if (typeof token !== 'string' || !/^[a-f0-9]{64}$/.test(token)) fail(400,invalid);
  const password = passwordInput(req.body.password,true);
  const digest = hash(token);
  const activeReset = () => one(`SELECT user FROM password_resets JOIN users ON users.id=password_resets.user
    WHERE token=? AND expires>? AND users.disabled=0`,digest,Date.now());
  if (!activeReset()) fail(400,invalid);

  const replacement = await passHash(password);
  const user = tx(() => {
    const reset = activeReset();
    if (!reset) fail(400,invalid);
    run('UPDATE users SET password=? WHERE id=?',replacement,reset.user);
    run('DELETE FROM password_resets WHERE user=?',reset.user);
    run('DELETE FROM sessions WHERE user=?',reset.user);
    return reset.user;
  });
  if (req.user?.id === user) res.clearCookie('mahalaxmi_session',cookieOptions);
  res.sendStatus(204);
});
app.post('/api/auth/logout',(req,res) => {
  if (req.session) run('DELETE FROM sessions WHERE id=?',req.session);
  res.clearCookie('mahalaxmi_session',cookieOptions).sendStatus(204);
});
app.patch('/api/profile',auth,(req,res) => {
  const name=clean(req.body.name,80), phone=clean(req.body.phone,25);
  if (!name || phone && !/^\+?[\d\s-]{7,25}$/.test(phone)) fail(400,'Enter a name and valid optional mobile number.');
  run('UPDATE users SET name=?,phone=? WHERE id=?',name,phone,req.user.id);
  res.sendStatus(204);
});
app.delete('/api/profile',auth,async(req,res) => {
  if (req.user.role === 'admin') fail(409,'Administrator accounts are managed through the server.');
  const password=passwordInput(req.body.password,false);
  if (!safeEqual(await passHash(password,req.user.password.split(':')[0]),req.user.password)) fail(401,'Incorrect password.');
  tx(()=>{
    const current=one(`SELECT users.id FROM users JOIN sessions ON sessions.user=users.id
      WHERE users.id=? AND users.password=? AND users.disabled=0 AND sessions.id=? AND sessions.expires>?`,req.user.id,req.user.password,req.session,Date.now());
    if (!current) fail(401,'Sign in again before deleting your account.');
    if (one("SELECT id FROM payments WHERE user=? AND status='pending' AND provider IS NOT NULL AND date>?",current.id,new Date(Date.now()-DAY).toISOString())) fail(409,'An online payment is pending. Try again after it settles.');
    run('DELETE FROM users WHERE id=?',current.id);
  });
  res.clearCookie('mahalaxmi_session',cookieOptions).sendStatus(204);
});
const avatarUpload = multer({storage:multer.memoryStorage(),limits:{files:1,fileSize:1500000,fields:0}}).single('avatar');
app.put('/api/profile/avatar',auth,avatarUpload,(req,res)=>{
  const bytes=req.file?.buffer;
  if(!bytes) fail(400,'Choose a PNG, JPEG, or WebP image.');
  const mime=imageMediaType(bytes);
  if(!['image/png','image/jpeg','image/webp'].includes(mime)) fail(400,'Choose a PNG, JPEG, or WebP image.');
  run('INSERT INTO profile_avatars VALUES (?,?,?) ON CONFLICT(user) DO UPDATE SET mime=excluded.mime,image=excluded.image',req.user.id,mime,bytes);
  res.sendStatus(204);
});
function sendAvatar(res,user) {
  const avatar=user&&one('SELECT mime,image FROM profile_avatars WHERE user=?',user);
  if(!avatar) fail(404,'No profile photo is available.');
  res.type(avatar.mime).send(Buffer.from(avatar.image));
}
app.get('/api/profile/avatar',auth,(req,res)=>sendAvatar(res,req.user.id));
app.delete('/api/profile/avatar',auth,(req,res)=>{
  run('DELETE FROM profile_avatars WHERE user=?',req.user.id);
  res.sendStatus(204);
});
const originalBanner = find('banners','new');
if (originalBanner?.title === 'Embroidery\nin every detail.' && originalBanner.image === '/media/collection.jpg') {
  save('banners','new',{...originalBanner,title:seeds.banners[0].title,description:seeds.banners[0].description,image:seeds.banners[0].image});
}
const genuinePurchase = "p.source IN ('wallet','credits','razorpay') AND p.revoked=0";
const genuineReviewRows = `FROM reviews r JOIN users u ON u.id=r.user
  JOIN purchases p ON p.user=r.user AND p.item=r.item
  WHERE ${genuinePurchase} AND u.disabled=0`;
app.get('/api/storefront',(_req,res) => {
  const week = new Date(Date.now() - 7 * DAY).toISOString();
  const activity = all(`SELECT p.item,
    count(*) AS sold, sum(CASE WHEN p.created>=? THEN 1 ELSE 0 END) AS weekly
    FROM purchases p JOIN users u ON u.id=p.user WHERE ${genuinePurchase} AND u.disabled=0 GROUP BY p.item`,week);
  const favourites = all("SELECT l.item,count(*) AS favourites FROM lists l JOIN users u ON u.id=l.user WHERE l.kind='favourites' AND u.disabled=0 GROUP BY l.item");
  const ratings = all('SELECT r.item,avg(r.rating) AS rating ' + genuineReviewRows + ' GROUP BY r.item');
  const metrics = new Map();
  for (const row of [...activity,...favourites,...ratings]) {
    metrics.set(row.item,{...metrics.get(row.item),...row});
  }
  res.json({metrics:Object.fromEntries(metrics)});
});
app.get('/api/reviews',(_req,res) => {
  const rows = all('SELECT r.id,r.item,r.rating,r.body,r.created,u.name,EXISTS(SELECT 1 FROM profile_avatars a WHERE a.user=r.user) AS hasAvatar ' + genuineReviewRows + ' ORDER BY r.created DESC LIMIT 100');
  res.json(rows.map(({name,hasAvatar,...row}) => ({...row,name:name.trim().split(/\s+/)[0],avatar:hasAvatar ? '/api/reviews/'+row.id+'/avatar' : undefined})));
});
app.get('/api/reviews/:id/avatar',(req,res)=>{
  const review=one('SELECT r.user ' + genuineReviewRows + ' AND r.id=?',req.params.id);
  sendAvatar(res,review?.user);
});
app.put('/api/reviews/:item',auth,(req,res) => {
  limit(req,'review');
  if (!one(`SELECT p.id FROM purchases p WHERE p.user=? AND p.item=? AND ${genuinePurchase}`,req.user.id,req.params.item)) fail(403,'A verified purchase is required to review a design.');
  const {rating,body} = req.body;
  if (!Number.isInteger(rating) || rating<1 || rating>5 || typeof body!=='string' || body.trim().length<10 || body.length>600) fail(400,'Choose a rating and write a review of 10 to 600 characters.');
  run(`INSERT INTO reviews VALUES (?,?,?,?,?,?) ON CONFLICT(user,item)
    DO UPDATE SET rating=excluded.rating,body=excluded.body,created=excluded.created`,id(),req.user.id,req.params.item,rating,body.trim(),now());
  res.sendStatus(204);
});
app.post('/api/newsletter',(req,res) => {
  limit(req,'newsletter');
  const address = email(req.body.email);
  if (!validEmail(address) || req.body.email.trim().length>254) fail(400,'Enter a valid email address.');
  run('INSERT OR IGNORE INTO newsletter_subscriptions VALUES (?,?)',address,now());
  res.sendStatus(204);
});
app.post('/api/contact',(req,res) => {
  limit(req,'contact');
  const name = clean(req.body.name,81), address = clean(req.body.email,255).toLowerCase();
  const phone = clean(req.body.phone,31), comment = clean(req.body.comment,3001);
  if (!name || name.length>80 || address.length>254 || !validEmail(address) || !comment || comment.length>3000) {
    fail(400,'Enter a name, valid email address, and comment up to 3,000 characters.');
  }
  if (phone && !/^\+?[\d\s().-]{5,30}$/.test(phone)) fail(400,'Enter a valid phone number or leave it blank.');
  run('INSERT INTO contact_messages (id,name,email,phone,comment,created) VALUES (?,?,?,?,?,?)',id(),name,address,phone,comment,now());
  res.sendStatus(204);
});
app.get('/api/catalog',(_req,res) => res.json({
  ...Object.fromEntries(Object.keys(seeds).map(section => [section,list(section).filter(visible).map(item=>withBrandCopy(publicItem(item)))])),
  payment:gateway ? key.startsWith('rzp_test_') ? 'test' : 'live' : demo ? 'demo' : 'disabled'
}));
app.get('/api/me',(req,res) => {
  if (!req.user) return res.json(null);
  const user = req.user.id;
  const lists = all('SELECT kind,item FROM lists WHERE user=?',user);
  res.json({
    user:{...roles(req.user),hasAvatar:!!one('SELECT user FROM profile_avatars WHERE user=?',user)}, cart:lists.filter(row=>row.kind==='cart').map(row=>row.item),
    favourites:lists.filter(row=>row.kind==='favourites').map(row=>row.item), read:lists.filter(row=>row.kind==='read').map(row=>row.item),
    orders:all('SELECT * FROM purchases WHERE user=? ORDER BY created DESC',user).map(withBrandCopy),
    credits:all('SELECT * FROM entitlements WHERE user=? ORDER BY expires',user).map(withBrandCopy),
    walletTransactions:walletHistory(user,req.user.wallet).map(withBrandCopy)
  });
});
app.put('/api/lists/:kind/:item',auth,(req,res)=>{
  const {kind,item} = req.params;
  const exists = kind === 'read' ? find('notifications',item) : product(item);
  if (typeof req.body.active !== 'boolean') fail(400,'Choose an active state.');
  if (!['cart','favourites','read'].includes(kind) || req.body.active && !visible(exists)) fail(404,'Item not found.');
  if (req.body.active && kind === 'cart' && one('SELECT id FROM purchases WHERE user=? AND item=?',req.user.id,item)) fail(409,'You already purchased this design.');
  if (req.body.active) run('INSERT OR IGNORE INTO lists VALUES (?,?,?)',req.user.id,kind,item);
  else run('DELETE FROM lists WHERE user=? AND kind=? AND item=?',req.user.id,kind,item);
  res.sendStatus(204);
});
registerPayments(app,auth);
app.get('/api/download/:item',auth,(req,res)=>{
  const order=one('SELECT * FROM purchases WHERE user=? AND item=?',req.user.id,req.params.item);
  if (!order) fail(403,'Purchase or redeem the design to download it.');
  if (order.revoked) fail(403,'Download access has been suspended. Contact support.');
  const design=product(order.item);
  if (!design) fail(404,'The original design is unavailable. Contact support.');
  if (design.demo || ['demo','credits-demo','razorpay-test','credits-test'].includes(order.source)) {
    const ids = design.items || [design.id];
    const note = Buffer.from('Demonstration files. Each DST is a small five-petal machine embroidery sample. Product photographs are illustrative.\n');
    const archive=zip([['README.txt',note],...ids.map(designId=>['Sample-'+designId+'.dst',sampleStitch(designId)])]);
    run('UPDATE purchases SET downloaded=1 WHERE id=?',order.id);
    return res.attachment(brandName+'-'+design.id+'-demo.zip').type('application/zip').send(archive);
  }
  if (!design.file || !existsSync(resolve(originals,design.file))) fail(404,'The original file is unavailable. Contact support.');
  return res.type('application/octet-stream').download(resolve(originals,design.file),design.id+extname(design.file),error => {
    if (!error) run('UPDATE purchases SET downloaded=1 WHERE id=?',order.id);
    else if (!res.headersSent) res.status(404).json({error:'The original file is unavailable.'});
  });
});
registerAdmin(app,auth,admin);
app.use('/api',(_req,res)=>res.status(404).json({error:'Endpoint not found.'}));
app.use('/uploads',express.static(images,{dotfiles:'deny',maxAge:'7d',immutable:true,index:false,fallthrough:false}));
if (dev) {
  const {createServer}=await import('vite');
  const vite=await createServer({server:{middlewareMode:true,watch:{ignored:['**/data/**','**/.npm-cache/**']}},appType:'spa'});
  app.use(vite.middlewares);
} else {
  app.use(express.static(resolve('dist'),{index:false}));
  app.get('/{*path}',(req,res)=>{
    if (extname(req.path)) return res.sendStatus(404);
    res.sendFile(resolve('dist/index.html'));
  });
}
app.use((error,_req,res,_next)=>{
  if (res.headersSent) return res.end();
  if (error.code==='LIMIT_FILE_SIZE') return res.status(413).json({error:error.field==='avatar'?'Choose an image under 1.5 MB.':'Files must be under 32 MB.'});
  if (!error.status || error.status>=500) console.error(error);
  res.status(error.status || 500).json({error:error.status && error.status<500 || error.status===502 ? error.message : 'Something went wrong. Please try again.'});
});
const port=Number(process.env.PORT || 5173);
app.listen(port,process.env.HOST || '0.0.0.0',()=>console.log(brandName+' is running on http://localhost:'+port));
