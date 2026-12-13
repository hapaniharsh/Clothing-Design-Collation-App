export class ApiError extends Error {
  constructor(readonly status:number, message:string) {
    super(message);
    this.name='ApiError';
  }
}

export async function api<T = void>(path: string, method='GET', data?: unknown, signal?:AbortSignal): Promise<T> {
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
