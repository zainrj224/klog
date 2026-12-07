import Dexie,{Table} from 'dexie';import {v7 as uuid} from 'uuid';import {fine,labour,held,over,g} from './lib';
export interface Tx{id:string;billNo:number;kind:string;partyId:string;grossMg:number;purity:number;fineMg:number;rate:number;labour:number;paid:number;special:boolean;ref:string;note:string;voided:boolean;voidReason?:string;voidedAt?:number;at:number;u?:number}
class DB extends Dexie{
  workers!:Table<{id:string;name:string}>;customers!:Table<{id:string;name:string;rate:number}>;txs!:Table<Tx>;
  locker!:Table<{id:string;kind:string;deltaMg:number;fineMg?:number;systemMg?:number;actualMg?:number;note:string;at:number}>;
  alerts!:Table<{id:string;workerId:string;heldMg:number;ackNote?:string;ackAt?:number;at:number}>;
  history!:Table<any>;
  outbox!:Table<{seq?:number;opId:string;entity:string;op:string;payload:any;at:number;synced:number}>;
  constructor(){super('klog');this.version(1).stores({workers:'id',customers:'id',txs:'id,kind,partyId,at',locker:'id,at',alerts:'id,workerId',outbox:'++seq,synced'});
    this.version(2).stores({workers:'id',customers:'id',txs:'id,kind,partyId,at',locker:'id,at',alerts:'id,workerId',outbox:'++seq,synced'})
      .upgrade(tx=>tx.table('locker').toCollection().modify((l:any)=>{if(l.kind==='opening'&&l.fineMg==null)l.fineMg=Math.round(l.deltaMg*0.916)}));
    this.version(3).stores({workers:'id',customers:'id',txs:'id,kind,partyId,at',locker:'id,at',alerts:'id,workerId',outbox:'++seq,synced',history:'id,at'});}
}
export const db=new DB();
const enq=(entity:string,op:string,payload:any)=>db.outbox.add({opId:uuid(),entity,op,payload,at:Date.now(),synced:0});

export async function addTx(p:{kind:string;partyId:string;grossMg:number;purity:number;rate?:number;sur?:number;special?:boolean;paid?:number;ref?:string;note?:string;at?:number}){
  return db.transaction('rw',db.txs,db.alerts,db.outbox,db.history,db.workers,db.customers,async()=>{
    const n=(await db.txs.toArray()).reduce((m,x)=>Math.max(m,x.billNo),1000)+1, rate=p.rate||0;
    const t:Tx={id:uuid(),billNo:n,kind:p.kind,partyId:p.partyId,grossMg:p.grossMg,purity:p.purity,fineMg:fine(p.grossMg,p.purity),rate,
      labour:p.kind==='cust_out'?labour(p.grossMg,rate,p.special?p.sur||0:0):0,paid:p.paid||0,special:!!p.special,ref:p.ref||'',note:p.note||'',voided:false,at:p.at||Date.now(),u:Date.now()};
    await db.txs.add(t);await enq('txs','create',t);
    if(p.kind!=='wastage'){const nm=(await db.workers.get(p.partyId))?.name||(await db.customers.get(p.partyId))?.name||'';
      await logH('Entry added',`${nm} · ${p.kind.replace('_',' ').toUpperCase()} ${g(p.grossMg)} @${p.purity}${p.special?' · SPECIAL':''} (#${n})`,'txs',t.id)}
    if(p.kind.startsWith('worker_'))await checkAlert(p.partyId);
    return t;
  });
}
export async function voidTx(id:string,reason=''){ // never delete: flag + outbox op
  const t=await db.txs.get(id);if(!t)return;await db.txs.update(id,{voided:true,voidReason:reason,voidedAt:Date.now(),u:Date.now()} as any);await enq('txs','void',{id,reason});await logH('Entry voided',`#${t.billNo} ${g(t.grossMg)} — ${reason||'no reason given'}`,'txs',id);
  if(t.kind.startsWith('worker_'))await checkAlert(t.partyId);
}
async function checkAlert(workerId:string){
  const h=held(await db.txs.toArray(),workerId);if(!over(h.gross))return;
  const open=(await db.alerts.where('workerId').equals(workerId).toArray()).some(a=>!a.ackAt);if(open)return;
  const a={id:uuid(),workerId,heldMg:h.gross,at:Date.now(),u:Date.now()};await db.alerts.add(a);await enq('alerts','create',a);
}
export async function ack(id:string,note:string){await db.alerts.update(id,{ackNote:note,ackAt:Date.now(),u:Date.now()} as any);await enq('alerts','update',{id,note});await logH('Alert acknowledged',note||'No note','alerts',id);}
export async function audit(systemMg:number,actualMg:number){
  const l={id:uuid(),kind:'audit',deltaMg:0,systemMg,actualMg,note:`Variance ${actualMg-systemMg}mg`,at:Date.now(),u:Date.now()};await db.locker.add(l);await enq('locker','create',l);await logH('Locker audit',`System ${g(systemMg)} vs scale ${g(actualMg)} (variance ${g(actualMg-systemMg)})`,'locker',l.id);
}
export async function adjust(deltaMg:number,note:string,purity=999){const l={id:uuid(),kind:'adjust',deltaMg,fineMg:Math.round(deltaMg*purity/1000),note,at:Date.now(),u:Date.now()};await db.locker.add(l);await enq('locker','create',l);await logH('Locker adjustment',`${note} (${g(deltaMg)})`,'locker',l.id);}

