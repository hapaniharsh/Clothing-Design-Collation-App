import { useEffect } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, useLocation } from 'react-router-dom';
import { ShopContext } from './context';
import { useShopState } from './hooks/useShopState';
import { BottomNav, Drawer, isDetail, Topbar } from './layout/Navigation';
import { HomeFooter } from './layout/HomeFooter';
import { Checkout } from './pages/Checkout';
import { AppRoutes } from './routing/AppRoutes';
import '@fontsource-variable/nunito-sans';
import './styles/styles.css';
import './styles/editorial.css';

function App() {
  const location=useLocation();
  const {shop,drawer,setDrawer,logout,checkout,setCheckout,toast}=useShopState();
  useEffect(()=>{
    const screen=document.getElementById('launch-screen');
    // The native account form does not depend on the catalog or session lookup.
    const accountRoute=/^\/(login|register)\/?$/.test(location.pathname);
    if(!screen || (shop.loading && !accountRoute)) return;
    const motion=!window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const delay=motion && screen.offsetWidth ? Math.max(0,850-performance.now()) : 0;
    const timer=window.setTimeout(()=>{
      screen.classList.add('ready');
      window.setTimeout(()=>screen.remove(),motion?260:0);
    },delay);
    return ()=>window.clearTimeout(timer);
  },[shop.loading,location.pathname]);
  const secondary=/^\/(admin|cart|login|register|forgot-password|reset-password|payment)(\/|$)/.test(location.pathname)||isDetail(location.pathname);
  return <ShopContext.Provider value={shop}>
    <Topbar/>
    <main className={'main-shell '+(location.pathname==='/cart'?'cart-shell':'')+(isDetail(location.pathname)?' detail-shell':'')+(location.pathname==='/'?' home-shell':'')}>
      <AppRoutes/>
    </main>
    {location.pathname==='/'&&<HomeFooter/>}
    {!secondary&&<BottomNav/>}
    <Drawer open={drawer} close={()=>setDrawer(false)} logout={()=>void logout()}/>
    {checkout&&<Checkout target={checkout} close={()=>setCheckout(undefined)}/>}
    {toast&&<div className="toast" role="status">{toast}</div>}
  </ShopContext.Provider>;
}

const base=import.meta.env.BASE_URL;
// Keep API calls and session cookies on the marketplace origin when a host is configured.
const server=import.meta.env.VITE_MARKETPLACE_ORIGIN;
if(base!=='/' && server) {
  const route=location.pathname.slice(base.length).replace(/\/$/,'');
  location.replace(server+'/'+route+location.search+location.hash);
} else {
  mountStorefront();
}
// Supabase can fall back to the Site URL if the requested redirect is missing.
function routeRecovery() {
  const fragment=new URLSearchParams(window.location.hash.slice(1));
  if(fragment.has('token') || fragment.get('type')==='recovery' || fragment.get('error_code')==='otp_expired') {
    const token=fragment.get('token');
    const recoveryHash=token && /^[a-f0-9]{32,128}$/i.test(token) ? '#token='+token : '';
    window.history.replaceState(window.history.state,'',base+'reset-password'+recoveryHash);
  }
}
function mountStorefront() {
  routeRecovery();

  const navigation=performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined;
  // Pages serves generated directory indexes with a trailing slash.
  if(base!=='/' && location.pathname!==base && location.pathname.endsWith('/')) {
    history.replaceState(history.state,'',location.pathname.slice(0,-1)+location.search+location.hash);
  }
  if (base==='/' && navigation?.type==='reload') {
    window.history.scrollRestoration='manual';
    if(!/^\/(login|register|forgot-password|reset-password|design\/00001|payment\/pending)\/?$/i.test(window.location.pathname)) window.history.replaceState(window.history.state,'','/');
  }

  createRoot(document.getElementById('root')!).render(<BrowserRouter basename={base}><App/></BrowserRouter>);
  if (import.meta.env.PROD && 'serviceWorker' in navigator) window.addEventListener('load',()=>void navigator.serviceWorker.register(base+'sw.js',{updateViaCache:'none'}).catch(()=>undefined));
}
