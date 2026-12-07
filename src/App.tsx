import {createContext,useCallback,useContext,useEffect,useRef,useState} from 'react';import {useLiveQuery} from 'dexie-react-hooks';
import {db,addTx,voidTx,ack,audit,adjust,seed,clearAll,syncNow,startLive,connectSync,addParty,setRate,getKey,setKey,devName,setDevName,platform} from './db';
import {g,money,toMg,sign,fine,labour,held,over,alertText,LIMIT} from './lib';
const SHOP:any={name:'KLOG Workshop',ar:'ورشة كلوج للذهب',phone:'',addr:'Hawally, Kuwait',cur:'KWD'};
try{Object.assign(SHOP,JSON.parse(localStorage.getItem('klog-shop')||'{}'))}catch{}
let LANG='en';
const AR:Record<string,string>={'Home': 'الرئيسية', 'Workers': 'العمال', 'Customers': 'العملاء', 'Bill': 'الفاتورة', 'Locker & Stmt': 'الخزنة والكشف', 'Locker': 'الخزنة', 'Gold in Locker': 'ذهب الخزنة', 'Workers Gold': 'ذهب العمال', 'Customers & Special Work': 'العملاء والعمل الخاص', 'Profit Engine': 'الأرباح', 'Day': 'يوم', 'Week': 'أسبوع', 'Month': 'شهر', '+ Worker Entry': '+ إدخال عامل', '+ Customer Entry': '+ إدخال عميل', 'Generate Bill': 'إنشاء فاتورة', 'Monthly Statement': 'كشف شهري', 'Alerts Center': 'مركز التنبيهات', 'Audit / Adjust': 'جرد / تعديل', 'Review': 'مراجعة', 'Acknowledge': 'تأكيد الاستلام', 'Give / Out': 'تسليم / صرف', 'Take / In': 'استلام / وارد', 'Work Out': 'تسليم عمل', 'Gold In': 'ذهب وارد', 'Gross weight (g)': 'الوزن الإجمالي (غ)', 'Karat / purity': 'العيار', 'Fine 24K': 'صافي 24K', 'Standard Work': 'عمل عادي', 'Special Work': 'عمل خاص', 'Labour rate / g': 'أجرة الغرام', 'Payment received': 'المدفوع', 'Labour auto-posted': 'الأجرة المحتسبة', 'More options': 'خيارات إضافية', 'Review & Save': 'مراجعة وحفظ', 'Recent entries': 'آخر الحركات', 'Worker balances': 'أرصدة العمال', 'Locker Vault': 'خزنة الذهب', 'Locker formula': 'معادلة الخزنة', 'Current locker gold': 'ذهب الخزنة الحالي', 'Physical scale audit': 'جرد الميزان', 'Record reconciliation': 'تسجيل المطابقة', 'Void': 'إلغاء', 'Save shop details': 'حفظ بيانات المحل', 'Sync now': 'مزامنة الآن', 'Print / PDF': 'طباعة / PDF', 'Share CSV': 'مشاركة CSV', 'Data & Sync': 'البيانات والمزامنة', 'Share to WhatsApp': 'مشاركة عبر واتساب', 'Worker': 'العامل', 'Customer': 'العميل', 'Month ': 'الشهر', 'Scope': 'النطاق', 'Entire Workshop': 'كل الورشة', 'Save Entry': 'حفظ'};
const tr=(s:string)=>LANG==='ar'&&AR[s]||s;
const SYNC_MSG:Record<string,string>={short:'Passcode must be at least 6 characters',unreachable:'Cannot reach the server — check your internet',wrong:'Wrong passcode — use the one from your first device',error:'Server error — try again'};
type Page='home'|'workers'|'customers'|'bill'|'ledger';
const karat=(p:number)=>({999:'24K',916:'22K',875:'21K',750:'18K'} as any)[p]||`${p/10}%`;
const useAll=()=>({txs:useLiveQuery(()=>db.txs.orderBy('at').reverse().toArray(),[])||[],workers:useLiveQuery(()=>db.workers.toArray(),[])||[],
  custs:useLiveQuery(()=>db.customers.toArray(),[])||[],lock:useLiveQuery(()=>db.locker.toArray(),[])||[],alerts:useLiveQuery(()=>db.alerts.toArray(),[])||[]});
const lockerOf=(txs:any[],lock:any[])=>{const live=txs.filter(t=>!t.voided);
  return {gross:lock.reduce((s,l)=>s+l.deltaMg,0)+live.reduce((s,t)=>s+sign(t.kind)*t.grossMg,0),fine:lock.reduce((s,l)=>s+(l.fineMg||0),0)+live.reduce((s,t)=>s+sign(t.kind)*t.fineMg,0)}};

type Dlg={title:string;msg?:string;ok?:string;input?:string;onOk:(v:string)=>void};
const Ui=createContext<{ask:(d:Dlg)=>void;toast:(m:string,undo?:()=>void)=>void;openTx:(id:string)=>void;openParty:(id:string)=>void}>(null as any);
const P:Record<string,string>={home:'M3 11l9-8 9 8M5 10v10h14V10',workers:'M17 21v-2a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v2M10 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8M21 21v-2a4 4 0 0 0-3-3.9',
  customers:'M3 7h18v13H3zM8 7V4h8v3',bill:'M6 2h12v20l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6',ledger:'M3 4h18v16H3zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6',
  gear:'M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6M12 2v3M12 19v3M2 12h3M19 12h3',sun:'M12 7a5 5 0 1 0 0 10 5 5 0 0 0 0-10M12 1v2M12 21v2M1 12h2M21 12h2',
  moon:'M21 13A9 9 0 1 1 11 3a7 7 0 0 0 10 10z',plus:'M12 5v14M5 12h14',warn:'M12 3l10 18H2zM12 10v5M12 18v.5',cloud:'M18 10a6 6 0 0 0-11.5-1.5A4.5 4.5 0 0 0 7 18h11a4 4 0 0 0 0-8z',cloudok:'M18 10a6 6 0 0 0-11.5-1.5A4.5 4.5 0 0 0 7 18h11a4 4 0 0 0 0-8zM9.5 13.5l2 2 3.5-3.5',cloudoff:'M18 10a6 6 0 0 0-11.5-1.5A4.5 4.5 0 0 0 7 18h11a4 4 0 0 0 0-8zM3 3l18 18'};
const Ic=({n,s=22}:{n:string;s?:number})=><svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d={P[n]}/></svg>;
const NAV:[Page,string,string][]=[['home','Home','home'],['workers','Workers','workers'],['customers','Customers','customers'],['bill','Bill','bill'],['ledger','Locker & Stmt','ledger']];
const Switch=({on,set}:{on:boolean;set:(b:boolean)=>void})=><button type="button" role="switch" aria-checked={on} className={`sw ${on?'on':''}`} onClick={()=>set(!on)}/>;
const Field=({l,hint,children}:{l:string;hint?:string;children:any})=><label className="block"><div className="lbl mb-1.5">{l}</div>{children}{hint&&<div className="mut text-xs mt-1">{hint}</div>}</label>;

