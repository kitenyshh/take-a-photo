const {PrismaClient}=require('@prisma/client');
const {randomBytes,createHash}=require('node:crypto');
const assert=require('node:assert/strict');
const origin=process.env.APP_ORIGIN||'http://localhost:3000';
for(const url of [origin,process.env.DATABASE_URL]) {if(!url||!['localhost','127.0.0.1','[::1]'].includes(new URL(url).hostname)) throw Error('Local URLs only');}
if(process.env.NODE_ENV==='production'||process.env.ALLOW_EXPIRY_TESTS!=='YES') throw Error('Set ALLOW_EXPIRY_TESTS=YES for local test database');
const db=new PrismaClient(); const run=randomBytes(8).toString('hex'); const users=[];const profiles=[];let passed=0,failed=0;let base;
const date=(n)=>new Date(base+n*3600000);const local=d=>new Date(d.getTime()+10800000).toISOString().slice(0,16);
async function account(role){const u=await db.user.create({data:{email:`qa-${run}-${users.length}@example.invalid`,name:'QA '+run,password:'disabled-test-login',role,profile:role==='PHOTOGRAPHER'?{create:{published:true}}:undefined},include:{profile:true}});users.push(u.id);if(u.profile)profiles.push(u.profile.id);const token=randomBytes(32).toString('hex');await db.session.create({data:{token:createHash('sha256').update(token).digest('hex'),userId:u.id,expires:new Date(Date.now()+3600000)}});return {...u,token};}
async function api(u,action,fields={}){const r=await fetch(origin+'/api/action',{method:'POST',redirect:'manual',headers:{Origin:origin,Accept:'application/json',...(u?{Cookie:'photo_session='+u.token}:{})},body:new URLSearchParams({action,...fields}),signal:AbortSignal.timeout(20000)});return {status:r.status,...await r.json()};}
const ok=r=>assert.equal(r.ok,true,JSON.stringify(r));const bad=(r,code)=>{assert.equal(r.ok,false,JSON.stringify(r));if(code)assert.equal(r.code,code);assert.ok(r.status>=400&&r.status<500);};
const original=s=>({id:s.id,originalStart:s.start.toISOString(),originalEnd:s.end.toISOString()});const edit=(s,n)=>({...original(s),start:local(date(n)),end:local(date(n+1))});const book=(s,service)=>({slot:[s.id,s.start.toISOString(),s.end.toISOString()].join('|'),service:service.id});
async function test(name,fn){try{await fn();passed++;console.log('PASS',name)}catch(e){failed++;console.error('FAIL',name,e.message)}}
async function main(){
 const {effectiveStatus,paymentDeadline,canCancel,PAYMENT_WINDOW_MS}=await import('../lib/booking.ts');
 const now=new Date('2030-01-01T00:00:00Z');
 const model=(expires,start,status='PENDING',archivedAt=null)=>({status,expires:new Date(+now+expires),slot:{start:new Date(+now+start),archivedAt}});
 for(const [name,b,expected] of [ ['before deadline',model(1,100),'PENDING'],['exact expiry',model(0,100),'EXPIRED'],['after expiry',model(-1,100),'EXPIRED'],['exact start',model(100,0),'EXPIRED'],['past start',model(100,-1),'EXPIRED'],['archived',model(100,100,'PENDING',now),'EXPIRED'],['confirmed',model(-1,-1,'CONFIRMED'),'CONFIRMED'],['cancelled',model(-1,-1,'CANCELLED'),'CANCELLED'],['completed',model(-1,-1,'COMPLETED'),'COMPLETED'] ]) await test('MODEL '+name,()=>{assert.equal(effectiveStatus(b,now),expected);assert.equal(canCancel(b,now),['PENDING','CONFIRMED'].includes(expected))});
 await test('MODEL minimum deadline',()=>{assert.equal(+paymentDeadline(model(100,50)),+now+50);assert.equal(PAYMENT_WINDOW_MS,900000)});
 const p=await account('PHOTOGRAPHER'),c=await account('CUSTOMER'),other=await account('CUSTOMER');const pid=p.profile.id;
 const service=await db.service.create({data:{profileId:pid,title:'QA',price:4000,minutes:60}});
 const slot=async(n,archivedAt=null)=>{const start=new Date(Date.now()+n*3600000);return db.slot.create({data:{profileId:pid,start,end:new Date(+start+3600000),archivedAt}})};
 const history=(s,live)=>db.booking.create({data:{customerId:c.id,profileId:pid,serviceId:service.id,slotId:s.id,price:4000,deposit:1000,commission:200,expires:new Date(Date.now()+(live?600000:-60000))}});
 const a=await slot(48),past=await slot(-2),arch=await slot(52,new Date()),live=await slot(56);const old=await history(a,false),started=await history(past,true),archived=await history(arch,true),pending=await history(live,true);
 for(const [name,b] of [['expired',old],['started',started],['archived',archived]]){
 await test(name+' pay rejected',async()=>bad(await api(c,'pay',{id:b.id}),'PAYMENT_EXPIRED'));
 await test(name+' customer cancel rejected',async()=>bad(await api(c,'cancel',{id:b.id}),'BOOKING_EXPIRED'));
 await test(name+' photographer cancel rejected',async()=>bad(await api(p,'cancel',{id:b.id}),'BOOKING_EXPIRED'));
 await test(name+' history unchanged',async()=>{assert.deepEqual(await db.booking.findUnique({where:{id:b.id}}),b);assert.equal(await db.payment.count({where:{bookingId:b.id}}),0)});
 }
 await test('foreign cancel denied',async()=>bad(await api(other,'cancel',{id:old.id}),'ACCESS_DENIED'));
 await test('live booking blocks slot',async()=>bad(await api(other,'book',book(live,service)),'SLOT_TAKEN'));
 await test('live payment succeeds',async()=>{ok(await api(c,'pay',{id:pending.id}));assert.equal((await db.booking.findUnique({where:{id:pending.id}})).status,'CONFIRMED')});
 await test('confirmed cancellation succeeds',async()=>{ok(await api(c,'cancel',{id:pending.id}));assert.equal((await db.payment.findUnique({where:{bookingId:pending.id}})).status,'REFUNDED')});
 await test('expired slot concurrent rebooking',async()=>{const results=await Promise.all([api(c,'book',book(a,service)),api(other,'book',book(a,service))]);assert.equal(results.filter(r=>r.ok).length,1);bad(results.find(r=>!r.ok),'SLOT_TAKEN');assert.deepEqual(await db.booking.findUnique({where:{id:old.id}}),old);assert.equal(await db.booking.count({where:{slotId:a.id,status:'PENDING',expires:{gt:new Date()}}}),1)});
}
async function cleanup(){const where={profileId:{in:profiles}};await db.$transaction(async tx=>{await tx.review.deleteMany({where:{booking:where}});await tx.payment.deleteMany({where:{booking:where}});await tx.booking.deleteMany({where});await tx.slot.deleteMany({where});await tx.service.deleteMany({where});await tx.photo.deleteMany({where});await tx.profile.deleteMany({where:{id:{in:profiles}}});await tx.user.deleteMany({where:{id:{in:users}}});});}
(async()=>{try{await main()}catch(e){failed++;console.error(e)}finally{try{await cleanup()}catch(e){failed++;console.error('Cleanup failed',run,e)}await db.$disconnect();console.log(`Passed ${passed}; failed ${failed}. QA events remain (no attribution in schema).`);process.exitCode=failed?1:0}})();
