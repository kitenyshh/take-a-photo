import { activeBookingWhere } from '../../lib/booking';
import { db } from '../../lib/db';
import Link from 'next/link';
import { getRating, getReviewLabel } from '../../lib/rating';
import { fits, hot, score } from '../../lib/ranking';

type Params = Record<string, string | string[] | undefined>;
const param = (x: string | string[] | undefined) => typeof x === 'string' ? x.trim().slice(0, 100) : '';
const matches = (value: string, query: string) => value.toLocaleLowerCase('ru-RU').includes(query.toLocaleLowerCase('ru-RU'));

export default async function Catalog({searchParams}: {searchParams: Promise<Params>}) {
    const params = await searchParams;
    const q = param(params.q), style = param(params.style), rawMax = param(params.max);
    const max = Number(rawMax);
    const invalidBudget = rawMax !== '' && (!Number.isSafeInteger(max) || max <= 0);
    const budget = rawMax && !invalidBudget ? max : null;
    const availability = ['free', 'hot'].includes(param(params.availability)) ? param(params.availability) : '';
    const sort = ['rating', 'price'].includes(param(params.sort)) ? param(params.sort) : 'relevance';
    const now = new Date();
    const rows = await db.profile.findMany({
        where: {published: true, services: {some: {active: true}}},
        select: {
            id: true, style: true, user: {select: {name: true}},
            photos: {select: {id: true}, orderBy: [{position: 'asc'}, {id: 'asc'}], take: 1},
            services: {where: {active: true}, select: {title: true, price: true, minutes: true}},
            slots: {where: {archivedAt: null, start: {gt: now}, bookings: {none: activeBookingWhere(now)}}, select: {start: true, end: true}, orderBy: {start: 'asc'}},
            bookings: {where: {review: {is: {hidden: false}}}, select: {review: {select: {rating: true}}}}
        }
    });
    const ratings = rows.map(p => getRating(p.bookings));
    const count = ratings.reduce((n, r) => n + r.count, 0);
    const prior = count ? ratings.reduce((n, r) => n + (r.average ?? 0) * r.count, 0) / count : 3;
    const ranked = rows.flatMap((p, i) => {
        if (invalidBudget || (style && !matches(p.style, style))) return [];
        const profileMatch = !q || matches(p.user.name, q) || matches(p.style, q);
        const services = p.services.filter(s => (profileMatch || matches(s.title, q)) && (budget === null || s.price <= budget));
        const eligible = services.filter(s => !availability || p.slots.some(slot => fits(slot, s.minutes) && (availability !== 'hot' || hot(slot.start, now))));
        if (!eligible.length) return [];
        const price = Math.min(...eligible.map(s => s.price));
        const slots = p.slots.filter(slot => eligible.some(s => fits(slot, s.minutes)));
        const next = slots[0]?.start ?? null;
        const rating = ratings[i];
        return [{p, price, rating, next, isHot: slots.some(s => hot(s.start, now)), score: score({average: rating.average, count: rating.count, prior, styleMatch: !style || matches(p.style, style), price, budget, next, now})}];
    }).sort((a,b) => (sort === 'price' ? a.price - b.price : sort === 'rating' ? (b.rating.average ?? -1) - (a.rating.average ?? -1) : b.score - a.score) || b.score - a.score || a.p.id.localeCompare(b.p.id));
    return <>
        <h1>Фотографы Москвы</h1>
        <form method="get" className="panel grid md:grid-cols-3 gap-3 mb-6">
            <label>Поиск<input name="q" placeholder="Имя, жанр или услуга" defaultValue={q}/></label>
            <label>Жанр<input name="style" placeholder="Например, портрет" defaultValue={style}/></label>
            <label>Бюджет до, ₽<input name="max" type="number" min="1" step="1" defaultValue={rawMax}/></label>
            <label>Доступность<select name="availability" defaultValue={availability}><option value="">Любая</option><option value="free">Есть свободное время</option><option value="hot">Ближайшие 48 часов</option></select></label>
            <label>Сортировка<select name="sort" defaultValue={sort}><option value="relevance">По релевантности</option><option value="rating">По рейтингу</option><option value="price">По цене</option></select></label>
            <div className="flex items-center gap-3"><button>Найти</button><Link href="/photographers" className="underline">Сбросить</Link></div>
        </form>
        {invalidBudget && <p className="text-red-700 mb-4">Укажите положительный целый бюджет.</p>}
        <p className="muted mb-4">Найдено: {ranked.length}{ranked.length > 60 ? ' · показаны первые 60' : ''}</p>
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {ranked.slice(0,60).map(({p,price,rating,next,isHot}) => <Link className="panel hover:border-orange-500" key={p.id} href={'/photographers/'+p.id}>
                {p.photos[0] ? <img className="w-full aspect-[4/3] object-cover rounded-xl" src={'/api/photo/'+p.photos[0].id} alt="Портфолио"/> : <div className="aspect-[4/3] bg-stone-200 rounded-xl"/>}
                <h2 className="mt-3">{p.user.name}</h2>
                <div className="flex items-center gap-2 mb-2">{rating.count ? <><span className="text-amber-500">★</span><span className="font-semibold">{rating.formatted}</span><span className="muted">· {getReviewLabel(rating.count)}</span></> : <span className="muted">☆ Пока нет отзывов</span>}</div>
                <p>{p.style} · от {price} ₽</p>
                <p className="muted mt-2">{next ? 'Ближайшее время: '+next.toLocaleString('ru-RU',{timeZone:'Europe/Moscow'})+' (МСК)' : 'Нет подходящего свободного времени'}</p>
                {isHot && <span className="inline-block mt-2 rounded-full bg-orange-100 text-orange-800 px-3 py-1 text-xs">Горящий слот</span>}
            </Link>)}
        </div>
        {!ranked.length && <p>Пока нет подходящих фотографов.</p>}
    </>;
}
