import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { Bell, Heart, House, Layers3, LogOut, Menu, MessageCircle, Search, Share2, ShieldCheck, ShoppingBag, ShoppingCart, Trash2, UserRound, Wallet, X } from 'lucide-react';
import { Brand, IconButton, Modal } from '../components';
import { useShop } from '../context';
import { SearchBar } from '../pages/storefront';
import { brandName, money } from '../model';

const primaryNav=[
  {to:'/',label:'Home',icon:House},
  {to:'/product-design',label:'Product Design',icon:Layers3},
  {to:'/favourites',label:'Favourite Designs',icon:Heart},
];
const accountNav=[
  {to:'/',label:'Home',icon:House},
  {to:'/wallet',label:'My Balance',icon:Wallet},
  {to:'/orders',label:'My Orders',icon:ShoppingBag},
];
const activeTab=(path:string)=>{
  const section=path.split('/')[1].toLowerCase();
  if (['bulk','design','designs'].includes(section)) return '/product-design';
  return '/'+section;
};
export const isDetail=(path:string)=>/^\/(design|bulk)\//.test(path);
export function Topbar() {
  const {catalog,cart,read,openDrawer}=useShop();
  const location=useLocation();
  const [search,setSearch]=useState(false);
  useEffect(()=>setSearch(false),[location.key]);
  const current=activeTab(location.pathname);
  const unread=catalog.notifications.filter(item=>!read.includes(item.id)).length;
  const companyLogo=catalog.settings[0]?.logo;
  const uploadedLogo=import.meta.env.BASE_URL+'media/m-tanish-logo-transparent.png';
  const logo=companyLogo && companyLogo!=='/brand.svg' ? companyLogo : uploadedLogo;
  return <header className="topbar"><div className="topbar-inner">
    <div className="topbar-left">
      <button type="button" className="icon-button topbar-menu" aria-label="Open menu" aria-haspopup="dialog" aria-controls="account-menu" onClick={openDrawer}><Menu size={24} aria-hidden="true"/></button>
      <Link className="topbar-brand" to="/" aria-label={brandName+' home'}>
        <span className={'topbar-logo'+(logo===uploadedLogo?' topbar-logo-contrast':'')}>
          <img src={logo} alt={brandName}/>
        </span>
      </Link>
    </div>
    <nav className="desktop-nav" aria-label="Main navigation">{primaryNav.map(({to,label})=><Link to={to} key={to} className={to===current?'active':''} aria-current={to===current?'page':undefined}>{label}</Link>)}</nav>
    <div className="topbar-actions">
      <IconButton label="Open search" onClick={()=>setSearch(true)}><Search size={24} aria-hidden="true"/></IconButton>
      <Link className="icon-button" to="/cart" aria-label={`Shopping cart, ${cart.length} ${cart.length===1?'item':'items'}`} title="Shopping cart"><ShoppingCart size={24} aria-hidden="true"/>{cart.length>0&&<span className="count" aria-hidden="true">{cart.length}</span>}</Link>
      <Link className="icon-button" to="/notifications" aria-label={'Notifications, '+unread+' unread'} title="Notifications"><Bell size={24} aria-hidden="true"/>{unread>0&&<span className="count" aria-hidden="true">{unread}</span>}</Link>
    </div>
  </div>{search&&<Modal title="Search Designs" close={()=>setSearch(false)} className="site-search-dialog"><SearchBar autoFocus/></Modal>}</header>;
}
const filledNavigationIcons: Record<string,string> = {
  '/':'M3 10a2 2 0 0 1 .7-1.5l7-6a2 2 0 0 1 2.6 0l7 6A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2h-4v-8a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v8H5a2 2 0 0 1-2-2z',
  '/product-design':'M11.2 2.2a2 2 0 0 1 1.6 0l8.6 3.9a1 1 0 0 1 0 1.8l-8.6 3.9a2 2 0 0 1-1.6 0L2.6 7.9a1 1 0 0 1 0-1.8z M3 10.3l8.6 3.9a1 1 0 0 0 .8 0l8.6-3.9 1 .5a1 1 0 0 1 0 1.8l-9.2 4.2a2 2 0 0 1-1.6 0L2 12.6a1 1 0 0 1 0-1.8z M3 15.3l8.6 3.9a1 1 0 0 0 .8 0l8.6-3.9 1 .5a1 1 0 0 1 0 1.8l-9.2 4.2a2 2 0 0 1-1.6 0L2 17.6a1 1 0 0 1 0-1.8z',
  '/favourites':'M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78L12 21.23l8.84-8.84a5.5 5.5 0 0 0 0-7.78z',
};

export function BottomNav() {
  const {pathname}=useLocation();
  const current=activeTab(pathname);
  const activeIndex=primaryNav.findIndex(item=>item.to===current);
  return <nav className="bottom-nav" aria-label="Mobile navigation" style={{'--active-index':activeIndex,'--nav-count':primaryNav.length} as CSSProperties}>
    {activeIndex>=0&&<span className="bottom-nav-pill" aria-hidden="true"/>}
    {primaryNav.map(({to,label,icon:Icon})=><Link to={to} key={to} aria-label={label} aria-current={to===current?'page':undefined}>
      {to===current
        ? <svg width="25" height="25" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d={filledNavigationIcons[to]}/></svg>
        : <Icon size={25} aria-hidden="true"/>}
    </Link>)}
  </nav>;
}
export function Drawer({open,close,logout}: {open:boolean;close:()=>void;logout:()=>void}) {
  const {account,share}=useShop();
  const ref=useRef<HTMLDialogElement>(null);
  useEffect(()=>{
    if(open) ref.current?.showModal();
    else ref.current?.close();
  },[open]);
  return <dialog id="account-menu" className="drawer" ref={ref} aria-label="Account menu" onCancel={event=>{event.preventDefault();close();}} onClick={event=>{if(event.target===event.currentTarget) close();}}>
    <div className="drawer-inner">
      <div className="drawer-profile"><IconButton label="Close menu" className="close-drawer" onClick={close}><X size={21}/></IconButton><Brand compact/>
      <div><h2>{account?.user.name||'Welcome, guest'}</h2><p>{account?.user.phone||account?.user.email||'Sign in to access your account'}</p></div>
      <Link to="/wallet" onClick={close} className="drawer-wallet"><Wallet size={17}/><span>Wallet balance</span><strong>{money(account?.user.wallet||0,true)}</strong></Link></div>
      <div className="drawer-scroll">
        {accountNav.map(({to,label,icon:Icon})=><NavLink to={to} key={to} onClick={close}><Icon size={19}/>{label}</NavLink>)}
        {account&&<NavLink to="/profile" onClick={close}><UserRound size={19}/> My Profile</NavLink>}
        {account?.user.role==='admin'&&<NavLink to="/admin" onClick={close}><ShieldCheck size={19}/> Admin Dashboard</NavLink>}
        <p className="drawer-label">OTHER</p>
        <NavLink to="/contact" onClick={close}><MessageCircle size={19}/> Help/Contact</NavLink>
        <button type="button" onClick={()=>{close();void share();}}><Share2 size={19}/> Share</button>
        <NavLink to="/delete-account" onClick={close}><Trash2 size={19}/> Delete Account</NavLink>
      </div>
      <div className="drawer-footer">{account?<button className="button primary" onClick={logout}><LogOut size={18}/> Logout</button>:<Link className="button primary" to="/login" onClick={close}><UserRound size={18}/> Sign in / Register</Link>}</div>
    </div>
  </dialog>;
}
