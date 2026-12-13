import { useEffect, useState } from 'react';
import { ArrowDownToLine, ArrowRight, ArrowUpRight, CalendarDays, CreditCard, Flame, Heart, Headset, Layers3, QrCode, Share2, Sparkles, Star } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Empty, IconButton, Modal, Qr } from '../components';
import { useShop } from '../context';
import { api, brandName, designUrl, money, type Design, type Metrics, type Review } from '../model';
import { Carousel, QuickActions, SearchBar } from './storefront';
import { ReviewCards } from './reviews';

const services = [
  {icon:Layers3,title:'Stitch Previews',body:'See stitch details before you buy.',to:'/designs'},
  {icon:ArrowDownToLine,title:'Digital Downloads',body:'Access your purchased files instantly.',to:'/downloads'},
  {icon:CreditCard,title:'Payment Options',body:'Pay online or use your design credits.',to:'/packages'},
  {icon:Headset,title:'Customer Support',body:'Get help with designs and orders.',to:'/contact'},
];
const tabs = [
  {id:'popular',title:'Top Selling',icon:Flame},
  {id:'week',title:'This Week',icon:CalendarDays},
  {id:'new',title:'New Arrivals',icon:Sparkles},
  {id:'favourites',title:'Customer Favourites',icon:Heart},
  {id:'collections',title:'Latest Collections',icon:Layers3},
] as const;
type Tab=typeof tabs[number]['id'];

function SectionHeading({title,description,link}:{title:string;description?:string;link?:{to:string;label:string}}) {
  return <div className="editorial-heading"><h2>{title}</h2>{description&&<p>{description}</p>}{link&&<Link className="editorial-link" to={link.to}>{link.label}<ArrowUpRight size={16}/></Link>}</div>;
}

export function Home() {
  const {catalog,favourites,loading,account}=useShop();
  const favouritesKey=account?.favourites.join(',');
  const [metrics,setMetrics]=useState<Metrics>({});
  const [reviews,setReviews]=useState<Review[]>([]);
  const [tab,setTab]=useState<Tab>('popular');
  useEffect(()=>{
    const controller=new AbortController();
    void api<{metrics:Metrics}>('/storefront','GET',undefined,controller.signal).then(result=>setMetrics(result.metrics)).catch(()=>undefined);
    return()=>controller.abort();
  },[favouritesKey]);
  useEffect(()=>{
    const controller=new AbortController();
    void api<Review[]>('/reviews','GET',undefined,controller.signal).then(setReviews).catch(()=>undefined);
    return()=>controller.abort();
  },[]);

  const latest=(a:Design,b:Design)=>(b.createdAt||'').localeCompare(a.createdAt||'');
  const cards=tab==='collections'?[...catalog.bulk].reverse().sort(latest):[...catalog.products];
  if(tab==='popular') cards.sort((a,b)=>(metrics[b.id]?.sold||0)-(metrics[a.id]?.sold||0));
  if(tab==='week') cards.sort((a,b)=>(metrics[b.id]?.weekly||0)-(metrics[a.id]?.weekly||0));
  if(tab==='new') cards.reverse().sort(latest);
  if(tab==='favourites'){
    const count=(id:string)=>(metrics[id]?.favourites||0)+Number(!account&&favourites.includes(id));
    cards.sort((a,b)=>count(b.id)-count(a.id));
  }
  const selection=cards.filter(design=>tab==='week' ? !!metrics[design.id]?.weekly : tab==='favourites' ? !!metrics[design.id]?.favourites||favourites.includes(design.id) : true).slice(0,8);
  const categories=catalog.categories.slice(0,5);
  const offers=[
    {title:'Bulk Design Collections',body:'Coordinated designs in one download.',label:'Explore Collection',to:'/bulk',image:catalog.bulk[0]?.image||'/media/design-5.jpg'},
    {title:'Special Design Packages',body:'Choose a package and put your credits to work.',label:'Buy Package',to:'/packages',image:catalog.products[2]?.image||'/media/design-3.jpg'},
  ];

  return <div className="editorial-home">
    <div className="home-search"><SearchBar/></div>
    <Carousel reviews={reviews}/>
    <section className="service-grid" aria-label="Shopping services">
      {services.map(({icon:Icon,title,body,to})=><Link className="service-tile" key={title} to={to}>
        <span><Icon size={24} strokeWidth={1.6}/></span><div><h2>{title}</h2><p>{body}</p></div>
      </Link>)}
    </section>

    <section className="editorial-section category-feature">
      <SectionHeading title="Shop By Categories" description="Find the right design for your next embroidery project." link={{to:'/categories',label:'View All Categories'}}/>
      <div className="category-mosaic" data-count={categories.length}>{categories.map(category=><Link to={'/categories/'+encodeURIComponent(category.id)} key={category.id} className="mosaic-tile">
        {category.image&&<img src={category.image} alt="" loading="lazy"/>}
        <span className="mosaic-caption"><strong>{category.name}</strong><span>View Designs <ArrowRight size={13}/></span></span>
      </Link>)}</div>
    </section>

    <section className="editorial-section">
      <SectionHeading title="Best Offers" description="Browse bulk collections and design credit packages."/>
      <div className="offer-pair">{offers.map(offer=><Link className="editorial-offer" key={offer.to} to={offer.to}>
        <img src={offer.image} alt="" loading="lazy"/><div><h3>{offer.title}</h3><p>{offer.body}</p><span className="button">{offer.label}<ArrowUpRight size={16}/></span></div>
      </Link>)}</div>
    </section>

    <section className="editorial-section" id="designs">
      <SectionHeading title="Top Selling Designs" description="Explore individual embroidery designs and coordinated collections."/>
      <div className="design-tabs" aria-label="Design filters">{tabs.map(({id,title,icon:Icon})=><button type="button" key={id} aria-pressed={tab===id} onClick={()=>setTab(id)}><Icon size={17} strokeWidth={1.7}/>{title}</button>)}</div>
      {selection.length ? <div className="editorial-products">{selection.map(design=><FeaturedCard key={design.id} design={design} metric={metrics[design.id]}/>)}</div>
        : <Empty title={loading?'Loading designs…':tab==='week'?'No purchases this week':tab==='favourites'?'No favourite designs yet':'No designs available'} description={tab==='favourites'?'Save a design using the heart button to find it here.':undefined}/>}
      <Link className="button outline editorial-more" to={tab==='collections'?'/bulk':'/designs'}>View All Designs <ArrowRight size={17}/></Link>
    </section>

    <section className="editorial-section home-reviews">
      <SectionHeading title="What Our Customers Say" description={'Reviews from verified '+brandName+' customers.'}/>
      {reviews.length ? <ReviewCards reviews={reviews.slice(0,4)}/> : <div className="review-empty">No verified reviews yet.</div>}
      <Link className="editorial-link" to="/reviews">See All Reviews <ArrowUpRight size={16}/></Link>
    </section>
    <QuickActions/>
  </div>;
}

