const {PrismaClient}=require('@prisma/client');
const {randomBytes,createHash}=require('node:crypto');
const assert=require('node:assert/strict');
const origin=process.env.APP_ORIGIN||'http://localhost:3000';
for(const url of [origin,process.env.DATABASE_URL]) {if(!url||!['localhost','127.0.0.1','[::1]'].includes(new URL(url).hostname)) throw Error('Local URLs only');}
if(process.env.NODE_ENV==='production'||process.env.ALLOW_BULK_SLOT_TESTS!=='YES') throw Error('Set ALLOW_BULK_SLOT_TESTS=YES for local test database');
const db=new PrismaClient(); const run=randomBytes(8).toString('hex'); const users=[];const profiles=[];let passed=0,failed=0;let base;
const date=(n)=>new Date(base+n*3600000);const local=d=>new Date(d.getTime()+10800000).toISOString().slice(0,16);
async function account(role){const u=await db.user.create({data:{email:`qa-${run}-${users.length}@example.invalid`,name:'QA '+run,password:'disabled-test-login',role,profile:role==='PHOTOGRAPHER'?{create:{published:true}}:undefined},include:{profile:true}});users.push(u.id);if(u.profile)profiles.push(u.profile.id);const token=randomBytes(32).toString('hex');await db.session.create({data:{token:createHash('sha256').update(token).digest('hex'),userId:u.id,expires:new Date(Date.now()+3600000)}});return {...u,token};}
async function api(u,action,fields={}){const r=await fetch(origin+'/api/action',{method:'POST',redirect:'manual',headers:{Origin:origin,Accept:'application/json',...(u?{Cookie:'photo_session='+u.token}:{})},body:new URLSearchParams({action,...fields}),signal:AbortSignal.timeout(20000)});return {status:r.status,...await r.json()};}
const ok=r=>assert.equal(r.ok,true,JSON.stringify(r));const bad=(r,code)=>{assert.equal(r.ok,false,JSON.stringify(r));if(code)assert.equal(r.code,code);assert.ok(r.status>=400&&r.status<500);};
const original=s=>({id:s.id,originalStart:s.start.toISOString(),originalEnd:s.end.toISOString()});const edit=(s,n)=>({...original(s),start:local(date(n)),end:local(date(n+1))});const book=(s,service)=>({slot:[s.id,s.start.toISOString(),s.end.toISOString()].join('|'),service:service.id});
async function test(name,fn){try{await fn();passed++;console.log('PASS',name)}catch(e){failed++;console.error('FAIL',name,e.message)}}
async function main(){
 const p=await account('PHOTOGRAPHER'),q=await account('PHOTOGRAPHER'),c=await account('CUSTOMER');
 const pid=p.profile.id; const service=await db.service.create({data:{profileId:pid,title:'QA',price:4000,minutes:60}});
 const day=n=>new Date(Date.now()+10800000+n*86400000).toISOString().slice(0,10);
 const range=(a,b=a)=>({from:day(a),to:day(b)});
 const close=(a,b=a,u=p)=>api(u,'bulkCloseSlots',range(a,b));
 const slot=(n,h=10,profileId=pid,archivedAt=null)=>{const start=new Date(day(n)+'T'+String(h).padStart(2,'0')+':00:00+03:00');return db.slot.create({data:{profileId,start,end:new Date(+start+3600000),archivedAt}})};
 const get=s=>db.slot.findUnique({where:{id:s.id}});
 const history=(s,status,live=false)=>db.booking.create({data:{customerId:c.id,profileId:pid,serviceId:service.id,slotId:s.id,status,price:4000,deposit:1000,commission:200,expires:new Date(Date.now()+(live?600000:-60000))}});
 const a=await slot(7),h=await slot(7,12),e=await slot(7,14),b=await slot(8),w=await slot(8,12),outside=await slot(9),foreign=await slot(7,10,q.profile.id),past=await slot(-1),arch=await slot(7,16,pid,new Date());
 const old=await history(h,'CANCELLED'),expired=await history(e,'PENDING'),confirmed=await history(b,'CONFIRMED'),pending=await history(w,'PENDING',true);
 const payment=await db.payment.create({data:{bookingId:old.id,amount:1000,status:'REFUNDED'}});
 await test('BULK-001 anonymous',async()=>{const r=await api(null,'bulkCloseSlots',range(7));bad(r,'ACCESS_DENIED');assert.equal(r.status,401)});
 await test('BULK-002 customer',async()=>bad(await close(7,7,c),'ACCESS_DENIED'));
 for(const [name,fields] of [['missing',{}],['invalid calendar',{from:'2027-02-30',to:'2027-03-01'}],['reversed',range(8,7)],['past',range(-1)],['too long',range(7,373)]]) await test('validation '+name,async()=>bad(await api(p,'bulkCloseSlots',fields),'INVALID_DATE_RANGE'));
 await test('BULK-008 rejected requests preserve slot',async()=>assert.deepEqual(await get(a),a));
 await test('BULK-009 inclusive range',async()=>ok(await close(7,8)));
 await test('BULK-010 free deleted',async()=>assert.equal(await get(a),null));
 await test('BULK-011 cancelled history archived',async()=>{assert.ok((await get(h)).archivedAt);assert.deepEqual(await db.booking.findUnique({where:{id:old.id}}),old);assert.deepEqual(await db.payment.findUnique({where:{id:payment.id}}),payment)});
 await test('BULK-012 expired history archived',async()=>{assert.ok((await get(e)).archivedAt);assert.deepEqual(await db.booking.findUnique({where:{id:expired.id}}),expired)});
 await test('BULK-013 confirmed preserved',async()=>{assert.deepEqual(await get(b),b);assert.deepEqual(await db.booking.findUnique({where:{id:confirmed.id}}),confirmed)});
 await test('BULK-014 pending preserved',async()=>{assert.deepEqual(await get(w),w);assert.deepEqual(await db.booking.findUnique({where:{id:pending.id}}),pending)});
 await test('BULK-015 outside preserved',async()=>assert.deepEqual(await get(outside),outside));
 await test('BULK-016 foreign preserved',async()=>assert.deepEqual(await get(foreign),foreign));
 await test('BULK-017 past and archived preserved',async()=>{assert.deepEqual(await get(past),past);assert.deepEqual(await get(arch),arch)});
 await test('BULK-018 repeat safe',async()=>{const before=await get(h);ok(await close(7,8));assert.deepEqual(await get(h),before);assert.deepEqual(await get(w),w)});
 await test('BULK-019 closed slots reject booking',async()=>{bad(await api(c,'book',book(a,service)),'SLOT_UNAVAILABLE');bad(await api(c,'book',book(h,service)),'SLOT_UNAVAILABLE')});
 await test('BULK-020 preserved pending payable',async()=>{ok(await api(c,'pay',{id:pending.id}));assert.equal((await db.booking.findUnique({where:{id:pending.id}})).status,'CONFIRMED')});
 await test('BULK-021 empty range',async()=>ok(await close(30)));
 await test('BULK-022 parallel close',async()=>{const s=await slot(10);const r=await Promise.all([close(10),close(10)]);r.forEach(ok);assert.equal(await get(s),null)});
 for(const withHistory of [false,true]) await test('race booking versus close history='+withHistory,async()=>{const n=withHistory?12:11;const s=await slot(n);if(withHistory)await history(s,'CANCELLED');const [r,k]=await Promise.all([api(c,'book',book(s,service)),close(n)]);ok(k);const current=await get(s);const count=await db.booking.count({where:{slotId:s.id,status:'PENDING'}});if(r.ok){assert.ok(current&&!current.archivedAt);assert.equal(count,1)}else{bad(r,'SLOT_UNAVAILABLE');assert.equal(count,0);if(withHistory)assert.ok(current.archivedAt);else assert.equal(current,null)}});
}
async function cleanup(){const where={profileId:{in:profiles}};await db.$transaction(async tx=>{await tx.review.deleteMany({where:{booking:where}});await tx.payment.deleteMany({where:{booking:where}});await tx.booking.deleteMany({where});await tx.slot.deleteMany({where});await tx.service.deleteMany({where});await tx.photo.deleteMany({where});await tx.profile.deleteMany({where:{id:{in:profiles}}});await tx.user.deleteMany({where:{id:{in:users}}});});}
(async()=>{try{await main()}catch(e){failed++;console.error(e)}finally{try{await cleanup()}catch(e){failed++;console.error('Cleanup failed',run,e)}await db.$disconnect();console.log(`Passed ${passed}; failed ${failed}. QA events remain (no attribution in schema).`);process.exitCode=failed?1:0}})();
