import { useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { CreditCard, Gift, Wallet } from 'lucide-react';
import { Modal } from '../components';
import { useShop } from '../context';
import { api, brandName, message, money, type PayMethod, type PayTarget } from '../model';

type GatewayResponse = {razorpay_order_id:string;razorpay_payment_id:string;razorpay_signature:string};
type GatewayInstance = {open:()=>void;on:(event:string,handler:()=>void)=>void};
declare global { interface Window { Razorpay?: new (options:Record<string,unknown>)=>GatewayInstance } }
let gatewayScript:Promise<void>|undefined;
function loadRazorpay() {
  if(window.Razorpay) return Promise.resolve();
  if(!gatewayScript) gatewayScript=new Promise<void>((resolve,reject)=>{
    const script=document.createElement('script');
    script.src='https://checkout.razorpay.com/v1/checkout.js';
    script.onload=()=>resolve();
    script.onerror=()=>{script.remove();gatewayScript=undefined;reject(new Error('Could not load Razorpay Checkout.'));};
    document.head.append(script);
  });
  return gatewayScript;
}
export function Checkout({target,close}: {target:PayTarget;close:()=>void}) {
  const {catalog,account,cart,refresh,notify}=useShop();
  const navigate=useNavigate();
  const [busy,setBusy]=useState(false),[error,setError]=useState('');
  const [gatewayOpen,setGatewayOpen]=useState(false);
  const completed=useRef(false);
  const plan=catalog.packages.find(item=>item.id===target.packageId);
  const items=[...catalog.products,...catalog.bulk].filter(item=>target.item ? item.id===target.item : !plan&&cart.includes(item.id));
  const total=plan?.price??items.reduce((sum,item)=>sum+item.price,0);
  const available=target.packageId ? Boolean(plan) : target.item ? Boolean(items.length) : !!items.length&&items.length===cart.length;
  const credit=items.length===1&&items[0].format!=='ZIP'&&account?.credits.some(item=>
    item.remaining>0&&new Date(item.expires)>new Date()&&
    (item.source==='demo' ? catalog.payment==='demo' : item.source==='razorpay-test' ? catalog.payment==='test' : true));
  const isGateway=catalog.payment==='test'||catalog.payment==='live';
  const complete=(success:boolean)=>{
    if(completed.current) return;
    completed.current=true;
    close();
    navigate(success?'/payment/success':'/payment/failure');
    if(success) void refresh(true).catch(()=>notify('Payment confirmed. Reload your downloads to see the order.'));
  };
  const pay=async(method:PayMethod,result?:string)=>{
    if(busy||!available) return;
    setBusy(true);setError('');
    try {
      const order=await api<{id:string;key?:string;order?:string;amount:number}>('/payments','POST',{...target,method});
      if(method==='demo'){
        const status=await api<{failed?:boolean}>('/payments/'+order.id+'/verify','POST',{result});
        complete(!status.failed);
      }else if(method==='razorpay'){
        await loadRazorpay();
        if(!window.Razorpay||!order.key||!order.order) throw new Error('Could not open Razorpay Checkout.');
        let verifying=false;
        const instance=new window.Razorpay({key:order.key,order_id:order.order,amount:order.amount,currency:'INR',name:brandName,
          prefill:{name:account?.user.name,email:account?.user.email,contact:account?.user.phone},theme:{color:'#1B3B1A'},
          handler:async(result:GatewayResponse)=>{
            verifying=true;
            try {await api('/payments/'+order.id+'/verify','POST',result);complete(true);}
            catch(error) {complete(false);notify(message(error));}
          },modal:{ondismiss:()=>{if(!verifying)complete(false);}}
        });
        instance.on('payment.failed',()=>notify('Payment failed. You can retry from Razorpay Checkout.'));
        flushSync(()=>setGatewayOpen(true));
        try{instance.open();}
        catch(error){setGatewayOpen(false);throw error;}
      }else complete(true);
    }catch(error){setError(message(error));}finally{setBusy(false);}
  };
  if(gatewayOpen) return null;
  return <Modal title="Checkout" close={busy?()=>{}:close}><div className="checkout-summary"><span>{plan?.name || (target.item ? items[0]?.name : items.length+' designs')}</span><strong>{money(total,true)}</strong></div>
    <div className="form-stack">
      {!available&&<p role="alert">One or more checkout items are unavailable.</p>}
      {available&&catalog.payment==='demo'&&<><p className="checkout-note">Demonstration payment. No money will be charged.</p><button disabled={busy} className="button primary" onClick={()=>void pay('demo','success')}><CreditCard size={19}/> Simulate successful payment</button><button disabled={busy} className="button outline" onClick={()=>void pay('demo','fail')}>Simulate failed payment</button></>}
      {available&&isGateway&&<button disabled={busy} className="button primary" onClick={()=>void pay('razorpay')}><CreditCard size={19}/> {catalog.payment==='test'?'Test UPI or card payment':'Pay by UPI or card'}</button>}
      {available&&!!account&&account.user.wallet>=total&&total>0&&<button disabled={busy} className="button outline" onClick={()=>void pay('wallet')}><Wallet size={18}/> Pay with wallet</button>}
      {available&&credit&&<button disabled={busy} className="button outline" onClick={()=>void pay('credits')}><Gift size={18}/> Redeem 1 design credit</button>}
      {available&&catalog.payment==='disabled'&&!credit&&(account?.user.wallet||0)<total&&<p>Online payments are currently unavailable.</p>}
      {busy&&<p role="status">Processing…</p>}{error&&<p role="alert" className="form-error">{error}</p>}
    </div>
  </Modal>;
}
