import { ProductGallery } from './ProductGallery';
import { useEffect, useRef, useState } from 'react';
import { ArrowDown, ArrowDownUp, CalendarDays, Copy, Download, Flame, Grid2X2, Heart, Layers3, Maximize2, Search, Share2, ShoppingBag, Sparkles, X } from 'lucide-react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ActionLink, BackLink, Brand, DesignCard, DesignGrid, Empty, IconButton, Modal, PageTitle, Qr } from '../components';
import { useShop } from '../context';
import { useStorefrontMetrics } from '../hooks/useStorefrontMetrics';
import { downloadUrl, message, money, searchDesigns } from '../model';

export function SearchBar({autoFocus=false,path='/designs'}:{autoFocus?:boolean;path?:string}) {
  const [params]=useSearchParams();
  const navigate=useNavigate();
  const active=params.get('q')||'';
  const [query,setQuery]=useState(active);
  useEffect(()=>setQuery(active),[active]);
  const search=(value:string)=>{
    const next=new URLSearchParams(path==='/product-design'||path==='/'?params:undefined);
    if(value.trim()) next.set('q',value.trim());
    else next.delete('q');
    navigate({pathname:path,search:next.toString()});
  };
  return <form className="search" role="search" onSubmit={event=>{
    event.preventDefault();
    search(query);
  }}>
    <Search size={21} aria-hidden="true" />
    <input ref={autoFocus ? input=>{input?.setAttribute('autofocus','');} : undefined} type="text" aria-label="Search designs" placeholder="Search embroidery designs..." value={query} onChange={event=>setQuery(event.target.value)} />
    {query ? <IconButton label="Clear search" onClick={()=>{setQuery('');if(active) search('');}}><X size={19}/></IconButton> : <span className="search-hint">Design no., category, format</span>}
  </form>;
}
const productFilters=[
  {id:'popular',title:'Top Selling',icon:Flame},
  {id:'week',title:'This Week',icon:CalendarDays},
  {id:'new',title:'New Arrivals',icon:Sparkles},
  {id:'favourites',title:'Customer Favourites',icon:Heart},
  {id:'collections',title:'Latest Collections',icon:Layers3},
] as const;
type ProductFilter=typeof productFilters[number]['id'];

