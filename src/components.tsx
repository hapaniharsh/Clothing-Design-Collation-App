import { useId, useLayoutEffect, useRef, type ReactNode } from 'react';
import { ArrowLeft, Heart, PackageOpen, Share2, X } from 'lucide-react';
import { Link } from 'react-router-dom';
import { QRCodeSVG } from 'qrcode.react';
import { useShop } from './context';
import { brandName, designUrl, downloadUrl, money, type Design } from './model';

export function Brand({compact=false}: {compact?: boolean}) {
  return <span className={compact?'brand brand-compact':'brand'}>{brandName}</span>;
}
export function IconButton({children,label,onClick,className=''}: {children: ReactNode; label:string; onClick:()=>void; className?:string}) {
  return <button type="button" className={'icon-button '+className} title={label} aria-label={label} onClick={onClick}>{children}</button>;
}
export function Qr({design,size=30}: {design: Design;size?:number}) {
  return <span className="qr" title={'QR code for design '+design.id}><QRCodeSVG value={window.location.origin+import.meta.env.BASE_URL.slice(0,-1)+designUrl(design)} size={size} bgColor="#F3FBE6" fgColor="#1B3B1A" level="L" /></span>;
}
function DesignPurchaseActions({design}:{design:Design}) {
  const {account,cart,setList,pay,notify,refreshAfterDownload}=useShop();
  const order=account?.orders.find(order=>order.item===design.id);
  return <div className="product-card-actions">
    {order?.revoked ? <ActionLink className="button outline" to="/contact">Contact support</ActionLink>
      : design.awaitingFile ? <button type="button" disabled className="button outline">Coming soon</button>
      : order ? <a className="button primary" href={downloadUrl(design.id)} onClick={refreshAfterDownload}>Download Design</a>
      : <>
        {cart.includes(design.id) ? <ActionLink className="button outline" to="/cart">View Cart</ActionLink>
          : <button type="button" className="button outline" onClick={()=>void setList('cart',design.id,true).then(done=>{if(done) notify('Added to your cart.');})}>Add to Cart</button>}
        <button type="button" className="button primary" onClick={()=>pay({item:design.id})}>Buy Now</button>
      </>}
  </div>;
}

export function DesignCard({design,showDetails=false,showActions=false,onRemoveFavourite}: {design:Design;showDetails?:boolean;showActions?:boolean;onRemoveFavourite?:(id:string)=>void}) {
  const {catalog,share,favourites,setList}=useShop();
  const samples=design.items?.map(id=>catalog.products.find(product=>product.id===id)).filter(Boolean);
  const saved=favourites.includes(design.id);
  return <article className="design-card">
    <Link className="card-image" to={designUrl(design)} aria-label={design.name+' '+design.id}>
      {samples && samples.length ? <span className="collage">{samples.slice(0,4).map(item=><img key={item?.id} src={item?.image} alt={item?.name} loading="lazy" decoding="async"/>)}</span> : <img className={design.gallery?"gallery-cover":undefined} src={design.image} alt={design.name} loading="lazy" decoding="async"/>}
    </Link>
    {!design.items&&<Qr design={design}/>}
    {(showActions||onRemoveFavourite)&&<IconButton label={saved||onRemoveFavourite ? 'Remove '+design.name+' from favourites' : 'Save '+design.name+' to favourites'} className="share-card" onClick={()=>{
      if(onRemoveFavourite) onRemoveFavourite(design.id);
      else void setList('favourites',design.id,!saved);
    }}><Heart size={17} fill={saved||onRemoveFavourite?'currentColor':'none'} aria-hidden="true"/></IconButton>}
    <IconButton label={'Share design '+design.id} className={'share-card'+(showActions||onRemoveFavourite?' share-saved-card':'')} onClick={()=>void share(design)}><Share2 size={17}/></IconButton>
    <Link className="card-caption" to={designUrl(design)}><span><strong>#{design.id}</strong><small>{design.name}</small>{showDetails&&<small>{[design.format,design.type].filter(Boolean).join(' · ')}</small>}</span><span className="card-price">{money(design.price)}</span></Link>
    {showActions&&<DesignPurchaseActions design={design}/>}
  </article>;
}
export function DesignGrid({designs,showDetails=false,showActions=false,onRemoveFavourite}: {designs:Design[];showDetails?:boolean;showActions?:boolean;onRemoveFavourite?:(id:string)=>void}) {
  return designs.length ? <div className="design-grid">{designs.map(design=><DesignCard key={design.id} design={design} showDetails={showDetails} showActions={showActions} onRemoveFavourite={onRemoveFavourite}/>)}</div> : <Empty title="No designs found" description="Try another search or category." />;
}
export function Empty({title,description,action,icon=<PackageOpen size={31} strokeWidth={1.55}/>}:{title:string;description?:string;action?:ReactNode;icon?:ReactNode}) {
  return <div className="empty"><span className="empty-icon" aria-hidden="true">{icon}</span><h2>{title}</h2>{description&&<p>{description}</p>}{action}</div>;
}
export function PageTitle({title,description,children}: {title:string; description?:string; children?:ReactNode}) {
  return <div className="page-title"><div><h1>{title}</h1>{description&&<p>{description}</p>}</div>{children}</div>;
}
export function ActionLink({to,children,className='button'}: {to:string;children:ReactNode;className?:string}) {
  return /^https:\/\//i.test(to) ? <a className={className} href={to} target="_blank" rel="noreferrer">{children}</a> : <Link className={className} to={to}>{children}</Link>;
}
export function Modal({title,children,close,className=''}: {title:string;children:ReactNode;close:()=>void;className?:string}) {
  const ref=useRef<HTMLDialogElement>(null);
  const heading=useId();
  useLayoutEffect(()=>{
    const dialog=ref.current;
    const opener=document.activeElement;
    dialog?.showModal();
    return ()=>{
      dialog?.close();
      if(opener instanceof HTMLElement&&opener.isConnected) opener.focus({preventScroll:true});
    };
  },[]);
  return <dialog ref={ref} aria-labelledby={heading} className={'modal '+className} onCancel={event=>{event.preventDefault();close();}} onClick={event=>{if(event.target===event.currentTarget) close();}}>
    <div className="modal-inner"><div className="modal-heading"><h2 id={heading}>{title}</h2><IconButton label="Close" onClick={close}><X size={22}/></IconButton></div>{children}</div>
  </dialog>;
}
export function BackLink({to='/',label='Back to designs'}:{to?:string;label?:string}) {
  return <Link className="back-link" to={to}><ArrowLeft size={17}/>{label}</Link>;
}
