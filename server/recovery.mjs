import { createClient } from '@supabase/supabase-js';
import { randomBytes } from 'node:crypto';
import { appOrigin } from './config.mjs';
import { one, run, tx } from './database.mjs';
import { email, fail, id, validEmail } from './marketplace.mjs';

const {SUPABASE_URL:url,SUPABASE_PUBLISHABLE_KEY:publishable,SUPABASE_SECRET_KEY:secret}=process.env;
// Only use configured hosts for emails, never the incoming Host header.
const localOrigin=!appOrigin && !process.env.RENDER && process.env.NODE_ENV!=='production'
  ? 'http://127.0.0.1:'+(process.env.PORT||5173) : undefined;
const origin=appOrigin||localOrigin;
const redirectTo=process.env.PASSWORD_RESET_REDIRECT_URL || (origin && origin+'/reset-password');
if(redirectTo) {
  const target=new URL(redirectTo);
  const loopback=['localhost','127.0.0.1','[::1]'].includes(target.hostname);
  if(target.username || target.password || target.search || target.hash ||
    !(target.protocol==='https:' || (loopback && target.protocol==='http:'))) {
    throw new Error('Use an HTTPS password reset URL without credentials, query or fragment.');
  }
}
const unavailable='Password recovery is unavailable. Please try again later.';
const invalid='This link is invalid, expired or already used. Request a new link.';
const cooldown=60000;

// Never share a user session between requests or use an admin client to change a password.
function client(key=publishable) {
  if(!url || !key) fail(502,unavailable);
  return createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});
}

export async function checkSupabasePassword(user,password) {
  const {auth}=client();
  const {data,error}=await auth.signInWithPassword({email:user.email,password});
  if(error && error.code!=='invalid_credentials') fail(503,'Sign in is unavailable. Try again later.');
  if(!data.session) return false;
  await auth.signOut({scope:'local'});
  return data.user.id===user.password.split(':')[1];
}

export async function removeIdentity(user) {
  if(!user.password.startsWith('supabase:')) return;
  const {error}=await client(secret).auth.admin.deleteUser(user.password.split(':')[1]);
  if(error && error.status!==404) fail(503,'Could not delete the account. Try again later.');
}

async function requestLink(address) {
  if(!redirectTo || !secret || !publishable || !url) fail(502,unavailable);
  const user=await one('SELECT * FROM users WHERE email=? AND disabled=0',address);
  if(!user) return;
  const time=Date.now(), key=id();
  const reserved=await tx(async()=>{
    await run('DELETE FROM password_resets WHERE expires<=?',time);
    return run(`INSERT INTO password_resets (token,user,expires)
      SELECT ?,id,? FROM users WHERE id=? AND NOT EXISTS (
        SELECT 1 FROM password_resets WHERE user=users.id AND expires>?
      )`,key,time+cooldown,user.id,time);
  });
  if(!reserved.changes) return;
  try {
    // Existing marketplace hashes cannot be imported. Keep them valid until mailbox verification.
    if(!user.password.startsWith('supabase:')) {
      const {error}=await client(secret).auth.admin.createUser({
        email:address,password:randomBytes(32).toString('base64url')+'Aa1!',email_confirm:true,
        app_metadata:{marketplace_id:user.id}
      });
      if(error && !['email_exists','user_already_exists'].includes(error.code)) fail(502,unavailable);
    }
    const supabase=client();
    const {error}=await supabase.auth.resetPasswordForEmail(address,{redirectTo});
    if(error?.status===429) fail(429,'Please wait before requesting another link.');
    if(error) fail(502,unavailable);
  } catch(error) {
    await run('DELETE FROM password_resets WHERE token=?',key);
    throw error;
  }
}

async function changePassword(token,password) {
  if(typeof token!=='string'||!/^[a-f0-9]{32,128}$/i.test(token)) fail(400,invalid);
  const supabase=client();
  let identity;
  const {data:{subscription}}=supabase.auth.onAuthStateChange((event,session)=>{
    if(event==='PASSWORD_RECOVERY') identity=session?.user;
  });
  try {
    const {error}=await supabase.auth.verifyOtp({type:'recovery',token_hash:token});
    if(error?.status===429) fail(429,'Please wait before trying again.');
    if(error?.status>=500) fail(502,unavailable);
    if(error || !identity?.email) fail(400,invalid);
    const user=await one('SELECT * FROM users WHERE email=? AND disabled=0',email(identity.email));
    if(!user || identity.app_metadata?.marketplace_id!==user.id ||
      (user.password.startsWith('supabase:') && user.password.split(':')[1]!==identity.id)) fail(400,invalid);

    const result=await supabase.auth.updateUser({password});
    if(result.error) {
      if(result.error.status>=500) fail(502,'Could not update your password. Request a new reset link.');
      if(['weak_password','same_password'].includes(result.error.code))
        fail(422,'Choose a stronger, different password. Request a new link to try again.');
      fail(400,invalid);
    }
    await tx(async()=>{
      // Rotate the credential version so an in-flight login cannot recreate a revoked session.
      const changed=await run('UPDATE users SET password=? WHERE id=? AND disabled=0',
        'supabase:'+identity.id+':'+id(),user.id);
      if(!changed.changes) fail(400,invalid);
      await run('DELETE FROM sessions WHERE user=?',user.id);
      await run('DELETE FROM password_resets WHERE user=?',user.id);
    });
  } finally {
    subscription.unsubscribe();
    if(identity) await supabase.auth.signOut({scope:'local'}).catch(()=>{});
  }
}

export function registerRecovery(app,limit,passwordInput,cookieOptions) {
  app.post('/api/auth/forgot-password',async(req,res)=>{
    await limit(req,'forgot-password');
    const address=email(req.body.email);
    if(typeof req.body.email!=='string' || !validEmail(address) || address!==String(req.body.email).trim().toLowerCase()) fail(400,'Enter a valid email address.');
    await requestLink(address);
    res.sendStatus(204);
  });
  app.post('/api/auth/reset-password',async(req,res)=>{
    await limit(req,'reset-password');
    await changePassword(req.body.token,passwordInput(req.body.password,true));
    if(req.session) await run('DELETE FROM sessions WHERE id=?',req.session);
    res.clearCookie('mahalaxmi_session',cookieOptions).sendStatus(204);
  });
}
