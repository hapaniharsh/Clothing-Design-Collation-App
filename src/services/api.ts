export const staticStorefront=import.meta.env.BASE_URL!=='/';
export const offlineMessage='This public catalog supports browsing only. Account and checkout services are unavailable.';

export class ApiError extends Error {
  constructor(readonly status:number, message:string) {
    super(message);
    this.name='ApiError';
  }
}

export async function api<T = void>(path: string, method='GET', data?: unknown, signal?:AbortSignal): Promise<T> {
  if(staticStorefront) {
    if(method==='GET' && path==='/me') return null as T;
    if(method==='GET' && path==='/storefront') return {metrics:{}} as T;
    if(method==='GET' && path==='/reviews') return [] as T;
    if(method!=='GET' || path!=='/catalog') throw new ApiError(503,offlineMessage);
    const catalog=await fetch(import.meta.env.BASE_URL+'catalog.json',{signal,cache:'no-cache'});
    if(!catalog.ok) throw new ApiError(catalog.status,'Could not load the catalog.');
    return catalog.json();
  }
  const isForm = data instanceof FormData;
  const response = await fetch('/api'+path,{
    method, signal,
    headers: data!==undefined && !isForm ? {'Content-Type':'application/json'} : undefined,
    body: data===undefined ? undefined : isForm ? data : JSON.stringify(data),
  });
  if (!response.ok) {
    const result = await response.json().catch(()=>null);
    throw new ApiError(response.status,result?.error || 'The marketplace could not complete this request.');
  }
  return response.status===204 ? undefined as T : response.json();
}
