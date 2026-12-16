import { lazy, Suspense } from 'react';
import { Navigate, Route, Routes, useLocation, useParams } from 'react-router-dom';
import { ActionLink, Empty } from '../components';
import { Browse, Details } from '../pages/storefront';
import { Home } from '../pages/home';
import { ReviewsPage } from '../pages/reviews';
import { AccountGate, AuthPage, Cart, DeleteAccount, Favourites, Information, Notifications, Orders, Packages, PasswordRecovery, PaymentPending, PaymentResult, Profile } from '../pages/account';
import { WalletPage } from '../pages/wallet';
const Admin=lazy(()=>import('../pages/admin').then(module=>({default:module.Admin})));

function CategoryRedirect() {
  const {category}=useParams();
  const {search,hash}=useLocation();
  const params=new URLSearchParams(search);
  if(category) params.set('category',category);
  return <Navigate to={{pathname:'/product-design',search:params.toString(),hash}} replace/>;
}

export function AppRoutes() {
  return <Routes>
        <Route path="/" element={<Home/>}/>
        <Route path="/designs" element={<Browse mode="designs"/>}/>
        <Route path="/product-design" element={<Browse key="product-design" mode="products"/>}/>
        <Route path="/bulk" element={<Browse mode="bulk"/>}/>
        <Route path="/bulk/:id" element={<Details key="bulk" bulk/>}/>
        <Route path="/design/:id" element={<Details/>}/>
        <Route path="/categories" element={<CategoryRedirect/>}/>
        <Route path="/categories/:category" element={<CategoryRedirect/>}/>
        <Route path="/orders" element={<Orders/>}/>
        <Route path="/downloads" element={<Navigate to="/favourites" replace/>}/>
        <Route path="/reviews" element={<ReviewsPage/>}/>
        <Route path="/cart" element={<Cart/>}/>
        <Route path="/packages" element={<Packages/>}/>
        <Route path="/notifications" element={<Notifications/>}/>
        <Route path="/favourites" element={<Favourites/>}/>
        <Route path="/login" element={<AuthPage key="login"/>}/>
        <Route path="/register" element={<AuthPage key="register" register/>}/>
        <Route path="/forgot-password" element={<PasswordRecovery key="forgot"/>}/>
        <Route path="/reset-password" element={<PasswordRecovery key="reset" reset/>}/>
        <Route path="/profile" element={<AccountGate next="/profile"><Profile/></AccountGate>}/>
        <Route path="/wallet" element={<AccountGate next="/wallet"><WalletPage/></AccountGate>}/>
        <Route path="/delete-account" element={<AccountGate next="/delete-account"><DeleteAccount/></AccountGate>}/>
        {['telegram','privacy','terms','contact','rate','how-to-use'].map(page=><Route key={page} path={'/'+page} element={<Information page={page}/>}/>)}
        <Route path="/payment/success" element={<PaymentResult success/>}/>
        <Route path="/payment/failure" element={<PaymentResult success={false}/>}/>
        <Route path="/payment/cancelled" element={<PaymentResult success={false} cancelled/>}/>
        <Route path="/payment/pending" element={<PaymentPending/>}/>
        <Route path="/admin" element={<AccountGate next="/admin"><Suspense fallback={<div className="loading" role="status">Loading dashboard…</div>}><Admin/></Suspense></AccountGate>}/>
        <Route path="*" element={<Empty title="Page not found" action={<ActionLink to="/">Go home</ActionLink>}/>}/>
      </Routes>;
}
