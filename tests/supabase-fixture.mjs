export const mailMock=`
    import { appendFileSync } from 'node:fs';
    import { resolve } from 'node:path';
    import {randomBytes} from 'node:crypto';
    let identity,otp,updated,access;
    const fetchOriginal = globalThis.fetch;

    const objects = new Map();
    globalThis.fetch = async (url,options) => {
      if (['https://auth-fixture.test','https://storage-fixture.test'].includes(new URL(url).origin) && String(url).includes('/auth/v1/')) {
        const {pathname,searchParams}=new URL(url);
        const body=JSON.parse(options.body||'{}');
        const reject=code=>Response.json({code:400,error_code:code,msg:code},{status:400});
        const session=()=>Response.json({user:identity,access_token:'test-access',refresh_token:'test-refresh',expires_in:3600,token_type:'bearer'});
        if(pathname==='/auth/v1/admin/users') {
          if(identity) return reject('email_exists');
          identity={id:'3f3f12af-84ac-45f4-ac0f-4f98ce167a16',email:body.email,app_metadata:body.app_metadata};
          return Response.json(identity);
        }
        if(pathname==='/auth/v1/recover') {
          otp=randomBytes(32).toString('hex');
          let link=searchParams.get('redirect_to')+'#token='+otp;
          if(body.email==='browser-recovery@example.com'){
            const claims={session_id:otp,sub:identity.id,amr:[{method:'otp'}],exp:Math.floor(Date.now()/1000)+3600};
            access='eyJhbGciOiJIUzI1NiJ9.'+Buffer.from(JSON.stringify(claims)).toString('base64url')+'.YWJj';
            link=searchParams.get('redirect_to')+'#access_token='+access+'&refresh_token=test-refresh&token_type=bearer&type=recovery';
            otp=null;
          }
          appendFileSync(resolve(process.env.DATA_DIR,'reset-mail.jsonl'),JSON.stringify({link,to:[body.email]})+'\\n');
          return Response.json({});
        }
        if(pathname==='/auth/v1/verify') {
          if(!otp||body.token_hash!==otp||body.type!=='recovery') return reject('otp_expired');
          otp=null;
          return session();
        }
        if(access&&new Headers(options.headers).get('authorization')==='Bearer '+access){
          if(pathname==='/auth/v1/logout')access=null;
          if(pathname==='/auth/v1/user'){
            if(options.method==='PUT')updated=body.password;
            return Response.json(identity);
          }
        }
        if(pathname==='/auth/v1/user' && options.method==='PUT' && new Headers(options.headers).get('authorization')==='Bearer test-access') {
          updated=body.password;
          return Response.json(identity);
        }
        if(pathname==='/auth/v1/token') return body.password===updated?session():reject('invalid_credentials');
        if(pathname==='/auth/v1/logout'||pathname==='/auth/v1/admin/users/3f3f12af-84ac-45f4-ac0f-4f98ce167a16') return Response.json({});
        if(pathname==='/auth/v1/user')return reject('invalid_credentials');
        throw new Error('Unexpected auth request');
      }
      const {origin,pathname} = new URL(url);
      if (origin !== 'https://storage-fixture.test') return fetchOriginal(url,options);
      if (new Headers(options.headers).get('apikey') !== 'test-storage-secret') return Response.json({message:'Unauthorized'},{status:401});
      if (pathname === '/storage/v1/bucket/test-files') return Response.json({id:'test-files',public:false});
      const prefix = '/storage/v1/object/test-files';
      if (options.method === 'DELETE' && pathname === prefix) {
        for (const key of JSON.parse(options.body).prefixes) objects.delete(key);
        return Response.json([]);
      }
      if (!pathname.startsWith(prefix+'/')) throw new Error('Unexpected test storage endpoint');
      const key = pathname.slice(prefix.length+1);
      if (options.method === 'POST') {
        objects.set(key,options.body);
        return Response.json({Key:'test-files/'+key});
      }
      const data = objects.get(key);
      return data ? new Response(data) : Response.json({code:'NoSuchKey',message:'Missing test object'},{status:404});
    };
  `;
