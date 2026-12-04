import {useEffect,useState} from 'react';import {useLiveQuery} from 'dexie-react-hooks';
import {db,addTx,voidTx,ack,audit,adjust,seed,clearAll,syncNow} from './db';
import {g,money,toMg,sign,fine,labour,held,over,alertText} from './lib';
const SHOP={name:'KLOG Workshop',ar:'ورشة كلوج للذهب',phone:'+965 0000 0000',addr:'Hawally, Kuwait',cur:'KWD'};
type Tab='home'|'worker'|'cust'|'bill'|'locker'|'stmt';
const useAll=()=>({txs:useLiveQuery(()=>db.txs.orderBy('at').reverse().toArray(),[])||[],workers:useLiveQuery(()=>db.workers.toArray(),[])||[],
  custs:useLiveQuery(()=>db.customers.toArray(),[])||[],lock:useLiveQuery(()=>db.locker.toArray(),[])||[],alerts:useLiveQuery(()=>db.alerts.toArray(),[])||[]});
const lockerOf=(txs:any[],lock:any[])=>{const live=txs.filter(t=>!t.voided);
  return {gross:lock.reduce((s,l)=>s+l.deltaMg,0)+live.reduce((s,t)=>s+sign(t.kind)*t.grossMg,0),fine:live.reduce((s,t)=>s+sign(t.kind)*t.fineMg,0)}};

export default function App(){
  const [tab,setTab]=useState<Tab>('home');const [billId,setBillId]=useState<string>('');
  const queued=useLiveQuery(()=>db.outbox.where('synced').equals(0).count(),[])||0;
  const [st,setSt]=useState('Offline Ready');
  useEffect(()=>{const run=async()=>{try{setSt('Syncing...');const r=await syncNow();setSt(r==='synced'?'Synced ✓':r==='local'?'Offline Ready':`Offline (${queued} queued)`)}catch{setSt(`Offline (${queued} queued)`)}};
    run();window.addEventListener('online',run);return()=>window.removeEventListener('online',run)},[queued]);
  const tabs:[Tab,string][]=[['home','Dashboard'],['worker','Worker'],['cust','Customer'],['bill','Bill'],['locker','Locker'],['stmt','Statement']];
  return <div className="max-w-5xl mx-auto p-3">
    <div className="flex justify-between items-center noprint"><h1 className="text-gold text-xl font-bold">KLOG</h1>
      <span className="text-xs bg-slate2 rounded-full px-3 py-1">{st}</span></div>
    <nav className="flex gap-2 overflow-x-auto my-2 noprint">{tabs.map(([k,l])=><button key={k} onClick={()=>setTab(k)} className={`px-3 py-2 rounded-lg whitespace-nowrap ${tab===k?'btn':'bg-slate2'}`}>{l}</button>)}</nav>
    {tab==='home'&&<Home go={setTab}/>}{tab==='worker'&&<Entry worker/>}
    {tab==='cust'&&<Entry onSaved={id=>{setBillId(id);setTab('bill')}}/>}
    {tab==='bill'&&<Bill id={billId} setId={setBillId}/>}{tab==='locker'&&<Locker/>}{tab==='stmt'&&<Stmt/>}
  </div>}

