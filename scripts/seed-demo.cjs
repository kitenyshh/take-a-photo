const {PrismaClient}=require('@prisma/client');
const {randomBytes,scryptSync}=require('node:crypto');
const {readFileSync}=require('node:fs');
const path=require('node:path');
const assert=require('node:assert/strict');
const local=['localhost','127.0.0.1','[::1]'];
for(const value of [process.env.DATABASE_URL,process.env.APP_ORIGIN||'http://localhost:3000']) if(!value||!local.includes(new URL(value).hostname)) throw Error('Local URLs only');
if(process.env.NODE_ENV==='production'||process.env.ALLOW_DEMO_SEED!=='YES') throw Error('Set ALLOW_DEMO_SEED=YES in local development');
const password=process.env.DEMO_PASSWORD;
if(!password||password.length<10||password.length>128) throw Error('Set DEMO_PASSWORD (10–128 characters)');
const db=new PrismaClient();
const prefix='tap-demo-v1-';
const id=(kind,i)=>prefix+kind+'-'+i;
const people=[
 ['Анна Волкова','Портрет',3500,[4,4,...Array(10).fill(5)]],
 ['Максим Орлов','Свадебная',8000,[4,...Array(9).fill(5)]],
 ['София Лебедева','Семейная',4500,[4,4,4,5,5,5,5,5]],
 ['Артём Соколов','Репортажная',5000,[4,4,5,5,5,5,5]],
 ['Виктория Морозова','Fashion',6000,[4,5,5,5,5,5]],
 ['Дмитрий Козлов','Предметная',3000,[4,4,4,5,5]],
 ['Елена Новикова','Love Story',4000,[4,4,5,5]],
 ['Кирилл Попов','Портрет',2500,[4,5,5]],
 ['Мария Васильева','Семейная',3000,[4,4]],
 ['Александра Смирнова','Портрет',2000,[5]],
 ['Никита Фёдоров','Репортажная',3500,[4,5]],
 ['Полина Павлова','Портрет',2800,[]]
];
const customers=['Ирина','Олег','Алиса','Павел','Дарья','Илья','Ксения','Роман'];
const users=[...people.map((p,i)=>({id:id('p',i+1),email:`demo-photo-${i+1}@example.invalid`,name:p[0]+' (демо)',role:'PHOTOGRAPHER'})),...customers.map((n,i)=>({id:id('c',i+1),email:`demo-client-${i+1}@example.invalid`,name:n+' (демо)',role:'CUSTOMER'}))];
const userIds=users.map(u=>u.id), profileIds=people.map((_,i)=>id('profile',i+1));
const hash=()=>{const salt=randomBytes(16).toString('hex');return salt+':'+scryptSync(password,salt,64).toString('hex')};
const assets=Array.from({length:72},(_,i)=>readFileSync(path.join(__dirname,'demo-assets',`${i+1}.jpg`)));
const now=new Date(), hour=3600000, day=24*hour;
const tomorrow=new Date(Math.floor((+now+3*hour)/day)*day+day-3*hour+10*hour);
const date=(d,h=0)=>new Date(+tomorrow+d*day+h*hour);
async function main(){
 const accounts=users.map(u=>({...u,password:hash()}));
 const result=await db.$transaction(async tx=>{
 // Maintenance-only: prevent concurrent writes during ownership checks and replacement.
 await tx.$executeRawUnsafe('LOCK TABLE "User", "Session", "Profile", "Service", "Photo", "Slot", "Booking", "Payment", "Review" IN SHARE ROW EXCLUSIVE MODE');
 const existing=await tx.user.findMany({where:{OR:[{id:{in:userIds}},{email:{in:users.map(u=>u.email)}}]},include:{profile:true}});
 for(const u of existing){const expected=users.find(x=>x.id===u.id&&x.email===u.email&&x.role===u.role);assert.ok(expected,'Demo identity collision');if(u.profile)assert.equal(u.profile.id,id('profile',Number(u.id.split('-').at(-1))));}
 const profiles=await tx.profile.findMany({where:{id:{in:profileIds}}});
 for(const p of profiles)assert.equal(p.userId,id('p',Number(p.id.split('-').at(-1))));
 const owned=await tx.booking.findMany({where:{OR:[{customerId:{in:userIds}},{profileId:{in:profileIds}},{service:{profileId:{in:profileIds}}},{slot:{profileId:{in:profileIds}}}]},include:{service:true,slot:true}});
 for(const b of owned)assert.ok(userIds.includes(b.customerId)&&profileIds.includes(b.profileId)&&b.service.profileId===b.profileId&&b.slot.profileId===b.profileId,'External booking found; replacement refused');
 const where={profileId:{in:profileIds}};
 await tx.review.deleteMany({where:{booking:where}});await tx.payment.deleteMany({where:{booking:where}});await tx.booking.deleteMany({where});
 for(const model of ['photo','slot','service'])await tx[model].deleteMany({where});
 await tx.profile.deleteMany({where:{id:{in:profileIds}}});await tx.user.deleteMany({where:{id:{in:userIds}}});
 await tx.user.createMany({data:accounts});
 let seq=0;const ratings=[];
 for(const [i,p] of people.entries()){
 const pid=profileIds[i];await tx.profile.create({data:{id:pid,userId:users[i].id,published:true,style:p[1],bio:`Демонстрационный профиль. ${p[1]} — Москва. Синтетические данные для НИР.`,proUntil:i<2?new Date(+now+30*day):null}});
 const services=[60,90,120].map((minutes,j)=>({id:id('service',i*3+j+1),profileId:pid,title:`${p[1]} — ${minutes} мин`,price:p[2]+j*1500,minutes}));await tx.service.createMany({data:services});
 await tx.photo.createMany({data:Array.from({length:6},(_,j)=>({profileId:pid,position:j,mime:'image/jpeg',bytes:assets[i*6+j]}))});
 const future=Array.from({length:8},(_,j)=>({id:id('future',i*8+j+1),profileId:pid,start:date(j, i%3),end:date(j,i%3+2)}));await tx.slot.createMany({data:future});
 async function booking(slot,status,rating,expired=false){const s=services[0],deposit=Math.round(s.price*.25);const b=await tx.booking.create({data:{id:id('booking',++seq),customerId:users[12+(seq-1)%8].id,profileId:pid,serviceId:s.id,slotId:slot.id,status,price:s.price,serviceTitle:s.title,serviceMinutes:s.minutes,deposit,commission:Math.round(deposit*.2),comment:'Демонстрационная запись',created:slot.start<now?new Date(+slot.start-day):now,expires:slot.start<now?new Date(+slot.start-day+900000):new Date(+now+(expired?-60000:900000))}});
 if(['CONFIRMED','COMPLETED','CANCELLED'].includes(status))await tx.payment.create({data:{bookingId:b.id,amount:deposit,status:status==='CANCELLED'?'REFUNDED':'PAID',test:true}});
 if(rating)await tx.review.create({data:{bookingId:b.id,rating,text:`Синтетический отзыв для демонстрации рейтинга: ${rating} из 5.`}});
 }
 for(const [j,r] of p[3].entries()){const start=date(-3-j);const slot=await tx.slot.create({data:{profileId:pid,start,end:new Date(+start+2*hour)}});await booking(slot,'COMPLETED',r);}
 if(i<4){const start=date(-20);const slot=await tx.slot.create({data:{profileId:pid,start,end:new Date(+start+2*hour)}});await booking(slot,'CANCELLED');await booking(future[0],'PENDING');await booking(future[1],'CONFIRMED');await booking(future[2],'PENDING',null,true);}
 ratings.push({name:p[0],reviews:p[3].length,average:p[3].length?(p[3].reduce((a,b)=>a+b,0)/p[3].length).toFixed(2):'—'});
 }
 const counts={users:await tx.user.count({where:{id:{in:userIds}}}),profiles:await tx.profile.count({where:{id:{in:profileIds}}}),services:await tx.service.count({where}),photos:await tx.photo.count({where}),futureSlots:await tx.slot.count({where:{...where,start:{gt:now}}}),slots:await tx.slot.count({where}),bookings:await tx.booking.count({where}),payments:await tx.payment.count({where:{booking:where}}),reviews:await tx.review.count({where:{booking:where}})};
 assert.deepEqual(counts,{users:20,profiles:12,services:36,photos:72,futureSlots:96,slots:160,bookings:76,payments:68,reviews:60});
 return {counts,ratings};
 },{timeout:120000,maxWait:10000});
 console.table(result.counts);console.table(result.ratings);console.log('PASS demo dataset committed. Pending bookings expire in 15 minutes.');
}
main().catch(e=>{console.error('Seed failed:',e.message);process.exitCode=1}).finally(()=>db.$disconnect());
