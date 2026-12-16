import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { BarChart3, Bell, ChevronRight, CircleDollarSign, Download, Gift, Image, Layers3, MessageCircle, Package, Plus, Search, Settings, ShoppingBag, Users, Wallet } from 'lucide-react';
import { ActionLink, Empty, Modal, PageTitle } from '../components';
import { useShop } from '../context';
import { api, brandName, date, message, money, type Banner, type Catalog, type Category, type Company, type Design, type Notice, type Order, type Plan, type Transaction, type User } from '../model';

type Section='products'|'bulk'|'categories'|'packages'|'banners'|'notifications'|'settings';
type Tab='report'|'users'|'orders'|'wallet'|'contact'|Section;
type Entry=Design|Category|Plan|Banner|Notice|Company;
type Snapshot={catalog:Omit<Catalog,'payment'>;users:User[];orders:Order[];transactions:Transaction[];report:{revenue:number;sales:number;customers:number}};
type Field={name:string;label:string;type?:'number'|'text'|'textarea'|'category'|'items'|'format'|'file';required?:boolean;max?:number;accept?:string};
const tabs=[{id:'report',name:'Overview',icon:BarChart3},{id:'products',name:'Designs',icon:Image},{id:'bulk',name:'Bulk packs',icon:Layers3},{id:'categories',name:'Categories',icon:Package},{id:'banners',name:'Banners',icon:Image},{id:'packages',name:'Packages',icon:Gift},{id:'notifications',name:'Notifications',icon:Bell},{id:'users',name:'Users',icon:Users},{id:'orders',name:'Orders',icon:ShoppingBag},{id:'wallet',name:'Wallet',icon:Wallet},{id:'contact',name:'Contact messages',icon:MessageCircle},{id:'settings',name:'Company settings',icon:Settings}] as const;
const photos='.jpg,.jpeg,.png,.webp,.avif';
const name:Field={name:'name',label:'Name',required:true};
const title:Field={name:'title',label:'Title',required:true};
const description:Field={name:'description',label:'Description',type:'textarea'};
const image:Field={name:'image',label:'Upload image',type:'file',accept:photos};
const price:Field={name:'price',label:'Selling price (₹)',type:'number',required:true};
const link:Field={name:'link',label:'Destination URL'};
const designFields:Field[]=[name,{name:'category',label:'Category',type:'category',required:true},{name:'type',label:'Design type'},description,price,{name:'original',label:'Original price (₹)',type:'number',required:true},image];
const fields:Record<Section,Field[]>={
  products:[...designFields,{name:'format',label:'File format',type:'format',required:true},{name:'preview',label:'Upload stitch preview',type:'file',accept:photos},{name:'original',label:'Upload original embroidery file',type:'file',accept:'.emb,.dst,.pes,.jef,.exp,.hus,.vp3,.xxx'}],
  bulk:[...designFields,{name:'items',label:'Included designs',type:'items',required:true},{name:'original',label:'Upload original ZIP',type:'file',accept:'.zip'}],
  categories:[name,image],
  packages:[name,price,{name:'quantity',label:'Number of designs',type:'number',required:true},{name:'months',label:'Validity in months',type:'number',required:true}],
  banners:[title,{name:'label',label:'Banner label'},description,{name:'button',label:'Button text'},link,image],
  notifications:[title,description,link],
  settings:[{...image,label:'Upload company logo'},{name:'address',label:'Business address',type:'textarea'},{name:'phone',label:'Contact number'},{name:'email',label:'Support email'},{name:'telegram',label:'Telegram group URL'},{name:'whatsapp',label:'WhatsApp group URL'},{name:'instagram',label:'Instagram URL'},{name:'facebook',label:'Facebook URL'},{name:'youtube',label:'YouTube URL'}],
};
const sectionKeys=new Set(Object.keys(fields));
const labelOf=(item:Entry)=>'name' in item?item.name:'title' in item?item.title:'Company profile';
const entryValue=(item:Entry|undefined,key:string)=>item ? (item as unknown as Record<string,unknown>)[key] : undefined;
const textValue=(item:Entry|undefined,key:string)=>String(entryValue(item,key)??'');
function CatalogForm({section,entry,data,onSave,onClose}:{section:Section;entry?:Entry;data:Snapshot;onSave:()=>Promise<void>;onClose:()=>void}) {
  const [error,setError]=useState('');
  const [busy,setBusy]=useState(false);
  const submit=async(event:FormEvent<HTMLFormElement>)=>{
    event.preventDefault();setBusy(true);setError('');
    const form=new FormData(event.currentTarget);
    const upload=new FormData();
    const record:Record<string,unknown>={id:entry?.id||String(form.get('id')||'').trim(),editing:Boolean(entry)};
    if(section==='bulk') record.format='ZIP';
    for(const field of fields[section]) {
      const input=form.get(field.type==='file'?'upload-'+field.name:field.name);
      if(field.type==='file') {
        if(input instanceof File&&input.size) upload.append(field.name,input);
      } else if(field.type==='items') record[field.name]=form.getAll(field.name);
      else record[field.name]=input;
    }
    upload.append('data',JSON.stringify(record));
    try{await api('/admin/catalog/'+section,'POST',upload);await onSave();onClose();}
    catch(error){setError(message(error));}finally{setBusy(false);}
  };
  return <Modal title={entry?'Edit '+labelOf(entry):'Add '+(tabs.find(tab=>tab.id===section)?.name||'record').toLowerCase()} close={onClose}>
    <form className="form-stack" onSubmit={submit}>
      {section!=='settings'&&<label>{section==='products'||section==='bulk'?'Design number':'Record ID'}<input name="id" defaultValue={entry?.id||''} pattern="[a-zA-Z0-9_\-]+" maxLength={48} required readOnly={!!entry}/></label>}
      {fields[section].map(field=>{
        const value=textValue(entry,field.name);
        if(field.type==='file') return <label key={'file-'+field.name}>{field.label}<input name={'upload-'+field.name} type="file" accept={field.accept} required={!entry&&((section==='products'||section==='bulk')&&field.name!=='preview'||section==='banners')}/></label>;
        if(field.type==='textarea') return <label key={field.name}>{field.label}<textarea name={field.name} defaultValue={value} maxLength={3000}/></label>;
        if(field.type==='category'||field.type==='format') {
          const options=field.type==='category' ? data.catalog.categories.map(item=>[item.id,item.name]) : ['EMB','DST','PES','JEF','EXP','HUS','VP3','XXX'].map(item=>[item,item]);
          return <label key={field.name}>{field.label}<select name={field.name} required defaultValue={value}><option value="">Select an option</option>{options.map(([id,name])=><option key={id} value={id}>{name}</option>)}</select></label>;
        }
        if(field.type==='items')return <label key={field.name}>{field.label}<select name={field.name} multiple required defaultValue={(entryValue(entry,'items') as string[]|undefined)||[]}>{data.catalog.products.map(item=><option key={item.id} value={item.id}>{item.id} · {item.name}</option>)}</select></label>;
        return <label key={field.name}>{field.label}<input name={field.name} type={field.type||'text'} defaultValue={value} min={field.type==='number'?1:undefined} required={field.required} maxLength={160}/></label>;
      })}
      {error&&<p className="form-error" role="alert">{error}</p>}<button className="button primary" disabled={busy}>{busy?'Saving…':'Save changes'}</button>
    </form>
  </Modal>;
}
type ContactMessage={id:string;name:string;email:string;phone:string;comment:string;created:string};
function ContactMessages({query}:{query:string}) {
  const [messages,setMessages]=useState<ContactMessage[]>();
  const [error,setError]=useState('');
  useEffect(()=>{
    const controller=new AbortController();
    void api<ContactMessage[]>('/admin/contact-messages','GET',undefined,controller.signal)
      .then(setMessages).catch(error=>{if(!controller.signal.aborted) setError(message(error));});
    return ()=>controller.abort();
  },[]);
  if(error) return <p className="form-error" role="alert">{error}</p>;
  if(!messages) return <p role="status">Loading messages…</p>;
  if(!messages.length) return <Empty title="No contact messages yet"/>;
  const search=query.trim().toLowerCase();
  const filtered=messages.filter(({name,email,phone,comment})=>[name,email,phone,comment].some(value=>value.toLowerCase().includes(search)));
  if(!filtered.length) return <Empty title="No matching messages"/>;
  return <div>{filtered.map(({id,name,email,phone,comment,created})=><article className="contact-message" key={id}>
    <h3>{name}</h3>
    <p className="subtle"><a href={'mailto:'+encodeURIComponent(email).replace('%40','@')}>{email}</a>{phone&&' · '+phone} · <time dateTime={created}>{date(created)}</time></p>
    <p className="contact-comment">{comment}</p>
  </article>)}</div>;
}
export function Admin() {
  const {account,notify,refreshCatalog,refresh}=useShop();
  const [tab,setTab]=useState<Tab>('report'),[snapshot,setSnapshot]=useState<Snapshot>();
  const [query,setQuery]=useState(''),[error,setError]=useState('');
  const [editor,setEditor]=useState<{section:Section;entry?:Entry}>();
  const [deleting,setDeleting]=useState<{section:Section;entry:Entry}>();
  const [customer,setCustomer]=useState<User>(),[order,setOrder]=useState<Order>();
  const allowed=account?.user.role==='admin';
  const load=useCallback(async()=>{setSnapshot(await api<Snapshot>('/admin'));},[]);
  useEffect(()=>{if(allowed) void load().catch(error=>setError(message(error)));},[allowed,load]);
  const update=async()=>{await Promise.all([load(),refreshCatalog(),refresh()]);notify('Changes saved.');};
  const act=async(action:()=>Promise<void>)=>{
    try{await action();await update();}
    catch(error){notify(message(error));}
  };
  if(!allowed)return <Empty title="Administrator access required" action={<ActionLink to="/">Back to Home</ActionLink>}/>;
  if(error)return <Empty title="Dashboard unavailable" description={error}/>;
  if(!snapshot)return <div className="loading">Loading dashboard…</div>;
  const section=sectionKeys.has(tab)?tab as Section:undefined;
  const selected=tabs.find(item=>item.id===tab);
  const matches=(...values:string[])=>values.join(' ').toLowerCase().includes(query.trim().toLowerCase());
  const entryList=section ? (snapshot.catalog[section] as Entry[]).filter(item=>matches(item.id,labelOf(item))) : [];
  const exportOrders=()=>{
    const escape=(value:unknown)=>{
      const text=String(value??'');
      return '"'+(/^[=+\-@\t\r]/.test(text)?"'":'')+text.replaceAll('"','""')+'"';
    };
    const rows=[['Order ID','Customer','Design number','Date','Source','Amount INR'],...snapshot.orders.map(order=>[order.id,order.email,order.item,order.created,order.source,order.amount])];
    const url=URL.createObjectURL(new Blob([rows.map(row=>row.map(escape).join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'}));
    const anchor=document.createElement('a');anchor.href=url;anchor.download=brandName+'-sales.csv';anchor.click();window.setTimeout(()=>URL.revokeObjectURL(url),1000);
  };
  return <><PageTitle title="Admin Dashboard" description={'Manage '+brandName+'’s store, customers, and sales.'}/><div className="admin-layout">
    <nav className="panel admin-nav" aria-label="Dashboard sections">{tabs.map(({id,name,icon:Icon})=><button key={id} className={tab===id?'active':''} onClick={()=>{setTab(id);setQuery('');}}><Icon size={19}/><span>{name}</span></button>)}</nav>
    <section className="panel admin-content"><div className="admin-heading"><h2>{selected?.name}</h2>{section&&section!=='settings'&&<button className="button primary" onClick={()=>setEditor({section})}><Plus size={19}/> Add new</button>}{(tab==='report'||tab==='orders')&&<button className="button outline" onClick={exportOrders}><Download size={18}/> Export orders</button>}</div>
      {tab!=='report'&&tab!=='settings'&&<label className="search admin-search"><Search size={20}/><input value={query} onChange={event=>setQuery(event.target.value)} placeholder="Find a record…" aria-label="Find a record"/></label>}
      {tab==='report'&&<><div className="stats"><article><CircleDollarSign size={23}/><span>Recorded revenue</span><strong>{money(snapshot.report.revenue)}</strong></article><article><ShoppingBag size={23}/><span>Completed checkouts</span><strong>{snapshot.report.sales}</strong></article><article><Users size={23}/><span>Customers</span><strong>{snapshot.report.customers}</strong></article><p className="subtle">Totals include demonstration payments when used.</p></div><a className="button outline" href="/api/admin/newsletter.csv"><Download size={18}/> Export newsletter subscribers</a></>}
      {section&&entryList.map(item=><div className="admin-record" key={item.id}>
        <div className="row-body"><strong>{labelOf(item)}</strong><p>{item.id}{'price' in item?' · '+money(item.price):''}{'format' in item?' · '+item.format:''}</p></div>
        <button className="button outline" onClick={()=>setEditor({section,entry:item})}>Edit</button>{section!=='settings'&&<button className="text-link" onClick={()=>setDeleting({section,entry:item})}>Delete</button>}
      </div>)}
      {section&&!entryList.length&&<Empty title="No matching records"/>}
      {tab==='users'&&snapshot.users.filter(user=>matches(user.name,user.email)).map(user=><div className="admin-record" key={user.id}><div className="row-body"><strong>{user.name}</strong><p>{user.email} · {user.role} · {user.disabled?'Disabled':'Active'}</p></div>{user.role!=='admin'&&<><button className="button outline" onClick={()=>setCustomer(user)}><Wallet size={15}/> {money(user.wallet)}</button><button className="text-link" onClick={()=>void act(()=>api('/admin/users/'+user.id,'PATCH',{disabled:!user.disabled}))}>{user.disabled?'Enable':'Disable'}</button></>}</div>)}
      {tab==='orders'&&snapshot.orders.filter(item=>matches(item.id,item.item,item.email||'')).map(item=><div className="admin-record" key={item.id}><div className="row-body"><strong>{item.title} · #{item.item}</strong><p>{item.email} · {date(item.created)} · {item.source}</p></div><button className="button outline" onClick={()=>void api<Order>('/admin/orders/'+item.id).then(setOrder).catch(error=>notify(message(error)))}>Details <ChevronRight size={15}/></button></div>)}
      {tab==='orders'&&!snapshot.orders.length&&<Empty title="No orders found"/>}
      {tab==='wallet'&&snapshot.transactions.filter(item=>matches(item.description,item.email||'')).map(row=><div className="admin-record" key={row.id}><div className="row-body"><strong>{row.description}</strong><p>{row.email} · {date(row.date)} · {row.method}</p></div><strong>{money(row.amount,true)}</strong></div>)}
      {tab==='wallet'&&!snapshot.transactions.length&&<Empty title="No transactions yet"/>}
      {tab==='contact'&&<ContactMessages query={query}/>}
    </section>
  </div>
  {editor&&<CatalogForm section={editor.section} entry={editor.entry} data={snapshot} onSave={update} onClose={()=>setEditor(undefined)}/>}
  {deleting&&<Modal title="Delete catalog record" close={()=>setDeleting(undefined)}><p>Remove {labelOf(deleting.entry)} from the catalog?</p><button className="button primary" onClick={()=>void act(async()=>{await api('/admin/catalog/'+deleting.section+'/'+deleting.entry.id,'DELETE');setDeleting(undefined);})}>Delete record</button></Modal>}
  {customer&&<Modal title={'Adjust wallet for '+customer.name} close={()=>setCustomer(undefined)}><form className="form-stack" onSubmit={event=>{
    event.preventDefault();
    const form=new FormData(event.currentTarget);
    void act(async()=>{await api('/admin/users/'+customer.id,'PATCH',{adjustment:Number(form.get('adjustment')),description:form.get('description')});setCustomer(undefined);});
  }}><p>Current balance {money(customer.wallet,true)}</p><label>Adjustment (₹)<input type="number" name="adjustment" required/></label><label>Reason<input name="description" required maxLength={160}/></label><button className="button primary">Save adjustment</button></form></Modal>}
  {order&&<Modal title={'Order for design #'+order.item} close={()=>setOrder(undefined)}>
    <dl className="order-detail"><div><dt>Order ID</dt><dd>{order.id}</dd></div><div><dt>Customer</dt><dd>{order.email}</dd></div><div><dt>Purchased</dt><dd>{date(order.created)}</dd></div><div><dt>Payment</dt><dd>{order.source} · {money(order.amount)}</dd></div><div><dt>Download status</dt><dd>{order.revoked?'Suspended':order.downloaded?'Downloaded':'Available'}</dd></div></dl>
    <button className="button outline" onClick={()=>void act(async()=>{
      await api('/admin/orders/'+order.id,'PATCH',{revoked:!order.revoked});
      setOrder({...order,revoked:order.revoked?0:1});
    })}>{order.revoked?'Restore download access':'Suspend download access'}</button>
  </Modal>}
  </>;
}
