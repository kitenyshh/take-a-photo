import {NextRequest,NextResponse} from 'next/server';
import {db} from '../../../lib/db';
import {user,login,logout,passwordHash,verify} from '../../../lib/auth';
import {z} from 'zod';
import { AppError, type ErrorCode } from '../../../lib/errors';
import { Prisma } from '@prisma/client';
export async function POST(req:NextRequest){
 const origin=process.env.APP_ORIGIN||'http://localhost:3000';
 if(req.headers.get('origin')!==origin)return new Response('Forbidden',{status:403});
 const f=await req.formData();const s=(k:string)=>String(f.get(k)||'');const id=s('id');const action=s('action');
 const go=(p:string)=>NextResponse.redirect(new URL(p,origin),303);
 const fail = (code: ErrorCode): never => {
    throw new AppError(code);
};
 try{
 if(action==='register'){const email=z.string().email().max(254).parse(s('email').toLowerCase());const password=z.string().min(10).max(128).parse(s('password'));const name=z.string().trim().min(2).max(80).parse(s('name'));const role=z.enum(['CUSTOMER','PHOTOGRAPHER']).parse(s('role'));if(s('consent')!=='on')fail('CONSENT_REQUIRED');const u=await db.user.create({data:{email,password:passwordHash(password),name,role,profile:role==='PHOTOGRAPHER'?{create:{}}:undefined}});await login(u.id);return go('/dashboard')}
 if(action==='login'){const u=await db.user.findUnique({where:{email:s('email').toLowerCase()}});if(!u||s('password').length>128||!verify(s('password'),u.password))return go('/login?error=1');await login(u.id);return go('/dashboard')}
 if(action==='logout'){await logout();return go('/')}
 const u=await user();if(!u)return go('/login');const p=u.profile;
 if(action==='profile'&&p){await db.profile.update({where:{id:p.id},data:{bio:z.string().max(2000).parse(s('bio')),style:z.string().min(1).max(80).parse(s('style')),published:s('published')==='on'}})}
 else if(action==='service'&&p){await db.service.create({data:{profileId:p.id,title:z.string().min(2).max(100).parse(s('title')),price:z.coerce.number().int().min(100).max(1000000).parse(s('price')),minutes:z.coerce.number().int().min(15).max(480).parse(s('minutes'))}})}
 else if(action==='slot'&&p){const start=new Date(s('start')+'+03:00'),end=new Date(s('end')+'+03:00');if(!(start>new Date()&&end>start))fail('INVALID_INTERVAL');await db.$transaction(async tx=>{await tx.$queryRaw`SELECT id FROM "Profile" WHERE id=${p.id} FOR UPDATE`;if(await tx.slot.findFirst({where:{profileId:p.id,start:{lt:end},end:{gt:start}}}))fail('SLOT_OVERLAP');await tx.slot.create({data:{profileId:p.id,start,end}})})}
 else if(action==='photo'&&p){const file=f.get('file');if(!(file instanceof File)||file.size>3000000||file.size<4)throw new AppError('FILE_SIZE');const b=Buffer.from(await file.arrayBuffer());const mime=b[0]===137&&b.subarray(1,4).toString()==='PNG'?'image/png':b[0]===255&&b[1]===216?'image/jpeg':null;if(!mime)throw new AppError('FILE_FORMAT');await db.$transaction(async tx=>{await tx.$queryRaw`SELECT id FROM "Profile" WHERE id=${p.id} FOR UPDATE`;if(await tx.photo.count({where:{profileId:p.id}})>=(p.proUntil&&p.proUntil>new Date()?50:15))fail('PHOTO_LIMIT');await tx.photo.create({data:{profileId:p.id,bytes:b,mime}})})}
 else if(action==='deletePhoto'&&p){await db.photo.deleteMany({where:{id,profileId:p.id}})}
 else if(action==='book'&&u.role==='CUSTOMER'){await db.$transaction(async tx=>{const slot=await tx.slot.findUnique({where:{id:s('slot')},include:{profile:true}});if(!slot||!slot.profile.published||slot.start<=new Date())throw new Error('Слот недоступен');await tx.$queryRaw`SELECT id FROM "Profile" WHERE id=${slot.profileId} FOR UPDATE`;const service=await tx.service.findFirst({where:{id:s('service'),profileId:slot.profileId,active:true}});if(!service||slot.end.getTime()-slot.start.getTime()<service.minutes*60000)throw new AppError('SERVICE_UNAVAILABLE');if(await tx.booking.findFirst({where:{profileId:slot.profileId,slot:{start:{lt:slot.end},end:{gt:slot.start}},OR:[{status:'CONFIRMED'},{status:'PENDING',expires:{gt:new Date()}}]}}))fail('SLOT_TAKEN');const deposit=Math.round(service.price*.25);await tx.booking.create({data:{customerId:u.id,profileId:slot.profileId,serviceId:service.id,slotId:slot.id,price:service.price,deposit,commission:Math.round(deposit*.2),comment:s('comment').slice(0,1000),expires:new Date(Date.now()+900000)}})})}
 else if(['pay','cancel','complete','review'].includes(action)){await db.$transaction(async tx=>{await tx.$queryRaw`SELECT id FROM "Booking" WHERE id=${id} FOR UPDATE`;const b=await tx.booking.findUnique({where:{id},include:{slot:true}});if(!b)throw new AppError('BOOKING_NOT_FOUND');const customer=b.customerId===u.id,owner=b.profileId===p?.id;if(!customer&&!owner)fail('ACCESS_DENIED');if (action === 'pay' && !customer) {
    fail('ACCESS_DENIED');
}

if (
    action === 'pay' &&
    customer &&
    b.status === 'PENDING' &&
    (b.expires <= new Date() || b.slot.start <= new Date())
) {
    fail('PAYMENT_EXPIRED');
}

if(action==='pay'&&customer&&b.status==='PENDING'&&b.expires>new Date()&&b.slot.start>new Date()){await tx.payment.create({data:{bookingId:id,amount:b.deposit,status:'PAID'}});await tx.booking.update({where:{id},data:{status:'CONFIRMED'}})}else if(action==='cancel'&&['PENDING','CONFIRMED'].includes(b.status)){await tx.payment.updateMany({where:{bookingId:id},data:{status:'REFUNDED'}});await tx.booking.update({where:{id},data:{status:'CANCELLED'}})}else if(action==='complete'&&owner&&b.status==='CONFIRMED'&&b.slot.end<=new Date()){await tx.booking.update({where:{id},data:{status:'COMPLETED'}})}else if(action==='review'&&customer&&b.status==='COMPLETED'){await tx.review.create({data:{bookingId:id,rating:z.coerce.number().int().min(1).max(5).parse(s('rating')),text:z.string().min(1).max(1000).parse(s('text'))}})}else fail('INVALID_ACTION')})}

else if (action === 'pro' && p) {
    await db.$transaction(async tx => {
        await tx.$queryRaw`
            SELECT id FROM "Profile"
            WHERE id = ${p.id}
            FOR UPDATE
        `;

        const profile = await tx.profile.findUnique({
            where: { id: p.id }
        });

        if (!profile) {
            throw new Error('Профиль не найден');
        }

        const now = new Date();

        if (profile.proUntil && profile.proUntil > now) {
            return;
        }

        await tx.profile.update({
            where: { id: p.id },
            data: {
                proUntil: new Date(
                    now.getTime() + 30 * 86400000
                )
            }
        });

        await tx.event.create({
            data: { name: 'pro' }
        });
    });

    return go('/dashboard');
}
 else fail('INVALID_ACTION');await db.event.create({data:{name:action}});return go('/dashboard');


} catch (error) {
    if (error instanceof AppError) {
        console.warn('[APP ERROR]', error.code);
        return go(`/error?reason=${error.code}`);
    }

    if (error instanceof z.ZodError) {
        return go('/error?reason=VALIDATION_ERROR');
    }

    if (
        action === 'register' &&
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
    ) {
        return go('/error?reason=EMAIL_EXISTS');
    }

    console.error('[API ERROR]', error);

    return go('/error?reason=OPERATION_FAILED');
}


}
