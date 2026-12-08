const {PrismaClient}=require('@prisma/client');
const {randomBytes,createHash}=require('node:crypto');
const assert=require('node:assert/strict');
const origin=process.env.APP_ORIGIN||'http://localhost:3000';
for(const url of [origin,process.env.DATABASE_URL]) if(!url||!['localhost','127.0.0.1','[::1]'].includes(new URL(url).hostname)) throw Error('Local URLs only');
if(process.env.NODE_ENV==='production'||process.env.ALLOW_BOOKING_TESTS!=='YES') throw Error('Set ALLOW_BOOKING_TESTS=YES');
const db=new PrismaClient(), run=randomBytes(8).toString('hex'), users=[], profiles=[];let passed=0,failed=0;
async function account(role){const u=await db.user.create({data:{email:`qa-${run}-${users.length}@example.invalid`,name:'QA '+run,password:'disabled-test-login',role,profile:role==='PHOTOGRAPHER'?{create:{published:true}}:undefined},include:{profile:true}});users.push(u.id);if(u.profile)profiles.push(u.profile.id);const token=randomBytes(32).toString('hex');await db.session.create({data:{token:createHash('sha256').update(token).digest('hex'),userId:u.id,expires:new Date(Date.now()+3600000)}});return {...u,token};}
async function api(u,action,fields={}){const r=await fetch(origin+'/api/action',{method:'POST',redirect:'manual',headers:{Origin:origin,Accept:'application/json',Cookie:'photo_session='+u.token},body:new URLSearchParams({action,...fields}),signal:AbortSignal.timeout(20000)});return {status:r.status,...await r.json()};}
const ok=r=>assert.equal(r.ok,true,JSON.stringify(r));const bad=(r,code)=>{assert.equal(r.ok,false,JSON.stringify(r));assert.equal(r.code,code);assert.ok(r.status>=400&&r.status<500)};
async function test(name,fn){try{await fn();passed++;console.log('PASS',name)}catch(e){failed++;console.error('FAIL',name,e.message)}}
async function main(){const p=await account('PHOTOGRAPHER'),c=await account('CUSTOMER'),d=await account('CUSTOMER');const pid=p.profile.id;const service=await db.service.create({data:{profileId:pid,title:'QA',price:4003,minutes:60}});let n=0;const base=Math.ceil((Date.now()+7*86400000)/3600000)*3600000;
const get=id=>db.booking.findUniqueOrThrow({where:{id},include:{payment:true}});const event=name=>db.event.count({where:{name}});
async function fresh(){const start=new Date(base+n++*7200000),end=new Date(+start+3600000);const s=await db.slot.create({data:{profileId:pid,start,end}});ok(await api(c,'book',{slot:[s.id,start.toISOString(),end.toISOString()].join('|'),service:service.id}));return db.booking.findFirstOrThrow({where:{slotId:s.id}})}
const act=(u,a,b)=>api(u,a,{id:b.id});async function state(b,status,payment){const x=await get(b.id);assert.equal(x.status,status);assert.equal(x.payment?.status??null,payment);if(x.payment){assert.equal(x.payment.amount,x.deposit);assert.equal(x.payment.test,true)}return x;}
let b;
await test('TX-001 create pending',async()=>{b=await fresh();await state(b,'PENDING',null)});
await test('TX-002 deposit',async()=>assert.equal(b.deposit,1001));
await test('TX-003 commission',async()=>assert.equal(b.commission,200));
await test('TX-004 pay',async()=>{ok(await act(c,'pay',b));await state(b,'CONFIRMED','PAID')});
await test('TX-005 repeat pay',async()=>{bad(await act(c,'pay',b),'INVALID_ACTION');await state(b,'CONFIRMED','PAID');assert.equal(await db.payment.count({where:{bookingId:b.id}}),1)});
await test('TX-006 parallel pay',async()=>{const x=await fresh();const rs=await Promise.all([act(c,'pay',x),act(c,'pay',x)]);assert.equal(rs.filter(r=>r.ok).length,1);rs.forEach(r=>r.ok?ok(r):bad(r,'INVALID_ACTION'));await state(x,'CONFIRMED','PAID')});
await test('TX-007 cancel unpaid',async()=>{const x=await fresh();ok(await act(c,'cancel',x));await state(x,'CANCELLED',null)});
await test('TX-008 cancel paid',async()=>{const x=await fresh();ok(await act(c,'pay',x));ok(await act(p,'cancel',x));await state(x,'CANCELLED','REFUNDED')});
await test('TX-009 pay vs cancel',async()=>{const x=await fresh();const [pay,cancel]=await Promise.all([act(c,'pay',x),act(p,'cancel',x)]);ok(cancel);if(!pay.ok)bad(pay,'INVALID_ACTION');await state(x,'CANCELLED',pay.ok?'REFUNDED':null)});
await test('TX-010 parallel cancel',async()=>{const x=await fresh();const rs=await Promise.all([act(c,'cancel',x),act(p,'cancel',x)]);assert.equal(rs.filter(r=>r.ok).length,1);rs.forEach(r=>r.ok?ok(r):bad(r,'INVALID_ACTION'));await state(x,'CANCELLED',null)});
await test('TX-011 expired pay',async()=>{const x=await fresh();await db.booking.update({where:{id:x.id},data:{expires:new Date(Date.now()-60000)}});bad(await act(c,'pay',x),'PAYMENT_EXPIRED');await state(x,'PENDING',null)});
await test('TX-012 foreign pay',async()=>{const x=await fresh();bad(await act(d,'pay',x),'ACCESS_DENIED');await state(x,'PENDING',null)});
await test('TX-013 photographer pay',async()=>{const x=await fresh();bad(await act(p,'pay',x),'ACCESS_DENIED');await state(x,'PENDING',null)});
await test('TX-014 early complete',async()=>{bad(await act(p,'complete',b),'INVALID_ACTION');await state(b,'CONFIRMED','PAID')});
let past;
await test('TX-015 complete past',async()=>{past=await fresh();ok(await act(c,'pay',past));await db.slot.update({where:{id:past.slotId},data:{start:new Date(Date.now()-7200000),end:new Date(Date.now()-3600000)}});ok(await act(p,'complete',past));await state(past,'COMPLETED','PAID')});
await test('TX-016 repeat complete',async()=>{bad(await act(p,'complete',past),'INVALID_ACTION');await state(past,'COMPLETED','PAID')});
await test('TX-017 explicit Prisma rollback',async()=>{const x=await fresh();const name='qa-rollback-'+run;await assert.rejects(db.$transaction(async tx=>{await tx.payment.create({data:{bookingId:x.id,amount:x.deposit,status:'PAID'}});await tx.booking.update({where:{id:x.id},data:{status:'CONFIRMED'}});await tx.event.create({data:{name}});throw Error('QA rollback')}),/QA rollback/);await state(x,'PENDING',null);assert.equal(await event(name),0)});
await test('TX-018 fixture invariants',async()=>{for(const x of await db.booking.findMany({where:{profileId:pid},include:{payment:true}})){if(x.status==='PENDING')assert.equal(x.payment,null);else if(['CONFIRMED','COMPLETED'].includes(x.status))assert.equal(x.payment?.status,'PAID');else if(x.status==='CANCELLED')assert.ok(!x.payment||x.payment.status==='REFUNDED');else assert.fail(x.status);if(x.payment)assert.equal(x.payment.amount,x.deposit)}});
await test('TX-019 successful pay event',async()=>{const x=await fresh(),before=await event('pay');ok(await act(c,'pay',x));assert.equal(await event('pay'),before+1)});
await test('TX-020 failed pay no event',async()=>{const before=await event('pay');bad(await act(c,'pay',b),'INVALID_ACTION');assert.equal(await event('pay'),before)});
}
async function cleanup(){const where={profileId:{in:profiles}};await db.$transaction(async tx=>{await tx.review.deleteMany({where:{booking:where}});await tx.payment.deleteMany({where:{booking:where}});await tx.booking.deleteMany({where});await tx.slot.deleteMany({where});await tx.service.deleteMany({where});await tx.photo.deleteMany({where});await tx.profile.deleteMany({where:{id:{in:profiles}}});await tx.user.deleteMany({where:{id:{in:users}}})})}
(async()=>{try{await main()}catch(e){failed++;console.error(e)}finally{try{await cleanup()}catch(e){failed++;console.error('Cleanup failed',run,e)}await db.$disconnect();console.log(`Passed ${passed}; failed ${failed}. QA events remain (no attribution in schema).`);process.exitCode=failed?1:0}})();
