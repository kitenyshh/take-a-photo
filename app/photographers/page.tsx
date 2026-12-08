
import { db } from '../../lib/db';
import Link from 'next/link';
import { getRating, getReviewLabel } from '../../lib/rating';

export default async function Catalog({
    searchParams
}: {
    searchParams: Promise<{
        q?: string;
        style?: string;
        max?: string;
    }>
}) {
    const q = await searchParams;
    const max = Number(q.max);

    const rows = await db.profile.findMany({
        where: {
            published: true,
            user: {
                name: {
                    contains: q.q || '',
                    mode: 'insensitive'
                }
            },
            style: {
                contains: q.style || '',
                mode: 'insensitive'
            },
            services: {
                some: {
                    active: true,
                    ...(max > 0 ? { price: { lte: max } } : {})
                }
            }
        },
        include: {
            user: {
                select: { name: true }
            },
            photos: {
                select: { id: true },
                take: 1
            },
            services: {
                where: { active: true },
                orderBy: { price: 'asc' },
                take: 1
            },
            bookings: {
                where: {
                    review: {
                        is: { hidden: false }
                    }
                },
                select: {
                    review: {
                        select: {
                            rating: true
                        }
                    }
                }
            }
        },
        take: 60
    });

    return (
        <>
            <h1>Фотографы Москвы</h1>

            <form className="panel grid md:grid-cols-4 gap-3 mb-6">
                <input
                    name="q"
                    placeholder="Имя"
                    defaultValue={q.q}
                />

                <input
                    name="style"
                    placeholder="Стиль"
                    defaultValue={q.style}
                />

                <input
                    name="max"
                    type="number"
                    placeholder="Бюджет до ₽"
                    defaultValue={q.max}
                />

                <button>Найти</button>
            </form>

            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
                {rows.map(p => {
                    const rating = getRating(p.bookings);

                    return (
                        <Link
                            className="panel hover:border-orange-500"
                            key={p.id}
                            href={'/photographers/' + p.id}
                        >
                            {p.photos[0] ? (
                                <img
                                    className="w-full aspect-[4/3] object-cover rounded-xl"
                                    src={'/api/photo/' + p.photos[0].id}
                                    alt="Портфолио"
                                />
                            ) : (
                                <div className="aspect-[4/3] bg-stone-200 rounded-xl" />
                            )}

                            <h2 className="mt-3">
                                {p.user.name}
                            </h2>

                            <div className="flex items-center gap-2 mb-2">
                                {rating.count > 0 ? (
                                    <>
                                        <span className="text-amber-500">
                                            ★
                                        </span>
                                        <span className="font-semibold">
                                            {rating.formatted}
                                        </span>
                                        <span className="muted text-sm">
                                            · {getReviewLabel(rating.count)}
                                        </span>
                                    </>
                                ) : (
                                    <span className="muted text-sm">
                                        ☆ Пока нет отзывов
                                    </span>
                                )}
                            </div>

                            <p>
                                {p.style} · от {p.services[0]?.price} ₽
                            </p>
                        </Link>
                    );
                })}
            </div>

            {!rows.length && (
                <p>Пока нет подходящих фотографов.</p>
            )}
        </>
    );
}