export default function App(){
  const [page,setPage]=useState<Page>('home');const [billId,setBillId]=useState('');const [dlg,setDlg]=useState<Dlg|null>(null);const [val,setVal]=useState('');
  const [toast,setToast]=useState<{m:string;undo?:()=>void}|null>(null);const [shop,setShop]=useState({...SHOP});const [partyId,setPartyId]=useState('');const [txId,setTxId]=useState('');const [pk,setPk]=useState(getKey());const [dn,setDn]=useState(devName());const [lt,setLt]=useState('locker');const [live,setLive]=useState(false);const [online,setOnline]=useState(navigator.onLine);const [kv,setKv]=useState(0);const [data,setData]=useState(false);const [fab,setFab]=useState(false);
  const [lang,setLang]=useState<string>(()=>{try{return localStorage.getItem('klog-lang')||'en'}catch{return 'en'}});LANG=lang;
  useEffect(()=>{document.documentElement.dir=lang==='ar'?'rtl':'ltr';document.documentElement.lang=lang;try{localStorage.setItem('klog-lang',lang)}catch{}},[lang]);
  const [theme,setTheme]=useState<string>(()=>{try{return localStorage.getItem('klog-theme')||'dark'}catch{return 'dark'}});
  useEffect(()=>{document.documentElement.dataset.theme=theme;try{localStorage.setItem('klog-theme',theme)}catch{}
    document.querySelector('meta[name=theme-color]')?.setAttribute('content',theme==='dark'?'#0F141A':'#F6F4EF')},[theme]);
  const queued=useLiveQuery(()=>db.outbox.where('synced').equals(0).count(),[])||0;const [st,setSt]=useState(getKey()?'Syncing...':'Local only — not syncing');
  const sync=useCallback(async()=>{try{setSt('Syncing...');const r=await syncNow();setSt(({synced:'Synced ✓',local:'Local only — not syncing',auth:'Wrong passcode',noserver:'Sync server not set up',offline:`Offline (${queued} queued)`} as any)[r])}catch{setSt(`Offline (${queued} queued)`)}},[queued]);
  const syncRef=useRef(sync);syncRef.current=sync;
  useEffect(()=>{syncRef.current()},[queued]);
  useEffect(()=>{const go=()=>{syncRef.current()};const iv=setInterval(go,10000);const on=()=>{setOnline(true);go()},off=()=>{setOnline(false);setLive(false)};
    window.addEventListener('online',on);window.addEventListener('offline',off);window.addEventListener('focus',go);document.addEventListener('visibilitychange',go);
    return()=>{clearInterval(iv);window.removeEventListener('online',on);window.removeEventListener('offline',off);window.removeEventListener('focus',go);document.removeEventListener('visibilitychange',go)}},[]);
  useEffect(()=>startLive(()=>{syncRef.current()},setLive),[kv]);
  useEffect(()=>{const f=()=>{setPk(getKey());setKv(v=>v+1);syncRef.current()};window.addEventListener('klog-key',f);return()=>window.removeEventListener('klog-key',f)},[]);
  const ui={openTx:setTxId,openParty:(id:string)=>{setPartyId(id);setTxId('')},ask:(d:Dlg)=>{setVal('');setDlg(d)},toast:(m:string,undo?:()=>void)=>{setToast({m,undo});setTimeout(()=>setToast(null),undo?7000:2500)}};
  const title=tr(NAV.find(n=>n[0]===page)![1]);
  const skind=!getKey()?'local':!online?'bad':st==='Syncing...'?'syncing':(st==='Synced ✓'&&queued===0)?'ok':'bad';
  const slabel=skind==='local'?'Local only':skind==='syncing'?'Syncing…':skind==='ok'?(live?'Live':'Synced'):(!online?'Offline':st.startsWith('Offline (')?'Not synced':st);
  return <Ui.Provider value={ui}><div className="min-h-screen">
    <header className="sticky top-0 z-30 h-14 flex items-center gap-3 px-4 md:px-6" style={{background:'var(--bg)',borderBottom:'1px solid var(--bd)'}}>
      <div className="flex items-center gap-2"><div className="w-7 h-7 rounded-lg grid place-items-center font-bold text-sm" style={{background:'var(--gold)',color:'var(--ongold)'}}>K</div><b className="tracking-wide">KLOG</b></div>
      <span className="mut hidden sm:inline">/ {title}</span><div className="flex-1"/>
      
      <button className="btn2 !px-0 w-11 font-bold" aria-label="Language" onClick={()=>setLang(lang==='ar'?'en':'ar')}>{lang==='ar'?'EN':'ع'}</button>
      <button className="btn2 !px-0 w-11" aria-label="Theme" onClick={()=>setTheme(theme==='dark'?'light':'dark')}><Ic n={theme==='dark'?'sun':'moon'} s={20}/></button>
      <button className="btn2 !px-0 w-11" aria-label={tr("Data & Sync")} onClick={()=>setData(true)}><Ic n="gear" s={20}/></button>
      <button className={`pill ${skind==='ok'?'ok':skind==='bad'?'bad':skind==='syncing'?'gold':''} !min-h-[44px] !px-3`} onClick={()=>setData(true)} aria-label="Sync status">
        <span className={skind==='syncing'?'spin':''}><Ic n={skind==='ok'?'cloudok':skind==='bad'?'cloudoff':'cloud'} s={20}/></span>{queued>0&&skind!=='local'&&<b className="num">{queued}</b>}<span className="hidden sm:inline">{slabel}</span></button></header>
    <aside className="hidden md:flex flex-col gap-1 fixed start-0 top-14 bottom-0 w-56 p-3" style={{borderInlineEnd:'1px solid var(--bd)'}}>
      {NAV.map(([k,l,i])=><button key={k} className={`nav ${page===k?'on':''}`} onClick={()=>{setPartyId('');setPage(k)}}><Ic n={i}/>{tr(l)}</button>)}</aside>
    <main className="md:ps-56 pb-28 md:pb-10"><div className="max-w-7xl mx-auto px-4 md:px-8 py-6">
      {partyId?<Party id={partyId} onBack={()=>setPartyId('')}/>:<>{page==='home'&&<Home go={setPage} hist={()=>{setLt('history');setPage('ledger')}}/>}{page==='workers'&&<Entry mode="worker"/>}
      {page==='customers'&&<Entry mode="cust" onSaved={id=>{setBillId(id);setPage('bill')}}/>}
      {page==='bill'&&<Bill id={billId} setId={setBillId}/>}{page==='ledger'&&<Ledger tab={lt} setTab={setLt}/>}</>}</div></main>
    <nav className="md:hidden fixed bottom-0 inset-x-0 z-30 grid grid-cols-5" style={{background:'var(--card)',borderTop:'1px solid var(--bd)',paddingBottom:'env(safe-area-inset-bottom)'}}>
      {NAV.map(([k,l,i])=><button key={k} onClick={()=>{setPartyId('');setPage(k)}} className="flex flex-col items-center justify-center gap-0.5 min-h-[60px] text-[11px] font-semibold" style={{color:page===k?'var(--gold2)':'var(--mut)',background:'none',border:0}}><Ic n={i} s={22}/>{tr(k==='ledger'?'Locker':l)}</button>)}</nav>
    <div className="md:hidden fixed end-4 bottom-20 z-40 flex flex-col items-end gap-2">
      {fab&&<><button className="btn2 shadow-lg" onClick={()=>{setPage('workers');setFab(false)}}>Worker Entry</button><button className="btn2 shadow-lg" onClick={()=>{setPage('customers');setFab(false)}}>Customer Entry</button></>}
      <button className="btn !w-14 !h-14 !rounded-full !px-0 shadow-lg grid place-items-center" aria-label="Quick entry" onClick={()=>setFab(!fab)}><Ic n="plus" s={26}/></button></div>
    {toast&&<div className="fixed left-1/2 -translate-x-1/2 bottom-24 md:bottom-8 z-50 pill ok !text-sm !py-2 !px-4 shadow-lg">{toast.m}{toast.undo&&<button className="btn3 !min-h-[32px] !text-inherit underline" onClick={()=>{toast.undo!();setToast(null)}}>Undo</button>}</div>}
    {txId&&<TxDetail id={txId} onClose={()=>setTxId('')} onBill={id=>{setBillId(id);setTxId('');setPartyId('');setPage('bill')}}/>}
    {dlg&&<Modal onClose={()=>setDlg(null)}><h3 className="text-lg font-semibold mb-1">{dlg.title}</h3>{dlg.msg&&<p className="mut mb-3 whitespace-pre-line">{dlg.msg}</p>}
      {dlg.input!==undefined&&<textarea className="inp mb-3" rows={3} placeholder={dlg.input} value={val} onChange={e=>setVal(e.target.value)}/>}
      <div className="flex gap-2 justify-end"><button className="btn2" onClick={()=>setDlg(null)}>Cancel</button><button className="btn" onClick={()=>{dlg.onOk(val);setDlg(null)}}>{dlg.ok||'Confirm'}</button></div></Modal>}
    {data&&<Modal onClose={()=>setData(false)}><h3 className="text-lg font-semibold mb-3">Data &amp; Sync</h3>
      <div className="card !p-4 mb-3 space-y-3"><div className="lbl">Multi-device sync &amp; this device</div>
        <input className="inp" type="password" placeholder="Workshop passcode (same on every device)" value={pk} onChange={e=>setPk(e.target.value)}/>
        <input className="inp" placeholder="This device name, e.g. Ali – phone" value={dn} onChange={e=>setDn(e.target.value)}/>
        <button className="btn w-full" onClick={async()=>{if(!pk.trim()){setKey('');setDevName(dn.trim());window.dispatchEvent(new Event('klog-key'));ui.toast('Sync turned off');return}const r=await connectSync(pk.trim(),dn.trim());ui.toast(r==='ok'?'Sync is on':SYNC_MSG[r])}}>Save &amp; sync</button>
        <div className="mut text-xs">Detected: {platform()}</div></div>
      <div className="card !p-4 mb-3 space-y-3"><div className="lbl">Shop details (printed on bills)</div>
        <input className="inp" placeholder="Workshop name" value={shop.name} onChange={e=>setShop({...shop,name:e.target.value})}/><input className="inp" placeholder="Phone" value={shop.phone} onChange={e=>setShop({...shop,phone:e.target.value})}/>
        <input className="inp" placeholder="Address" value={shop.addr} onChange={e=>setShop({...shop,addr:e.target.value})}/><input className="inp" placeholder="Currency (KWD / PKR / USD)" value={shop.cur} onChange={e=>setShop({...shop,cur:e.target.value})}/>
        <button className="btn w-full" onClick={()=>{Object.assign(SHOP,shop);try{localStorage.setItem('klog-shop',JSON.stringify(shop))}catch{}ui.toast('Shop details saved')}}>{tr("Save shop details")}</button></div>
      <div className="card !p-4 mb-3"><div className="lbl">Status</div><div className="num mt-1">{st}</div><div className="mut text-sm">Live link: {live?'connected':'not connected'} · device {online?'online':'offline'}</div><div className="mut text-sm">{queued} change(s) waiting to sync</div>
        <button className="btn2 mt-3" onClick={sync}>{tr("Sync now")}</button></div>
      <div className="card !p-4"><div className="lbl mb-2">Local data</div><div className="flex flex-wrap gap-2">
        {!getKey()&&<button className="btn2" onClick={()=>ui.ask({title:'Reload sample data?',msg:'This replaces all local entries with demo data.',ok:'Reload',onOk:()=>{seed();setData(false)}})}>Reload sample data</button>}
        <button className="btn3 !border" style={{border:'1px solid var(--bad)'}} onClick={()=>ui.ask({title:'Erase all local data?',msg:'Customers, workers and every entry on this device will be removed.',ok:'Erase',onOk:()=>{clearAll();setData(false)}})}>Clear data</button></div></div>
      <div className="flex justify-end mt-3"><button className="btn2" onClick={()=>setData(false)}>Close</button></div></Modal>}
  </div></Ui.Provider>}