export function Browse({mode='designs',home=false}:{home?:boolean;mode?:'designs'|'bulk'|'products'}) {
  const {catalog,loading,refreshCatalog,account,favourites}=useShop();
  const [params,setParams]=useSearchParams();
  const [sort,setSort]=useState('default');
  const [limit,setLimit]=useState(10);
  const categoryRow=useRef<HTMLDivElement>(null);
  const allProducts=mode==='products';
  const metrics=useStorefrontMetrics(allProducts);
  const filter=allProducts ? productFilters.find(item=>item.id===params.get('filter'))?.id : undefined;
  const category=params.get('category')||'';
  const group=catalog.categories.find(item=>item.id===category);
  const selected=allProducts ? group?.id||'' : category;
  const query=params.get('q')||'';
  useEffect(()=>{
    if(!allProducts) return;
    const sync=()=>{if(!document.hidden) void refreshCatalog().catch(()=>undefined);};
    sync();
    const timer=window.setInterval(sync,60000);
    window.addEventListener('focus',sync);
    window.addEventListener('online',sync);
    document.addEventListener('visibilitychange',sync);
    return ()=>{
      window.clearInterval(timer);
      window.removeEventListener('focus',sync);
      window.removeEventListener('online',sync);
      document.removeEventListener('visibilitychange',sync);
    };
  },[allProducts,refreshCatalog]);
  useEffect(()=>{
    const row=categoryRow.current;
    const card=row?.querySelector('[aria-pressed="true"]');
    if(!row||!card) return;
    const bounds=row.getBoundingClientRect();
    const option=card.getBoundingClientRect();
    if(option.left<bounds.left) row.scrollLeft+=option.left-bounds.left;
    else if(option.right>bounds.right) row.scrollLeft+=option.right-bounds.right;
  },[selected]);
  const source=mode==='bulk'||filter==='collections' ? catalog.bulk : allProducts||query ? [...catalog.products,...catalog.bulk] : catalog.products;
  const eligible=source.filter(design=>{
    if(selected&&design.category!==selected) return false;
    if(filter==='week') return !!metrics?.[design.id]?.weekly;
    if(filter==='favourites') return !!metrics?.[design.id]?.favourites||favourites.includes(design.id);
    return true;
  });
  const designs=searchDesigns(eligible,query,catalog.categories);
  const favouriteCount=(id:string)=>(metrics?.[id]?.favourites||0)+Number(!account&&favourites.includes(id));
  if(filter==='new'||filter==='collections') designs.reverse();
  designs.sort((first,second)=>{
    if(sort==='low') return first.price-second.price;
    if(sort==='high') return second.price-first.price;
    if(filter==='popular') return (metrics?.[second.id]?.sold||0)-(metrics?.[first.id]?.sold||0);
    if(filter==='week') return (metrics?.[second.id]?.weekly||0)-(metrics?.[first.id]?.weekly||0);
    if(filter==='favourites') return favouriteCount(second.id)-favouriteCount(first.id);
    return (second.createdAt||'').localeCompare(first.createdAt||'');
  });
  const waitingForMetrics=!metrics&&(filter==='popular'||filter==='week'||filter==='favourites');
  const change=(id:string)=>{
    const next=new URLSearchParams(params);
    if(id) next.set('category',id);
    else {
      next.delete('category');
      if(allProducts) next.delete('q');
    }
    setLimit(10);
    setParams(next,{preventScrollReset:true});
  };
  const changeProductFilter=(id:ProductFilter)=>{
    const next=new URLSearchParams(params);
    if(filter===id) next.delete('filter');
    else next.set('filter',id);
    setSort('default');
    setParams(next,{preventScrollReset:true});
  };
  return <>
    {allProducts&&<>
      {!home&&<PageTitle title="Product Design"/>}
      <section className="product-categories" aria-labelledby="product-categories-title">
        <h2 id="product-categories-title">Categories</h2>
        <div className="product-category-row" ref={categoryRow}>
          <button className="category-card" type="button" aria-pressed={!selected} onClick={()=>change('')}>
            <span className="category-preview"><Grid2X2 size={31} aria-hidden="true"/></span><span>All Designs</span>
          </button>
          {catalog.categories.map(item=><button className="category-card" type="button" key={item.id} aria-pressed={item.id===selected} onClick={()=>change(item.id)}>
            {item.image ? <img src={item.image} alt="" loading="lazy"/> : <Brand compact/>}
            <span>{item.name}</span>
          </button>)}
        </div>
      </section>
    </>}
    <SearchBar path={home ? '/' : allProducts ? '/product-design' : '/designs'}/>
    <section className="catalog-section" id="designs">
      <div className="catalog-heading"><div><h2>{query ? 'Search results' : allProducts ? 'Products' : mode==='bulk' ? 'Bulk Designs' : 'All Designs'}</h2><p>{query ? `Results for “${query}”` : group && allProducts ? group.name : mode==='bulk' ? 'Shop curated collections of machine embroidery designs.' : 'Browse the machine embroidery catalog.'}</p></div>
      <label className="sort"><ArrowDownUp size={17}/><span className="sr-only">Sort designs</span><select value={sort} onChange={event=>setSort(event.target.value)}><option value="default">{filter&&filter!=='new'&&filter!=='collections'?'Filter order':'Latest first'}</option><option value="low">Price: low to high</option><option value="high">Price: high to low</option></select></label></div>
      {allProducts&&<div className="design-tabs" role="group" aria-label="Product filters">{productFilters.map(({id,title,icon:Icon})=>
        <button type="button" key={id} aria-pressed={filter===id} onClick={()=>changeProductFilter(id)}><Icon size={17} strokeWidth={1.7} aria-hidden="true"/>{title}</button>
      )}</div>}
      {!allProducts&&<div className="filters" aria-label="Filter by category"><button className={!selected?'selected':''} onClick={()=>change('')} type="button"><Grid2X2 size={15}/> All Designs</button>{catalog.categories.map(item=><button type="button" key={item.id} className={item.id===selected?'selected':''} onClick={()=>change(item.id)}>{item.name}</button>)}</div>}
      {waitingForMetrics||loading&&!designs.length ? <div className="loading" role="status">Loading designs…</div> : <DesignGrid designs={allProducts ? designs : designs.slice(0,limit)} showDetails={allProducts} showActions={allProducts}/>}
      {!allProducts&&designs.length>limit&&<button type="button" className="button outline more" onClick={()=>setLimit(current=>current+10)}>Load more designs <ArrowDown size={17}/></button>}
    </section>
  </>;
}
export function Details({bulk=false}:{bulk?:boolean}) {
  const {id}=useParams();
  const {catalog,account,cart,favourites,setList,pay,share,notify,refreshAfterDownload,loading}=useShop();
  const [zoom,setZoom]=useState<string>();
  const design=(bulk ? catalog.bulk : catalog.products).find(item=>item.id===id);
  const navigate=useNavigate();
  if (!design) return loading ? <div className="loading">Loading design…</div> : <Empty title="Design not found" action={<ActionLink to="/">Browse designs</ActionLink>}/>;
  const order=account?.orders.find(row=>row.item===design.id);
  const inCart=cart.includes(design.id), isFavourite=favourites.includes(design.id);
  const company=catalog.settings[0];
  const items=design.items?.flatMap(item=>catalog.products.find(product=>product.id===item)||[])||[];
  const copy=async()=>{
    try {
      await navigator.clipboard.writeText([design.name,'Design No. '+(design.gallery?'#':'')+design.id,'Design Type '+design.type,'Design Format '+design.format,'Selling Price '+money(design.price),company?.phone?'Contact '+company.phone:''].filter(Boolean).join('\n'));
      notify('Design details copied.');
    } catch(error){notify(message(error));}
  };
  const actions=(
      <div className="photo-actions">
        <IconButton label="Share design" onClick={()=>void share(design)}><Share2 size={20}/></IconButton>
        <IconButton label={isFavourite?'Remove favourite':'Add favourite'} onClick={()=>void setList('favourites',design.id,!isFavourite)}><Heart size={20} fill={isFavourite?'currentColor':'none'}/></IconButton>
        {order&&!order.revoked ? <a className="icon-button" title="Download design" aria-label="Download design" href={downloadUrl(design.id)} onClick={refreshAfterDownload}><Download size={20}/></a> : <IconButton label="Download design" onClick={()=>notify(design.awaitingFile?'The original stitch file is coming soon.':order?.revoked?'Download access has been suspended. Contact support.':'Purchase or redeem this design to unlock the download.')}><Download size={20}/></IconButton>}
      </div>
  );
  return <><BackLink to={bulk?'/bulk':'/'}/><div className="detail-layout">
    {design.gallery?.length ? <ProductGallery key={design.id} design={design}><Qr design={design} size={49}/>{actions}</ProductGallery> : <div className="detail-photo">
      <button type="button" className="zoom-target" aria-label="Zoom product image" onClick={()=>setZoom(design.image)}>
        {bulk&&items.length ? <span className="collage">{items.slice(0,4).map(item=><img key={item.id} src={item.image} alt={item.name}/>)}</span> : <img src={design.image} alt={design.name}/>}
        <span className="watermark">{design.id}</span><span className="zoom-icon"><Maximize2 size={18}/></span>
      </button>
      <Qr design={design} size={49}/>
      {design.preview&&<button type="button" className="pattern-preview" onClick={()=>setZoom(design.preview)} aria-label="Zoom stitch preview"><img src={design.preview} alt="Stitch preview"/></button>}
      {actions}
    </div>}
    <section className="detail-info">
      <div className="detail-heading"><span className="pill">Design #{design.id}</span><h1>{design.name}</h1><div className="price-large"><strong>{money(design.price)}</strong>{design.original>design.price&&<del>{money(design.original)}</del>}</div></div>
      <div className="specs"><div className="specs-heading"><h2>Design details</h2><button type="button" className="text-link" onClick={()=>void copy()}><Copy size={17}/> Copy details</button></div><p>{design.description}</p><dl>
        <div><dt>Design Type</dt><dd>{design.type||'Machine embroidery'}</dd></div><div><dt>Design Number</dt><dd>{design.gallery?'#':''}{design.id}</dd></div><div><dt>Design Format</dt><dd>{design.format}</dd></div>
        {design.colour&&<div><dt>Colour</dt><dd>{design.colour}</dd></div>}
        {design.embroideryColour&&<div><dt>Embroidery colour</dt><dd>{design.embroideryColour}</dd></div>}
        <div><dt>Contact Number</dt><dd>{company?.phone ? <a href={'tel:'+company.phone}>{company.phone}</a> : <Link to="/contact">Contact support</Link>}</dd></div>
      </dl>{design.demo&&<p className="subtle">Demonstration listing. Downloads contain a sample DST stitch file in a ZIP archive.</p>}</div>
      <div className="detail-actions">
        {design.awaitingFile ? <button type="button" className="button primary" disabled>Stitch file coming soon</button> : order?.revoked ? <ActionLink to="/contact">Contact support</ActionLink> : order ? <a className="button primary" href={downloadUrl(design.id)} onClick={refreshAfterDownload}><Download size={20}/> {order.downloaded?'Download Again':'Download'}</a> : <>
          <button type="button" className="button outline bag-action" aria-label={inCart?'View cart':'Add to cart'} onClick={()=>{if(inCart) navigate('/cart');else void setList('cart',design.id,true).then(done=>{if(done) notify('Added to your cart.');});}}><ShoppingBag size={22}/>{inCart&&<span>✓</span>}</button>
          <button type="button" className="button primary" onClick={()=>pay({item:design.id})}>{bulk?'Buy Pack':'Buy Design'} <span>{money(design.price)}</span></button>
        </>}
      </div>
    </section>
  </div>
  {!!items.length&&<section className="catalog-section"><PageTitle title="Included designs" description={items.length+' designs in this pack'}/><div className="design-grid">{items.map(item=><DesignCard key={item.id} design={item}/>)}</div></section>}
  {zoom&&<Modal close={()=>setZoom(undefined)} title={design.name} className="zoom-modal"><img className="zoom-image" src={zoom} alt={design.name}/></Modal>}</>;
}