function Home({go}:{go:(t:Tab)=>void}){
  const {txs,workers,lock,alerts}=useAll();const [rng,setRng]=useState(0);
  const live=txs.filter(t=>!t.voided),L=lockerOf(txs,lock),sum=(k:string)=>live.filter(t=>t.kind===k).reduce((s,t)=>s+t.grossMg,0);
  const now=new Date(),from=[new Date(now.getFullYear(),now.getMonth(),now.getDate()),new Date(now.getTime()-((now.getDay()+6)%7)*864e5),new Date(now.getFullYear(),now.getMonth(),1)][rng];
  from.setHours(0,0,0,0);const inR=live.filter(t=>t.at>=from.getTime());
  const sp=live.filter(t=>t.kind==='cust_out'&&t.special);const flagged=workers.filter(w=>over(held(txs,w.id).gross));
  const open=alerts.filter(a=>!a.ackAt);
  return <>
    {open.map(a=>{const w=workers.find(w=>w.id===a.workerId);return <div key={a.id} className="bg-red-800 rounded-xl p-3 mb-2 flex justify-between items-center">
      <div><b>⚠ &gt; 500g ALERT — {w?.name}</b><div className="n">{alertText(held(txs,a.workerId).gross)}</div></div>
      <button className="btn" onClick={()=>{const n=prompt('Supervisor note');if(n!==null)ack(a.id,n)}}>Acknowledge</button></div>})}
    <div className="card"><div className="text-gold">Gold in Locker</div><div className="n text-2xl">{g(L.gross)}</div><div className="n text-sm">24K eq {g(L.fine)}</div>
      <button className="btn mt-2" onClick={()=>go('locker')}>Audit / Adjust</button></div>
    <div className="card"><div className="text-gold">Workers Gold</div><div className="n">Out {g(sum('worker_out'))} • Back {g(sum('worker_in'))}</div><div>{flagged.length} active &gt;500g alerts</div>
      {workers.map(w=>{const h=held(txs,w.id);return <div key={w.id} onClick={()=>go('worker')} className="flex justify-between py-1 border-t border-slate-600 cursor-pointer">
        <span>{w.name}</span>{over(h.gross)?<span className="pulse2 n text-red-400">&gt;500g ALERT: {alertText(h.gross)}</span>:<span className="n">{g(h.gross)}</span>}</div>})}</div>
    <div className="card"><div className="text-gold">Customers</div><div className="n">In {g(sum('cust_in'))} • Out {g(sum('cust_out'))}</div>
      <div>Special Work: {sp.length} jobs / <span className="n">{g(sp.reduce((s,t)=>s+t.grossMg,0))}</span></div></div>
    <div className="card"><div className="flex gap-2 mb-2">{['Day','Week','Month'].map((l,i)=><button key={l} onClick={()=>setRng(i)} className={`flex-1 py-2 rounded-lg ${rng===i?'btn':'bg-ink'}`}>{l}</button>)}</div>
      <div className="n text-xl text-gold">Gold Profit {g(inR.filter(t=>t.kind==='wastage').reduce((s,t)=>s+t.fineMg,0))}</div>
      <div className="n text-xl">Cash Profit {money(inR.reduce((s,t)=>s+t.labour,0))} {SHOP.cur}</div></div>
    <div className="flex flex-wrap gap-2"><button className="btn" onClick={()=>go('worker')}>+ Worker Entry</button><button className="btn" onClick={()=>go('cust')}>+ Customer Entry</button>
      <button className="btn" onClick={()=>go('bill')}>Generate Bill</button><button className="btn" onClick={()=>go('stmt')}>Monthly Statement</button></div>
    <div className="card mt-3"><div className="text-gold mb-1">Alerts Center</div>{alerts.length===0&&<div>No alerts</div>}
      {alerts.map(a=><div key={a.id} className="text-sm py-1 border-t border-slate-600">{new Date(a.at).toLocaleString()} — {workers.find(w=>w.id===a.workerId)?.name} {g(a.heldMg)} — {a.ackAt?`Ack: ${a.ackNote} (${new Date(a.ackAt).toLocaleString()})`:'UNACKNOWLEDGED'}</div>)}</div>
    <div className="flex gap-2 noprint"><button className="bg-slate2 rounded-lg px-3 py-2" onClick={()=>confirm('Reset to sample data?')&&seed()}>Reload sample data</button>
      <button className="bg-slate2 rounded-lg px-3 py-2" onClick={()=>confirm('Erase ALL local data?')&&clearAll()}>Clear data</button></div></>}

