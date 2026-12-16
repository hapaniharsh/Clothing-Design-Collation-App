import { createClient } from '@supabase/supabase-js';
import { readFile } from 'node:fs/promises';

const bucketName = process.env.SUPABASE_STORAGE_BUCKET;
const projectUrl = process.env.SUPABASE_URL;
const secret = process.env.SUPABASE_SECRET_KEY;
if (bucketName && (!projectUrl || !secret)) {
  throw new Error('Supabase Storage requires SUPABASE_URL and SUPABASE_SECRET_KEY.');
}
const client = bucketName && createClient(projectUrl,secret,{
  auth:{persistSession:false,autoRefreshToken:false},
  global:{fetch:(input,options)=>fetch(input,{
    ...options,
    signal:options?.signal
      ? AbortSignal.any([options.signal,AbortSignal.timeout(60000)])
      : AbortSignal.timeout(60000)
  })}
});
const bucket = client && client.storage.from(bucketName);
export const storageEnabled = Boolean(bucket);

export const fileMime = {
  '.jpg':'image/jpeg','.jpeg':'image/jpeg','.png':'image/png','.webp':'image/webp','.avif':'image/avif'
};
export const validFileName = name => typeof name==='string' && /^[a-z\d_-]+\.[a-z\d]+$/i.test(name);

function objectKey(group,name) {
  if (!validFileName(name)) throw new Error('Invalid storage object name.');
  return group+'/'+name;
}

function storageError(action) {
  return Object.assign(new Error('File storage could not '+action+'. Please try again.'),{status:502});
}

const missing = error => ['404','not_found','NoSuchKey','NoSuchBucket'].includes(String(error.statusCode ?? error.status)) ||
  ['NoSuchKey','NoSuchBucket','not_found'].includes(error.code);

export async function checkBucket({create=false}={}) {
  const {data,error} = await client.storage.getBucket(bucketName);
  if (!error) {
    if (data.public) throw new Error('The M Tanish Storage bucket must be private.');
    return;
  }
  if (!create || !missing(error)) throw storageError('verify the private bucket');
  const result = await client.storage.createBucket(bucketName,{public:false,fileSizeLimit:32*1024*1024});
  if (result.error) throw storageError('create the private bucket');
}

export async function storeFile(group,name,source,contentType) {
  const data = await readFile(source);
  const {error} = await bucket.upload(objectKey(group,name),data,{contentType,upsert:false});
  if (error) throw storageError('save the file');
}

export async function openFile(group,name) {
  const {data,error} = await bucket.download(objectKey(group,name)).asStream();
  if (!error) return data;
  if (missing(error)) return null;
  throw storageError('retrieve the file');
}

export async function removeFile(group,name) {
  const {error} = await bucket.remove([objectKey(group,name)]);
  if (error && !missing(error)) throw storageError('remove the file');
}
