import { mailMock } from './supabase-fixture.mjs';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createServer } from 'node:net';
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { resolve } from 'node:path';

const executable=process.execPath;
const cli=resolve('node_modules/@playwright/test/cli.js');
const args=[cli,'test',...process.argv.slice(2)];
const listener=createServer();
listener.listen(0,'127.0.0.1');
await once(listener,'listening');
const port=listener.address().port;
await new Promise(done=>listener.close(done));
mkdirSync('data',{recursive:true});
const directory=mkdtempSync(resolve('data','browser-'));
const env={
  ...process.env,SUPABASE_DATABASE_URL:'',SUPABASE_STORAGE_BUCKET:'',
  SUPABASE_URL:'https://auth-fixture.test',SUPABASE_SECRET_KEY:'fixture-secret',SUPABASE_PUBLISHABLE_KEY:'fixture-public',
  PORT:String(port),HOST:'127.0.0.1',DATA_DIR:directory,DEMO_PAYMENTS:'true',
  ADMIN_EMAIL:'browser-admin@mahalaxmi.test',ADMIN_PASSWORD:'browser-admin-test-password',
  APP_ORIGIN:'http://127.0.0.1:'+port,COOKIE_SECURE:'false',TRUST_PROXY:'',
  RAZORPAY_KEY_ID:'',RAZORPAY_KEY_SECRET:'',RAZORPAY_WEBHOOK_SECRET:'',PASSWORD_RESET_REDIRECT_URL:'https://hapaniharsh.github.io/Clothing-Design-Collation-App/reset-password/'
};
const server=spawn(executable,['--import','data:text/javascript,'+encodeURIComponent(mailMock),'server/index.mjs'],{env,stdio:['ignore','pipe','inherit']});
try {
  await new Promise((done,reject)=>{
    const timer=setTimeout(()=>reject(new Error('Browser test server did not start.')),15000);
    server.stdout.on('data',data=>{if(String(data).includes('is running')){clearTimeout(timer);done();}});
    server.once('exit',()=>{clearTimeout(timer);reject(new Error('Browser test server stopped.'));});
  });
  const browser=spawn(executable,args,{stdio:'inherit',env:{
    ...process.env,TEST_URL:'http://127.0.0.1:'+port,TEST_MANAGED_SERVER:'true',TEST_MAIL_FILE:resolve(directory,'reset-mail.jsonl')
  }});
  const [code]=await once(browser,'exit');
  process.exitCode=code??1;
} finally {
  if (server.exitCode===null && !server.signalCode) {
    const closed=once(server,'exit');
    server.kill();
    await closed;
  }
  rmSync(directory,{recursive:true,force:true,maxRetries:3,retryDelay:100});
}
