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

const navigation=performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined;
if (navigation?.type==='reload') {
  window.history.scrollRestoration='manual';
  if(!/^\/(reset-password|payment\/pending)\/?$/i.test(window.location.pathname)) window.history.replaceState(window.history.state,'','/');
}

createRoot(document.getElementById('root')!).render(<BrowserRouter><App/></BrowserRouter>);
if (import.meta.env.PROD && 'serviceWorker' in navigator) window.addEventListener('load',()=>void navigator.serviceWorker.register('/sw.js').catch(()=>undefined));
