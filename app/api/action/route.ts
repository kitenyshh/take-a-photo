import {NextRequest,NextResponse} from 'next/server';
import {db} from '../../../lib/db';
import {user,login,logout,passwordHash,verify} from '../../../lib/auth';
import {z} from 'zod';
import { AppError, type ErrorCode } from '../../../lib/errors';
import { effectiveStatus, canCancel, activeBookingWhere, PAYMENT_WINDOW_MS } from '../../../lib/booking';
import { Prisma } from '@prisma/client';
function parseInterval(startValue:string,endValue:string){
            const parse = (value:string) => {
                if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) throw new AppError('INVALID_INTERVAL');
                const date = new Date(value+'+03:00');
                if (!Number.isFinite(date.getTime()) || new Date(date.getTime()+10800000).toISOString().slice(0,16)!==value) throw new AppError('INVALID_INTERVAL');
                return date;
            };
            const start=parse(startValue), end=parse(endValue);
            if (!(start>new Date() && end>start) || end.getTime()-start.getTime()>86400000) throw new AppError('INVALID_INTERVAL');
 return {start,end};
}
export async function POST(req:NextRequest){
 const origin=process.env.APP_ORIGIN||'http://localhost:3000';
 if(req.headers.get('origin')!==origin)return new Response('Forbidden',{status:403});
const wantsJson =
    req.headers.get('accept')?.includes('application/json') === true;

const go = (path: string) => {
    const url = new URL(path, origin);

    if (!wantsJson) {
        return NextResponse.redirect(url, 303);
    }

    if (url.pathname === '/error') {
        const code =
            url.searchParams.get('reason') || 'OPERATION_FAILED';

        const status =
            code === 'ACCESS_DENIED' ? 403 :
            code === 'BOOKING_NOT_FOUND' || code === 'SLOT_NOT_FOUND' ? 404 :
            code === 'SLOT_LOCKED' || code === 'SLOT_CHANGED' || code === 'SERVICE_CHANGED' ? 409 :
            code === 'OPERATION_FAILED' ? 500 :
            code === 'SLOT_TAKEN' ? 409 :
            code === 'SLOT_OVERLAP' ? 409 :
            code === 'EMAIL_EXISTS' ? 409 :
            400;

        return NextResponse.json(
            {
                ok: false,
                code
            },
            { status }
        );
    }

    if (url.pathname === '/login') {
        return NextResponse.json(
            {
                ok: false,
                code: 'ACCESS_DENIED'
            },
            { status: 401 }
        );
    }

    return NextResponse.json({
        ok: true
    });
};

 const fail = (code: ErrorCode): never => {
    throw new AppError(code);
};
 let action = '';
 try{
 const contentType = req.headers.get('content-type') || '';
 if (!/^(multipart\/form-data|application\/x-www-form-urlencoded)(;|$)/i.test(contentType)) fail('VALIDATION_ERROR');
 const f = await req.formData().catch(() => { throw new AppError('VALIDATION_ERROR'); });
 const s = (k:string) => { const value = f.get(k); if (value !== null && typeof value !== 'string') throw new AppError('VALIDATION_ERROR'); return value || ''; };
 const id = s('id'); action = s('action');
 if(action==='register'){const email=z.string().email().max(254).parse(s('email').toLowerCase());const password=z.string().min(10).max(128).parse(s('password'));const name=z.string().trim().min(2).max(80).parse(s('name'));const role=z.enum(['CUSTOMER','PHOTOGRAPHER']).parse(s('role'));if(s('consent')!=='on')fail('CONSENT_REQUIRED');const u=await db.user.create({data:{email,password:passwordHash(password),name,role,profile:role==='PHOTOGRAPHER'?{create:{}}:undefined}});await login(u.id);return go('/dashboard')}
 if(action==='login'){const u=await db.user.findUnique({where:{email:s('email').toLowerCase()}});if(!u||s('password').length>128||!verify(s('password'),u.password))return go('/login?error=1');await login(u.id);return go('/dashboard')}
 if(action==='logout'){await logout();return go('/')}
 const u=await user();if(!u)return go('/login');const p=u.profile;
 if (['profile','publishProfile','unpublishProfile','service','editService','activateService','deactivateService','slot','editSlot','deleteSlot','archiveSlot','bulkCloseSlots','photo','deletePhoto','movePhoto','pro'].includes(action) && (!p || u.role !== 'PHOTOGRAPHER')) fail('ACCESS_DENIED');
 if (action === 'book' && u.role !== 'CUSTOMER') fail('ACCESS_DENIED');
 
if (action === 'profile') {
    if (!p || u.role !== 'PHOTOGRAPHER') {
        throw new AppError('ACCESS_DENIED');
    }

    await db.profile.update({
        where: { id: p.id },
        data: {
            bio: z.string().max(2000).parse(s('bio')),
            style: z.string().min(1).max(80).parse(s('style'))
        }
    });
}

else if (
    action === 'publishProfile' ||
    action === 'unpublishProfile'
) {
    if (!p || u.role !== 'PHOTOGRAPHER') {
        throw new AppError('ACCESS_DENIED');
    }

    const published = action === 'publishProfile';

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
            throw new AppError('ACCESS_DENIED');
        }

        if (profile.published === published) {
            return;
        }

        await tx.profile.update({
            where: { id: p.id },
            data: { published }
        });

        await tx.event.create({
            data: { name: action }
        });
    });

    return go('/dashboard');
}

 else if(action==='service'&&p){await db.service.create({data:{profileId:p.id,title:z.string().trim().min(2).max(100).parse(s('title')),price:z.coerce.number().int().min(100).max(1000000).parse(s('price')),minutes:z.coerce.number().int().min(15).max(480).parse(s('minutes'))}})}
 else if (['editService','activateService','deactivateService'].includes(action)) {
    if (!p || u.role !== 'PHOTOGRAPHER') throw new AppError('ACCESS_DENIED');
    await db.$transaction(async tx => {
        await tx.$queryRaw`SELECT id FROM "Profile" WHERE id=${p.id} FOR UPDATE`;
        const service = await tx.service.findFirst({where:{id,profileId:p.id}});
        if (!service) throw new AppError('ACCESS_DENIED');
        if (action === 'editService') {
            const title=z.string().trim().min(2).max(100).parse(s('title'));
            const price=z.coerce.number().int().min(100).max(1000000).parse(s('price'));
            const minutes=z.coerce.number().int().min(15).max(480).parse(s('minutes'));
            if (service.title===title && service.price===price && service.minutes===minutes) return;
            await tx.booking.updateMany({where:{serviceId:id,serviceTitle:null},data:{serviceTitle:service.title}});
            await tx.booking.updateMany({where:{serviceId:id,serviceMinutes:null},data:{serviceMinutes:service.minutes}});
            await tx.service.update({where:{id},data:{title,price,minutes}});
        } else {
            const active=action==='activateService';
            if (service.active===active) return;
            await tx.service.update({where:{id},data:{active}});
        }
        await tx.event.create({data:{name:action}});
    });
    return go('/dashboard');
 }
 else if(action==='slot'&&p){const {start,end}=parseInterval(s('start'),s('end'));await db.$transaction(async tx=>{await tx.$queryRaw`SELECT id FROM "Profile" WHERE id=${p.id} FOR UPDATE`;if(start<=new Date())fail('INVALID_INTERVAL');if(await tx.slot.findFirst({where:{profileId:p.id,archivedAt:null,start:{lt:end},end:{gt:start}}}))fail('SLOT_OVERLAP');await tx.slot.create({data:{profileId:p.id,start,end}})})}
 else if (action === 'bulkCloseSlots') {
    if (!p || u.role !== 'PHOTOGRAPHER') throw new AppError('ACCESS_DENIED');
    const parseDay = (value:string) => {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) throw new AppError('INVALID_DATE_RANGE');
        const date = new Date(value+'T00:00:00+03:00');
        if (!Number.isFinite(+date) || new Date(+date+10800000).toISOString().slice(0,10)!==value) throw new AppError('INVALID_DATE_RANGE');
        return date;
    };
    const from = parseDay(s('from'));
    const last = parseDay(s('to'));
    const until = new Date(+last+86400000);
    if (last < from || +until-+from > 366*86400000) throw new AppError('INVALID_DATE_RANGE');
    await db.$transaction(async tx => {
        await tx.$queryRaw`SELECT id FROM "Profile" WHERE id=${p.id} FOR UPDATE`;
        const now = new Date();
        if (s('from') < new Date(+now+10800000).toISOString().slice(0,10)) throw new AppError('INVALID_DATE_RANGE');
        const slots = await tx.slot.findMany({where:{profileId:p.id,archivedAt:null,start:{gte:from,lt:until,gt:now}},select:{id:true,start:true,end:true,_count:{select:{bookings:true}}}});
        if (!slots.length) return;
        const active = await tx.booking.findMany({where:{profileId:p.id,...activeBookingWhere(now)},select:{slot:{select:{start:true,end:true}}}});
        const free = slots.filter(slot=>!active.some(b=>b.slot.start<slot.end && b.slot.end>slot.start));
        const remove = free.filter(slot=>slot._count.bookings===0).map(slot=>slot.id);
        const archive = free.filter(slot=>slot._count.bookings>0).map(slot=>slot.id);
        if (remove.length) await tx.slot.deleteMany({where:{profileId:p.id,id:{in:remove}}});
        if (archive.length) await tx.slot.updateMany({where:{profileId:p.id,id:{in:archive}},data:{archivedAt:now}});
        if (free.length) await tx.event.create({data:{name:action}});
    });
    return go('/dashboard');
 }
 else if (action === 'editSlot' || action === 'deleteSlot' || action === 'archiveSlot') {
    if (!p || u.role !== 'PHOTOGRAPHER') throw new AppError('ACCESS_DENIED');
    await db.$transaction(async tx => {
        await tx.$queryRaw`SELECT id FROM "Profile" WHERE id=${p.id} FOR UPDATE`;
        const slot = await tx.slot.findUnique({where:{id}});
        if (!slot) throw new AppError('SLOT_NOT_FOUND');
        if (slot.profileId !== p.id) throw new AppError('ACCESS_DENIED');
        const now = new Date();
        if (slot.archivedAt || slot.start <= now) throw new AppError('SLOT_LOCKED');
        const history = await tx.booking.count({where:{slotId:id}});
        if (action === 'archiveSlot') {
            if (!history || await tx.booking.count({where:{slotId:id, ...activeBookingWhere(now)}})) throw new AppError('SLOT_LOCKED');
        } else if (history) throw new AppError('SLOT_LOCKED');
        if (slot.start.toISOString() !== s('originalStart') || slot.end.toISOString() !== s('originalEnd')) throw new AppError('SLOT_CHANGED');
        if (action === 'archiveSlot') {
            await tx.slot.update({where:{id},data:{archivedAt:new Date()}});
        } else if (action === 'deleteSlot') {
            await tx.slot.delete({where:{id}});
        } else {
            const {start,end}=parseInterval(s('start'),s('end'));
            if (await tx.slot.findFirst({where:{profileId:p.id,archivedAt:null,id:{not:id},start:{lt:end},end:{gt:start}}})) throw new AppError('SLOT_OVERLAP');
            await tx.slot.update({where:{id},data:{start,end}});
        }
        await tx.event.create({data:{name:action}});
    });
    return go('/dashboard');
 }
 else if(action==='photo'&&p){const file=f.get('file');if(!(file instanceof File)||file.size>3000000||file.size<4)throw new AppError('FILE_SIZE');const b=Buffer.from(await file.arrayBuffer());const png=b.length>=45 && b.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])) && b.readUInt32BE(8)===13 && b.subarray(12,16).toString()==='IHDR' && b.readUInt32BE(16)>0 && b.readUInt32BE(20)>0 && b.subarray(-12).equals(Buffer.from([0,0,0,0,73,69,78,68,174,66,96,130]));const jpeg=b.length>=8 && b[0]===255 && b[1]===216 && b[2]===255 && b[3]!==0 && b[3]!==255 && b[b.length-2]===255 && b[b.length-1]===217;const mime=png?'image/png':jpeg?'image/jpeg':null;if(!mime)throw new AppError('FILE_FORMAT');await db.$transaction(async tx=>{await tx.$queryRaw`SELECT id FROM "Profile" WHERE id=${p.id} FOR UPDATE`;const fresh=await tx.profile.findUnique({where:{id:p.id},select:{proUntil:true}});if(!fresh)throw new AppError('ACCESS_DENIED');if(await tx.photo.count({where:{profileId:p.id}})>=(fresh.proUntil&&fresh.proUntil>new Date()?50:15))fail('PHOTO_LIMIT');const last=await tx.photo.aggregate({where:{profileId:p.id},_max:{position:true}});await tx.photo.create({data:{profileId:p.id,bytes:b,mime,position:(last._max.position??-1)+1}});await tx.event.create({data:{name:action}}) });return go('/dashboard')}
 else if ((action==='deletePhoto'||action==='movePhoto')&&p) {
    const direction=action==='movePhoto'?z.enum(['left','right']).parse(s('direction')):null;
    await db.$transaction(async tx=>{
        await tx.$queryRaw`SELECT id FROM "Profile" WHERE id=${p.id} FOR UPDATE`;
        const photos=await tx.photo.findMany({where:{profileId:p.id},select:{id:true,position:true},orderBy:[{position:'asc'},{id:'asc'}]});
        const index=photos.findIndex(photo=>photo.id===id);
        if(index<0) throw new AppError('ACCESS_DENIED');
        if(action==='deletePhoto') {
            await tx.photo.delete({where:{id}});
            photos.splice(index,1);
        } else {
            const target=index+(direction==='left'?-1:1);
            if(target<0||target>=photos.length) return;
            [photos[index],photos[target]]=[photos[target],photos[index]];
        }
        for(const [position,photo] of photos.entries()) {
            if(photo.position!==position) await tx.photo.update({where:{id:photo.id},data:{position}});
        }
        await tx.event.create({data:{name:action}});
    });
    return go('/dashboard');
 }
 else if(action==='book'&&u.role==='CUSTOMER'){await db.$transaction(async tx=>{const [slotId, expectedStart, expectedEnd]=s('slot').split('|');const initial=await tx.slot.findUnique({where:{id:slotId}});if(!initial)throw new AppError('SLOT_UNAVAILABLE');await tx.$queryRaw`SELECT id FROM "Profile" WHERE id=${initial.profileId} FOR UPDATE`;const slot=await tx.slot.findUnique({where:{id:initial.id},include:{profile:true}});if(!slot||slot.archivedAt||!slot.profile.published||slot.start<=new Date()||slot.start.getTime()!==initial.start.getTime()||slot.end.getTime()!==initial.end.getTime()||expectedStart!==slot.start.toISOString()||expectedEnd!==slot.end.toISOString())throw new AppError('SLOT_UNAVAILABLE');const rawService=s('service');const [serviceId,encodedQuote]=rawService.split('|');const service=await tx.service.findFirst({where:{id:serviceId,profileId:slot.profileId,active:true}});if(!service||slot.end.getTime()-slot.start.getTime()<service.minutes*60000)throw new AppError('SERVICE_UNAVAILABLE');const now=new Date();if(slot.start<=now)fail('SLOT_UNAVAILABLE');if(await tx.booking.findFirst({where:{profileId:slot.profileId,AND:[{slot:{start:{lt:slot.end},end:{gt:slot.start}}},activeBookingWhere(now)]}}))fail('SLOT_TAKEN');if(encodedQuote && encodedQuote!==encodeURIComponent(JSON.stringify([service.title,service.price,service.minutes])))fail('SERVICE_CHANGED');const deposit=Math.round(service.price*.25);await tx.booking.create({data:{customerId:u.id,profileId:slot.profileId,serviceId:service.id,slotId:slot.id,price:service.price,serviceTitle:service.title,serviceMinutes:service.minutes,deposit,commission:Math.round(deposit*.2),comment:s('comment').slice(0,1000),expires:new Date(+now+PAYMENT_WINDOW_MS)}});await tx.event.create({data:{name:action}})});return go('/dashboard')}
 
