import { useState, type FormEvent, type ReactNode } from 'react';
import { CalendarDays, CircleCheck, CircleX, Download, ExternalLink, Gift, Layers3, Mail, Phone, Send, ShieldCheck, Trash2, Wallet } from 'lucide-react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ActionLink, Brand, DesignGrid, Empty, IconButton, Modal, PageTitle } from '../components';
import { useShop } from '../context';
import { ReviewOrder } from './reviews';
import { api, brandName, date, designUrl, downloadUrl, message, money } from '../model';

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

export function Orders() {
  const {account,catalog,loading,refreshAfterDownload}=useShop();
  const [reviewItem,setReviewItem]=useState<string>();
  return <><PageTitle title="Downloads" description="Find your purchased and redeemed embroidery files."/>
    {loading ? <div className="loading" role="status">Loading your orders?</div> : !account?.orders.length ? <Empty title="No orders found" action={account ? <ActionLink to="/">Explore designs</ActionLink> : <ActionLink to="/login?next=%2Fdownloads">Sign in</ActionLink>}/> : <div className="rows orders">
      {account.orders.map(order=>{
        const design=[...catalog.products,...catalog.bulk].find(item=>item.id===order.item);
        return <article className="panel row order-row" key={order.id}><img className="row-image" src={order.image} alt={order.title}/><div className="row-body">
          {design?<Link className="row-title" to={designUrl(design)}>{order.title}</Link>:<strong>{order.title}</strong>}<p>Design #{order.item} · {order.format} · {date(order.created)}</p><p className="order-id">Order {order.id}</p>
          <span className="pill">{order.source==='credits-demo'?'Demo credit redeemed':order.source.startsWith('credits')?'Redeemed':order.source==='demo'?'Demo payment verified':order.source==='razorpay-test'?'Test payment verified':'Paid'}</span>
        </div>{!order.revoked&&['wallet','razorpay','credits'].includes(order.source)&&<button className="button outline" type="button" onClick={()=>setReviewItem(order.item)}>Write Review</button>}{order.revoked?<ActionLink className="button outline" to="/contact">Contact support</ActionLink>:<a className="button outline" href={downloadUrl(order.item)} onClick={refreshAfterDownload}><Download size={19}/> {order.downloaded?'Download Again':'Download'}</a>}</article>;
      })}
    </div>}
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
  const {catalog,favourites}=useShop();
  const designs=[...catalog.products,...catalog.bulk].filter(item=>favourites.includes(item.id));
  return <><PageTitle title="Favourite Designs" description="Keep your favourite designs in one place."/>{designs.length?<DesignGrid designs={designs}/>:<Empty title="No favourite designs yet" action={<ActionLink to="/">Explore designs</ActionLink>}/>}</>;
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
  const redirect=/^\/(?![/\\])[^\\]*$/.test(next) ? next : '/';
  const submit=async(event:FormEvent<HTMLFormElement>)=>{
    event.preventDefault(); setBusy(true); setError('');
    try {
      await api('/auth/'+(register?'register':'login'),'POST',Object.fromEntries(new FormData(event.currentTarget)));
      await refresh(true); notify(register?'Your account is ready.':'Signed in.'); navigate(redirect,{replace:true});
    } catch(error){setError(message(error));}
    finally{setBusy(false);}
  };
  return <section className="panel auth-panel"><Brand compact/><PageTitle title={register?'Create your account':'Welcome back'} description={register?'Register to purchase and download designs.':'Sign in with your email and password.'}/>
    <form className="form-stack" onSubmit={submit}>
      {register&&<><label>Full name<input name="name" maxLength={80} required autoComplete="name"/></label><label>Mobile number <span className="subtle">(optional)</span><input name="phone" type="tel" maxLength={25} autoComplete="tel"/></label></>}
      <label>Email<input name="email" type="email" required autoComplete="email"/></label>
      <label>Password<input name="password" type="password" minLength={register?10:1} maxLength={128} required autoComplete={register?'new-password':'current-password'}/></label>
      {error&&<p className="form-error" role="alert">{error}</p>}<button className="button primary" disabled={busy}>{busy?'Please wait…':register?'Create account':'Sign in'}</button>
    </form><p className="auth-switch">{register?'Already have an account?':'New to '+brandName+'?'} <Link to={(register?'/login':'/register')+'?next='+encodeURIComponent(redirect)}>{register?'Sign in':'Create account'}</Link></p>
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
export function WalletPage() {
  const {account}=useShop();
  if(!account) return null;
  return <><PageTitle title="My Balance"/><div className="wallet-total panel"><Wallet size={30}/><div><p>Available wallet balance</p><strong>{money(account.user.wallet,true)}</strong></div></div>
  <section className="wallet-history"><h2>Transaction history</h2>{account.transactions.length?<div className="rows">{account.transactions.map(row=><article className="row panel" key={row.id}><div className="row-body"><strong>{row.description}</strong><p>{date(row.date)} · {row.method}</p></div><strong>{money(row.amount,true)}</strong></article>)}</div>:<Empty title="No transactions yet"/>}</section></>;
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
export function Information({page}:{page:string}) {
  const {catalog,notify}=useShop();
  const company=catalog.settings[0];
  const [rating,setRating]=useState(()=>Number(localStorage.getItem('mahalaxmi-rating')||0));
  const current=articles[page];
  if(current) return <><PageTitle title={current.title}/><article className="panel standalone-form prose">{current.paragraphs.map(paragraph=><p key={paragraph}>{paragraph}</p>)}</article></>;
  if(page==='rate') return <><PageTitle title={'Rate '+brandName}/><section className="panel standalone-form"><p>How was your experience?</p><div className="stars">{[1,2,3,4,5].map(value=><button key={value} aria-label={value+' stars'} aria-pressed={rating===value} onClick={()=>setRating(value)}>{value<=rating?'★':'☆'}</button>)}</div><button className="button primary" disabled={!rating} onClick={()=>{localStorage.setItem('mahalaxmi-rating',String(rating));notify('Your rating was saved on this device.');}}>Save rating</button></section></>;
  if(page==='telegram') return <><PageTitle title="My Order With Telegram" description="Open the store’s Telegram group or view your orders here."/><div className="panel standalone-form actions">{company?.telegram&&<ActionLink to={company.telegram}><Send size={18}/> Telegram group</ActionLink>}<ActionLink to="/downloads">View my orders</ActionLink>{!company?.telegram&&<p>Telegram has not been configured.</p>}</div></>;
  return <><PageTitle title="Help / Contact"/><div className="panel standalone-form contact-actions">
    {company?.phone&&<a className="button outline" href={'tel:'+company.phone}><Phone size={17}/>{company.phone}</a>}
    {company?.email&&<a className="button outline" href={'mailto:'+company.email}><Mail size={17}/>{company.email}</a>}
    {company?.telegram&&<ActionLink to={company.telegram}><Send size={17}/> Telegram group</ActionLink>}
    {company?.whatsapp&&<ActionLink to={company.whatsapp}>WhatsApp group</ActionLink>}
    {!(company?.phone||company?.email||company?.telegram||company?.whatsapp)&&<p>Store contact details have not been configured.</p>}
    <ActionLink to="/how-to-use" className="button outline">Read the user guide</ActionLink>
  </div></>;
}
export function PaymentResult({success}:{success:boolean}) {
  return <div className="panel payment-result">{success?<CircleCheck size={49}/>:<CircleX size={49}/>}<h1>{success?'Payment successful':'Payment unsuccessful'}</h1><p>{success?'Your designs or package credits are ready.':'You can return to checkout or check your orders if your payment is still settling.'}</p><div className="actions">{success?<><ActionLink to="/downloads">View Downloads</ActionLink><ActionLink className="button outline" to="/packages">View Packages</ActionLink></>:<><ActionLink to="/cart">Return to cart</ActionLink><ActionLink className="button outline" to="/downloads">Check my orders</ActionLink></>}</div></div>;
}