export async function clearAll(){await Promise.all([db.workers,db.customers,db.txs,db.locker,db.alerts,db.outbox,db.history].map(t=>t.clear()));try{localStorage.removeItem('klog-cursor')}catch{}}
export async function seed(){
  await clearAll();let tk=0;const ago=(d:number)=>{const x=new Date();x.setDate(x.getDate()-d);const m=(tk++*47)%540;x.setHours(8+Math.floor(m/60),m%60,0,0);return Math.min(x.getTime(),Date.now())};
  const W=['Ahmed','Bilal','Karim'].map(name=>({id:uuid(),name}));await db.workers.bulkAdd(W);
  const C=[['Al-Noor Jewelers',1500],['Zahra Gold',2500],['Gulf Gold Trading',1000]].map(([name,rate])=>({id:uuid(),name:name as string,rate:rate as number}));await db.customers.bulkAdd(C);
  await db.locker.add({id:uuid(),kind:'opening',deltaMg:1000000,fineMg:916000,note:'Opening balance',at:ago(10)});
  const [a,b,k]=W.map(w=>w.id),[noor,zahra,gulf]=C.map(c=>c.id);
  for(const [d,mg] of [[6,250000],[4,200000],[1,150000]]) await addTx({kind:'worker_out',partyId:b,grossMg:mg,purity:916,ref:`LOT-B${d}`,at:ago(d)});
  await addTx({kind:'worker_in',partyId:b,grossMg:57650,purity:916,ref:'LOT-B6 finished',at:ago(2)});
  await addTx({kind:'worker_out',partyId:a,grossMg:180000,purity:875,ref:'LOT-A1',at:ago(3)});
  await addTx({kind:'worker_in',partyId:a,grossMg:120500,purity:875,ref:'LOT-A1 pieces',at:ago(1)});
  await addTx({kind:'worker_out',partyId:k,grossMg:90000,purity:750,ref:'LOT-K1',at:ago(2)});
  await addTx({kind:'cust_in',partyId:noor,grossMg:300000,purity:916,note:'Casting gold',at:ago(5)});
  await addTx({kind:'cust_in',partyId:zahra,grossMg:150000,purity:875,at:ago(4)});
  await addTx({kind:'cust_out',partyId:noor,grossMg:120400,purity:916,rate:1500,ref:'Bilal',at:ago(1)});
  await addTx({kind:'cust_out',partyId:zahra,grossMg:85250,purity:875,rate:2500,special:true,sur:5000,note:'Stone setting',paid:100000,at:ago(0)});
  await addTx({kind:'cust_out',partyId:gulf,grossMg:200000,purity:750,rate:1000,at:ago(0)});
  await addTx({kind:'wastage',partyId:'shop',grossMg:0,purity:1000,note:'Refining recovery',at:ago(1)});
  await db.txs.where('kind').equals('wastage').modify({fineMg:3200});await db.outbox.clear();await db.history.clear();
}
// ---- device identity, history, people ----
export const devName=()=>{try{return localStorage.getItem('klog-device')||''}catch{return ''}};
export const setDevName=(n:string)=>{try{localStorage.setItem('klog-device',n)}catch{}};
export const getKey=()=>{try{return localStorage.getItem('klog-key')||''}catch{return ''}};
export const setKey=(k:string)=>{try{k?localStorage.setItem('klog-key',k):localStorage.removeItem('klog-key')}catch{}};
export function platform(){const ua=navigator.userAgent,cap=(window as any).Capacitor;if(cap?.isNativePlatform?.())return 'Android app';
  const os=/Android/.test(ua)?'Android':/iPhone|iPad/.test(ua)?'iOS':/Windows/.test(ua)?'Windows':/Mac/.test(ua)?'Mac':'Other';
  const mobile=/Android|iPhone|iPad|Mobile/i.test(ua),app=matchMedia('(display-mode: standalone)').matches;
  return `${os} ${mobile?'mobile':'desktop'} · ${app?'installed app':'browser'}`}
export async function logH(action:string,summary:string,entity='',entityId=''){const at=Date.now();
  const h={id:uuid(),at,u:at,device:devName(),platform:platform(),action,summary,entity,entityId};await db.history.add(h);await enq('history','create',h)}
