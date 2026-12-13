import { createContext, useContext } from 'react';
import type { Account, Catalog, Design, PayTarget } from './model';
export type ListKind = 'cart' | 'favourites' | 'read';
export type Shop = {
  catalog: Catalog; account: Account | null; loading: boolean; cart: string[]; favourites: string[]; read: string[];
  refresh: (fresh?:boolean) => Promise<void>; refreshCatalog: () => Promise<void>; notify: (message: string) => void;
  refreshAfterDownload: () => void;
  setList: (kind: ListKind, id: string, active: boolean) => Promise<boolean>;
  pay: (target: PayTarget) => void; share: (design?: Design) => Promise<void>; openDrawer: () => void;
};
export const ShopContext = createContext<Shop | null>(null);
export function useShop() {
  const context = useContext(ShopContext);
  if (!context) throw new Error('Shop context is unavailable.');
  return context;
}
