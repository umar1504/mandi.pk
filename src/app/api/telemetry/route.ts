import {NextResponse} from 'next/server';
import {SCEN,T,evaluate} from '@/lib/engine';
const g:any=globalThis as any;
if(!g.__tel) g.__tel={t:null,ts:0};
const H={'Cache-Control':'no-store'};
export async function GET(){
 const {t,ts}=g.__tel; const age=Date.now()-ts;
 return NextResponse.json({t,ts,fresh:!!t&&age<10000,eval:t?evaluate(t):null},{headers:H});
}
export async function POST(req:Request){
 try{
  const b=await req.json();
  if(b.scenario&&SCEN[b.scenario]){g.__tel={t:SCEN[b.scenario],ts:Date.now()};}
  else g.__tel={t:{temp:+b.temp,hum:+b.hum,soil:+b.soil,blight:!!b.blight,battery:+(b.battery??90),offline:false} as T,ts:Date.now()};
  return NextResponse.json({ok:true,eval:evaluate(g.__tel.t)},{headers:H});
 }catch(e){return NextResponse.json({ok:false,error:'bad json'},{status:400});}
}
