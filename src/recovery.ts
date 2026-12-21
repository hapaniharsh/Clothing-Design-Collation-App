// Supabase may fall back to the Site URL. Strip credentials before rendering.
type Recovery={token:string}|{accessToken:string;refreshToken:string};
let pending:Recovery|undefined;
export function routeRecovery(base:string) {
  const params=new URLSearchParams(location.hash.slice(1));
  const token=params.get('token');
  const recovery=params.get('type')==='recovery';
  if(!recovery&&!params.has('token')&&params.get('error_code')!=='otp_expired')return;
  history.replaceState(history.state,'',base+'reset-password');
  pending=undefined;
  if(params.has('error')||params.has('error_code'))return;
  if(recovery) {
    const accessToken=params.get('access_token'),refreshToken=params.get('refresh_token');
    if(accessToken&&refreshToken&&/^[\w-]+\.[\w-]+\.[\w-]+$/.test(accessToken))pending={accessToken,refreshToken};
  } else if(token&&/^[a-f0-9]{32,128}$/i.test(token))pending={token};
}
export function takeRecovery() {
  const credentials=pending;
  pending=undefined;
  return credentials;
}
