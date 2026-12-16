import { useEffect, useState } from 'react';
import { ArrowDownLeft, ArrowUpRight, RotateCcw, Wallet } from 'lucide-react';
import { ActionLink, Empty, PageTitle } from '../components';
import { useShop } from '../context';
import { message, money, type WalletTransaction } from '../model';

const timeZone='Asia/Kolkata';
const transactionTime=new Intl.DateTimeFormat('en-IN',{dateStyle:'medium',timeStyle:'short',timeZone});
const calendarDate=new Intl.DateTimeFormat('sv-SE',{year:'numeric',month:'2-digit',day:'2-digit',timeZone});
const transactionTypes=[
  {value:'all',label:'All Transactions'},
  {value:'added',label:'Balance Added'},
  {value:'purchase',label:'Product Purchases'},
  {value:'refund',label:'Refunds'},
];
const summaries=[
  {kind:'added',label:'Total Balance Added',icon:ArrowDownLeft},
  {kind:'purchase',label:'Total Amount Spent',icon:ArrowUpRight},
  {kind:'refund',label:'Total Refund Received',icon:RotateCcw},
] as const;
const columns=['Transaction ID','Date and time (IST)','Description','Product or package','Type','Amount','Remaining balance','Payment status'];
const statuses={successful:'Successful',pending:'Pending',failed:'Failed'};

function TransactionTable({transactions}:{transactions:WalletTransaction[]}) {
  return <table className="wallet-table" role="table" aria-label="Wallet transactions">
    <thead className="wallet-table-head" role="rowgroup"><tr role="row">{columns.map(label=><th key={label} scope="col" role="columnheader">{label}</th>)}</tr></thead>
    <tbody role="rowgroup">{transactions.map(transaction=>{
      const credit=transaction.amount>0;
      const values=[transaction.id,<time dateTime={transaction.date}>{transactionTime.format(new Date(transaction.date))}</time>,
        transaction.description,transaction.productName||'—',credit?'Credit':'Debit',
        <strong className={credit?'wallet-credit':'wallet-debit'}>{credit?'+':'−'}{money(Math.abs(transaction.amount),true)}</strong>,
        money(transaction.remainingBalance,true),<span className={'pill wallet-status-'+transaction.status}>{statuses[transaction.status]}</span>];
      return <tr key={transaction.id} role="row" className={'wallet-transaction wallet-transaction-'+transaction.status}>
        {values.map((value,index)=><td key={columns[index]} role="cell"><span className="wallet-cell-label" aria-hidden="true">{columns[index]}</span>{value}</td>)}
      </tr>;
    })}</tbody>
  </table>;
}

export function WalletPage() {
  const {account,refresh,notify}=useShop();
  const [type,setType]=useState('all');
  const [query,setQuery]=useState('');
  const [from,setFrom]=useState('');
  const [to,setTo]=useState('');
  useEffect(()=>{
    void refresh().catch(error=>notify(message(error)));
    const timer=window.setInterval(()=>{
      if(document.visibilityState==='visible') void refresh().catch(()=>undefined);
    },15000);
    return ()=>window.clearInterval(timer);
  },[refresh,notify]);
  if(!account) return null;

  const {user,walletTransactions:transactions}=account;
  const reversedRange=Boolean(from&&to&&from>to);
  const search=query.trim().toLowerCase();
  const filtered=transactions.filter(transaction=>{
    if(reversedRange || type!=='all'&&transaction.kind!==type || !transaction.id.toLowerCase().includes(search)) return false;
    if(!from&&!to) return true;
    const day=calendarDate.format(new Date(transaction.date));
    return (!from||day>=from)&&(!to||day<=to);
  });
  const totals={added:0,purchase:0,refund:0};
  for(const {kind,status,amount} of transactions) {
    if(status==='successful'&&kind!=='adjustment') totals[kind]+=Math.abs(amount);
  }

  return <><PageTitle title="My Balance"/>
    <section className="wallet-balance panel" aria-label="Wallet balance">
      <div className="wallet-card-heading"><span className="wallet-icon"><Wallet size={24} aria-hidden="true"/></span><span>Available wallet balance</span></div>
      <strong className="wallet-amount">{money(user.wallet,true)}</strong>
      <dl className="wallet-identity"><div><dt>Account holder</dt><dd>{user.name}</dd></div><div><dt>Wallet ID</dt><dd>{user.id}</dd></div></dl>
      <ActionLink to="/packages" className="button wallet-add">Add Balance</ActionLink>
    </section>
    <section className="wallet-summary" aria-label="Balance summary">{summaries.map(({kind,label,icon:Icon})=>
      <article className="panel wallet-summary-card" key={kind}>
        <span className="wallet-icon"><Icon size={22} aria-hidden="true"/></span><div><h2>{label}</h2><strong>{money(totals[kind],true)}</strong></div>
      </article>)}
    </section>
    <section className="wallet-history" aria-labelledby="wallet-history-title">
      <h2 id="wallet-history-title">Transaction History</h2>
      {transactions.length>0&&<div className="panel wallet-filters">
        <label>Transaction type<select value={type} onChange={event=>setType(event.target.value)}>{transactionTypes.map(({value,label})=><option key={value} value={value}>{label}</option>)}</select></label>
        <label>Search by Transaction ID<input type="search" value={query} onChange={event=>setQuery(event.target.value)} placeholder="Enter transaction ID"/></label>
        <fieldset><legend>Date Range</legend><div className="wallet-date-range"><label>From<input type="date" value={from} onChange={event=>setFrom(event.target.value)}/></label><label>To<input type="date" value={to} onChange={event=>setTo(event.target.value)}/></label></div></fieldset>
      </div>}
      {reversedRange&&<p className="form-error" role="alert">Choose an end date on or after the start date.</p>}
      {!transactions.length ? <Empty title="No Transactions Yet" icon={<Wallet size={31} strokeWidth={1.55}/>} action={<ActionLink to="/packages">Add Balance</ActionLink>}/>
        : filtered.length ? <TransactionTable transactions={filtered}/>
        : <Empty title="No Matching Transactions" icon={<Wallet size={31} strokeWidth={1.55}/>} action={<button type="button" className="button outline" onClick={()=>{setType('all');setQuery('');setFrom('');setTo('');}}>Clear filters</button>}/>}
    </section>
  </>;
}
