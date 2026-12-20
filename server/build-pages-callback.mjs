// GitHub Pages cannot run the Express session API. Pin the destination at build time.
export function callbackPage(origin) {
  const target=new URL(origin);
  if(target.origin!==origin || (target.protocol!=='https:' &&
    !(target.protocol==='http:' && target.hostname==='127.0.0.1'))) {
    throw new Error('Set APP_ORIGIN to the HTTPS origin of the marketplace.');
  }
  return `<!doctype html>
<meta charset="utf-8">
<meta name="referrer" content="no-referrer">
<title>Reset your password</title>
<script>
  const token=new URLSearchParams(location.hash.slice(1)).get('token');
  history.replaceState(null,'',location.pathname);
  const fragment=/^[a-f0-9]{32,128}$/i.test(token||'') ? '#token='+token : '';
  location.replace(${JSON.stringify(target.origin+'/reset-password')}+fragment);
</script>
<noscript>Enable JavaScript to reset your password.</noscript>`;
}
