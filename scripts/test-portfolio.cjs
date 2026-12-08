const {PrismaClient}=require('@prisma/client');
const {randomBytes,createHash}=require('node:crypto');
const assert=require('node:assert/strict');
const origin=process.env.APP_ORIGIN||'http://localhost:3000';
for(const url of [origin,process.env.DATABASE_URL]) if(!url||!['localhost','127.0.0.1','[::1]'].includes(new URL(url).hostname)) throw Error('Local URLs only');
if(process.env.NODE_ENV==='production'||process.env.ALLOW_PORTFOLIO_TESTS!=='YES') throw Error('Set ALLOW_PORTFOLIO_TESTS=YES for local tests');
const db=new PrismaClient(), run=randomBytes(8).toString('hex'), users=[], profiles=[];let passed=0,failed=0;
async function account(role){const u=await db.user.create({data:{email:`qa-portfolio-${run}-${users.length}@example.invalid`,name:'QA security',password:'disabled-test-login',role,profile:role==='PHOTOGRAPHER'?{create:{published:true}}:undefined},include:{profile:true}});users.push(u.id);if(u.profile)profiles.push(u.profile.id);const token=randomBytes(32).toString('hex');await db.session.create({data:{token:createHash('sha256').update(token).digest('hex'),userId:u.id,expires:new Date(Date.now()+3600000)}});return {...u,token};}
async function request(u,body,headers={}){const r=await fetch(origin+'/api/action',{method:'POST',redirect:'manual',headers:{Origin:origin,Accept:'application/json',...(u?{Cookie:'photo_session='+u.token}:{}),...headers},body,signal:AbortSignal.timeout(20000)});const text=await r.text();let data;try{data=JSON.parse(text)}catch{data={text}}return {...data,status:r.status};}
const api=(u,action,fields={})=>request(u,new URLSearchParams({action,...fields}));
const ok=r=>{assert.equal(r.status,200,JSON.stringify(r));assert.equal(r.ok,true)};
const bad=(r,code,status)=>{assert.equal(r.ok,false,JSON.stringify(r));assert.equal(r.code,code);assert.ok(r.status>=400&&r.status<500);if(status)assert.equal(r.status,status)};
async function test(name,fn){try{await fn();passed++;console.log('PASS',name)}catch(e){failed++;console.error('FAIL',name,e.message)}}
const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=','base64');
async function upload(u){const f=new FormData();f.set('action','photo');f.set('file',new Blob([png],{type:'image/png'}),'qa.png');return request(u,f)}
async function main(){
const p=await account('PHOTOGRAPHER'),q=await account('PHOTOGRAPHER'),c=await account('CUSTOMER');
const rows=async(u=p)=>db.photo.findMany({where:{profileId:u.profile.id},orderBy:[{position:'asc'},{id:'asc'}]});
const ids=async(u=p)=>{const r=await rows(u);assert.deepEqual(r.map(x=>x.position),r.map((_,i)=>i));return r.map(x=>x.id)};
const move=(u,id,direction)=>api(u,'movePhoto',{id,direction});const del=(u,id)=>api(u,'deletePhoto',{id});
for(let i=0;i<4;i++)ok(await upload(p));ok(await upload(q));const [a,b,d,e]=await ids();const foreign=await ids(q);
await test('PORT-001 initial positions',async()=>assert.equal((await ids()).length,4));
await test('PORT-002 move left',async()=>{ok(await move(p,d,'left'));assert.deepEqual(await ids(),[a,d,b,e])});
await test('PORT-003 move right',async()=>{ok(await move(p,d,'right'));assert.deepEqual(await ids(),[a,b,d,e])});
await test('PORT-004 change cover',async()=>{ok(await move(p,a,'right'));assert.deepEqual(await ids(),[b,a,d,e])});
await test('PORT-005 left boundary',async()=>{ok(await move(p,b,'left'));assert.deepEqual(await ids(),[b,a,d,e])});
await test('PORT-006 right boundary',async()=>{ok(await move(p,e,'right'));assert.deepEqual(await ids(),[b,a,d,e])});
await test('PORT-007 invalid direction',async()=>{bad(await move(p,a,'up'),'VALIDATION_ERROR');assert.deepEqual(await ids(),[b,a,d,e])});
await test('PORT-008 anonymous',async()=>bad(await move(null,a,'left'),'ACCESS_DENIED',401));
await test('PORT-009 customer',async()=>bad(await move(c,a,'left'),'ACCESS_DENIED',403));
await test('PORT-010 foreign move',async()=>bad(await move(q,a,'left'),'ACCESS_DENIED',403));
await test('PORT-011 foreign delete',async()=>bad(await del(q,a),'ACCESS_DENIED',403));
await test('PORT-012 missing photo',async()=>bad(await move(p,'missing-'+run,'left'),'ACCESS_DENIED',403));
await test('PORT-013 append',async()=>{ok(await upload(p));const r=await ids();assert.equal(r.length,5);assert.deepEqual(r.slice(0,4),[b,a,d,e])});
await test('PORT-014 delete middle',async()=>{const before=await ids();ok(await del(p,a));assert.deepEqual(await ids(),before.filter(x=>x!==a))});
await test('PORT-015 delete cover',async()=>{const before=await ids();ok(await del(p,b));assert.deepEqual(await ids(),before.slice(1))});
await test('PORT-016 parallel uploads',async()=>{const before=await ids();(await Promise.all([upload(p),upload(p)])).forEach(ok);const after=await ids();assert.equal(after.length,before.length+2);assert.deepEqual(after.slice(0,before.length),before)});
await test('PORT-017 parallel moves',async()=>{const before=await ids();(await Promise.all([move(p,before[1],'left'),move(p,before[1],'left')])).forEach(ok);assert.deepEqual(await ids(),[before[1],before[0],...before.slice(2)])});
await test('PORT-018 move versus delete',async()=>{const before=await ids();const target=before[1];const [m,x]=await Promise.all([move(p,target,'left'),del(p,target)]);ok(x);if(!m.ok)bad(m,'ACCESS_DENIED',403);else ok(m);assert.deepEqual(await ids(),before.filter(x=>x!==target))});
await test('PORT-019 upload versus delete',async()=>{const before=await ids();(await Promise.all([upload(p),del(p,before[0])])).forEach(ok);const after=await ids();assert.equal(after.length,before.length);assert.deepEqual(after.slice(0,-1),before.slice(1))});
await test('PORT-020 other portfolio unchanged',async()=>assert.deepEqual(await ids(q),foreign));
await test('PORT-021 empty and refill',async()=>{for(const id of await ids())ok(await del(p,id));assert.deepEqual(await ids(),[]);ok(await upload(p));assert.equal((await ids()).length,1)});
}
async function cleanup(){await db.$transaction(async tx=>{await tx.photo.deleteMany({where:{profileId:{in:profiles}}});await tx.slot.deleteMany({where:{profileId:{in:profiles}}});await tx.profile.deleteMany({where:{id:{in:profiles}}});await tx.user.deleteMany({where:{id:{in:users}}})})}
(async()=>{try{await main()}catch(e){failed++;console.error(e)}finally{try{await cleanup()}catch(e){failed++;console.error('Cleanup failed',run,e)}await db.$disconnect();console.log(`Passed ${passed}; failed ${failed}. QA events may remain.`);process.exitCode=failed?1:0}})();