function Entry({worker,onSaved}:{worker?:boolean;onSaved?:(id:string)=>void}){
  const {txs,workers,custs}=useAll();const parties:any[]=worker?workers:custs;
  const [p,setP]=useState('');const [out,setOut]=useState(true);const [w,setW]=useState('');const [pur,setPur]=useState(916);const [cp,setCp]=useState('');
  const [sp,setSp]=useState(false);const [rate,setRate]=useState('');const [sur,setSur]=useState('');const [paid,setPaid]=useState('');const [ref,setRef]=useState('');const [note,setNote]=useState('');
  const mg=toMg(w),party=parties.find(x=>x.id===p),r=rate?toMg(rate):party?.rate||0,pu=cp?Math.round(parseFloat(cp)*10):pur;
  const lab=!worker&&out?labour(mg,r,sp?toMg(sur):0):0;
  const kind=worker?(out?'worker_out':'worker_in'):(out?'cust_out':'cust_in');
  const save=async()=>{const t=await addTx({kind,partyId:p,grossMg:mg,purity:pu,rate:r,sur:toMg(sur),special:sp&&!worker,paid:toMg(paid),ref,note});setW('');setRef('');setNote('');setPaid('');if(!worker&&out&&onSaved)onSaved(t.id)};
  return <div className="grid md:grid-cols-2 gap-3"><div className="card space-y-2">
    <select value={p} onChange={e=>setP(e.target.value)}><option value="">{worker?'Worker':'Customer'}…</option>{parties.map(x=><option key={x.id} value={x.id}>{x.name}{x.rate?` (${money(x.rate)}/g)`:''}</option>)}</select>
    <div className="flex gap-2"><button className={`flex-1 py-2 rounded-lg ${out?'btn':'bg-ink'}`} onClick={()=>setOut(true)}>{worker?'Give / Out':'Work Out'}</button>
      <button className={`flex-1 py-2 rounded-lg ${!out?'btn':'bg-ink'}`} onClick={()=>setOut(false)}>{worker?'Take / In':'Gold In'}</button></div>
    <input inputMode="decimal" placeholder="Gross weight (g)" value={w} onChange={e=>setW(e.target.value)}/>
    <select value={pur} onChange={e=>setPur(+e.target.value)}>{[[999,'24K / 999.9'],[916,'22K / 916'],[875,'21K / 875'],[750,'18K / 750']].map(([v,l])=><option key={v} value={v}>{l}</option>)}</select>
    <input inputMode="decimal" placeholder="Custom touch % (optional, e.g. 91.6)" value={cp} onChange={e=>setCp(e.target.value)}/>
    <div className="n">Fine 24K: {g(fine(mg,pu))}</div>
    {!worker&&out&&<>
      <label className="flex items-center justify-between bg-ink rounded-lg p-2"><b className={sp?'text-gold':''}>SPECIAL WORK</b><input type="checkbox" className="!w-6 !h-6" checked={sp} onChange={e=>setSp(e.target.checked)}/></label>
      <input placeholder={`Rate/g override (default ${money(party?.rate||0)})`} value={rate} onChange={e=>setRate(e.target.value)}/>
      {sp&&<input placeholder="Special surcharge" value={sur} onChange={e=>setSur(e.target.value)}/>}
      <input placeholder="Payment received" value={paid} onChange={e=>setPaid(e.target.value)}/>
      <div className="n text-gold text-lg">Labour auto-posted: {money(lab)} {SHOP.cur}</div></>}
    <input placeholder="Lot / job ref" value={ref} onChange={e=>setRef(e.target.value)}/><input placeholder="Notes" value={note} onChange={e=>setNote(e.target.value)}/>
    <button className="btn w-full" disabled={!p||!mg} onClick={save}>Save</button></div>
    <div className="card"><div className="text-gold mb-1">Recent</div>{txs.filter(t=>worker?t.kind.startsWith('worker_'):t.kind.startsWith('cust_')).slice(0,15).map(t=>
      <div key={t.id} className={`text-sm py-1 border-t border-slate-600 ${t.voided?'line-through opacity-50':''}`}>#{t.billNo} {parties.find(x=>x.id===t.partyId)?.name} {t.kind.replace('_',' ')} <span className="n">{g(t.grossMg)} @{t.purity}</span>
        {t.special&&<b className="text-gold"> SPECIAL</b>} {t.labour>0&&<span className="n"> lab {money(t.labour)}</span>} {!t.voided&&<button className="text-red-400 ml-2" onClick={()=>confirm('Void entry?')&&voidTx(t.id)}>void</button>}</div>)}</div></div>}

