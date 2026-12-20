export const brandName = 'M Tanish';

export type Design = {
  gallery?:{src:string;alt:string}[]; colour?:string; embroideryColour?:string; awaitingFile?:boolean;
  id: string; name: string; category: string; image: string; preview?: string; type: string;
  format: string; original: number; price: number; description: string; items?: string[]; demo?: boolean; hasFile?: boolean; createdAt?: string;
};
export type Category = { id: string; name: string; image: string };
export type Plan = { id: string; name: string; price: number; quantity: number; months: number };
export type Banner = { id: string; label: string; title: string; description: string; image: string; button: string; link: string };
export type Notice = { id: string; title: string; description: string; date: string; link: string };
export type Company = { id: string; logo: string; phone: string; email: string; telegram: string; whatsapp: string; address?: string; instagram?: string; facebook?: string; youtube?: string };
export type Metrics = Record<string, {sold?: number; weekly?: number; favourites?: number; rating?: number}>;
export type Review = {id:string; item:string; name:string; rating:number; body:string; created:string; avatar?:string};
export type Catalog = {
  products: Design[]; bulk: Design[]; categories: Category[]; packages: Plan[]; banners: Banner[];
  notifications: Notice[]; settings: Company[]; payment: 'demo' | 'test' | 'live' | 'disabled';
};
export type User = { id: string; name: string; email: string; phone: string; wallet: number; role: string; disabled: number; hasAvatar?:boolean };
export type Order = { id: string; item: string; title: string; image: string; format: string; created: string; source: string; amount: number; downloaded: number; revoked: number; email?: string };
export type Credit = { id: string; name: string; remaining: number; expires: string; source: string };
export type Transaction = { id: string; description: string; amount: number; method: string; date: string; email?: string };
export type WalletTransaction = Transaction & {
  kind:'added'|'purchase'|'refund'|'adjustment'; productName:string; remainingBalance:number;
  status:'successful'|'pending'|'failed';
};
export type Account = { user: User; cart: string[]; favourites: string[]; read: string[]; orders: Order[]; credits: Credit[]; walletTransactions:WalletTransaction[] };
export type PayTarget = { item?: string; packageId?: string };
export type PayMethod = 'demo' | 'razorpay' | 'wallet' | 'credits';
export const emptyCatalog: Catalog = { products: [], bulk: [], categories: [], packages: [], banners: [], notifications: [], settings: [], payment: 'disabled' };
export { money, date } from './utils/format';
export const downloadUrl = (item: string) => '/api/download/' + encodeURIComponent(item);
export { api } from './services/api';
export const message = (error: unknown) => error instanceof Error ? error.message : 'Something went wrong. Try again.';
export const designUrl = (design: Design) => (design.items ? '/bulk/' : '/design/') + encodeURIComponent(design.id);
export function searchDesigns(designs: Design[], query: string, categories: Category[]) {
  const terms = query.toLocaleLowerCase().trim().split(/\s+/).filter(Boolean);
  if (!terms.length) return designs;
  const categoryNames = new Map(categories.map(category=>[category.id,category.name]));
  return designs.filter(design => {
    const line = [design.gallery?'#'+design.id:design.id,design.name,design.type,design.format,categoryNames.get(design.category)].join(' ').toLocaleLowerCase();
    return terms.every(term=>line.includes(term));
  });
}
