import { lazy, Suspense } from 'react';
import { Route, Routes } from 'react-router-dom';
import { ActionLink, Empty } from '../components';
import { Browse, Categories, Details } from '../pages/storefront';
import { Home } from '../pages/home';
import { ReviewsPage } from '../pages/reviews';
import { AccountGate, AuthPage, Cart, DeleteAccount, Favourites, Information, Notifications, Orders, Packages, PaymentResult, Profile, WalletPage } from '../pages/account';
const Admin=lazy(()=>import('../pages/admin').then(module=>({default:module.Admin})));

export function AppRoutes() {
  return <Routes>
        <Route path="/" element={<Home/>}/>
        <Route path="/designs" element={<Browse mode="designs"/>}/>
        <Route path="/bulk" element={<Browse mode="bulk"/>}/>
        <Route path="/bulk/:id" element={<Details key="bulk" bulk/>}/>
        <Route path="/design/:id" element={<Details/>}/>
        <Route path="/categories" element={<Categories/>}/>
        <Route path="/categories/:category" element={<Browse mode="category"/>}/>
        <Route path="/downloads" element={<Orders/>}/>
        <Route path="/reviews" element={<ReviewsPage/>}/>
        <Route path="/cart" element={<Cart/>}/>
        <Route path="/packages" element={<Packages/>}/>
        <Route path="/notifications" element={<Notifications/>}/>
        <Route path="/favourites" element={<Favourites/>}/>
        <Route path="/login" element={<AuthPage key="login"/>}/>
        <Route path="/register" element={<AuthPage key="register" register/>}/>
        <Route path="/profile" element={<AccountGate next="/profile"><Profile/></AccountGate>}/>
        <Route path="/wallet" element={<AccountGate next="/wallet"><WalletPage/></AccountGate>}/>
        <Route path="/delete-account" element={<AccountGate next="/delete-account"><DeleteAccount/></AccountGate>}/>
        {['telegram','privacy','terms','contact','rate','how-to-use'].map(page=><Route key={page} path={'/'+page} element={<Information page={page}/>}/>)}
        <Route path="/payment/success" element={<PaymentResult success/>}/>
        <Route path="/payment/failure" element={<PaymentResult success={false}/>}/>
        <Route path="/admin" element={<AccountGate next="/admin"><Suspense fallback={<div className="loading" role="status">Loading dashboard…</div>}><Admin/></Suspense></AccountGate>}/>
        <Route path="*" element={<Empty title="Page not found" action={<ActionLink to="/">Go home</ActionLink>}/>}/>
      </Routes>;
}
