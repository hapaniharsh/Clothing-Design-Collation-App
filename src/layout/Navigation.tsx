import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { ArrowLeft, Bell, Download, Gift, Grid2X2, Heart, House, Layers3, LogOut, Menu, MessageCircle, Search, Send, Share2, ShieldCheck, ShoppingBag, Trash2, UserRound, Wallet, X } from 'lucide-react';
import { Brand, IconButton, Modal } from '../components';
import { useShop } from '../context';
import { SearchBar } from '../pages/storefront';
import { brandName, money } from '../model';

const primaryNav=[
  {to:'/',label:'Home',icon:House},
  {to:'/bulk',label:'Bulk Design',icon:Layers3},
  {to:'/categories',label:'Categories',icon:Grid2X2},
  {to:'/downloads',label:'Download',icon:Download},
];
const accountNav=[
  {to:'/',label:'Home',icon:House},
  {to:'/wallet',label:'My Balance',icon:Wallet},
  {to:'/favourites',label:'Favourites',icon:Heart},
  {to:'/packages',label:'Buy Packages',icon:Gift},
  {to:'/telegram',label:'My Order With Telegram',icon:Send},
];
const activeTab=(path:string)=>path.startsWith('/bulk')?1:path.startsWith('/categories')?2:path==='/downloads'?3:0;
export const isDetail=(path:string)=>/^\/(design|bulk)\//.test(path);
export function Topbar() {
  const {catalog,cart,read,openDrawer,account}=useShop();
  const location=useLocation(),navigate=useNavigate();
  const [search,setSearch]=useState(false);
  useEffect(()=>setSearch(false),[location.key]);
  const details=isDetail(location.pathname);
  const current=activeTab(location.pathname);
  const unread=catalog.notifications.filter(item=>!read.includes(item.id)).length;
  const companyLogo=catalog.settings[0]?.logo;
  const uploadedLogo='/media/m-tanish-logo-transparent.png';
  const logo=companyLogo && companyLogo!=='/brand.svg' ? companyLogo : uploadedLogo;
  return <header className="topbar"><div className="topbar-inner">
    <div className="topbar-left">{details ? <IconButton label="Go back" onClick={()=>{if(window.history.state?.idx) navigate(-1);else navigate(current===1?'/bulk':'/');}}><ArrowLeft size={22}/></IconButton> : <IconButton label="Open menu" onClick={openDrawer}><Menu size={23}/></IconButton>}
      <nav className="desktop-nav" aria-label="Main navigation">{primaryNav.map((item,index)=><Link to={item.to} key={item.to} className={index===current?'active':''} aria-current={index===current?'page':undefined}>{item.label}</Link>)}</nav>
    </div>
    <Link className="topbar-brand" to="/" aria-label={brandName+' home'}>
      <span className={'topbar-logo'+(logo===uploadedLogo?' topbar-logo-contrast':'')}>
        <img src={logo} alt={brandName}/>
      </span>
    </Link>
    <div className="topbar-actions">
      <IconButton label="Open search" className="header-search-button" onClick={()=>setSearch(true)}><Search size={21}/></IconButton>
      <Link className="icon-button badge-link" to="/cart" aria-label={'Shopping bag, '+cart.length+' items'} title="Shopping bag"><ShoppingBag size={22}/>{cart.length>0&&<span className="count">{cart.length}</span>}</Link>
      <Link className="icon-button badge-link" to="/notifications" aria-label={'Notifications, '+unread+' unread'} title="Notifications"><Bell size={22}/>{unread>0&&<span className="count">{unread}</span>}</Link>
      <div className="header-account">{account ? <Link className="header-login" to="/profile"><UserRound size={17}/>Profile</Link> : <><Link className="header-login" to="/login">Login</Link><Link className="header-register" to="/register">Sign Up</Link></>}</div>
    </div>
  </div>{search&&<Modal title="Search Designs" close={()=>setSearch(false)} className="site-search-dialog"><SearchBar autoFocus/></Modal>}</header>;
}
const filledNavigationIcons: Record<string,string> = {
  '/':'M3 10a2 2 0 0 1 .7-1.5l7-6a2 2 0 0 1 2.6 0l7 6A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2h-4v-8a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v8H5a2 2 0 0 1-2-2z',
  '/bulk':'M11.2 2.2a2 2 0 0 1 1.6 0l8.6 3.9a1 1 0 0 1 0 1.8l-8.6 3.9a2 2 0 0 1-1.6 0L2.6 7.9a1 1 0 0 1 0-1.8z M3 10.3l8.6 3.9a1 1 0 0 0 .8 0l8.6-3.9 1 .5a1 1 0 0 1 0 1.8l-9.2 4.2a2 2 0 0 1-1.6 0L2 12.6a1 1 0 0 1 0-1.8z M3 15.3l8.6 3.9a1 1 0 0 0 .8 0l8.6-3.9 1 .5a1 1 0 0 1 0 1.8l-9.2 4.2a2 2 0 0 1-1.6 0L2 17.6a1 1 0 0 1 0-1.8z',
  '/categories':'M5 3h5a1 1 0 0 1 1 1v7H4a1 1 0 0 1-1-1V5a2 2 0 0 1 2-2z M14 3h5a2 2 0 0 1 2 2v5a1 1 0 0 1-1 1h-7V4a1 1 0 0 1 1-1z M4 13h7v7a1 1 0 0 1-1 1H5a2 2 0 0 1-2-2v-5a1 1 0 0 1 1-1z M13 13h7a1 1 0 0 1 1 1v5a2 2 0 0 1-2 2h-5a1 1 0 0 1-1-1z',
  '/downloads':'M11 3a1 1 0 0 1 2 0v8h3.5a.5.5 0 0 1 .4.8l-4.5 5a.5.5 0 0 1-.8 0l-4.5-5a.5.5 0 0 1 .4-.8H11z M3 15a1 1 0 0 1 2 0v4h14v-4a1 1 0 0 1 2 0v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z',
};

export function BottomNav() {
  const {pathname}=useLocation();
  const current=activeTab(pathname);
  return <nav className="bottom-nav" aria-label="Mobile navigation" style={{'--active-index':current} as CSSProperties}>
    <span className="bottom-nav-pill" aria-hidden="true"/>
    {primaryNav.map(({to,label,icon:Icon},index)=><Link to={to} key={to} aria-label={label} aria-current={index===current?'page':undefined}>
      {index===current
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
  return <dialog className="drawer" ref={ref} aria-label="Account menu" onCancel={event=>{event.preventDefault();close();}} onClick={event=>{if(event.target===event.currentTarget) close();}}>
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
