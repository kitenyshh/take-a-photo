const {PrismaClient}=require('@prisma/client');
const {randomBytes,createHash}=require('node:crypto');
const assert=require('node:assert/strict');
const origin=process.env.APP_ORIGIN||'http://localhost:3000';
for(const url of [origin,process.env.DATABASE_URL]) if(!url||!['localhost','127.0.0.1','[::1]'].includes(new URL(url).hostname)) throw Error('Local URLs only');
if(process.env.NODE_ENV==='production'||process.env.ALLOW_SECURITY_TESTS!=='YES') throw Error('Set ALLOW_SECURITY_TESTS=YES for local tests');
const db=new PrismaClient(), run=randomBytes(8).toString('hex'), users=[], profiles=[];let passed=0,failed=0;
async function account(role){const u=await db.user.create({data:{email:`qa-sec-${run}-${users.length}@example.invalid`,name:'QA security',password:'disabled-test-login',role,profile:role==='PHOTOGRAPHER'?{create:{published:true}}:undefined},include:{profile:true}});users.push(u.id);if(u.profile)profiles.push(u.profile.id);const token=randomBytes(32).toString('hex');await db.session.create({data:{token:createHash('sha256').update(token).digest('hex'),userId:u.id,expires:new Date(Date.now()+3600000)}});return {...u,token};}
async function request(u,body,headers={}){const r=await fetch(origin+'/api/action',{method:'POST',redirect:'manual',headers:{Origin:origin,Accept:'application/json',...(u?{Cookie:'photo_session='+u.token}:{}),...headers},body,signal:AbortSignal.timeout(20000)});const text=await r.text();let data;try{data=JSON.parse(text)}catch{data={text}}return {...data,status:r.status};}
const api=(u,action,fields={})=>request(u,new URLSearchParams({action,...fields}));
const ok=r=>{assert.equal(r.status,200,JSON.stringify(r));assert.equal(r.ok,true)};
const bad=(r,code,status)=>{assert.equal(r.ok,false,JSON.stringify(r));assert.equal(r.code,code);assert.ok(r.status>=400&&r.status<500);if(status)assert.equal(r.status,status)};
async function test(name,fn){try{await fn();passed++;console.log('PASS',name)}catch(e){failed++;console.error('FAIL',name,e.message)}}
const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=','base64');
const jpeg=Buffer.from('/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/2wBDAQkJCQwLDBgNDRgyIRwhMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjL/wAARCAACAAIDASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwD3+iiigD//2Q==','base64');
async function upload(u,bytes,type='image/png',name='qa.png'){const f=new FormData();f.set('action','photo');if(bytes!==null)f.set('file',new Blob([bytes],{type}),name);return request(u,f)}
async function main(){const p=await account('PHOTOGRAPHER'),q=await account('PHOTOGRAPHER'),c=await account('CUSTOMER');const pid=p.profile.id;const count=()=>db.photo.count({where:{profileId:pid}});const base=Math.ceil((Date.now()+7*86400000)/3600000)*3600000;const local=n=>new Date(base+n*3600000+10800000).toISOString().slice(0,16);const interval=(a,b)=>({start:local(a),end:local(b)});const create=(a,b)=>api(p,'slot',interval(a,b));
for(const action of ['profile','service','slot','photo','deletePhoto','pro','publishProfile','unpublishProfile'])await test('SEC-A customer '+action,async()=>bad(await api(c,action),'ACCESS_DENIED',403));
await test('SEC-A anonymous slot',async()=>bad(await api(null,'slot'),'ACCESS_DENIED',401));
await test('SEC-A photographer book',async()=>bad(await api(p,'book'),'ACCESS_DENIED',403));
await test('SEC-B valid interval',async()=>ok(await create(0,1)));
await test('SEC-B adjacent interval',async()=>ok(await create(1,2)));
await test('SEC-B overlap',async()=>bad(await create(0,2),'SLOT_OVERLAP',409));
await test('SEC-B reversed',async()=>bad(await create(4,3),'INVALID_INTERVAL'));
await test('SEC-B zero',async()=>bad(await create(4,4),'INVALID_INTERVAL'));
await test('SEC-B over 24h',async()=>bad(await create(4,29),'INVALID_INTERVAL'));
await test('SEC-B past',async()=>bad(await create(-240,-239),'INVALID_INTERVAL'));
await test('SEC-B invalid calendar and edit parity',async()=>{bad(await api(p,'slot',{start:'2099-02-30T12:00',end:'2099-03-02T13:00'}),'INVALID_INTERVAL');const s=await db.slot.findFirstOrThrow({where:{profileId:pid}});bad(await api(p,'editSlot',{id:s.id,originalStart:s.start.toISOString(),originalEnd:s.end.toISOString(),...interval(4,29)}),'INVALID_INTERVAL')});
await test('SEC-C valid PNG',async()=>{ok(await upload(p,png));assert.equal(await count(),1)});
await test('SEC-C valid JPEG',async()=>{ok(await upload(p,jpeg,'image/jpeg','qa.jpg'));assert.equal(await count(),2)});
await test('SEC-C missing file',async()=>bad(await upload(p,null),'FILE_SIZE'));
await test('SEC-C oversized',async()=>bad(await upload(p,Buffer.alloc(3000001)),'FILE_SIZE'));
await test('SEC-C fake PNG',async()=>bad(await upload(p,Buffer.from([137,80,78,71,13,10,26,10])),'FILE_FORMAT'));
await test('SEC-C truncated JPEG',async()=>bad(await upload(p,jpeg.subarray(0,-2),'image/jpeg'),'FILE_FORMAT'));
await test('SEC-C text renamed JPEG',async()=>bad(await upload(p,Buffer.from('not an image'),'image/jpeg','fake.jpg'),'FILE_FORMAT'));
await test('SEC-C server MIME',async()=>{ok(await upload(p,png,'text/plain','fake.txt'));assert.equal(await db.photo.count({where:{profileId:pid,mime:'image/png'}}),2)});
await test('SEC-C foreign deletion',async()=>{const x=await db.photo.findFirstOrThrow({where:{profileId:pid}});bad(await api(q,'deletePhoto',{id:x.id}),'ACCESS_DENIED',403);assert.ok(await db.photo.findUnique({where:{id:x.id}}))});
await test('SEC-C own deletion',async()=>{const x=await db.photo.findFirstOrThrow({where:{profileId:pid}});ok(await api(p,'deletePhoto',{id:x.id}));assert.equal(await db.photo.findUnique({where:{id:x.id}}),null)});
async function fill(n){await db.photo.deleteMany({where:{profileId:pid}});await db.photo.createMany({data:Array.from({length:n},()=>({profileId:pid,bytes:png,mime:'image/png'}))})}
await test('SEC-D Free limit',async()=>{await fill(15);bad(await upload(p,png),'PHOTO_LIMIT');assert.equal(await count(),15)});
await test('SEC-D concurrent Free boundary',async()=>{await fill(14);const r=await Promise.all([upload(p,png),upload(p,png)]);assert.equal(r.filter(x=>x.ok).length,1);bad(r.find(x=>!x.ok),'PHOTO_LIMIT');assert.equal(await count(),15)});
await test('SEC-D active Pro limit',async()=>{await db.profile.update({where:{id:pid},data:{proUntil:new Date(Date.now()+86400000)}});await fill(49);ok(await upload(p,png));bad(await upload(p,png),'PHOTO_LIMIT');assert.equal(await count(),50)});
await test('SEC-D expired Pro',async()=>{await db.profile.update({where:{id:pid},data:{proUntil:new Date(Date.now()-1000)}});bad(await upload(p,png),'PHOTO_LIMIT');assert.equal(await count(),50)});
await test('SEC-E foreign Origin',async()=>assert.equal((await request(p,new URLSearchParams({action:'slot'}),{Origin:'https://example.invalid'})).status,403));
await test('SEC-E JSON content type',async()=>bad(await request(p,'{}',{'Content-Type':'application/json'}),'VALIDATION_ERROR',400));
await test('SEC-E malformed multipart',async()=>bad(await request(p,'broken',{'Content-Type':'multipart/form-data; boundary=qa'}),'VALIDATION_ERROR',400));
await test('SEC-E file instead of action',async()=>{const f=new FormData();f.set('action',new Blob(['slot']),'action.txt');bad(await request(p,f),'VALIDATION_ERROR',400)});
}
async function cleanup(){await db.$transaction(async tx=>{await tx.photo.deleteMany({where:{profileId:{in:profiles}}});await tx.slot.deleteMany({where:{profileId:{in:profiles}}});await tx.profile.deleteMany({where:{id:{in:profiles}}});await tx.user.deleteMany({where:{id:{in:users}}})})}
(async()=>{try{await main()}catch(e){failed++;console.error(e)}finally{try{await cleanup()}catch(e){failed++;console.error('Cleanup failed',run,e)}await db.$disconnect();console.log(`Passed ${passed}; failed ${failed}. QA events may remain.`);process.exitCode=failed?1:0}})();