function FeaturedCard({design,metric}:{design:Design;metric?:Metrics[string]}) {
  const {account,favourites,pay,setList,share}=useShop();
  const [qr,setQr]=useState(false);
  const favourite=favourites.includes(design.id);
  const isNew=design.createdAt && Date.now()-new Date(design.createdAt).getTime()<30*24*60*60*1000;
  const order=account?.orders.find(item=>item.item===design.id);
  return <article className="design-card featured-card">
    <div className="featured-photo">
      <Link className="card-image" to={designUrl(design)} aria-label={design.name+' '+design.id}><img src={design.image} alt={design.name} loading="lazy" decoding="async"/></Link>
      {(!!metric?.weekly || isNew)&&<span className="featured-badge">{metric?.weekly?'Trending':'New'}</span>}
      <IconButton className="feature-heart" label={(favourite?'Remove favourite for ':'Favourite design ')+design.id} onClick={()=>void setList('favourites',design.id,!favourite)}><Heart size={18} fill={favourite?'currentColor':'none'}/></IconButton>
    </div>
    <div className="featured-details">
      <div className="featured-title"><Link to={designUrl(design)}><h3>{design.name}</h3></Link>{metric?.rating!==undefined&&<span aria-label={metric.rating.toFixed(1)+' out of 5'}><Star size={14} fill="currentColor"/>{metric.rating.toFixed(1)}</span>}</div>
      <div className="featured-meta"><span>#{design.id} <b>{design.format}</b></span><div><IconButton label={'QR code for '+design.id} onClick={()=>setQr(true)}><QrCode size={16}/></IconButton><IconButton label={'Share design '+design.id} onClick={()=>void share(design)}><Share2 size={15}/></IconButton></div></div>
      <div className="featured-sale"><div>{design.original>design.price&&<del>{money(design.original)}</del>} <strong>{money(design.price)}</strong></div>
        {order ? <Link className="button" to="/downloads">{order.revoked?'View Order':'Download'}</Link> : <button className="button" type="button" onClick={()=>pay({item:design.id})}>{design.items?'Buy Pack':'Buy Design'}</button>}
      </div>
    </div>
    {qr&&<Modal title={'Design #'+design.id} close={()=>setQr(false)}><div className="feature-qr"><Qr design={design} size={176}/><p>Scan to open {design.name}.</p><Link className="editorial-link" to={designUrl(design)}>View design <ArrowUpRight size={16}/></Link></div></Modal>}
  </article>;
}
