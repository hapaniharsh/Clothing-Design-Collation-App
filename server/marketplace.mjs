import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { find } from './database.mjs';
import { gateway } from './config.mjs';

const brandName = 'M Tanish';
const brandCopyFields = ['name','title','description','label','button','type','address'];
function withBrandCopy(record) {
  const copy = {...record};
  for (const field of brandCopyFields) {
    if (typeof copy[field] === 'string') copy[field] = copy[field].replace(/\bMahalaxmi\s+Design\b/gi,brandName);
  }
  return copy;
}

const now = () => new Date().toISOString();
const id = () => randomBytes(16).toString('hex');
const hash = value => createHash('sha256').update(value).digest('hex');
const clean = (value,max=160) => typeof value === 'string' ? value.trim().slice(0,max) : '';
const email = value => clean(value,254).toLowerCase();
const validEmail = value => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
function fail(status,message) { throw Object.assign(new Error(message),{status}); }
function safeEqual(a,b) {
  const left=Buffer.from(a), right=Buffer.from(b);
  return left.length===right.length&&timingSafeEqual(left,right);
}
const product = async item => await find('products',item) || find('bulk',item);
const visible = data => data && !data.hidden && (!data.demo || !gateway);
const publicItem = ({file,hidden,...value}) => value;

export { brandName, withBrandCopy, now, id, hash, clean, email, validEmail, fail, safeEqual, product, visible, publicItem };
