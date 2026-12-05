import Dexie,{Table} from 'dexie';import {v7 as uuid} from 'uuid';import {createClient} from '@supabase/supabase-js';
import {fine,labour,held,over} from './lib';
export interface Tx{id:string;billNo:number;kind:string;partyId:string;grossMg:number;purity:number;fineMg:number;rate:number;labour:number;paid:number;special:boolean;ref:string;note:string;voided:boolean;voidReason?:string;voidedAt?:number;at:number}
class DB extends Dexie{
  workers!:Table<{id:string;name:string}>;customers!:Table<{id:string;name:string;rate:number}>;txs!:Table<Tx>;
  locker!:Table<{id:string;kind:string;deltaMg:number;fineMg?:number;systemMg?:number;actualMg?:number;note:string;at:number}>;
  alerts!:Table<{id:string;workerId:string;heldMg:number;ackNote?:string;ackAt?:number;at:number}>;
  outbox!:Table<{seq?:number;opId:string;entity:string;op:string;payload:any;at:number;synced:number}>;
  constructor(){super('klog');this.version(1).stores({workers:'id',customers:'id',txs:'id,kind,partyId,at',locker:'id,at',alerts:'id,workerId',outbox:'++seq,synced'});
    this.version(2).stores({workers:'id',customers:'id',txs:'id,kind,partyId,at',locker:'id,at',alerts:'id,workerId',outbox:'++seq,synced'})
      .upgrade(tx=>tx.table('locker').toCollection().modify((l:any)=>{if(l.kind==='opening'&&l.fineMg==null)l.fineMg=Math.round(l.deltaMg*0.916)}));}
}
export const db=new DB();
const enq=(entity:string,op:string,payload:any)=>db.outbox.add({opId:uuid(),entity,op,payload,at:Date.now(),synced:0});

export async function addTx(p:{kind:string;partyId:string;grossMg:number;purity:number;rate?:number;sur?:number;special?:boolean;paid?:number;ref?:string;note?:string;at?:number}){
  return db.transaction('rw',db.txs,db.alerts,db.outbox,async()=>{
    const n=(await db.txs.count())+1001, rate=p.rate||0;
    const t:Tx={id:uuid(),billNo:n,kind:p.kind,partyId:p.partyId,grossMg:p.grossMg,purity:p.purity,fineMg:fine(p.grossMg,p.purity),rate,
      labour:p.kind==='cust_out'?labour(p.grossMg,rate,p.special?p.sur||0:0):0,paid:p.paid||0,special:!!p.special,ref:p.ref||'',note:p.note||'',voided:false,at:p.at||Date.now()};
    await db.txs.add(t);await enq('txs','create',t);
    if(p.kind.startsWith('worker_'))await checkAlert(p.partyId);
    return t;
  });
}
export async function voidTx(id:string,reason=''){ // never delete: flag + outbox op
  const t=await db.txs.get(id);if(!t)return;await db.txs.update(id,{voided:true,voidReason:reason,voidedAt:Date.now()});await enq('txs','void',{id,reason});
  if(t.kind.startsWith('worker_'))await checkAlert(t.partyId);
}
async function checkAlert(workerId:string){
  const h=held(await db.txs.toArray(),workerId);if(!over(h.gross))return;
  const open=(await db.alerts.where('workerId').equals(workerId).toArray()).some(a=>!a.ackAt);if(open)return;
  const a={id:uuid(),workerId,heldMg:h.gross,at:Date.now()};await db.alerts.add(a);await enq('alerts','create',a);
}
export async function ack(id:string,note:string){await db.alerts.update(id,{ackNote:note,ackAt:Date.now()});await enq('alerts','update',{id,note});}
export async function audit(systemMg:number,actualMg:number){
  const l={id:uuid(),kind:'audit',deltaMg:0,systemMg,actualMg,note:`Variance ${actualMg-systemMg}mg`,at:Date.now()};await db.locker.add(l);await enq('locker','create',l);
}
export async function adjust(deltaMg:number,note:string,purity=999){const l={id:uuid(),kind:'adjust',deltaMg,fineMg:Math.round(deltaMg*purity/1000),note,at:Date.now()};await db.locker.add(l);await enq('locker','create',l);}

export async function clearAll(){await Promise.all([db.workers,db.customers,db.txs,db.locker,db.alerts,db.outbox].map(t=>t.clear()));}
export async function seedIfEmpty(){if(await db.workers.count())return;await seed();}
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
  await db.txs.where('kind').equals('wastage').modify({fineMg:3200});
}
// ---- Supabase sync (optional: app works fully offline without env vars) ----
const url=import.meta.env.VITE_SUPABASE_URL,key=import.meta.env.VITE_SUPABASE_ANON_KEY;
export const sb=url&&key?createClient(url,key):null;
export async function syncNow():Promise<'local'|'offline'|'synced'>{
  if(!sb)return 'local';if(!navigator.onLine)return 'offline';
  const rows=await db.outbox.where('synced').equals(0).toArray();if(!rows.length)return 'synced';
  const {error}=await sb.from('sync_ops').upsert(rows.map(r=>({id:r.opId,entity:r.entity,op:r.op,payload:r.payload,created_at:new Date(r.at).toISOString()})),{onConflict:'id'});
  if(error)throw error;await db.outbox.bulkPut(rows.map(r=>({...r,synced:1})));return 'synced';
}