function Modal({children,onClose}:{children:any;onClose:()=>void}){
  return <div className="fixed inset-0 z-50 grid place-items-center p-4" style={{background:'rgba(8,11,15,.6)'}} onClick={onClose}>
    <div className="card w-full max-w-md max-h-[90vh] overflow-y-auto" onClick={e=>e.stopPropagation()}>{children}</div></div>}

function Kpi({label,children,foot}:{label:string;children:any;foot?:any}){return <div className="card"><div className="lbl">{label}</div><div className="mt-2">{children}</div>{foot&&<div className="mt-3 pt-3 hr text-sm mut">{foot}</div>}</div>}
const Big=({v,sub}:{v:string;sub?:string})=><><div className="num text-3xl font-semibold">{v}</div>{sub&&<div className="num mut text-sm mt-0.5">{sub}</div>}</>;

function Home({go,hist}:{go:(p:Page)=>void;hist:()=>void}){
  const {ask,toast,openParty}=useContext(Ui);const {txs,workers,custs,lock,alerts}=useAll();const [rng,setRng]=useState(0);const lastH=(useLiveQuery(()=>db.history.orderBy('at').reverse().limit(1).toArray(),[])||[])[0];
  const live=txs.filter(t=>!t.voided),L=lockerOf(txs,lock),sum=(k:string)=>live.filter(t=>t.kind===k).reduce((s,t)=>s+t.grossMg,0);
  const now=new Date(),from=[new Date(now.getFullYear(),now.getMonth(),now.getDate()),new Date(now.getTime()-((now.getDay()+6)%7)*864e5),new Date(now.getFullYear(),now.getMonth(),1)][rng];
  from.setHours(0,0,0,0);const inR=live.filter(t=>t.at>=from.getTime());
  const sp=live.filter(t=>t.kind==='cust_out'&&t.special);const flagged=workers.filter(w=>over(held(txs,w.id).gross));const open=alerts.filter(a=>!a.ackAt);
  return <div className="space-y-6">
    {!getKey()&&<SyncSetup/>}
    {workers.length===0&&custs.length===0&&<div className="card space-y-3"><div className="font-semibold">Welcome to KLOG</div><div className="mut">Start by adding your workers and customers, then record gold movements.</div>
      <div className="flex flex-wrap gap-2"><button className="btn" onClick={()=>go('workers')}>Add workers</button><button className="btn" onClick={()=>go('customers')}>Add customers</button>
      {!getKey()&&<button className="btn2" onClick={()=>ask({title:'Load sample data?',msg:'Demo workers, customers and entries for testing only. Not for a live workshop.',ok:'Load sample',onOk:()=>{seed()}})}>Load sample data</button>}</div></div>}
    {lastH&&<button className="card w-full text-start" style={{cursor:'pointer'}} onClick={hist}><div className="lbl">Last change</div><div className="mt-1">{lastH.summary}</div>
      <div className="mut text-sm">{lastH.action} · {lastH.device||'Unnamed device'} · {lastH.platform} · {new Date(lastH.at).toLocaleString()}</div></button>}
    {open.map(a=>{const w=workers.find(w=>w.id===a.workerId),h=held(txs,a.workerId).gross;return <div key={a.id} className="alert">
      <div className="flex items-center gap-2 font-semibold"><Ic n="warn" s={20}/>{w?.name} · &gt; 500g Worker Alert</div>
      <div className="grid grid-cols-3 gap-3 my-3 num"><div><div className="text-xs opacity-80">HELD</div>{g(h)}</div><div><div className="text-xs opacity-80">LIMIT</div>{g(LIMIT)}</div><div><div className="text-xs opacity-80">OVER</div>+{g(Math.abs(h)-LIMIT)}</div></div>
      <div className="flex gap-2 flex-wrap"><button className="btn2" onClick={()=>openParty(a.workerId)}>{tr("Review")}</button>
        <button className="btn2" onClick={()=>ask({title:`Acknowledge ${w?.name}`,msg:alertText(h),input:'Supervisor note',ok:'Acknowledge',onOk:n=>{ack(a.id,n);toast('Alert acknowledged')}})}>{tr("Acknowledge")}</button></div></div>})}
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <Kpi label={tr("Gold in Locker")} foot={<button className="btn2 w-full" onClick={()=>go('ledger')}>{tr("Audit / Adjust")}</button>}><Big v={g(L.gross)} sub={`24K eq ${g(L.fine)}`}/></Kpi>
      <Kpi label={tr("Workers Gold")} foot={<span className="flex gap-2 items-center">{flagged.length?<span className="pill bad">{flagged.length} over 500g</span>:<span className="pill ok">All within limit</span>}</span>}>
        <Big v={`${g(sum('worker_out')-sum('worker_in'))}`} sub={`Out ${g(sum('worker_out'))} · Back ${g(sum('worker_in'))}`}/></Kpi>
      <Kpi label={tr("Customers & Special Work")} foot={<span className="pill gold">{sp.length} special · {g(sp.reduce((s,t)=>s+t.grossMg,0))}</span>}>
        <Big v={`${g(sum('cust_in'))}`} sub={`In · Out ${g(sum('cust_out'))}`}/></Kpi>
      <Kpi label={tr("Profit Engine")} foot={<div className="seg">{['Day','Week','Month'].map((l,i)=><button key={l} className={rng===i?'on':''} onClick={()=>setRng(i)}>{tr(l)}</button>)}</div>}>
        <div className="grid grid-cols-2 gap-3"><div><div className="mut text-xs">Gold</div><div className="num text-xl gold font-semibold">{g(inR.filter(t=>t.kind==='wastage').reduce((s,t)=>s+t.fineMg,0))}</div></div>
          <div><div className="mut text-xs">Cash ({SHOP.cur})</div><div className="num text-xl font-semibold">{money(inR.reduce((s,t)=>s+t.labour,0))}</div></div></div></Kpi></div>
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      <button className="btn" onClick={()=>go('workers')}>{tr("+ Worker Entry")}</button><button className="btn" onClick={()=>go('customers')}>{tr("+ Customer Entry")}</button>
      <button className="btn2" onClick={()=>go('bill')}>{tr("Generate Bill")}</button><button className="btn2" onClick={()=>go('ledger')}>{tr("Monthly Statement")}</button></div>
    <div className="card"><div className="lbl mb-2">{tr("Alerts Center")}</div>{alerts.length===0&&<div className="mut">No alerts logged.</div>}
      {alerts.map(a=><div key={a.id} className="py-3 hr flex flex-wrap items-center gap-x-3 gap-y-1"><span className="font-medium">{workers.find(w=>w.id===a.workerId)?.name}</span><span className="num text-sm">flagged at {g(a.heldMg)} · now {g(held(txs,a.workerId).gross)}</span>
        {a.ackAt?<span className="pill ok">Acknowledged</span>:<span className="pill bad">Needs review</span>}<span className="mut text-xs ml-auto">{new Date(a.at).toLocaleString()}</span>
        {a.ackAt&&<div className="w-full mut text-sm">“{a.ackNote||'No note'}” — {new Date(a.ackAt).toLocaleString()}</div>}</div>)}</div></div>}

