const {PrismaClient}=require('@prisma/client');
const {randomBytes,createHash}=require('node:crypto');
const assert=require('node:assert/strict');
const origin=process.env.APP_ORIGIN||'http://localhost:3000';
for(const url of [origin,process.env.DATABASE_URL]) if(!url||!['localhost','127.0.0.1','[::1]'].includes(new URL(url).hostname)) throw Error('Local URLs only');
if(process.env.NODE_ENV==='production'||process.env.ALLOW_SERVICE_TESTS!=='YES') throw Error('Set ALLOW_SERVICE_TESTS=YES for local tests');
const db=new PrismaClient(), run=randomBytes(8).toString('hex'), users=[], profiles=[];let passed=0,failed=0;
async function account(role){const u=await db.user.create({data:{email:`qa-service-${run}-${users.length}@example.invalid`,name:'QA service',password:'disabled-test-login',role,profile:role==='PHOTOGRAPHER'?{create:{published:true}}:undefined},include:{profile:true}});users.push(u.id);if(u.profile)profiles.push(u.profile.id);const token=randomBytes(32).toString('hex');await db.session.create({data:{token:createHash('sha256').update(token).digest('hex'),userId:u.id,expires:new Date(Date.now()+3600000)}});return {...u,token};}
async function request(u,body,headers={}){const r=await fetch(origin+'/api/action',{method:'POST',redirect:'manual',headers:{Origin:origin,Accept:'application/json',...(u?{Cookie:'photo_session='+u.token}:{}),...headers},body,signal:AbortSignal.timeout(20000)});const text=await r.text();let data;try{data=JSON.parse(text)}catch{data={text}}return {...data,status:r.status};}
const api=(u,action,fields={})=>request(u,new URLSearchParams({action,...fields}));
const ok=r=>{assert.equal(r.status,200,JSON.stringify(r));assert.equal(r.ok,true)};
const bad=(r,code,status)=>{assert.equal(r.ok,false,JSON.stringify(r));assert.equal(r.code,code);assert.ok(r.status>=400&&r.status<500);if(status)assert.equal(r.status,status)};
async function test(name,fn){try{await fn();passed++;console.log('PASS',name)}catch(e){failed++;console.error('FAIL',name,e.message)}}
async function main(){
 const p=await account('PHOTOGRAPHER'), q=await account('PHOTOGRAPHER'), c=await account('CUSTOMER'), pid=p.profile.id;
 const original={title:'QA original',price:4000,minutes:60}, updated={title:'QA updated',price:6000,minutes:90};
 const svc=await db.service.create({data:{profileId:pid,...original}}), id=svc.id;
 const edit=(u,data=updated)=>api(u,'editService',{id,...data});
 const toggle=(active,u=p)=>api(u,active?'activateService':'deactivateService',{id});
 const read=()=>db.service.findUniqueOrThrow({where:{id}});
 const check=(x,v)=>{for(const k of Object.keys(v))assert.equal(x[k],v[k],k)};
 const base=Math.ceil((Date.now()+7*86400000)/3600000)*3600000;
 let n=0;async function slot(){const start=new Date(base+ n++*3*3600000);return db.slot.create({data:{profileId:pid,start,end:new Date(+start+7200000)}})}
 const book=(sl,v)=>api(c,'book',{slot:`${sl.id}|${sl.start.toISOString()}|${sl.end.toISOString()}`,service:id+'|'+encodeURIComponent(JSON.stringify([v.title,v.price,v.minutes]))});
 const booking=sl=>db.booking.findFirst({where:{slotId:sl.id,customerId:c.id}});
 const snapshot=v=>({serviceTitle:v.title,serviceMinutes:v.minutes,price:v.price,deposit:Math.round(v.price*.25),commission:Math.round(Math.round(v.price*.25)*.2)});
 for(const [u,label,status] of [[null,'anonymous',401],[c,'customer',403],[q,'foreign',403]]){
 await test('A '+label+' edit',async()=>bad(await edit(u),'ACCESS_DENIED',status));
 await test('A '+label+' status',async()=>{bad(await toggle(false,u),'ACCESS_DENIED',status);bad(await toggle(true,u),'ACCESS_DENIED',status);check(await read(),{...original,active:true})});}
 for(const [k,v] of [['title',' '],['title','x'.repeat(101)],['price',99],['price',1000001],['minutes',14],['minutes',481]])await test('B invalid '+k+' '+String(v).slice(0,12),async()=>{bad(await edit(p,{...original,[k]:v}),'VALIDATION_ERROR');check(await read(),original)});
 await test('C create',async()=>{ok(await api(p,'service',{title:'QA extra',price:100,minutes:15}));assert.equal(await db.service.count({where:{profileId:pid,title:'QA extra'}}),1)});
 await test('C edit',async()=>{ok(await edit(p));check(await read(),updated)});
 await test('C deactivate',async()=>{ok(await toggle(false));assert.equal((await read()).active,false)});
 await test('C repeat deactivate',async()=>{ok(await toggle(false));assert.equal((await read()).active,false)});
 await test('C activate',async()=>{ok(await toggle(true));assert.equal((await read()).active,true)});
 await test('C repeat activate',async()=>{ok(await toggle(true));assert.equal((await read()).active,true)});
 let oldSlot,oldBooking;
 await test('D original booking snapshot',async()=>{ok(await edit(p,original));oldSlot=await slot();ok(await book(oldSlot,original));oldBooking=await booking(oldSlot);assert.ok(oldBooking);check(oldBooking,snapshot(original))});
 await test('D edit preserves history',async()=>{ok(await edit(p));check(await booking(oldSlot),snapshot(original))});
 await test('D new booking snapshot',async()=>{const sl=await slot();ok(await book(sl,updated));check(await booking(sl),snapshot(updated))});
 await test('D stale quote rejected',async()=>{const sl=await slot();bad(await book(sl,original),'SERVICE_CHANGED');assert.equal(await booking(sl),null)});
 await test('D hidden service and existing payment',async()=>{ok(await toggle(false));const sl=await slot();bad(await book(sl,updated),'SERVICE_UNAVAILABLE');assert.equal(await booking(sl),null);ok(await api(c,'pay',{id:oldBooking.id}));check(await booking(oldSlot),{...snapshot(original),status:'CONFIRMED'});ok(await toggle(true))});
 await test('E edit versus booking',async()=>{ok(await edit(p,original));const sl=await slot();const [e,b]=await Promise.all([edit(p),book(sl,original)]);ok(e);check(await read(),updated);if(b.ok){ok(b);check(await booking(sl),snapshot(original))}else{bad(b,'SERVICE_CHANGED');assert.equal(await booking(sl),null)}});
 await test('E deactivate versus booking',async()=>{ok(await toggle(true));const sl=await slot();const [e,b]=await Promise.all([toggle(false),book(sl,updated)]);ok(e);assert.equal((await read()).active,false);if(b.ok){ok(b);check(await booking(sl),snapshot(updated))}else{bad(b,'SERVICE_UNAVAILABLE');assert.equal(await booking(sl),null)}});
 await test('E concurrent edits',async()=>{const [a,b]=await Promise.all([edit(p,original),edit(p,updated)]);ok(a);ok(b);const x=await read();check(x,x.title===original.title?original:updated);check(await booking(oldSlot),snapshot(original))});
}
async function cleanup(){await db.$transaction(async tx=>{const where={profileId:{in:profiles}};const bookings={booking:{profileId:{in:profiles}}};await tx.review.deleteMany({where:bookings});await tx.payment.deleteMany({where:bookings});await tx.booking.deleteMany({where});await tx.slot.deleteMany({where});await tx.service.deleteMany({where});await tx.photo.deleteMany({where});await tx.profile.deleteMany({where:{id:{in:profiles}}});await tx.user.deleteMany({where:{id:{in:users}}})})}
(async()=>{try{await main()}catch(e){failed++;console.error(e)}finally{try{await cleanup()}catch(e){failed++;console.error('Cleanup failed',run,e)}await db.$disconnect();console.log(`Passed ${passed}; failed ${failed}. QA events may remain.`);process.exitCode=failed||passed!==26?1:0}})();
