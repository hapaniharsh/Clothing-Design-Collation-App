import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import type { ListKind, Shop } from '../context';
import { api, brandName, designUrl, emptyCatalog, message, type Account, type Catalog, type Design, type PayTarget } from '../model';
import { ApiError } from '../services/api';

const guestKey='mahalaxmi-guest';
const listKinds=['cart','favourites','read'] as const;
const storedIds=(value:unknown)=>Array.isArray(value) ? [...new Set(value.filter((item):item is string=>typeof item==='string'&&item.length>0))] : [];
const guestLists = (): Record<ListKind,string[]> => {
  try {
    const raw=JSON.parse(localStorage.getItem(guestKey)||'{}');
    return {cart:storedIds(raw?.cart),favourites:storedIds(raw?.favourites),read:storedIds(raw?.read)};
  } catch {return {cart:[],favourites:[],read:[]};}
};
const listPath=(kind:ListKind,id:string)=>'/lists/'+kind+'/'+encodeURIComponent(id);
function updateList(items:string[],id:string,active:boolean) {
  return active ? [...new Set([...items,id])] : items.filter(item=>item!==id);
}

export function useShopState() {
  const [catalog,setCatalog]=useState<Catalog>(emptyCatalog);
  const [account,setAccount]=useState<Account|null>(null);
  const [guest,setGuest]=useState(guestLists);
  const [loading,setLoading]=useState(true);
  const [drawer,setDrawer]=useState(false);
  const [checkout,setCheckout]=useState<PayTarget>();
  const [pendingPay,setPendingPay]=useState<{target:PayTarget;path:string}>();
  const [toast,setToast]=useState('');
  const toastTimer=useRef<number>(undefined);
  const downloadTimer=useRef<number>(undefined);
  const accountRequest=useRef<{controller:AbortController;result:Promise<void>}>(undefined);
  const catalogRequest=useRef<Promise<void>>(undefined);
  const navigate=useNavigate();
  const location=useLocation();
  const notify=useCallback((text:string)=>{
    setToast(text);
    if(toastTimer.current) window.clearTimeout(toastTimer.current);
    toastTimer.current=window.setTimeout(()=>setToast(''),3600);
  },[]);
  const refreshCatalog=useCallback(()=>{
    if(!catalogRequest.current) {
      catalogRequest.current=api<Catalog>('/catalog').then(setCatalog).finally(()=>{catalogRequest.current=undefined;});
    }
    return catalogRequest.current;
  },[]);
  const refresh=useCallback((fresh=false)=>{
    if(!fresh&&accountRequest.current) return accountRequest.current.result;
    accountRequest.current?.controller.abort();
    const controller=new AbortController();
    const {signal}=controller;
    const result=(async()=>{
      const next=await api<Account|null>('/me','GET',undefined,signal);
      if(signal.aborted) return;
      const local=guestLists();
      if(next) for(const kind of listKinds) for(const item of local[kind]){
        try{
          if(!next[kind].includes(item)){
            await api(listPath(kind,item),'PUT',{active:true},signal);
            next[kind].push(item);
          }
        }catch(error){
          if(signal.aborted) return;
          if(!(error instanceof ApiError) || ![404,409].includes(error.status)) continue;
        }
        const saved=guestLists();
        saved[kind]=updateList(saved[kind],item,false);
        localStorage.setItem(guestKey,JSON.stringify(saved));
        setGuest(saved);
      }
      if(!signal.aborted) setAccount(next);
    })().catch(error=>{
      if(!signal.aborted) throw error;
    }).finally(()=>{
      if(accountRequest.current?.controller===controller) accountRequest.current=undefined;
    });
    accountRequest.current={controller,result};
    return result;
  },[]);
  const refreshAfterDownload=useCallback(()=>{
    window.clearTimeout(downloadTimer.current);
    downloadTimer.current=window.setTimeout(()=>{void refresh(true).catch(()=>undefined);},1000);
  },[refresh]);
  useEffect(()=>{
    void Promise.allSettled([refresh(),refreshCatalog()]).then(results=>{
      const failure=results.find(result=>result.status==='rejected');
      if(failure) notify(message(failure.reason));
      setLoading(false);
    });
    const sync=()=>void refresh().catch(()=>undefined);
    const syncGuest=(event:StorageEvent)=>{
      if(event.key===guestKey||event.key===null) setGuest(guestLists());
    };
    window.addEventListener('focus',sync);
    window.addEventListener('storage',syncGuest);
    return()=>{
      window.removeEventListener('focus',sync);
      window.removeEventListener('storage',syncGuest);
      accountRequest.current?.controller.abort();
      window.clearTimeout(toastTimer.current);
      window.clearTimeout(downloadTimer.current);
    };
  },[refresh,refreshCatalog,notify]);
  useEffect(()=>{window.scrollTo(0,0);setDrawer(false);},[location.pathname]);
  useEffect(()=>{
    if(account&&pendingPay&&location.pathname!=='/login'&&location.pathname!=='/register'){
      if(pendingPay.path===location.pathname+location.search) setCheckout(pendingPay.target);
      setPendingPay(undefined);
    }
  },[account,pendingPay,location.pathname,location.search]);
  const accountId=account?.user.id;
  const setList=useCallback(async(kind:ListKind,id:string,active:boolean)=>{
    try{
      if(accountId){
        await api(listPath(kind,id),'PUT',{active});
        accountRequest.current?.controller.abort();
        setAccount(current=>current?.user.id===accountId ? {...current,[kind]:updateList(current[kind],id,active)} : current);
      }else{
        const current=guestLists();
        const next={...current,[kind]:updateList(current[kind],id,active)};
        localStorage.setItem(guestKey,JSON.stringify(next));setGuest(next);
      }
      return true;
    }catch(error){notify(message(error));return false;}
  },[accountId,notify]);
  const share=useCallback(async(design?:Design)=>{
    const url=window.location.origin+import.meta.env.BASE_URL.slice(0,-1)+(design?designUrl(design):'/');
    const title=design ? design.name+' · '+design.id : brandName;
    try{
      if(navigator.share) await navigator.share({title,url});
      else {await navigator.clipboard.writeText(url);notify('Link copied.');}
    }catch(error){if(!(error instanceof DOMException&&error.name==='AbortError')) notify(message(error));}
  },[notify]);
  const pay=useCallback((target:PayTarget)=>{
    if(accountId) setCheckout(target);
    else{
      const path=location.pathname+location.search;
      setPendingPay({target,path});
      navigate('/login?next='+encodeURIComponent(path));
    }
  },[accountId,location.pathname,location.search,navigate]);
  const logout=async()=>{
    try{
      await api('/auth/logout','POST');
      accountRequest.current?.controller.abort();
      setAccount(null);setPendingPay(undefined);setCheckout(undefined);setDrawer(false);navigate('/');notify('Signed out.');
    }
    catch(error){notify(message(error));}
  };
  const shop=useMemo<Shop>(()=>({catalog,account,loading,cart:account?.cart??guest.cart,favourites:account?.favourites??guest.favourites,read:account?.read??guest.read,
    refresh,refreshCatalog,refreshAfterDownload,notify,setList,pay,share,openDrawer:()=>setDrawer(true)}),
    [catalog,account,loading,guest,refresh,refreshCatalog,refreshAfterDownload,notify,setList,pay,share]);
  return {shop,drawer,setDrawer,logout,checkout,setCheckout,toast};
}
