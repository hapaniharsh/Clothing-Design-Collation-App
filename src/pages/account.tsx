import { useEffect, useLayoutEffect, useState, type FormEvent, type ReactNode } from 'react';
import { Eye, EyeOff, CalendarDays, CircleCheck, CircleX, Download, ExternalLink, Gift, Heart, Layers3, Mail, Phone, Send, ShieldCheck, ShoppingBag, Trash2 } from 'lucide-react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ActionLink, Brand, DesignGrid, Empty, IconButton, Modal, PageTitle } from '../components';
import { useShop } from '../context';
import { ApiError, staticStorefront, offlineMessage } from '../services/api';
import { ReviewOrder } from './reviews';
import { api, brandName, date, designUrl, downloadUrl, message, money, type Order } from '../model';

export function Cart() {
  const {catalog,cart,setList,pay,loading}=useShop();
  const available=[...catalog.products,...catalog.bulk];
  const products=cart.flatMap(id=>available.find(row=>row.id===id)||[]);
  const unavailable=loading ? [] : cart.filter(id=>!available.some(row=>row.id===id));
  const original=products.reduce((sum,item)=>sum+item.original,0);
  const total=products.reduce((sum,item)=>sum+item.price,0);
  return <><PageTitle title="Shopping Cart" description={products.length ? products.length+' design'+(products.length===1?'':'s')+' in your bag' : undefined}/><div className="cart-layout"><div className="rows">
    {loading ? <div className="loading" role="status">Loading your cart?</div> : !cart.length&&<Empty title="Your cart is empty" action={<ActionLink to="/">Explore designs</ActionLink>}/>}
    {products.map(item=><article className="panel row" key={item.id}><Link to={designUrl(item)}><img className="row-image" src={item.image} alt={item.name}/></Link><div className="row-body"><Link className="row-title" to={designUrl(item)}>{item.name}</Link><p>#{item.id} · {item.format}</p><div className="inline-price"><strong>{money(item.price)}</strong>{item.original>item.price&&<del>{money(item.original)}</del>}</div></div><IconButton label={'Remove '+item.name} onClick={()=>void setList('cart',item.id,false)}><Trash2 size={19}/></IconButton></article>)}
    {unavailable.map(item=><article className="panel row" key={item}><div className="row-body"><strong>Design #{item}</strong><p>Currently unavailable</p></div><IconButton label={'Remove unavailable design '+item} onClick={()=>void setList('cart',item,false)}><Trash2 size={19}/></IconButton></article>)}
  </div><aside className="panel billing"><h2>Order summary</h2><dl><div><dt>Item Total</dt><dd>{money(original,true)}</dd></div><div><dt>Discount</dt><dd>{original>total?'−':''}{money(original-total,true)}</dd></div><div className="billing-total"><dt>Total Amount</dt><dd>{money(total,true)}</dd></div></dl><button className="button primary" disabled={!products.length||!!unavailable.length} onClick={()=>pay({})}>Checkout <ShieldCheck size={19}/></button></aside></div></>;
}

const purchaseTime=new Intl.DateTimeFormat('en-IN',{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Kolkata'});
const paymentLabels:Record<string,string>={
  credits:'Credit redeemed',
  'credits-demo':'Demo credit redeemed',
  'credits-test':'Test credit redeemed',
  demo:'Demo payment verified',
  'razorpay-test':'Test payment verified',
};
function PurchaseFacts({order,details=false}:{order:Order;details?:boolean}) {
  return <dl className="purchase-facts">
    <div><dt>Design ID</dt><dd>{order.item==='00001'?'#00001':order.item}</dd></div>
    <div><dt>Order ID</dt><dd>{order.id}</dd></div>
    <div><dt>Purchased (IST)</dt><dd><time dateTime={order.created}>{purchaseTime.format(new Date(order.created))}</time></dd></div>
    <div><dt>Purchase price</dt><dd>{money(order.amount,true)}</dd></div>
    <div><dt>Payment status</dt><dd><span className="pill">{paymentLabels[order.source]??'Paid'}</span></dd></div>
    {details&&<>
      <div><dt>File format</dt><dd>{order.format}</dd></div>
      <div><dt>Download status</dt><dd>{order.revoked?'Suspended':order.downloaded?'Previously downloaded':'Available'}</dd></div>
    </>}
  </dl>;
}

export function Orders() {
  const {account,catalog,loading,refresh,refreshAfterDownload,notify}=useShop();
  const [selectedId,setSelectedId]=useState<string>();
  const [reviewItem,setReviewItem]=useState<string>();
  const accountId=account?.user.id;
  const selected=account?.orders.find(order=>order.id===selectedId);
  const designs=[...catalog.products,...catalog.bulk];
  useEffect(()=>{
    if(accountId) void refresh().catch(error=>notify(message(error)));
  },[accountId,refresh,notify]);

  return <><PageTitle title="My Orders" description="View and manage your purchased designs."/>
    {loading ? <div className="loading" role="status">Loading your orders…</div>
      : !account?.orders.length ? <Empty title="No Orders Yet" description="Your purchased designs will appear here." icon={<ShoppingBag size={31} strokeWidth={1.55}/>}
        action={account ? <ActionLink to="/product-design">Explore Designs</ActionLink> : <ActionLink to="/login?next=%2Forders">Sign In</ActionLink>}/>
      : <div className="rows">
        {account.orders.map(order=>{
          const design=designs.find(item=>item.id===order.item);
          return <article className="panel purchase-card" key={order.id}>
            <div className="purchase-product"><img className="row-image" src={order.image} alt="" loading="lazy"/>
              <h2>{design ? <Link to={designUrl(design)}>{order.title}</Link> : order.title}</h2>
            </div>
            <PurchaseFacts order={order}/>
            <div className="purchase-actions">
              <button className="button outline" type="button" aria-haspopup="dialog" onClick={()=>setSelectedId(order.id)}>View Details</button>
              {order.revoked ? <ActionLink className="button outline" to="/contact">Contact support</ActionLink>
                : <a className="button primary" href={downloadUrl(order.item)} onClick={refreshAfterDownload}><Download size={18} aria-hidden="true"/> Download Design</a>}
              {!order.revoked&&['wallet','razorpay','credits'].includes(order.source)&&<button className="text-link" type="button" onClick={()=>setReviewItem(order.item)}>Write Review</button>}
            </div>
          </article>;
        })}
      </div>}
    {selected&&<Modal title={selected.title} close={()=>setSelectedId(undefined)}><PurchaseFacts order={selected} details/></Modal>}
    {reviewItem&&<ReviewOrder item={reviewItem} close={()=>setReviewItem(undefined)}/>}
  </>;
}
export function Packages() {
  const {catalog,account,pay}=useShop();
  return <><PageTitle title="Buy Package" description="Buy design credits and redeem them on individual embroidery designs."/>
    {!!account?.credits.length&&<section className="panel credit-panel"><h2>My packages</h2>{account.credits.map(credit=><div className="credit-row" key={credit.id}><strong>{credit.name}</strong><span>{credit.remaining} credits remaining</span><span>{new Date(credit.expires)>new Date()?'Expires':'Expired'} {date(credit.expires)}</span></div>)}</section>}
    <div className="rows">{catalog.packages.map(plan=><article className="panel plan" key={plan.id}>
      <span className="plan-icon"><Gift size={27} strokeWidth={1.6}/></span><div className="row-body"><h2>{plan.name}</h2><div className="plan-meta"><span><Layers3 size={16}/>{plan.quantity} Designs</span><span><CalendarDays size={16}/>{plan.months} Months</span></div><p>{money(plan.price/plan.quantity,true)} per design</p></div>
      <div className="plan-buy"><strong>{money(plan.price)}</strong><button className="button primary" onClick={()=>pay({packageId:plan.id})}>Buy Now</button></div>
    </article>)}</div>{!catalog.packages.length&&<Empty title="No packages available"/>}</>;
}
export function Notifications() {
  const {catalog,read,setList}=useShop();
  const unread=catalog.notifications.filter(notice=>!read.includes(notice.id));
  const sorted=[...catalog.notifications].sort((a,b)=>b.date.localeCompare(a.date));
  return <><PageTitle title="Notifications" description={unread.length ? unread.length+' unread' : 'You’re all caught up.'}>
    {!!unread.length&&<button className="button outline" onClick={()=>void (async()=>{for(const notice of unread) await setList('read',notice.id,true);})()}>Mark all read</button>}
  </PageTitle>
  <div className="rows">{sorted.map(notice=><article className={'panel row notification '+(read.includes(notice.id)?'':'unread')} key={notice.id}><Brand compact/><div className="row-body">
    <h2>{notice.title}</h2><p>{notice.description}</p>
    <div className="notice-actions">{notice.link&&<ActionLink className="text-link" to={notice.link}>Open <ExternalLink size={14}/></ActionLink>}
    {!read.includes(notice.id)&&<button className="text-link" onClick={()=>void setList('read',notice.id,true)}>Mark as read</button>}</div>
  </div><time dateTime={notice.date}>{date(notice.date)}</time></article>)}</div>{!sorted.length&&<Empty title="No notifications"/>}</>;
}
export function Favourites() {
  const {catalog,favourites,setList,loading}=useShop();
  const designs=[...catalog.products,...catalog.bulk].filter(item=>favourites.includes(item.id));
  return <><PageTitle title="Favourite Designs" description="Your saved embroidery designs, all in one place."/>
    {designs.length ? <DesignGrid designs={designs} onRemoveFavourite={id=>void setList('favourites',id,false)}/>
      : loading ? <div className="loading" role="status">Loading your favourite designs…</div>
      : <Empty title="No Favourite Designs Yet" icon={<Heart size={31} strokeWidth={1.55}/>} action={<ActionLink to="/product-design">Explore Designs</ActionLink>}/>}
  </>;
}
export function AccountGate({children,next}: {children:ReactNode;next:string}) {
  const {account,loading}=useShop();
  if(loading&&!account) return <div className="loading">Loading account…</div>;
  if(!account) return <Empty title="Sign in to continue" action={<ActionLink to={'/login?next='+encodeURIComponent(next)}>Sign in</ActionLink>}/>;
  return children;
}
export function AuthPage({register=false}:{register?:boolean}) {
  const {refresh,notify}=useShop();
  const navigate=useNavigate();
  const [params]=useSearchParams();
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const next=params.get('next')||'/';
  const redirect=/^\/(?![/\\])[^\\\x00-\x20\x7f]*$/.test(next) ? next : '/';
  const submit=async(event:FormEvent<HTMLFormElement>)=>{
    event.preventDefault();
    if(staticStorefront || busy) return;
    setBusy(true); setError('');
    try {
      await api('/auth/'+(register?'register':'login'),'POST',Object.fromEntries(new FormData(event.currentTarget)));
      await refresh(true); notify(register?'Your account is ready.':'Signed in.'); navigate(redirect,{replace:true});
    } catch(error){setError(message(error));}
    finally{setBusy(false);}
  };
  return <section className="panel auth-panel"><Brand compact/><PageTitle title={register?'Create your account':'Welcome back'} description={register?'Register to purchase and download designs.':'Sign in with your email and password.'}/>
    {staticStorefront&&<p role="status">{offlineMessage}</p>}
    <form className="form-stack" method="post" onSubmit={submit}>
      {register&&<><label>Full name<input name="name" disabled={staticStorefront} maxLength={80} required autoComplete="name"/></label><label>Mobile number <span className="subtle">(optional)</span><input name="phone" disabled={staticStorefront} type="tel" maxLength={25} autoComplete="tel"/></label></>}
      <label>Email<input name="email" type="email" inputMode="email" autoCapitalize="none" spellCheck={false} enterKeyHint="next" required autoComplete="email"/></label>
      <label>Password<input name="password" type="password" enterKeyHint="go" minLength={register?10:1} maxLength={128} required autoComplete={register?'new-password':'current-password'}/></label>
      {!register&&<Link className="auth-recovery-link" to={'/forgot-password?next='+encodeURIComponent(redirect)}>Forgot password?</Link>}
      {error&&<p className="form-error" role="alert">{error}</p>}<button className="button primary" disabled={busy||staticStorefront}>{busy?'Please wait…':register?'Create account':'Sign in'}</button>
    </form><p className="auth-switch">{register?'Already have an account?':'New to '+brandName+'?'} <Link to={(register?'/login':'/register')+'?next='+encodeURIComponent(redirect)}>{register?'Sign in':'Create account'}</Link></p>
  </section>;
}
function PasswordField({confirm=false}:{confirm?:boolean}) {
  const [visible,setVisible]=useState(false);
  const name=confirm?'confirmPassword':'password';
  const title=confirm?'Confirm new password':'New password';
  const Icon=visible?EyeOff:Eye;
  return <div>
    <label htmlFor={name}>{title}</label>
    <div className="recovery-field">
      <input id={name} name={name} type={visible?'text':'password'} minLength={10} maxLength={128} required autoComplete="new-password"/>
      <button type="button" aria-label={(visible?'Hide ':'Show ')+title.toLowerCase()} onClick={()=>setVisible(!visible)}>
        <Icon size={19} aria-hidden="true"/>
      </button>
    </div>
  </div>;
}

export function PasswordRecovery({reset=false}:{reset?:boolean}) {
  const [params]=useSearchParams();
  const {refresh,notify}=useShop();
  const navigate=useNavigate();
  const [token]=useState(()=>reset?new URLSearchParams(window.location.hash.slice(1)).get('token'):'');
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const [sent,setSent]=useState(false);
  const [seconds,setSeconds]=useState(0);
  const [invalid,setInvalid]=useState(reset&&!/^[a-f0-9]{32,128}$/i.test(token||''));
  const next=params.get('next');
  const login=next ? '/login?next='+encodeURIComponent(next) : '/login';
  useLayoutEffect(()=>{
    if(reset && (window.location.hash||window.location.search)) navigate('/reset-password',{replace:true});
  },[reset,navigate]);
  useEffect(()=>{
    if(!seconds) return;
    const timer=window.setTimeout(()=>setSeconds(seconds-1),1000);
    return ()=>clearTimeout(timer);
  },[seconds]);

  const submit=async(event:FormEvent<HTMLFormElement>)=>{
    event.preventDefault();
    if(busy||seconds||invalid) return;
    const data=new FormData(event.currentTarget);
    const email=String(data.get('email')).trim();
    const password=String(data.get('password'));
    if(!reset&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return setError('Enter a valid email address.');
    if(reset && (password.length<10 || password.length>128)) return setError('Enter a password of 10 to 128 characters.');
    if(reset && password!==data.get('confirmPassword')) return setError('The passwords must match.');
    setError('');
    setBusy(true);
    try {
      if(reset) {
        await api('/auth/reset-password','POST',{token,password});
        await refresh(true).catch(()=>undefined);
        navigate('/login',{replace:true});
        notify('Your password was updated. Sign in with your new password.');
      } else {
        await api('/auth/forgot-password','POST',{email});
        setSent(true);
        setSeconds(60);
      }
    } catch(error) {
      if(reset && error instanceof ApiError && [400,422,502].includes(error.status)) setInvalid(true);
      setError(message(error));
    } finally {setBusy(false);}
  };
  return <section className="panel auth-panel"><Brand compact/>
    <PageTitle title={reset?'Reset your password':'Forgot your password?'}/>
    {staticStorefront&&<p role="status">{offlineMessage}</p>}
    {!invalid&&!staticStorefront&&<form className="form-stack" onSubmit={submit}>
      {reset ? <>
        <p className="subtle">Choose a new password of 10 to 128 characters.</p>
        <PasswordField/><PasswordField confirm/>
      </> : <label>Email<input name="email" type="email" maxLength={254} required autoComplete="email" readOnly={busy} onChange={()=>{setSent(false);setError('');}}/></label>}
      {sent&&<p role="status">If an account exists for that email, we will send a password reset link. Check your inbox and spam folder.</p>}
      <button className="button primary" disabled={busy||seconds>0}>
        {busy?(reset?'Updating...':'Sending...'):reset?'Update password':seconds?'Resend in '+seconds+'s':sent?'Resend reset link':'Send reset link'}
      </button>
    </form>}
    {(invalid||error)&&<p className="form-error" role="alert">{error||'This reset link is invalid, expired or already used.'}</p>}
    {reset&&<p className="auth-switch"><Link to="/forgot-password">Resend reset link</Link></p>}
    <p className="auth-switch"><Link to={login}>Back to sign in</Link></p>
  </section>;
}
export function Profile() {
  const {account,notify,refresh}=useShop();
  const [busy,setBusy]=useState(false);
  const [photoVersion,setPhotoVersion]=useState(0);
  if(!account) return null;
  const submit=async(event:FormEvent<HTMLFormElement>)=>{
    event.preventDefault();setBusy(true);
    try{await api('/profile','PATCH',Object.fromEntries(new FormData(event.currentTarget)));await refresh(true);notify('Profile saved.');}
    catch(error){notify(message(error));}finally{setBusy(false);}
  };
  const updatePhoto=async(method:'PUT'|'DELETE',form?:HTMLFormElement)=>{
    const data=form&&new FormData(form);
    const photo=data?.get('avatar');
    if(photo instanceof File && photo.size>1500000){notify('Choose an image under 1.5 MB.');return;}
    setBusy(true);
    try{await api('/profile/avatar',method,data);form?.reset();await refresh(true);setPhotoVersion(Date.now());notify(method==='PUT'?'Profile photo saved.':'Profile photo removed.');}
    catch(error){notify(message(error));}finally{setBusy(false);}
  };
  return <><PageTitle title="My Profile"/><form className="panel form-stack standalone-form" onSubmit={submit}>
    <label>Name<input name="name" defaultValue={account.user.name} autoComplete="name" required maxLength={80}/></label>
    <label>Email<input type="email" value={account.user.email} readOnly/></label>
    <label>Mobile number<input name="phone" type="tel" defaultValue={account.user.phone} autoComplete="tel" maxLength={25}/></label>
    <button className="button primary" disabled={busy}>Save profile</button>
  </form><form className="panel form-stack standalone-form profile-photo" onSubmit={event=>{event.preventDefault();void updatePhoto('PUT',event.currentTarget);}}>
    {account.user.hasAvatar&&<img src={'/api/profile/avatar?v='+photoVersion} alt="Your profile photo"/>}
    <label>Profile photo<input name="avatar" type="file" accept="image/png,image/jpeg,image/webp" required/></label>
    <p className="subtle">If you write a review, this photo will appear with it.</p>
    <div className="actions"><button className="button" disabled={busy}>Save photo</button>{account.user.hasAvatar&&<button className="button outline" type="button" disabled={busy} onClick={()=>void updatePhoto('DELETE')}>Remove photo</button>}</div>
  </form></>;
}
export function DeleteAccount() {
  const {notify,refresh}=useShop();
  const navigate=useNavigate();
  const [confirm,setConfirm]=useState(false);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  return <><PageTitle title="Delete Account"/><div className="panel standalone-form"><p>Deleting your account removes access to designs, wallet balance, and unused package credits.</p><button className="button primary" onClick={()=>{setError('');setConfirm(true);}}>Delete my account</button></div>
  {confirm&&<Modal title="Confirm account deletion" close={()=>setConfirm(false)}><form className="form-stack" onSubmit={async event=>{
    event.preventDefault();setBusy(true);setError('');
    try{await api('/profile','DELETE',Object.fromEntries(new FormData(event.currentTarget)));await refresh(true);notify('Your account was deleted.');navigate('/');}
    catch(error){setError(message(error));}finally{setBusy(false);}
  }}><label>Enter your password<input type="password" name="password" required autoComplete="current-password"/></label>{error&&<p className="form-error" role="alert">{error}</p>}<button className="button primary" disabled={busy}>Permanently delete account</button></form></Modal>}</>;
}
const articles:Record<string,{title:string;paragraphs:string[]}>={
  privacy:{title:'Privacy Policy',paragraphs:['Your account stores your name, email address, optional mobile number, favourites, purchases, and package history so you can use the marketplace across devices.','Session cookies keep you signed in. Payment details are entered with the payment provider. You can update your profile or delete your account from the side menu.']},
  terms:{title:'Terms & Condition',paragraphs:['Review the design format and confirm compatibility with your embroidery machine before purchase. Access to an original file becomes available after confirmed payment or package redemption.','A package credit can be applied to an individual design while the package is active. The price, number of credits, and validity are shown before checkout.']},
  'how-to-use':{title:'How to use',paragraphs:['Search by design number, name, category, type, or format. Open a design to preview the image and technical details.','Sign in, add designs to your cart, and check out. If you have active package credits, select a credit on an individual design at checkout.','Visit Downloads to retrieve your files and check the format against your machine’s requirements.']},
};
function InformationPanel({paragraphs}:{paragraphs:string[]}) {
  return <article className="panel standalone-form prose">{paragraphs.map(paragraph=><p key={paragraph}>{paragraph}</p>)}</article>;
}
export function Information({page}:{page:string}) {
  const {catalog,notify}=useShop();
  const company=catalog.settings[0];
  const [rating,setRating]=useState(()=>Number(localStorage.getItem('mahalaxmi-rating')||0));
  const current=articles[page];
  if(current) return <><PageTitle title={current.title}/><InformationPanel paragraphs={current.paragraphs}/></>;
  if(page==='rate') return <><PageTitle title={'Rate '+brandName}/><section className="panel standalone-form"><p>How was your experience?</p><div className="stars">{[1,2,3,4,5].map(value=><button key={value} aria-label={value+' stars'} aria-pressed={rating===value} onClick={()=>setRating(value)}>{value<=rating?'★':'☆'}</button>)}</div><button className="button primary" disabled={!rating} onClick={()=>{localStorage.setItem('mahalaxmi-rating',String(rating));notify('Your rating was saved on this device.');}}>Save rating</button></section></>;
  if(page==='telegram') return <><PageTitle title="My Order With Telegram" description="Open the store’s Telegram group or view your orders here."/><div className="panel standalone-form actions">{company?.telegram&&<ActionLink to={company.telegram}><Send size={18}/> Telegram group</ActionLink>}<ActionLink to="/orders">View my orders</ActionLink>{!company?.telegram&&<p>Telegram has not been configured.</p>}</div></>;
  const guide=articles['how-to-use'];
  return <><PageTitle title="Help / Contact"/>
    <section className="help-section" aria-labelledby="help-guide-title">
      <h2 id="help-guide-title">{guide.title}</h2>
      <InformationPanel paragraphs={guide.paragraphs}/>
    </section>
    <section className="help-section" aria-labelledby="help-contact-title">
      <h2 id="help-contact-title">Contact information</h2>
      <ContactForm/>
      {(company?.phone||company?.email||company?.telegram||company?.whatsapp)&&<div className="contact-actions">
        {company.phone&&<a className="button outline" href={'tel:'+company.phone}><Phone size={17}/>{company.phone}</a>}
        {company.email&&<a className="button outline" href={'mailto:'+company.email}><Mail size={17}/>{company.email}</a>}
        {company.telegram&&<ActionLink to={company.telegram}><Send size={17}/> Telegram group</ActionLink>}
        {company.whatsapp&&<ActionLink to={company.whatsapp}>WhatsApp group</ActionLink>}
      </div>}
    </section>
  </>;
}
function ContactForm() {
  const [busy,setBusy]=useState(false);
  const [sent,setSent]=useState(false);
  const [error,setError]=useState('');
  const submit=async(event:FormEvent<HTMLFormElement>)=>{
    event.preventDefault();
    const form=event.currentTarget;
    setBusy(true);
    setSent(false);
    setError('');
    try {
      await api('/contact','POST',Object.fromEntries(new FormData(form)));
      form.reset();
      setSent(true);
    } catch(error){setError(message(error));}
    finally{setBusy(false);}
  };
  return <form className="contact-form" aria-label="Contact support" onSubmit={submit}>
    <div className="contact-form-row">
      <label><span className="sr-only">Name</span><input name="name" autoComplete="name" placeholder="Name" maxLength={80} required/></label>
      <label><span className="sr-only">Email</span><input name="email" type="email" autoComplete="email" placeholder="Email" maxLength={254} required/></label>
    </div>
    <label><span className="sr-only">Phone (optional)</span><input name="phone" type="tel" autoComplete="tel" placeholder="Phone (optional)" maxLength={30}/></label>
    <label><span className="sr-only">Comment</span><textarea name="comment" placeholder="Comment" maxLength={3000} required/></label>
    <button className="button contact-submit" disabled={busy}>{busy?'Submitting…':'Submit'}</button>
    {sent&&<p role="status">Your message was sent.</p>}
    {error&&<p className="form-error" role="alert">{error}</p>}
  </form>;
}
export function PaymentResult({success,cancelled=false}:{success:boolean;cancelled?:boolean}) {
  return <div className="panel payment-result">{success?<CircleCheck size={49}/>:<CircleX size={49}/>}<h1>{success?'Payment successful':cancelled?'Payment cancelled':'Payment unsuccessful'}</h1><p>{success?'Your designs or package credits are ready.':cancelled?'Checkout was closed. You can return to the cart or check your orders.':'You can return to checkout or check your orders if your payment is still settling.'}</p><div className="actions">{success?<><ActionLink to="/orders">View Downloads</ActionLink><ActionLink className="button outline" to="/packages">View Packages</ActionLink></>:<><ActionLink to="/cart">Return to cart</ActionLink><ActionLink className="button outline" to="/orders">Check my orders</ActionLink></>}</div></div>;
}

export function PaymentPending() {
  const {account,refresh}=useShop();
  const [params]=useSearchParams();
  const navigate=useNavigate();
  const [error,setError]=useState('');
  const reference=params.get('ref')||'';
  const valid=/^[a-f0-9]{32}$/.test(reference);
  const userId=account?.user.id;
  useEffect(()=>{
    if(!valid||!userId) return;
    const controller=new AbortController();
    let timer:number|undefined;
    const check=async()=>{
      try {
        const result=await api<{status:'paid'|'pending'|'failed'}>('/payments/'+reference,'GET',undefined,controller.signal);
        if(controller.signal.aborted) return;
        if(result.status!=='pending') {
          if(result.status==='paid') void refresh(true).catch(()=>undefined);
          navigate(result.status==='paid'?'/payment/success':'/payment/failure',{replace:true});
          return;
        }
      } catch(error) {
        if(controller.signal.aborted) return;
        if(error instanceof ApiError&&error.status<500) {setError(message(error));return;}
      }
      timer=window.setTimeout(()=>void check(),5000);
    };
    void check();
    return ()=>{controller.abort();window.clearTimeout(timer);};
  },[navigate,reference,refresh,userId,valid]);
  if(!valid) return <Empty title="Payment reference unavailable" action={<ActionLink to="/orders">Check my orders</ActionLink>}/>;
  return <AccountGate next={'/payment/pending?ref='+reference}>
    <div className="panel payment-result"><h1>Payment pending</h1>
      {error ? <p className="form-error" role="alert">{error}</p> : <p role="status">We’ll check for confirmation automatically. Your order appears once the payment is confirmed.</p>}
      <ActionLink to="/orders">Check my orders</ActionLink>
    </div>
  </AccountGate>;
}
