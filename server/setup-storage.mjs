import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { readdir } from 'node:fs/promises';
import { extname, resolve } from 'node:path';
import { checkBucket, fileMime, openFile, storageEnabled, storeFile, validFileName } from './storage.mjs';

async function checksum(stream) {
  const hash = createHash('sha256');
  for await (const chunk of stream) hash.update(chunk);
  return hash.digest('hex');
}

if (!storageEnabled) throw new Error('Set SUPABASE_STORAGE_BUCKET, SUPABASE_URL and SUPABASE_SECRET_KEY.');
await checkBucket({create:true});
const directory = resolve(process.env.DATA_DIR || 'data');
let total = 0;
for (const group of ['images','originals']) {
  const folder = resolve(directory,group);
  const entries = await readdir(folder,{withFileTypes:true}).catch(error=>{
    if (error.code==='ENOENT') return [];
    throw error;
  });
  for (const entry of entries) {
    if (!entry.isFile() || !validFileName(entry.name)) continue;
    const contentType = group==='images' ? fileMime[extname(entry.name).toLowerCase()] : 'application/octet-stream';
    if (!contentType) continue;
    const file = resolve(folder,entry.name);
    let stream = await openFile(group,entry.name);
    if (!stream) {
      await storeFile(group,entry.name,file,contentType);
      stream = await openFile(group,entry.name);
    }
    if (!stream || await checksum(stream)!==await checksum(createReadStream(file))) {
      throw new Error('Storage checksum mismatch for '+group+'/'+entry.name+'.');
    }
    total++;
  }
}
console.log('Private Storage bucket verified. '+total+' local files checked.');