else if (['pay', 'cancel', 'complete', 'review'].includes(action)) {
    await db.$transaction(async tx => {
        const initialBooking = await tx.booking.findUnique({
            where: { id },
            select: { profileId: true }
        });

        if (!initialBooking) {
            throw new AppError('BOOKING_NOT_FOUND');
        }

        await tx.$queryRaw`
            SELECT id FROM "Profile"
            WHERE id = ${initialBooking.profileId}
            FOR UPDATE
        `;

        await tx.$queryRaw`
            SELECT id FROM "Booking"
            WHERE id = ${id}
            FOR UPDATE
        `;

        const b = await tx.booking.findUnique({
            where: { id },
            include: { slot: true }
        });

        if (!b) {
            throw new AppError('BOOKING_NOT_FOUND');
        }

        const customer = u.role === 'CUSTOMER' && b.customerId === u.id;
        const owner = u.role === 'PHOTOGRAPHER' && b.profileId === p?.id;

        if (!customer && !owner) {
            fail('ACCESS_DENIED');
        }

        if (action === 'pay' && !customer) {
            fail('ACCESS_DENIED');
        }

        const now = new Date();
        const status = effectiveStatus(b, now);
        if (action === 'pay' && status === 'EXPIRED') fail('PAYMENT_EXPIRED');
        if (action === 'cancel' && status === 'EXPIRED') fail('BOOKING_EXPIRED');
        if (action === 'pay' && customer && status === 'PENDING') {
            await tx.payment.create({
                data: {
                    bookingId: id,
                    amount: b.deposit,
                    status: 'PAID'
                }
            });

            await tx.booking.update({
                where: { id },
                data: { status: 'CONFIRMED' }
            });
        }

        else if (
            action === 'cancel' &&
            canCancel(b, now)
        ) {
            await tx.payment.updateMany({
                where: { bookingId: id },
                data: { status: 'REFUNDED' }
            });

            await tx.booking.update({
                where: { id },
                data: { status: 'CANCELLED' }
            });
        }

        else if (
            action === 'complete' &&
            owner &&
            b.status === 'CONFIRMED' &&
            b.slot.end <= now
        ) {
            await tx.booking.update({
                where: { id },
                data: { status: 'COMPLETED' }
            });
        }

        else if (
            action === 'review' &&
            customer &&
            b.status === 'COMPLETED'
        ) {
            const existingReview = await tx.review.findUnique({
                where: { bookingId: id }
            });

            if (existingReview) {
                fail('INVALID_ACTION');
            }

            const rating = z.coerce.number()
                .int()
                .min(1)
                .max(5)
                .parse(s('rating'));

            const text = z.string()
                .trim()
                .min(1)
                .max(1000)
                .parse(s('text'));

            await tx.review.create({
                data: {
                    bookingId: id,
                    rating,
                    text
                }
            });
        }

        else {
            fail('INVALID_ACTION');
        }
        await tx.event.create({data:{name:action}});
    });
    return go('/dashboard');
}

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

    if (['slot','editSlot'].includes(action) && error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2004') {
        const detail = String(error.meta?.database_error ?? '');
        if (detail.includes('slot_no_overlap')) return go('/error?reason=SLOT_OVERLAP');
        if (detail.includes('slot_valid_interval')) return go('/error?reason=INVALID_INTERVAL');
    }

    console.error('[API ERROR]', error);

    return go('/error?reason=OPERATION_FAILED');
}


}