function TxRow({t,name,onVoid,run,hideParty}:{t:any;name:string;onVoid?:()=>void;run?:string;hideParty?:boolean}){
  const {openTx,openParty}=useContext(Ui);const out=t.kind.endsWith('_out');
  return <div className={`py-3 hr cursor-pointer ${t.voided?'opacity-50':''}`} onClick={()=>openTx(t.id)}>
    <div className="flex items-center gap-2"><span className="pill num">#{t.billNo}</span>
      {hideParty?<span className="flex-1"/>:<button className="font-medium flex-1 truncate text-start hover:underline" style={{background:'none',border:0,color:'inherit',padding:0}} onClick={e=>{e.stopPropagation();openParty(t.partyId)}}>{name}</button>}
      {t.special&&<span className="pill gold">SPECIAL</span>}{t.voided?<span className="pill bad">VOID</span>:<span className={`pill ${out?'gold':'ok'}`}>{out?'OUT':'IN'}</span>}</div>
    <div className="flex items-center gap-3 mt-1 flex-wrap"><span className="num">{g(t.grossMg)} · {karat(t.purity)}</span>{t.labour>0&&<span className="num mut text-sm">labour {money(t.labour)}</span>}{run&&<span className="num mut text-sm">bal {run}</span>}
      <span className="mut text-xs ml-auto">{new Date(t.at).toLocaleString([], {dateStyle:'short',timeStyle:'short'})}</span>{!t.voided&&onVoid&&<button className="btn3" onClick={e=>{e.stopPropagation();onVoid()}}>{tr("Void")}</button>}</div>
    {(t.ref||t.note)&&<div className="mut text-sm mt-1 truncate">{[t.ref,t.note].filter(Boolean).join(' · ')}</div>}
    {t.voided&&<div className="mut text-xs mt-1">Voided{t.voidedAt?` ${new Date(t.voidedAt).toLocaleString()}`:''}{t.voidReason?` · ${t.voidReason}`:''}</div>}</div>}

function Entry({mode,onSaved}:{mode:'worker'|'cust';onSaved?:(id:string)=>void}){
  const worker=mode==='worker';const {ask,toast,openParty}=useContext(Ui);const {txs,workers,custs}=useAll();const parties:any[]=worker?workers:custs;
  const [adding,setAdding]=useState(false);const [p,setP]=useState('');const [out,setOut]=useState(true);const [w,setW]=useState('');const [pur,setPur]=useState(0);const [cp,setCp]=useState('');
  const [sp,setSp]=useState(false);const [rate,setRate]=useState('');const [sur,setSur]=useState('');const [paid,setPaid]=useState('');const [ref,setRef]=useState('');const [note,setNote]=useState('');
  const mg=toMg(w),party=parties.find(x=>x.id===p),r=rate?toMg(rate):party?.rate||0,pu=cp?Math.round(parseFloat(cp)*10):pur;
  const lab=!worker&&out?labour(mg,r,sp?toMg(sur):0):0;const kind=worker?(out?'worker_out':'worker_in'):(out?'cust_out':'cust_in');
  const hp=worker&&p?held(txs,p).gross:0;
  const doSave=async()=>{const t=await addTx({kind,partyId:p,grossMg:mg,purity:pu,rate:r,sur:toMg(sur),special:sp&&!worker,paid:toMg(paid),ref,note});
    setW('');setRef('');setNote('');setPaid('');toast(`Saved #${t.billNo}`,()=>voidTx(t.id,'Undone right after saving'));if(!worker&&out&&onSaved)onSaved(t.id)};
  const review=()=>{const mine=txs.filter(x=>x.partyId===p&&!x.voided);
    const gb=mine.reduce((s,x)=>s+(x.kind==='cust_in'?x.grossMg:x.kind==='cust_out'?-x.grossMg:0),0),cb=mine.reduce((s,x)=>s+x.labour-x.paid,0);
    const lines=[`${party?.name} · ${kind.replace('_',' ').toUpperCase()}`,`Gross ${g(mg)} · ${karat(pu)} (${pu})`,`Fine 24K ${g(fine(mg,pu))}`,
      ...(worker?[`Held after: ${g(hp+(out?mg:-mg))}`]:out?[`Labour ${money(lab)} ${SHOP.cur}`,`Gold balance after: ${g(gb-mg)}`,`Cash balance after: ${money(cb+lab-toMg(paid))} ${SHOP.cur}`]:[`Gold balance after: ${g(gb+mg)}`])];
    ask({title:'Review entry',msg:lines.join('\n'),ok:'Confirm & save',onOk:doSave})};
  return <div className="grid gap-6 lg:grid-cols-[minmax(0,440px)_minmax(0,1fr)]">
    <div className="card space-y-5"><div className="text-lg font-semibold">{worker?(LANG==='ar'?'حركة ذهب العامل':'Worker gold movement'):(LANG==='ar'?'إدخال عمل العميل':'Customer work entry')}</div>
      <Field l={worker?'Worker':'Customer'}><select className="inp" value={p} onChange={e=>setP(e.target.value)}><option value="">Select…</option>
        {parties.map((x:any)=><option key={x.id} value={x.id}>{x.name}{worker?` — ${g(held(txs,x.id).gross)} held${over(held(txs,x.id).gross)?' ⚠':''}`:` — ${money(x.rate)}/g`}</option>)}</select></Field>
      <button type="button" className="btn2 w-full" onClick={()=>setAdding(true)}>+ Add {worker?'worker':'customer'}</button>{adding&&<AddParty worker={worker} onClose={()=>setAdding(false)}/>}
      {worker&&p&&<div className="flex gap-2 items-center"><span className="mut text-sm">Currently held</span><span className="num">{g(hp)}</span>{over(hp)&&<span className="pill bad">&gt; 500g ALERT</span>}</div>}
      <div className="seg"><button className={`${out?'on out':''}`} onClick={()=>setOut(true)}>{tr(worker?'Give / Out':'Work Out')}</button><button className={`${!out?'on inn':''}`} onClick={()=>setOut(false)}>{tr(worker?'Take / In':'Gold In')}</button></div>
      <Field l={tr("Gross weight (g)")}><input className="inp num text-2xl" inputMode="decimal" placeholder="0.000" value={w} onChange={e=>setW(e.target.value)}/></Field>
      <div><div className="lbl mb-1.5">{tr("Karat / purity")}</div><div className="flex gap-2 flex-wrap">{[[999,'24K'],[916,'22K'],[875,'21K'],[750,'18K']].map(([v,l])=><button key={v} type="button" className={`chip ${!cp&&pur===v?'on':''}`} onClick={()=>{setPur(v as number);setCp('')}}>{l} <span className="num text-xs">{v}</span></button>)}</div></div>
      <div className="rounded-xl p-3 flex justify-between items-center" style={{background:'var(--inset)'}}><span className="mut">{tr("Fine 24K")}</span><span className="num text-xl gold">{g(fine(mg,pu))}</span></div>
      {!worker&&out&&<><div className="flex items-center justify-between rounded-xl p-3" style={{background:sp?'var(--goldtint)':'var(--inset)'}}>
        <div><div className="font-semibold">{tr(sp?'Special Work':'Standard Work')}</div><div className="mut text-xs">Tag as special job with optional surcharge</div></div><Switch on={sp} set={setSp}/></div>
        <Field l={tr("Labour rate / g")} hint={`Customer default ${money(party?.rate||0)} — type to override`}><input className="inp num" inputMode="decimal" placeholder={money(party?.rate||0)} value={rate} onChange={e=>setRate(e.target.value)}/></Field>
        {rate&&p&&<button className="btn2 w-full" type="button" onClick={()=>{setRate(p,toMg(rate));setRate('');toast('Default rate updated')}}>Save as customer default</button>}
        {sp&&<Field l="Special surcharge"><input className="inp num" inputMode="decimal" placeholder="0.000" value={sur} onChange={e=>setSur(e.target.value)}/></Field>}
        <Field l={tr("Payment received")}><input className="inp num" inputMode="decimal" placeholder="0.000" value={paid} onChange={e=>setPaid(e.target.value)}/></Field>
        <div className="rounded-xl p-3 flex justify-between items-center" style={{background:'var(--goldtint)'}}><span className="mut">{tr("Labour auto-posted")}</span><span className="num text-xl gold">{money(lab)} {SHOP.cur}</span></div></>}
      <details><summary>{tr("More options")}</summary><div className="space-y-4 pt-2"><Field l="Custom touch % (optional)" hint="e.g. 91.6 overrides karat chips"><input className="inp num" inputMode="decimal" value={cp} onChange={e=>setCp(e.target.value)}/></Field>
        <Field l="Lot / job ref"><input className="inp" value={ref} onChange={e=>setRef(e.target.value)}/></Field><Field l="Notes"><input className="inp" value={note} onChange={e=>setNote(e.target.value)}/></Field></div></details>
      <div className="sticky bottom-[84px] md:bottom-0 pt-3" style={{background:'linear-gradient(transparent,var(--card) 30%)'}}><button className="btn w-full" disabled={!p||!mg||!pu} onClick={review}>{tr('Review & Save')}</button>{(!p||!mg||!pu)&&<div className="mut text-sm text-center mt-2">{!p?`Select a ${worker?'worker':'customer'} first`:!mg?'Enter a weight to continue':'Choose a karat / purity'}</div>}</div></div>
    <div className="space-y-6">
      {worker&&<div className="card"><div className="lbl mb-1">{tr("Worker balances")}</div>{workers.map(x=>{const h=held(txs,x.id);return <div key={x.id} onClick={()=>openParty(x.id)} className="py-3 hr flex items-center gap-3 cursor-pointer"><span className="font-medium flex-1">{x.name}</span>
        {over(h.gross)&&<span className="pill bad">&gt; 500g · +{g(Math.abs(h.gross)-LIMIT)}</span>}<span className="num">{g(h.gross)}</span><span className="num mut text-sm hidden sm:inline">24K {g(h.fine)}</span></div>})}</div>}
      {!worker&&<div className="card"><div className="lbl mb-1">Customer balances</div>{custs.map(x=>{const mm=txs.filter(t=>t.partyId===x.id&&!t.voided);const gb=mm.reduce((s,t)=>s+(t.kind==='cust_in'?t.grossMg:t.kind==='cust_out'?-t.grossMg:0),0),cb=mm.reduce((s,t)=>s+t.labour-t.paid,0);
        return <div key={x.id} onClick={()=>openParty(x.id)} className="py-3 hr flex items-center gap-3 cursor-pointer"><span className="font-medium flex-1">{x.name}</span><span className="num text-sm">{g(gb)}</span><span className="num mut text-sm">{money(cb)} {SHOP.cur}</span></div>})}</div>}
      <div className="card"><div className="lbl mb-1">{tr("Recent entries")}</div>{txs.filter(t=>worker?t.kind.startsWith('worker_'):t.kind.startsWith('cust_')).slice(0,20).map(t=>
        <TxRow key={t.id} t={t} name={parties.find((x:any)=>x.id===t.partyId)?.name||'—'} onVoid={()=>ask({title:`Void #${t.billNo}?`,msg:'The entry stays in the audit trail but no longer counts. A reason is required.',input:'Reason for voiding',ok:'Void entry',onOk:rs=>{if(!rs.trim())toast('Void cancelled — reason required');else voidTx(t.id,rs.trim())}})}/>)}</div></div></div>}

