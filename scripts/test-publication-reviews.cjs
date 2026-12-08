const {PrismaClient}=require('@prisma/client');
const {randomBytes,createHash}=require('node:crypto');
const assert=require('node:assert/strict');
const origin=process.env.APP_ORIGIN||'http://localhost:3000';
for(const url of [origin,process.env.DATABASE_URL]) {if(!url||!['localhost','127.0.0.1','[::1]'].includes(new URL(url).hostname)) throw Error('Local URLs only');}
if(process.env.NODE_ENV==='production'||process.env.ALLOW_PUBLICATION_REVIEW_TESTS!=='YES') throw Error('Set ALLOW_PUBLICATION_REVIEW_TESTS=YES for local test database');
const db=new PrismaClient(); const run=randomBytes(8).toString('hex'); const users=[];const profiles=[];let passed=0,failed=0;let base;
const date=(n)=>new Date(base+n*3600000);const local=d=>new Date(d.getTime()+10800000).toISOString().slice(0,16);
async function account(role){const u=await db.user.create({data:{email:`qa-${run}-${users.length}@example.invalid`,name:'QA '+run,password:'disabled-test-login',role,profile:role==='PHOTOGRAPHER'?{create:{published:true}}:undefined},include:{profile:true}});users.push(u.id);if(u.profile)profiles.push(u.profile.id);const token=randomBytes(32).toString('hex');await db.session.create({data:{token:createHash('sha256').update(token).digest('hex'),userId:u.id,expires:new Date(Date.now()+3600000)}});return {...u,token};}
async function api(u,action,fields={}){const r=await fetch(origin+'/api/action',{method:'POST',redirect:'manual',headers:{Origin:origin,Accept:'application/json',...(u?{Cookie:'photo_session='+u.token}:{})},body:new URLSearchParams({action,...fields}),signal:AbortSignal.timeout(20000)});return {status:r.status,...await r.json()};}
const ok=r=>assert.equal(r.ok,true,JSON.stringify(r));const bad=(r,code)=>{assert.equal(r.ok,false,JSON.stringify(r));if(code)assert.equal(r.code,code);assert.ok(r.status>=400&&r.status<500);};
const original=s=>({id:s.id,originalStart:s.start.toISOString(),originalEnd:s.end.toISOString()});const edit=(s,n)=>({...original(s),start:local(date(n)),end:local(date(n+1))});const book=(s,service)=>({slot:[s.id,s.start.toISOString(),s.end.toISOString()].join('|'),service:service.id});
async function test(name,fn){try{await fn();passed++;console.log('PASS',name)}catch(e){failed++;console.error('FAIL',name,e.message)}}
async function main(){
base=Math.ceil((Date.now()+7*86400000)/3600000)*3600000;
const p=await account('PHOTOGRAPHER'),q=await account('PHOTOGRAPHER'),c=await account('CUSTOMER'),d=await account('CUSTOMER');
const pid=p.profile.id; const profile=()=>db.profile.findUnique({where:{id:pid}});
const service=await db.service.create({data:{profileId:pid,title:'QA',price:4000,minutes:60}});
const slot=n=>db.slot.create({data:{profileId:pid,start:date(n),end:date(n+1)}});
const a=await slot(0), b=await slot(2), raceSlot=await slot(4);
const eventCount=name=>db.event.count({where:{name}});
for(const action of ['publishProfile','unpublishProfile']){
 await test('anonymous '+action,async()=>bad(await api(null,action),'ACCESS_DENIED'));
 await test('customer '+action,async()=>bad(await api(c,action),'ACCESS_DENIED'));
}
await test('hide profile',async()=>{const n=await eventCount('unpublishProfile');ok(await api(p,'unpublishProfile'));assert.equal((await profile()).published,false);assert.equal(await eventCount('unpublishProfile'),n+1)});
await test('repeat hide is idempotent',async()=>{const n=await eventCount('unpublishProfile');ok(await api(p,'unpublishProfile'));assert.equal((await profile()).published,false);assert.equal(await eventCount('unpublishProfile'),n)});
await test('foreign target ignored',async()=>{ok(await api(q,'publishProfile',{id:pid}));assert.equal((await profile()).published,false)});
await test('profile save cannot publish',async()=>{ok(await api(p,'profile',{bio:'QA hidden',style:'Portrait',published:'on'}));assert.equal((await profile()).published,false);assert.equal((await profile()).bio,'QA hidden')});
await test('hidden profile rejects booking',async()=>{bad(await api(c,'book',book(a,service)),'SLOT_UNAVAILABLE');assert.equal(await db.booking.count({where:{slotId:a.id}}),0)});
await test('publish profile',async()=>{const n=await eventCount('publishProfile');ok(await api(p,'publishProfile'));assert.equal((await profile()).published,true);assert.equal(await eventCount('publishProfile'),n+1)});
await test('repeat publish is idempotent',async()=>{const n=await eventCount('publishProfile');ok(await api(p,'publishProfile'));assert.equal(await eventCount('publishProfile'),n);assert.equal((await profile()).published,true)});
await test('profile save cannot hide',async()=>{ok(await api(p,'profile',{bio:'QA public',style:'Portrait'}));assert.equal((await profile()).published,true)});
await test('published profile accepts booking',async()=>{ok(await api(c,'book',book(a,service)));assert.equal(await db.booking.count({where:{slotId:a.id,customerId:c.id,status:'PENDING'}}),1)});
await test('existing booking payable while hidden',async()=>{const x=await db.booking.findFirstOrThrow({where:{slotId:a.id,customerId:c.id}});ok(await api(p,'unpublishProfile'));ok(await api(c,'pay',{id:x.id}));assert.equal((await db.booking.findUnique({where:{id:x.id}})).status,'CONFIRMED');assert.equal((await db.payment.findUnique({where:{bookingId:x.id}})).status,'PAID');assert.equal((await profile()).published,false)});
await test('parallel publish creates one event',async()=>{const n=await eventCount('publishProfile');const rs=await Promise.all([api(p,'publishProfile'),api(p,'publishProfile')]);rs.forEach(ok);assert.equal(await eventCount('publishProfile'),n+1);assert.equal((await profile()).published,true)});
await test('parallel hide creates one event',async()=>{const n=await eventCount('unpublishProfile');const rs=await Promise.all([api(p,'unpublishProfile'),api(p,'unpublishProfile')]);rs.forEach(ok);assert.equal(await eventCount('unpublishProfile'),n+1);assert.equal((await profile()).published,false)});
await test('hide vs booking',async()=>{ok(await api(p,'publishProfile'));const [h,k]=await Promise.all([api(p,'unpublishProfile'),api(c,'book',book(raceSlot,service))]);ok(h);if(k.ok)ok(k);else bad(k,'SLOT_UNAVAILABLE');assert.equal((await profile()).published,false);assert.equal(await db.booking.count({where:{slotId:raceSlot.id}}),k.ok?1:0);bad(await api(d,'book',book(b,service)),'SLOT_UNAVAILABLE')});
await test('publication preserves service and slots',async()=>{assert.deepEqual(await db.service.findUnique({where:{id:service.id}}),service);for(const s of [a,b,raceSlot])assert.deepEqual(await db.slot.findUnique({where:{id:s.id}}),s)});
const completed=async n=>{const end=new Date(Date.now()-n*7200000);const s=await db.slot.create({data:{profileId:pid,start:new Date(end-3600000),end}});return db.booking.create({data:{customerId:c.id,profileId:pid,serviceId:service.id,slotId:s.id,status:'COMPLETED',price:4000,deposit:1000,commission:200,expires:new Date(end-3600000)}})};
const r=await completed(1), r2=await completed(2);const pending=await db.booking.create({data:{customerId:c.id,profileId:pid,serviceId:service.id,slotId:b.id,status:'PENDING',price:4000,deposit:1000,commission:200,expires:new Date(Date.now()+900000)}});
const review=(u,x,fields={})=>api(u,'review',{id:x.id,rating:'5',text:'QA review',...fields});
const noReview=async x=>assert.equal(await db.review.count({where:{bookingId:x.id}}),0);
for(const [name,fields] of [['zero',{rating:'0'}],['six',{rating:'6'}],['fraction',{rating:'4.5'}],['empty',{text:''}],['spaces',{text:'   '}],['too long',{text:'x'.repeat(1001)}]])await test('review rejects '+name,async()=>{bad(await review(c,r,fields),'VALIDATION_ERROR');await noReview(r)});
for(const [name,u,code] of [['anonymous',null,'ACCESS_DENIED'],['foreign customer',d,'ACCESS_DENIED'],['photographer',p,'INVALID_ACTION']])await test('review rejects '+name,async()=>{bad(await review(u,r),code);await noReview(r)});
await test('review rejects pending booking',async()=>{bad(await review(c,pending),'INVALID_ACTION');await noReview(pending)});
await test('valid review while hidden, trimmed text',async()=>{ok(await review(c,r,{rating:'4',text:'  QA review  '}));const x=await db.review.findUniqueOrThrow({where:{bookingId:r.id}});assert.equal(x.rating,4);assert.equal(x.text,'QA review');assert.equal(x.hidden,false);assert.equal((await profile()).published,false)});
await test('duplicate review rejected and original preserved',async()=>{bad(await review(c,r),'INVALID_ACTION');const x=await db.review.findUniqueOrThrow({where:{bookingId:r.id}});assert.equal(x.rating,4);assert.equal(x.text,'QA review')});
await test('parallel reviews create exactly one row',async()=>{const rs=await Promise.all([review(c,r2,{rating:'1',text:'first'}),review(c,r2,{rating:'5',text:'second'})]);assert.equal(rs.filter(x=>x.ok===true).length,1);rs.forEach(x=>x.ok?ok(x):bad(x,'INVALID_ACTION'));const rows=await db.review.findMany({where:{bookingId:r2.id}});assert.equal(rows.length,1);assert.equal(rows[0].rating,rs[0].ok?1:5);assert.equal(rows[0].text,rs[0].ok?'first':'second')});
await test('publication preserves reviews',async()=>{ok(await api(p,'publishProfile'));assert.equal(await db.review.count({where:{booking:{profileId:pid}}}),2);assert.equal((await profile()).published,true)});
}
async function cleanup(){const where={profileId:{in:profiles}};await db.$transaction(async tx=>{await tx.review.deleteMany({where:{booking:where}});await tx.payment.deleteMany({where:{booking:where}});await tx.booking.deleteMany({where});await tx.slot.deleteMany({where});await tx.service.deleteMany({where});await tx.photo.deleteMany({where});await tx.profile.deleteMany({where:{id:{in:profiles}}});await tx.user.deleteMany({where:{id:{in:users}}});});}
(async()=>{try{await main()}catch(e){failed++;console.error(e)}finally{try{await cleanup()}catch(e){failed++;console.error('Cleanup failed',run,e)}await db.$disconnect();console.log(`Passed ${passed}; failed ${failed}. QA events remain (no attribution in schema).`);process.exitCode=failed?1:0}})();
