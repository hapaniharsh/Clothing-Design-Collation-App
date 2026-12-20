import multer from 'multer';
import { closeSync, openSync, readSync, unlinkSync } from 'node:fs';
import { resolve, extname } from 'node:path';
import * as seeds from './catalog.mjs';
import { originals, images, all, one, run, tx, find, list, save } from './database.mjs';
import { brandName, withBrandCopy, now, id, clean, fail, publicItem } from './marketplace.mjs';
import { imageMediaType } from './image.mjs';
import { storageEnabled, fileMime, storeFile, removeFile } from './storage.mjs';

const editable = new Set(Object.keys(seeds));
const fileSuffixes = new Set(['.emb','.dst','.pes','.jef','.exp','.hus','.vp3','.xxx','.zip']);
const imageSuffixes = new Set(Object.keys(fileMime));
function checkImage(file) {
  if (!file) return;
  const descriptor=openSync(file.path,'r');
  try {
    const header=Buffer.alloc(64);
    const bytes=readSync(descriptor,header,0,header.length,0);
    if (imageMediaType(header.subarray(0,bytes))!==fileMime[extname(file.filename)]) fail(400,'Upload a valid image that matches its file extension.');
  } finally { closeSync(descriptor); }
}
const upload = multer({
  storage:multer.diskStorage({
    destination:(_req,file,done)=>done(null,file.fieldname==='original' ? originals : images),
    filename:(_req,file,done)=>done(null,id()+extname(file.originalname).toLowerCase())
  }),
  limits:{fileSize:32*1024*1024,files:3,fields:1,fieldSize:100*1024},
  fileFilter:(_req,file,done)=>{
    const permitted = file.fieldname==='original' ? fileSuffixes : imageSuffixes;
    if (!permitted.has(extname(file.originalname).toLowerCase())) return done(Object.assign(new Error('Unsupported file type.'),{status:400}));
    done(null,true);
  }
}).fields([{name:'image',maxCount:1},{name:'preview',maxCount:1},{name:'original',maxCount:1}]);
const numeric = (value,label,min=1,max=10000000) => {
  const result = Number(value);
  if (!Number.isSafeInteger(result)||result<min||result>max) fail(400,label+' must be a whole number in the allowed range.');
  return result;
};
function link(value) {
  const result = clean(value,2048);
  if (result && !/^\/(?![/\\])[^\\]*$/.test(result) && !/^https:\/\/[^\s\\]+$/i.test(result)) fail(400,'Enter a local path or a secure HTTPS link.');
  return result;
}
async function validated(section,input,files,old) {
  const record = {id:clean(input.id,48)};
  if (!/^[a-zA-Z0-9_-]{1,48}$/.test(record.id)) fail(400,'Use an ID with only letters, digits, underscores, or hyphens.');
  const name = clean(input.name);
  const title = clean(input.title);
  const description = clean(input.description,3000);
  const image = files.image ? '/uploads/'+files.image[0].filename : old?.image || '';
  if (['products','bulk','categories','packages'].includes(section) && !name) fail(400,'Enter a name.');
  if (['banners','notifications'].includes(section) && !title) fail(400,'Enter a title.');
  if (section==='products'||section==='bulk') {
    const alternateSection=section==='products'?'bulk':'products';
    if (!old && await find(alternateSection,record.id)) fail(409,'This design ID is already used in another catalog section.');
    const category = clean(input.category);
    if (!await find('categories',category)) fail(400,'Choose an existing category.');
    const file = files.original?.[0].filename || old?.file || '';
    const format = clean(input.format,5).toUpperCase();
    if (section==='bulk' ? format!=='ZIP' : !fileSuffixes.has('.'+format.toLowerCase()) || format==='ZIP') fail(400,'Choose a supported format.');
    if (file && extname(file).slice(1).toUpperCase()!==format) fail(400,'The original file extension must match the design format.');
    if (!image || !file && !old?.demo) fail(400,'Upload a product image and original design file.');
    const price = numeric(input.price,'Selling price'), original = numeric(input.original,'Original price',price);
    Object.assign(record,{name,description,category,image,type:clean(input.type),format,price,original,file,demo:!file,createdAt:old ? old.createdAt : now()});
    if(old?.gallery) {
      Object.assign(record,{gallery:old.gallery,colour:old.colour,embroideryColour:old.embroideryColour});
    }
    if (section==='products') record.preview=files.preview ? '/uploads/'+files.preview[0].filename : old?.preview || image;
    else {
      record.items = Array.isArray(input.items) ? [...new Set(input.items.map(value=>clean(value,48)))].slice(0,100) : [];
      if (record.items.length<2 || (await Promise.all(record.items.map(value=>find('products',value)))).some(value=>!value)) fail(400,'Select at least two valid included designs.');
    }
  }
  if (section==='categories') Object.assign(record,{name,image});
  if (section==='packages') Object.assign(record,{name,price:numeric(input.price,'Price'),quantity:numeric(input.quantity,'Design count',1,10000),months:numeric(input.months,'Validity in months',1,60)});
  if (section==='banners') {
    if (!image) fail(400,'Upload a banner image.');
    Object.assign(record,{title,description,image,label:clean(input.label),button:clean(input.button,50)||'Explore Designs',link:link(input.link)||'/designs'});
  }
  if (section==='notifications') Object.assign(record,{title,description,date:old?.date||now(),link:link(input.link)});
  if (section==='settings') {
    if (record.id!=='company') fail(400,'Use the company settings record.');
    Object.assign(record,{logo:files.image ? image : old?.logo || '',phone:clean(input.phone,30),email:clean(input.email,254),telegram:link(input.telegram),whatsapp:link(input.whatsapp)});
    Object.assign(record,{address:clean(input.address,450),instagram:link(input.instagram),facebook:link(input.facebook),youtube:link(input.youtube)});
  }
  return record;
}
export function registerAdmin(app,auth,admin) {
  app.use('/api/admin',auth,admin);
  app.get('/api/admin/contact-messages',async (_req,res) => {
    res.json(await all('SELECT id,name,email,phone,comment,created FROM contact_messages ORDER BY created DESC, rowid DESC'));
  });
  app.get('/api/admin/newsletter.csv',async (_req,res) => {
    const rows=await all('SELECT email,created FROM newsletter_subscriptions ORDER BY created DESC');
    const cell=value=>'"'+(/^[=+@\-\t\r]/.test(value)?"'":'')+value.replaceAll('"','""')+'"';
    const csv=['Email,Subscribed at',...rows.map(row=>[row.email,row.created].map(cell).join(','))].join('\r\n');
    res.attachment(brandName+'-newsletter.csv').type('text/csv').send(csv);
  });
  app.get('/api/admin',async (_req,res) => {
    const users=await all('SELECT id,email,name,phone,role,wallet,disabled FROM users');
    const orders=(await all('SELECT purchases.*, users.email FROM purchases JOIN users ON purchases.user=users.id ORDER BY created DESC')).map(withBrandCopy);
    const transactions=(await all('SELECT transactions.*, users.email FROM transactions JOIN users ON transactions.user=users.id ORDER BY date DESC')).map(withBrandCopy);
    const sales=await all("SELECT amount,data FROM payments WHERE status='paid'");
    res.json({
      catalog:Object.fromEntries(await Promise.all([...editable].map(async section=>[section,(await list(section)).filter(item=>!item.hidden).map(({file,...item})=>({...withBrandCopy(item),hasFile:Boolean(file)}))]))),
      users,orders,transactions,
      report:{revenue:sales.filter(row=>JSON.parse(row.data).method!=='credits').reduce((sum,row)=>sum+row.amount,0),sales:sales.length,customers:users.filter(user=>user.role==='customer').length}
    });
  });
  app.post('/api/admin/catalog/:section',async (req,res,next)=>{
    if (!editable.has(req.params.section)) fail(404,'Unknown catalog section.');
    upload(req,res,async error=>{
      if(error) return next(error);
      const files=req.files || {};
      const stored = [];
      let old, record;
      try {
        let input;
        try { input=JSON.parse(req.body.data); } catch { fail(400,'Invalid catalog data.'); }
        if (!input || Array.isArray(input) || typeof input!=='object') fail(400,'Invalid catalog data.');
        checkImage(files.image?.[0]);
        checkImage(files.preview?.[0]);
        old=await find(req.params.section,clean(input.id,48));
        if (old?.hidden) fail(409,'This design number is reserved for a previously listed design.');
        if (old && input.editing!==true) fail(409,'This ID already exists.');
        if (input.editing && !old) fail(404,'Record not found.');
        record=await validated(req.params.section,input,files,old);
        if (storageEnabled) {
          for (const file of Object.values(files).flat()) {
            const group = file.fieldname==='original' ? 'originals' : 'images';
            const type = group==='originals' ? 'application/octet-stream' : fileMime[extname(file.filename)];
            await storeFile(group,file.filename,file.path,type);
            stored.push({group,name:file.filename});
          }
        }
        await save(req.params.section,record.id,record);
      } catch(exception) {
        for (const {group,name} of stored) {
          try { await removeFile(group,name); } catch { console.error('Could not clean up an unpublished upload.'); }
        }
        for (const file of Object.values(files).flat()) {
          try { unlinkSync(file.path); } catch {}
        }
        return next(exception);
      }
      if (storageEnabled) {
        for (const file of Object.values(files).flat()) {
          try { unlinkSync(file.path); } catch {}
        }
      }
      if (old?.file && files.original && old.file!==record.file) {
        if (storageEnabled) {
          try { await removeFile('originals',old.file); } catch { console.error('Could not remove a replaced original.'); }
        }
        try { unlinkSync(resolve(originals,old.file)); } catch {}
      }
      res.json(withBrandCopy(publicItem(record)));
    });
  });
  app.delete('/api/admin/catalog/:section/:id',async (req,res)=>{
    const {section,id:key}=req.params;
    if (!editable.has(section)||section==='settings') fail(400,'This record cannot be deleted.');
    const item=await find(section,key);
    if (!item || item.hidden) fail(404,'Record not found.');
    if (section==='categories'&&[...await list('products'),...await list('bulk')].some(design=>!design.hidden&&design.category===key)) fail(409,'Move designs to another category before deleting this category.');
    if (section==='products'&&(await list('bulk')).some(pack=>!pack.hidden&&pack.items.includes(key))) fail(409,'Remove the design from its bulk packs first.');
    if (section==='products'||section==='bulk') await save(section,key,{...item,hidden:true});
    else await run('DELETE FROM catalog WHERE section=? AND id=?',section,key);
    res.sendStatus(204);
  });
  app.patch('/api/admin/users/:id',async (req,res)=>{
    await tx(async () =>{
      const account=await one('SELECT id,wallet FROM users WHERE id=? AND role=?',req.params.id,'customer');
      if (!account) fail(404,'Customer not found.');
      if (typeof req.body.disabled==='boolean') {
        await run('UPDATE users SET disabled=? WHERE id=?',Number(req.body.disabled),account.id);
        if(req.body.disabled) await run('DELETE FROM sessions WHERE user=?',account.id);
      }
      if (req.body.adjustment!==undefined) {
        const amount=numeric(req.body.adjustment,'Adjustment',-10000000,10000000);
        const description=clean(req.body.description);
        if (!amount || !description || account.wallet+amount<0) fail(400,'Enter a reason and a valid non-zero adjustment.');
        await run('UPDATE users SET wallet=wallet+? WHERE id=?',amount,account.id);
      await run('INSERT INTO transactions (id,user,description,amount,method,date) VALUES (?,?,?,?,?,?)',id(),account.id,description,amount,'admin adjustment',now());
      }
    });
    res.sendStatus(204);
  });
  app.get('/api/admin/orders/:id',async (req,res)=>{
    const order=await one('SELECT purchases.*, users.email FROM purchases JOIN users ON purchases.user=users.id WHERE purchases.id=?',req.params.id);
    if (!order) fail(404,'Order not found.');
    res.json(withBrandCopy(order));
  });
  app.patch('/api/admin/orders/:id',async (req,res)=>{
    if (typeof req.body.revoked !== 'boolean') fail(400,'Choose whether to allow downloads.');
    const result=await run('UPDATE purchases SET revoked=? WHERE id=?',Number(req.body.revoked),req.params.id);
    if (!result.changes) fail(404,'Order not found.');
    res.sendStatus(204);
  });
}