function Bill({id,setId}:{id:string;setId:(s:string)=>void}){
  const {txs,custs,workers}=useAll();const outs=txs.filter(t=>t.kind==='cust_out'&&!t.voided);const t=txs.find(x=>x.id===id)||outs[0];
  const [view,setView]=useState<'both'|'merchant'|'customer'>('both');const [w80,setW80]=useState(false);
  if(!t)return <div className="card mut">No work-out entries yet. Record a customer Work Out to generate a bill.</div>;
  const c=custs.find(x=>x.id===t.partyId);const mine=txs.filter(x=>x.partyId===t.partyId&&!x.voided&&x.at<=t.at);
  const goldBal=mine.reduce((s,x)=>s+(x.kind==='cust_in'?x.grossMg:x.kind==='cust_out'?-x.grossMg:0),0),cashBal=mine.reduce((s,x)=>s+x.labour-x.paid,0);
  const R=({a,b,v}:{a:string;b:string;v:any})=><div className="flex justify-between gap-3 py-1 text-sm" style={{borderBottom:'1px dotted #CFC9BA'}}><span>{a} <span dir="rtl" style={{color:'#5B6575'}}>{b}</span></span><span className="num text-right">{v}</span></div>;
  const share=()=>{const gw=goldBal===0?'Settled':`${g(Math.abs(goldBal))} ${goldBal>0?'held for you':'owed by you'}`,cw=cashBal===0?'Settled':`${money(Math.abs(cashBal))} ${SHOP.cur} ${cashBal>0?'due':'credit'}`;
    const txt=[`*${SHOP.name}*`,`Bill #${t.billNo} · ${new Date(t.at).toLocaleDateString()}`,`${c?.name}${t.special?' · SPECIAL WORK':''}`,`Weight ${g(t.grossMg)} · ${karat(t.purity)}`,`Labour ${money(t.rate)}/g = ${money(t.labour)} ${SHOP.cur}`,`Paid ${money(t.paid)}`,`Gold balance: ${gw}`,`Cash balance: ${cw}`,SHOP.phone||''].filter(Boolean).join('\n');
    if((navigator as any).share)(navigator as any).share({text:txt}).catch(()=>{});else window.open('https://wa.me/?text='+encodeURIComponent(txt),'_blank')};
  const copy=(m:boolean)=><div className={`paper mx-auto ${w80?'w-[302px]':'max-w-xl'}`}>
    <div className="text-center mb-3"><div className="font-bold text-lg">{SHOP.name}</div><div dir="rtl" className="font-semibold">{SHOP.ar}</div><div className="text-xs" style={{color:'#5B6575'}}>{[SHOP.phone,SHOP.addr].filter(Boolean).join(' · ')}</div>
      <div className="mt-2 inline-block px-3 py-0.5 rounded-full text-xs font-bold" style={{background:'#EFE6C8',color:'#6B4F0D'}}>{m?'MERCHANT COPY · نسخة التاجر':'CUSTOMER COPY · نسخة العميل'}</div></div>
    <R a="Bill #" b="رقم" v={t.billNo}/><R a="Date" b="التاريخ" v={new Date(t.at).toLocaleString()}/><R a="Customer" b="العميل" v={c?.name}/>{t.special&&<R a="Work type" b="نوع" v={<b>★ SPECIAL WORK · عمل خاص</b>}/>}
    <R a="Gross weight" b="الوزن" v={g(t.grossMg)}/><R a="Karat / purity" b="العيار" v={`${karat(t.purity)} · ${t.purity}`}/>
    {m&&<><R a="24K fine" b="الصافي" v={g(t.fineMg)}/><R a="Lot / worker" b="الورشة" v={`${t.ref||'-'}${workers.find(w=>w.name===t.ref)?` (${t.ref})`:''}`}/></>}
    <R a="Labour rate / g" b="سعر الأجرة" v={money(t.rate)}/><R a="Total labour" b="الأجرة" v={<b>{money(t.labour)} {SHOP.cur}</b>}/><R a="Payment received" b="المدفوع" v={money(t.paid)}/>
    <R a="Gold balance" b="رصيد الذهب" v={goldBal===0?'Settled':`${g(Math.abs(goldBal))} — ${goldBal>0?'held for customer':'owed by customer'}`}/><R a="Cash balance" b="الرصيد النقدي" v={cashBal===0?'Settled':`${money(Math.abs(cashBal))} ${SHOP.cur} — ${cashBal>0?'owed by customer':'owed to customer'}`}/>{m&&t.note&&<R a="Notes" b="" v={t.note}/>}</div>;
  return <div className="space-y-5"><div className="card flex flex-wrap gap-3 items-end"><div className="min-w-[220px] flex-1"><Field l={tr("Bill")}><select className="inp" value={t.id} onChange={e=>setId(e.target.value)}>
      {outs.map(o=><option key={o.id} value={o.id}>#{o.billNo} · {custs.find(x=>x.id===o.partyId)?.name} · {g(o.grossMg)}</option>)}</select></Field></div>
    <div className="seg min-w-[260px]">{(['both','merchant','customer'] as const).map(v=><button key={v} className={view===v?'on':''} onClick={()=>setView(v)}>{v[0].toUpperCase()+v.slice(1)}</button>)}</div>
    <div className="seg"><button className={!w80?'on':''} onClick={()=>setW80(false)}>A4/A5</button><button className={w80?'on':''} onClick={()=>setW80(true)}>80mm</button></div>
    <button className="btn2" onClick={share}>{tr("Share to WhatsApp")}</button><button className="btn" onClick={()=>window.print()}>{tr("Print / PDF")}</button></div>
    <div className="print-area space-y-4">{view!=='customer'&&copy(true)}{view==='both'&&<div className="text-center text-xs mut py-1" style={{borderTop:'2px dashed var(--bd)'}}>✂ cut here</div>}{view!=='merchant'&&copy(false)}</div></div>}

function Ledger({tab,setTab}:{tab:string;setTab:(t:string)=>void}){
  return <div className="space-y-5"><div className="seg max-w-lg"><button className={tab==='locker'?'on':''} onClick={()=>setTab('locker')}>{tr("Locker Vault")}</button><button className={tab==='stmt'?'on':''} onClick={()=>setTab('stmt')}>{tr("Monthly Statement")}</button><button className={tab==='history'?'on':''} onClick={()=>setTab('history')}>History</button></div>
    {tab==='locker'?<Locker/>:tab==='stmt'?<Stmt/>:<History/>}</div>}

function Locker(){
  const {toast}=useContext(Ui);const {txs,lock,workers,custs}=useAll();const L=lockerOf(txs,lock);const [a,setA]=useState('');const [adj,setAdj]=useState('');const [reason,setReason]=useState('');const [ap,setAp]=useState(999);
  const live=txs.filter(t=>!t.voided),S=(k:string)=>live.filter(t=>t.kind===k).reduce((s,t)=>s+t.grossMg,0),LK=(k:string)=>lock.filter(l=>l.kind===k).reduce((s,l)=>s+l.deltaMg,0);
  const lines:[string,number][]=[['Opening balance',LK('opening')],['+ Customer gold in',S('cust_in')],['+ Worker returned',S('worker_in')],['− Worker issued',-S('worker_out')],['− Customer delivered',-S('cust_out')],['± Verified adjustments',LK('adjust')]];
  const nm=(id:string)=>workers.find(w=>w.id===id)?.name||custs.find(c=>c.id===id)?.name||'';
  const asc=[...lock.map(l=>({at:l.at,d:l.kind==='audit'?'Audit · '+l.note:l.note||l.kind,mg:l.deltaMg})),...live.filter(t=>sign(t.kind)).map(t=>({at:t.at,d:`#${t.billNo} ${nm(t.partyId)} · ${t.kind.replace('_',' ')}`,mg:sign(t.kind)*t.grossMg}))].sort((x,y)=>x.at-y.at);
  let rn=0;const rows=asc.map(r=>({...r,run:(rn+=r.mg)})).reverse();
  const v=toMg(a)-L.gross;
  return <div className="grid gap-6 lg:grid-cols-2"><div className="space-y-6">
    <div className="card"><div className="lbl mb-2">{tr("Locker formula")}</div>{lines.map(([l,x])=><div key={l} className="flex justify-between py-1.5"><span className="mut">{l}</span><span className="num">{g(x)}</span></div>)}
      <div className="flex justify-between pt-3 mt-2 hr"><b>{tr("Current locker gold")}</b><span className="num text-xl gold font-semibold">{g(L.gross)}</span></div><div className="num mut text-sm text-right">24K eq {g(L.fine)}</div></div>
    <div className="card space-y-3"><div className="lbl">{tr("Physical scale audit")}</div><Field l="Actual scale weight (g)"><input className="inp num" inputMode="decimal" placeholder="0.000" value={a} onChange={e=>setA(e.target.value)}/></Field>
      {a&&<div className={`pill ${v?'bad':'ok'} !text-sm`}>Variance {v>0?'+':''}{g(v)}</div>}
      <button className="btn w-full" disabled={!a} onClick={()=>{audit(L.gross,toMg(a));setA('');toast('Reconciliation recorded')}}>{tr("Record reconciliation")}</button>
      <div className="hr pt-3"/><Field l="Adjustment (signed grams, e.g. -1.250 or +0.500)"><input className="inp num" value={adj} onChange={e=>setAdj(e.target.value)} placeholder="-1.250"/></Field>
      <div className="flex gap-2 flex-wrap">{[[999,'24K'],[916,'22K'],[875,'21K'],[750,'18K']].map(([v,l])=><button key={v} type="button" className={`chip ${ap===v?'on':''}`} onClick={()=>setAp(v as number)}>{l}</button>)}</div>
      <Field l="Reason (required)"><input className="inp" value={reason} onChange={e=>setReason(e.target.value)}/></Field>
      <button className="btn2 w-full" disabled={!adj||!reason.trim()} onClick={()=>{const neg=adj.trim().startsWith('-');const x=toMg(adj.replace(/[-+]/g,''));adjust((neg?-1:1)*x,`Adjustment: ${reason.trim()}`,ap);setAdj('');setReason('');toast('Adjustment posted')}}>Post adjustment</button></div></div>
    <div className="card"><div className="lbl mb-1">Vault movement log</div>{rows.map((r,i)=><div key={i} className="flex justify-between gap-3 py-2.5 hr text-sm"><span><span className="mut num">{new Date(r.at).toLocaleDateString()}</span> {r.d}</span><span className="text-right"><span className={`num ${r.mg<0?'':'okc'}`}>{r.mg>0?'+':''}{g(r.mg)}</span><div className="num mut text-xs">= {g(r.run)}</div></span></div>)}</div></div>}

function Stmt(){
  const {openTx}=useContext(Ui);const {txs,workers,custs}=useAll();const n=new Date();const [m,setM]=useState(`${n.getFullYear()}-${String(n.getMonth()+1).padStart(2,'0')}`);
  const [scope,setScope]=useState('all');const [who,setWho]=useState('');
  const [y,mo]=m.split('-').map(Number),s=new Date(y,mo-1,1).getTime(),e=new Date(y,mo,1).getTime();
  const base=txs.filter(t=>!t.voided&&(scope==='all'||scope==='locker'||t.partyId===who));
  const rowsAll=base.filter(t=>scope==='locker'?!!sign(t.kind):true).sort((a,b)=>a.at-b.at);
  const opening=rowsAll.filter(t=>t.at<s),rows=rowsAll.filter(t=>t.at>=s&&t.at<e);
  const d=(t:any)=>scope==='worker'?(t.kind==='worker_out'?t.grossMg:t.kind==='worker_in'?-t.grossMg:0):sign(t.kind)*t.grossMg;
  const gold=(l:any[])=>l.reduce((a,t)=>a+d(t),0),cash=(l:any[])=>l.reduce((a,t)=>a+t.labour-t.paid,0);
  const gIn=rows.filter(t=>t.kind.endsWith('_in')).reduce((a,t)=>a+t.grossMg,0),gOut=rows.filter(t=>t.kind.endsWith('_out')).reduce((a,t)=>a+t.grossMg,0);
  const spw=rows.filter(t=>t.special);const op=gold(opening),cl=op+gold(rows);let run=op;const lab=rows.reduce((a,t)=>a+t.labour,0);
  const nm=(id:string)=>workers.find(w=>w.id===id)?.name||custs.find(c=>c.id===id)?.name||'';
  const csv=()=>{const h='Date,Voucher,Party,Description,Special,Gross g,Purity,Fine g,Rate,Cash debit,Cash credit,Ref,Note';
    const body=rows.map(t=>[new Date(t.at).toISOString().slice(0,10),t.billNo,nm(t.partyId),t.kind,t.special?'SPECIAL':'',(t.grossMg/1000).toFixed(3),t.purity,(t.fineMg/1000).toFixed(3),money(t.rate),money(t.labour),money(t.paid),JSON.stringify(t.ref||''),JSON.stringify(t.note||'')].join(','));
    const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([[h,...body].join('\n')],{type:'text/csv'}));a.download=`klog-${m}.csv`;a.click()};
  const St=({l,v,c}:{l:string;v:string;c?:string})=><div><div className="mut text-xs">{l}</div><div className={`num font-semibold ${c||''}`}>{v}</div></div>;
  return <div className="space-y-5"><div className="card flex flex-wrap gap-3 items-end"><Field l={tr("Month")}><input type="month" className="inp" value={m} onChange={e=>setM(e.target.value)}/></Field>
    <Field l={tr("Scope")}><select className="inp" value={scope} onChange={e=>{setScope(e.target.value);setWho('')}}><option value="all">{tr("Entire Workshop")}</option><option value="cust">{tr("Customer")}</option><option value="worker">{tr("Worker")}</option><option value="locker">{tr("Locker Vault")}</option></select></Field>
    {(scope==='cust'||scope==='worker')&&<Field l={scope==='cust'?'Customer':'Worker'}><select className="inp" value={who} onChange={e=>setWho(e.target.value)}><option value="">Select…</option>{(scope==='cust'?custs:workers).map(x=><option key={x.id} value={x.id}>{x.name}</option>)}</select></Field>}
    <div className="flex gap-2 ml-auto"><button className="btn" onClick={()=>window.print()}>{tr("Print / PDF")}</button><button className="btn2" onClick={csv}>{tr("Share CSV")}</button></div></div>
  <div className="print-area space-y-5"><div className="card"><div className="font-semibold mb-3">Monthly Statement · {m} · {SHOP.name}</div>
    <div className="grid grid-cols-2 md:grid-cols-4 gap-4"><St l="Opening gold" v={g(op)}/><St l="Opening cash" v={money(cash(opening))}/><St l="Gold in" v={g(gIn)}/><St l="Gold out" v={g(gOut)}/>
      <St l="Special work" v={`${spw.length} · ${g(spw.reduce((a,t)=>a+t.grossMg,0))}`}/><St l={`Labour billed (${SHOP.cur})`} v={money(lab)}/>
      <St l="Gold profit" v={g(rows.filter(t=>t.kind==='wastage').reduce((a,t)=>a+t.fineMg,0))} c="gold"/><St l="Cash profit" v={money(lab)}/>
      <St l="Closing gold" v={g(cl)} c="gold"/><St l="Closing cash" v={money(cash(opening)+cash(rows))}/></div></div>
    <div className="card !p-0 overflow-x-auto"><table className="w-full text-sm num min-w-[860px]"><thead><tr className="mut text-start text-xs uppercase" style={{borderBottom:'1px solid var(--bd)'}}>
      {['Date','V#','Description','Tag','Gross','Pur','Fine','Rate','Dr','Cr','Running'].map(h=><th key={h} className="p-3 font-semibold">{h}</th>)}</tr></thead>
      <tbody>{rows.map(t=>{run+=d(t);return <tr key={t.id} onClick={()=>openTx(t.id)} className="cursor-pointer" style={{borderTop:'1px solid var(--bd)'}}><td className="p-3">{new Date(t.at).toLocaleDateString()}</td><td className="p-3">{t.billNo}</td><td className="p-3 font-sans">{nm(t.partyId)} · {t.kind.replace('_',' ')}{t.note?` — ${t.note}`:''}</td>
        <td className="p-3">{t.special&&<span className="pill gold">SPECIAL</span>}</td><td className="p-3">{g(t.grossMg)}</td><td className="p-3">{t.purity}</td><td className="p-3">{g(t.fineMg)}</td><td className="p-3">{money(t.rate)}</td><td className="p-3">{money(t.labour)}</td><td className="p-3">{money(t.paid)}</td><td className="p-3 gold">{g(run)}</td></tr>})}</tbody></table>
      {rows.length===0&&<div className="p-5 mut">No entries for this selection.</div>}</div></div></div>}

function TxDetail({id,onClose,onBill}:{id:string;onClose:()=>void;onBill:(id:string)=>void}){
  const {ask,toast,openParty}=useContext(Ui);const {txs,workers,custs}=useAll();const t=txs.find(x=>x.id===id);if(!t)return null;
  const name=workers.find(w=>w.id===t.partyId)?.name||custs.find(c=>c.id===t.partyId)?.name||'—';const out=t.kind.endsWith('_out'),isW=t.kind.startsWith('worker_'),isC=t.kind.startsWith('cust_');
  const R=({l,v}:{l:string;v:any})=><div className="flex justify-between gap-4 py-2 hr"><span className="mut">{l}</span><span className="num text-end">{v}</span></div>;
  return <Modal onClose={onClose}>
    <div className="flex items-center gap-2 mb-1 flex-wrap"><span className="pill num">#{t.billNo}</span>{t.special&&<span className="pill gold">SPECIAL WORK</span>}{t.voided?<span className="pill bad">VOID</span>:<span className={`pill ${out?'gold':'ok'}`}>{out?'OUT':'IN'}</span>}</div>
    <h3 className="text-lg font-semibold">{name}</h3><div className="mut text-sm mb-2">{isW?'Worker':isC?'Customer':''} · {new Date(t.at).toLocaleString()}</div>
    <R l="Gross weight" v={g(t.grossMg)}/><R l="Karat / purity" v={`${karat(t.purity)} · ${t.purity}`}/><R l="Fine 24K" v={g(t.fineMg)}/>
    {isW&&<R l="Lot / job ref" v={t.ref||'—'}/>}{isC&&<R l="Reference" v={t.ref||'—'}/>}
    {t.kind==='cust_out'&&<><R l="Labour rate / g" v={money(t.rate)}/><R l="Labour charged" v={`${money(t.labour)} ${SHOP.cur}`}/><R l="Payment received" v={`${money(t.paid)} ${SHOP.cur}`}/></>}
    <div className="mt-3"><div className="lbl mb-1">Description / notes</div><div className="rounded-xl p-3 whitespace-pre-wrap" style={{background:'var(--inset)'}}>{t.note||<span className="mut">No notes</span>}</div></div>
    {t.voided&&<div className="alert mt-3 text-sm">Voided{t.voidedAt?` ${new Date(t.voidedAt).toLocaleString()}`:''}<br/>Reason: {t.voidReason||'not recorded'}</div>}
    <div className="flex flex-wrap gap-2 mt-4"><button className="btn2" onClick={()=>{onClose();openParty(t.partyId)}}>All records for {name}</button>
      {t.kind==='cust_out'&&!t.voided&&<button className="btn2" onClick={()=>onBill(t.id)}>View bill</button>}
      {!t.voided&&<button className="btn3" onClick={()=>ask({title:`Void #${t.billNo}?`,msg:'The entry stays in the audit trail but no longer counts. A reason is required.',input:'Reason for voiding',ok:'Void entry',onOk:rs=>{if(!rs.trim())toast('Void cancelled — reason required');else{voidTx(t.id,rs.trim());onClose()}}})}>Void</button>}
      <button className="btn ml-auto" onClick={onClose}>Close</button></div></Modal>}

function Party({id,onBack}:{id:string;onBack:()=>void}){
  const {txs,workers,custs}=useAll();const w=workers.find(x=>x.id===id),c=custs.find(x=>x.id===id),isW=!!w,name=(w||c)?.name||'';
  const [kf,setKf]=useState('all');const [from,setFrom]=useState('');const [to,setTo]=useState('');const [sv,setSv]=useState(true);
  const all=txs.filter(t=>t.partyId===id).sort((a,b)=>a.at-b.at),live=all.filter(t=>!t.voided);
  const sgn=(t:any)=>isW?(t.kind==='worker_out'?1:-1):(t.kind==='cust_in'?1:-1);let rn=0;const run:Record<string,number>={};live.forEach(t=>{rn+=sgn(t)*t.grossMg;run[t.id]=rn});
  const S=(k:string)=>live.filter(t=>t.kind===k).reduce((s,t)=>s+t.grossMg,0),lab=live.reduce((s,t)=>s+t.labour,0),paid=live.reduce((s,t)=>s+t.paid,0);
  const fn=live.reduce((s,t)=>s+sgn(t)*t.fineMg,0);const spc=live.filter(t=>t.special).length;
  const shown=all.filter(t=>(kf==='all'||(kf==='out'?t.kind.endsWith('_out'):t.kind.endsWith('_in')))&&(!from||t.at>=new Date(from).getTime())&&(!to||t.at<new Date(to).getTime()+864e5)&&(sv||!t.voided)).reverse();
  const days:[string,any[]][]=[];shown.forEach(t=>{const d=new Date(t.at).toLocaleDateString(undefined,{weekday:'short',year:'numeric',month:'short',day:'numeric'});const l=days[days.length-1];if(l&&l[0]===d)l[1].push(t);else days.push([d,[t]])});
  const csv=()=>{const h='Date,Time,Voucher,Direction,Gross g,Karat,Fine g,Rate,Labour,Paid,Special,Ref,Note,Status';
    const body=[...shown].reverse().map(t=>[new Date(t.at).toISOString().slice(0,10),new Date(t.at).toLocaleTimeString(),t.billNo,t.kind,(t.grossMg/1000).toFixed(3),karat(t.purity),(t.fineMg/1000).toFixed(3),money(t.rate),money(t.labour),money(t.paid),t.special?'SPECIAL':'',JSON.stringify(t.ref||''),JSON.stringify(t.note||''),t.voided?'VOID: '+(t.voidReason||''):'OK'].join(','));
    const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([[h,...body].join('\n')],{type:'text/csv'}));a.download=`klog-${name}.csv`;a.click()};
  const K=({l,v,c}:{l:string;v:string;c?:string})=><div className="card !p-4"><div className="mut text-xs">{l}</div><div className={`num text-lg font-semibold ${c||''}`}>{v}</div></div>;
  if(!w&&!c)return <div className="card"><button className="btn2" onClick={onBack}>← Back</button><p className="mut mt-3">Record not found.</p></div>;
  return <div className="space-y-5"><div className="flex items-center gap-3 flex-wrap"><button className="btn2" onClick={onBack}>← Back</button><h2 className="text-xl font-semibold">{name}</h2><span className="pill">{isW?'Worker':'Customer'}</span>
      {isW&&over(rn)&&<span className="pill bad">&gt; 500g · +{g(Math.abs(rn)-LIMIT)}</span>}{!isW&&<span className="pill">Default rate {money(c!.rate)}/g</span>}
      <div className="ml-auto flex gap-2"><button className="btn2" onClick={csv}>Export CSV</button><button className="btn" onClick={()=>window.print()}>Print</button></div></div>
    <div className="print-area space-y-5"><div className="print-only hidden font-semibold">{SHOP.name} — {name}</div>
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">{isW?<><K l="Total given (out)" v={g(S('worker_out'))}/><K l="Total returned (in)" v={g(S('worker_in'))}/><K l="Currently held" v={g(rn)} c="gold"/><K l="Held 24K fine" v={g(fn)}/></>
      :<><K l="Gold received (in)" v={g(S('cust_in'))}/><K l="Gold delivered (out)" v={g(S('cust_out'))}/><K l="Gold balance" v={g(rn)} c="gold"/><K l="Labour billed" v={`${money(lab)} ${SHOP.cur}`}/><K l="Paid" v={`${money(paid)} ${SHOP.cur}`}/><K l="Cash balance" v={`${money(lab-paid)} ${SHOP.cur}`} c="gold"/><K l="Special jobs" v={String(spc)}/><K l="Entries" v={String(live.length)}/></>}</div>
    <div className="card flex flex-wrap gap-3 items-end noprint"><div className="seg min-w-[240px]">{[['all','All'],['out','Out'],['in','In']].map(([k,l])=><button key={k} className={kf===k?'on':''} onClick={()=>setKf(k)}>{l}</button>)}</div>
      <Field l="From"><input type="date" className="inp" value={from} onChange={e=>setFrom(e.target.value)}/></Field><Field l="To"><input type="date" className="inp" value={to} onChange={e=>setTo(e.target.value)}/></Field>
      <label className="flex items-center gap-2 min-h-[44px]"><input type="checkbox" className="!w-5 !h-5" checked={sv} onChange={e=>setSv(e.target.checked)}/>Show voided</label></div>
    <div className="card">{days.length===0&&<div className="mut">No records for this selection.</div>}
      {days.map(([d,rows])=>{const lv=rows.filter(t=>!t.voided);const o=lv.filter(t=>t.kind.endsWith('_out')).reduce((s,t)=>s+t.grossMg,0),i=lv.filter(t=>t.kind.endsWith('_in')).reduce((s,t)=>s+t.grossMg,0);
        return <div key={d} className="mb-2"><div className="flex justify-between items-baseline pt-3 pb-1"><b>{d}</b><span className="num mut text-xs">Out {g(o)} · In {g(i)}</span></div>
          {rows.map(t=><TxRow key={t.id} t={t} name={name} hideParty run={run[t.id]!==undefined?g(run[t.id]):undefined}/>)}</div>})}</div></div></div>}