export async function addParty(kind:'worker'|'cust',name:string,rate=0){const id=uuid(),u=Date.now();
  if(kind==='worker'){await db.workers.add({id,name,u} as any);await enq('workers','create',{id,name,u})}
  else{await db.customers.add({id,name,rate,u} as any);await enq('customers','create',{id,name,rate,u})}
  await logH(kind==='worker'?'Worker added':'Customer added',name+(kind==='cust'?` · rate ${(rate/1000).toFixed(3)}/g`:''),kind==='worker'?'workers':'customers',id)}
export async function setRate(id:string,rate:number){const u=Date.now();await db.customers.update(id,{rate,u} as any);await enq('customers','update',{id,rate,u});
  const c=await db.customers.get(id);await logH('Default rate changed',`${c?.name} → ${(rate/1000).toFixed(3)}/g`,'customers',id)}

// ---- multi-device sync (Cloudflare Worker + Durable Object) ----
const API=()=>(window as any).Capacitor?.isNativePlatform?.()?'https://klog.zainrj224.workers.dev':'';
const tables=():Record<string,any>=>({workers:db.workers,customers:db.customers,txs:db.txs,locker:db.locker,alerts:db.alerts,history:db.history});
type R='local'|'offline'|'synced'|'auth'|'noserver';
let busy=false,again=false,last:R='local';
// Never drops a request: if a write happens mid-sync, it runs again straight after.
export async function syncNow():Promise<R>{if(busy){again=true;return last}busy=true;try{do{again=false;last=await syncOnce()}while(again);return last}finally{busy=false}}
async function syncOnce():Promise<R>{
  const key=getKey();if(!key)return 'local';if(!navigator.onLine)return 'offline';
  try{const T=tables();const rows=await db.outbox.where('synced').equals(0).toArray();
    const ids=new Map<string,{entity:string;id:string}>();rows.forEach(r=>{const id=r.payload?.id;if(T[r.entity]&&id)ids.set(r.entity+':'+id,{entity:r.entity,id})});
    const records:any[]=[];for(const {entity,id} of ids.values()){const rec=await T[entity].get(id);if(rec)records.push({entity,id,data:rec,u:rec.u||rec.at||1})}
    let since=Number(localStorage.getItem('klog-cursor'))||0,more=true,first=true;
    while(more){const res=await fetch(API()+'/api/sync',{method:'POST',headers:{'content-type':'application/json','x-klog-key':key},body:JSON.stringify({since,records:first?records:[]})});first=false;
      if(res.status===401)return 'auth';if(res.status===503||res.status===404)return 'noserver';if(!res.ok)return 'offline';
      const r=await res.json();
      await db.transaction('rw',[db.workers,db.customers,db.txs,db.locker,db.alerts,db.history],async()=>{
        for(const x of r.records){const t=T[x.entity];if(!t)continue;const cur=await t.get(x.id);if(!cur||(cur.u||cur.at||0)<=x.u)await t.put({...x.data,u:x.u})}});
      since=r.cursor;more=!!r.more;try{localStorage.setItem('klog-cursor',String(since))}catch{}}
    if(rows.length)await db.outbox.bulkPut(rows.map(r=>({...r,synced:1})));return 'synced'}
  catch{return 'offline'}}

// Live channel: the server pings every device the instant any record changes.
export function startLive(onChange:()=>void,onState:(open:boolean)=>void){
  const key=getKey();if(!key){onState(false);return()=>{}}
  let ws:WebSocket|null=null,closed=false,retry=0,timer:any;
  const open=()=>{if(closed)return;const base=API()||location.origin;
    try{ws=new WebSocket(base.replace(/^http/,'ws')+'/api/ws?key='+encodeURIComponent(key))}catch{timer=setTimeout(open,5000);return}
    ws.onopen=()=>{retry=0;onState(true);onChange()};ws.onmessage=e=>{if(e.data!=='pong')onChange()};
    ws.onclose=()=>{onState(false);if(!closed)timer=setTimeout(open,Math.min(1000*2**retry++,15000))};ws.onerror=()=>{try{ws?.close()}catch{}}};
  open();const ping=setInterval(()=>{try{if(ws&&ws.readyState===1)ws.send('ping')}catch{}},25000);
  return()=>{closed=true;clearInterval(ping);clearTimeout(timer);try{ws?.close()}catch{}}}

export async function connectSync(pass:string,dev:string):Promise<'ok'|'short'|'unreachable'|'wrong'|'error'>{
  if(pass.length<6)return 'short';let cfg=false;
  try{cfg=!!(await (await fetch(API()+'/api/status')).json()).configured}catch{return 'unreachable'}
  if(!cfg){try{const r=await fetch(API()+'/api/setup',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({passcode:pass})});if(!r.ok&&r.status!==409)return 'error'}catch{return 'unreachable'}}
  setKey(pass);setDevName(dev);const r=await syncNow();
  if(r==='auth'){setKey('');return 'wrong'}if(r==='noserver')return 'error';
  window.dispatchEvent(new Event('klog-key'));return 'ok'}
