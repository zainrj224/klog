export const LIMIT = 500000; // mg
export const fine = (mg:number,p:number)=>Math.round(mg*p/1000);
export const labour = (mg:number,rate:number,sur=0)=>Math.round(mg*rate/1000)+sur; // rate = minor units per gram
export const g = (mg:number)=>{const a=Math.abs(mg);return `${mg<0?'-':''}${Math.floor(a/1000)}.${String(a%1000).padStart(3,'0')}g`};
export const money = (x:number)=>{const a=Math.abs(x);return `${x<0?'-':''}${Math.floor(a/1000)}.${String(a%1000).padStart(3,'0')}`};
export const toMg = (t:string)=>{const[w,f='']=(t||'').trim().split('.');return (parseInt(w||'0')||0)*1000+(parseInt(f.padEnd(3,'0').slice(0,3))||0)};
export const sign = (k:string)=>({cust_in:1,worker_in:1,cust_out:-1,worker_out:-1} as Record<string,number>)[k]||0;
export const held = (txs:any[],id:string)=>txs.filter(t=>t.partyId===id&&!t.voided).reduce((a,t)=>{
  const s=t.kind==='worker_out'?1:t.kind==='worker_in'?-1:0;return {gross:a.gross+s*t.grossMg,fine:a.fine+s*t.fineMg}},{gross:0,fine:0});
export const over = (mg:number)=>Math.abs(mg)>LIMIT;
export const alertText = (mg:number)=>`${g(mg)} held — ${g(Math.abs(mg)-LIMIT)} over 500g limit`;