function Bill({id,setId}:{id:string;setId:(s:string)=>void}){
  const {txs,custs,workers}=useAll();const outs=txs.filter(t=>t.kind==='cust_out'&&!t.voided);const t=txs.find(x=>x.id===id)||outs[0];
  const [view,setView]=useState<'both'|'merchant'|'customer'>('both');const [w80,setW80]=useState(false);
  if(!t)return <div className="card">No work-out entries yet.</div>;
  const c=custs.find(x=>x.id===t.partyId);const mine=txs.filter(x=>x.partyId===t.partyId&&!x.voided&&x.at<=t.at);
  const goldBal=mine.reduce((s,x)=>s+(x.kind==='cust_in'?x.grossMg:x.kind==='cust_out'?-x.grossMg:0),0),cashBal=mine.reduce((s,x)=>s+x.labour-x.paid,0);
  const copy=(m:boolean)=><div className={`bg-white text-black p-4 mb-2 ${w80?'w-[302px]':''}`}>
    <div className="text-center"><b>{SHOP.name}</b> — <span dir="rtl">{SHOP.ar}</span><div className="text-xs">{SHOP.phone} • {SHOP.addr}</div>
      <b>{m?'MERCHANT COPY — نسخة التاجر':'CUSTOMER COPY — نسخة العميل'}</b></div>
    <div className="text-sm n space-y-0.5 mt-2"><div>Bill # {t.billNo} • {new Date(t.at).toLocaleString()}</div><div>Customer / العميل: {c?.name}</div>{t.special&&<b>★ SPECIAL WORK — عمل خاص</b>}
      <div>Gross / الوزن: {g(t.grossMg)} • Karat/Purity: {t.purity}</div>{m&&<><div>24K Fine / صافي: {g(t.fineMg)}</div><div>Lot/Worker: {t.ref||'-'} ({workers.find(w=>w.name===t.ref)?.name||'-'})</div></>}
      <div>Labour rate/g: {money(t.rate)} • Total labour / الأجرة: <b>{money(t.labour)} {SHOP.cur}</b></div><div>Payment received / المدفوع: {money(t.paid)}</div>
      <div>Gold balance / رصيد الذهب: {g(goldBal)} • Cash balance / الرصيد النقدي: {money(cashBal)} {SHOP.cur}</div>{m&&t.note&&<div>Notes: {t.note}</div>}</div></div>;
  return <div><div className="flex gap-2 flex-wrap noprint mb-2"><select className="!w-auto" value={t.id} onChange={e=>setId(e.target.value)}>{outs.map(o=><option key={o.id} value={o.id}>#{o.billNo} {custs.find(x=>x.id===o.partyId)?.name} {g(o.grossMg)}</option>)}</select>
    {(['both','merchant','customer'] as const).map(v=><button key={v} className={`px-3 rounded-lg ${view===v?'btn':'bg-slate2'}`} onClick={()=>setView(v)}>{v}</button>)}
    <button className="bg-slate2 px-3 rounded-lg" onClick={()=>setW80(!w80)}>{w80?'80mm':'A4/A5'}</button><button className="btn" onClick={()=>window.print()}>Print / PDF</button></div>
    {view!=='customer'&&copy(true)}{view==='both'&&<div className="border-t-2 border-dashed border-gray-500 my-2 text-center text-xs">✂ cut here</div>}{view!=='merchant'&&copy(false)}</div>}

function Locker(){
  const {txs,lock}=useAll();const L=lockerOf(txs,lock);const [a,setA]=useState('');const [adj,setAdj]=useState('');
  const rows=[...lock.map(l=>({at:l.at,d:l.kind==='audit'?'AUDIT '+l.note:l.note||l.kind,mg:l.deltaMg})),...txs.filter(t=>!t.voided&&sign(t.kind)).map(t=>({at:t.at,d:`#${t.billNo} ${t.kind}`,mg:sign(t.kind)*t.grossMg}))].sort((x,y)=>y.at-x.at);
  return <div className="grid md:grid-cols-2 gap-3"><div className="card space-y-2"><div className="text-gold">System locker</div><div className="n text-2xl">{g(L.gross)}</div><div className="n">24K eq {g(L.fine)}</div>
    <input placeholder="Actual scale weight (g)" value={a} onChange={e=>setA(e.target.value)}/>{a&&<div className={`n ${toMg(a)-L.gross?'text-red-400':'text-green-400'}`}>Variance {g(toMg(a)-L.gross)}</div>}
    <button className="btn" disabled={!a} onClick={()=>{audit(L.gross,toMg(a));setA('')}}>Record reconciliation</button>
    <input placeholder="Verified adjustment (g, + or -)" value={adj} onChange={e=>setAdj(e.target.value)}/>
    <button className="btn" disabled={!adj} onClick={()=>{const neg=adj.trim().startsWith('-');adjust((neg?-1:1)*toMg(adj.replace('-','')),'Verified adjustment');setAdj('')}}>Post adjustment</button></div>
    <div className="card"><div className="text-gold">Vault log</div>{rows.map((r,i)=><div key={i} className="flex justify-between text-sm py-1 border-t border-slate-600"><span>{new Date(r.at).toLocaleDateString()} {r.d}</span><span className="n">{g(r.mg)}</span></div>)}</div></div>}

function Stmt(){
  const {txs,workers,custs}=useAll();const n=new Date();const [m,setM]=useState(`${n.getFullYear()}-${String(n.getMonth()+1).padStart(2,'0')}`);
  const [scope,setScope]=useState('all');const [who,setWho]=useState('');
  const [y,mo]=m.split('-').map(Number),s=new Date(y,mo-1,1).getTime(),e=new Date(y,mo,1).getTime();
  const base=txs.filter(t=>!t.voided&&(scope==='all'||scope==='locker'||t.partyId===who));
  const rowsAll=base.filter(t=>scope==='locker'?!!sign(t.kind):true).sort((a,b)=>a.at-b.at);
  const opening=rowsAll.filter(t=>t.at<s),rows=rowsAll.filter(t=>t.at>=s&&t.at<e);
  const d=(t:any)=>scope==='worker'?(t.kind==='worker_out'?t.grossMg:t.kind==='worker_in'?-t.grossMg:0):sign(t.kind)*t.grossMg;
  const gold=(l:any[])=>l.reduce((a,t)=>a+d(t),0),cash=(l:any[])=>l.reduce((a,t)=>a+t.labour-t.paid,0);
  const gIn=rows.filter(t=>t.kind.endsWith('_in')).reduce((a,t)=>a+t.grossMg,0),gOut=rows.filter(t=>t.kind.endsWith('_out')).reduce((a,t)=>a+t.grossMg,0);
  const spw=rows.filter(t=>t.special);const op=gold(opening),cl=op+gold(rows);let run=op;
  const nm=(id:string)=>workers.find(w=>w.id===id)?.name||custs.find(c=>c.id===id)?.name||'';
  const csv=()=>{const h='Date,Voucher,Party,Description,Special,Gross g,Purity,Fine g,Rate,Cash debit,Cash credit';
    const body=rows.map(t=>[new Date(t.at).toISOString().slice(0,10),t.billNo,nm(t.partyId),t.kind,t.special?'SPECIAL':'',(t.grossMg/1000).toFixed(3),t.purity,(t.fineMg/1000).toFixed(3),money(t.rate),money(t.labour),money(t.paid)].join(','));
    const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([[h,...body].join('\n')],{type:'text/csv'}));a.download=`klog-${m}.csv`;a.click()};
  return <div><div className="flex gap-2 flex-wrap noprint mb-2"><input type="month" value={m} onChange={e=>setM(e.target.value)} className="!w-auto"/>
    <select className="!w-auto" value={scope} onChange={e=>{setScope(e.target.value);setWho('')}}><option value="all">Entire Workshop</option><option value="cust">Customer</option><option value="worker">Worker</option><option value="locker">Locker Vault</option></select>
    {(scope==='cust'||scope==='worker')&&<select className="!w-auto" value={who} onChange={e=>setWho(e.target.value)}><option value="">Select…</option>{(scope==='cust'?custs:workers).map(x=><option key={x.id} value={x.id}>{x.name}</option>)}</select>}
    <button className="btn" onClick={()=>window.print()}>Print / PDF</button><button className="btn" onClick={csv}>Share CSV</button></div>
    <div className="card n text-sm"><div className="text-gold text-base">Monthly Statement {m} — {SHOP.name}</div>
      <div>Opening gold {g(op)} • Cash {money(cash(opening))}</div><div>Gold In {g(gIn)} • Gold Out {g(gOut)}</div>
      <div>Special Work: {spw.length} jobs / {g(spw.reduce((a,t)=>a+t.grossMg,0))}</div><div>Labour billed {money(rows.reduce((a,t)=>a+t.labour,0))} {SHOP.cur}</div>
      <div>Gold profit {g(rows.filter(t=>t.kind==='wastage').reduce((a,t)=>a+t.fineMg,0))} • Cash profit {money(rows.reduce((a,t)=>a+t.labour,0))}</div>
      <div>Closing gold {g(cl)} • Cash {money(cash(opening)+cash(rows))}</div></div>
    <div className="overflow-x-auto"><table className="w-full text-xs n"><thead><tr className="text-gold text-left"><th>Date</th><th>V#</th><th>Description</th><th>Tag</th><th>Gross</th><th>Pur</th><th>Fine</th><th>Rate</th><th>Dr</th><th>Cr</th><th>Run</th></tr></thead>
      <tbody>{rows.map(t=>{run+=d(t);return <tr key={t.id} className="border-t border-slate-600"><td>{new Date(t.at).toLocaleDateString()}</td><td>{t.billNo}</td><td>{nm(t.partyId)} {t.kind}</td><td>{t.special?'SPECIAL':''}</td><td>{g(t.grossMg)}</td><td>{t.purity}</td><td>{g(t.fineMg)}</td><td>{money(t.rate)}</td><td>{money(t.labour)}</td><td>{money(t.paid)}</td><td>{g(run)}</td></tr>})}</tbody></table></div></div>}