function History(){
  const {openTx}=useContext(Ui);const rows=useLiveQuery(()=>db.history.orderBy('at').reverse().limit(300).toArray(),[])||[];
  return <div className="card"><div className="lbl mb-1">Change history · newest first</div>{rows.length===0&&<div className="mut">No changes recorded yet.</div>}
    {rows.map((h:any)=><div key={h.id} className={`py-3 hr ${h.entity==='txs'?'cursor-pointer':''}`} onClick={()=>h.entity==='txs'&&openTx(h.entityId)}>
      <div className="flex items-center gap-2 flex-wrap"><span className="pill gold">{h.action}</span><span className="pill">{h.device||'Unnamed device'}</span><span className="pill">{h.platform}</span><span className="mut text-xs ml-auto">{new Date(h.at).toLocaleString()}</span></div>
      <div className="mt-1">{h.summary}</div></div>)}</div>}

function AddParty({worker,onClose}:{worker:boolean;onClose:()=>void}){
  const {toast}=useContext(Ui);const [n,setN]=useState('');const [r,setR]=useState('');
  return <Modal onClose={onClose}><h3 className="text-lg font-semibold mb-3">Add {worker?'worker':'customer'}</h3>
    <div className="space-y-3"><Field l="Name"><input className="inp" autoFocus value={n} onChange={e=>setN(e.target.value)}/></Field>
      {!worker&&<Field l="Default labour rate / g" hint="e.g. 1.500"><input className="inp num" inputMode="decimal" value={r} onChange={e=>setR(e.target.value)}/></Field>}</div>
    <div className="flex gap-2 justify-end mt-4"><button className="btn2" onClick={onClose}>Cancel</button>
      <button className="btn" disabled={!n.trim()} onClick={async()=>{await addParty(worker?'worker':'cust',n.trim(),toMg(r));toast('Added '+n.trim());onClose()}}>Add</button></div></Modal>}

function SyncSetup(){
  const {toast}=useContext(Ui);const [p,setP]=useState('');const [dn,setDn]=useState(devName());const [busy,setBusy]=useState(false);
  return <div className="card space-y-3" style={{borderColor:'var(--gold)'}}><div className="font-semibold">Turn on live sync</div>
    <div className="mut text-sm">Sync is OFF on this device, so your data is not shared. On your first device, choose a workshop passcode (6+ characters). On every other device, enter that same passcode.</div>
    <input className="inp" type="password" placeholder="Workshop passcode" value={p} onChange={e=>setP(e.target.value)}/>
    <input className="inp" placeholder="This device name, e.g. Ali – phone" value={dn} onChange={e=>setDn(e.target.value)}/>
    <button className="btn w-full" disabled={busy||!p.trim()} onClick={async()=>{setBusy(true);const r=await connectSync(p.trim(),dn.trim());setBusy(false);toast(r==='ok'?'Sync is on':SYNC_MSG[r])}}>{busy?'Connecting…':'Turn on sync'}</button></div>}
