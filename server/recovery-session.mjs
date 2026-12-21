// One request-scoped Supabase client. No recovery credentials in app cookies or storage.
const pending=new Set();
export async function withRecovery(auth,body,check,update) {
  const invalid=()=>check({status:400});
  const {token,accessToken,refreshToken}=body;
  let key;
  if(token!==undefined) {
    if(typeof token!=='string'||!/^[a-f0-9]{32,128}$/i.test(token)||accessToken||refreshToken)return invalid();
    key=token;
  } else {
    if(typeof accessToken!=='string'||accessToken.length>16384||typeof refreshToken!=='string'||
      !refreshToken||refreshToken.length>2048)return invalid();
    let claims;
    try {claims=JSON.parse(Buffer.from(accessToken.split('.')[1],'base64url'));}
    catch {return invalid();}
    // Reject expired tokens before setSession can attempt a refresh. The SDK
    // authenticates this exact JWT with /user before we trust its claims.
    if(!Number.isSafeInteger(claims?.exp)||claims.exp<=Date.now()/1000+90||
      typeof claims.session_id!=='string'||!claims.session_id||!Array.isArray(claims.amr)||
      !claims.amr.some(entry=>entry?.method==='otp'||entry?.method==='recovery'))return invalid();
    key=claims.session_id;
  }
  if(pending.has(key))return invalid();
  pending.add(key);
  try {
    let result;
    if(token) {
      // Compatibility with outstanding token-hash emails.
      let recovery=false;
      const {data:{subscription}}=auth.onAuthStateChange(event=>{if(event==='PASSWORD_RECOVERY')recovery=true;});
      try {result=await auth.verifyOtp({type:'recovery',token_hash:token});}
      finally {subscription.unsubscribe();}
      if(!result.error&&!recovery)return invalid();
    } else {
      result=await auth.setSession({access_token:accessToken,refresh_token:refreshToken});
      if(!result.error&&result.data.session?.access_token!==accessToken)return invalid();
    }
    if(result.error)return check(result.error);
    if(!result.data.session||!result.data.user?.email)return invalid();
    await update(result.data.user);
  } finally {
    try {await auth.signOut({scope:'local'}).catch(()=>{});}
    finally {pending.delete(key);}
  }
}
