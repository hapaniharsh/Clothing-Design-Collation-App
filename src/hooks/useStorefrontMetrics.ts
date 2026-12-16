import { useEffect, useState } from 'react';
import { useShop } from '../context';
import { api, type Metrics } from '../model';

export function useStorefrontMetrics(enabled=true) {
  const {account}=useShop();
  const favourites=account?.favourites.join(',');
  const [metrics,setMetrics]=useState<Metrics>();
  useEffect(()=>{
    if(!enabled) return;
    const controller=new AbortController();
    void api<{metrics:Metrics}>('/storefront','GET',undefined,controller.signal)
      .then(result=>{if(!controller.signal.aborted) setMetrics(result.metrics);})
      .catch(()=>{if(!controller.signal.aborted) setMetrics(current=>current??{});});
    return ()=>controller.abort();
  },[enabled,favourites]);
  return metrics;
}
