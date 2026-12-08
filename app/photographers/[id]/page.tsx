
import { db } from '../../../lib/db';
import { notFound } from 'next/navigation';
import { user } from '../../../lib/auth';
import { getRating, getReviewLabel } from '../../../lib/rating';

export default async function Profile({
    params
}: {
    params: Promise<{ id: string }>
}) {
    const { id } = await params;

    const p = await db.profile.findUnique({
        where: { id },
        include: {
            user: {
                select: { name: true }
            },
            photos: {
                select: { id: true }
            },
            services: {
                where: { active: true }
            },
            slots: {
                where: {
                    start: { gt: new Date() },
                    bookings: {
                        none: {
                            OR: [
                                { status: 'CONFIRMED' },
                                {
                                    status: 'PENDING',
                                    expires: { gt: new Date() }
                                }
                            ]
                        }
                    }
                },
                orderBy: { start: 'asc' }
            },
            bookings: {
                where: {
                    review: {
                        is: { hidden: false }
                    }
                },
                include: {
                    review: true
                }
            }
        }
    });

    if (!p?.published) notFound();

    const u = await user();
    const rating = getRating(p.bookings);

    return (
        <>
            <h1>{p.user.name}</h1>

            <div className="flex items-center gap-2 mb-3">
                {rating.count > 0 ? (
                    <>
                        <span className="text-amber-500 text-xl">
                            ★
                        </span>
                        <span className="font-semibold text-lg">
                            {rating.formatted}
                        </span>
                        <span className="muted">
                            · {getReviewLabel(rating.count)}
                        </span>
                    </>
                ) : (
                    <span className="muted">
                        ☆ Пока нет отзывов
                    </span>
                )}
            </div>

            <p className="mb-5">
                {p.style} · {p.bio}
            </p>

            <div className="grid grid-cols-2 md:grid-cols-3 gap-3 mb-6">
                {p.photos.map(x => (
                    <img
                        key={x.id}
                        src={'/api/photo/' + x.id}
                        alt="Работа фотографа"
                        className="rounded-xl aspect-square object-cover w-full"
                    />
                ))}
            </div>

            <div className="grid md:grid-cols-2 gap-5">
                <section className="panel">
                    <h2>Услуги</h2>

                    {p.services.map(x => (
                        <p key={x.id}>
                            {x.title} · {x.price} ₽ · {x.minutes} мин.
                        </p>
                    ))}

                    <h2 className="mt-5">Отзывы</h2>

                    {p.bookings.length === 0 && (
                        <p className="muted">
                            Пока нет отзывов.
                        </p>
                    )}

                    {p.bookings.map(b => (
                        <p key={b.id}>
                            {b.review?.rating}/5 — {b.review?.text}
                        </p>
                    ))}
                </section>

                <section className="panel">
                    <h2>Бронирование</h2>

                    {u?.role === 'CUSTOMER'
                        && p.slots.length > 0
                        && p.services.length > 0 ? (
                        <form action="/api/action" method="post">
                            <input
                                type="hidden"
                                name="action"
                                value="book"
                            />

                            <label>
                                Услуга
                                <select name="service">
                                    {p.services.map(x => (
                                        <option key={x.id} value={x.id}>
                                            {x.title} — {x.price} ₽
                                        </option>
                                    ))}
                                </select>
                            </label>

                            <label>
                                Время (Москва)
                                <select name="slot">
                                    {p.slots.map(x => (
                                        <option key={x.id} value={x.id}>
                                            {x.start.toLocaleString('ru-RU', {
                                                timeZone: 'Europe/Moscow'
                                            })}
                                        </option>
                                    ))}
                                </select>
                            </label>

                            <textarea
                                name="comment"
                                placeholder="Пожелания"
                            />

                            <p className="muted mb-3">
                                Депозит 25%, тестовая оплата.
                                Отмена — полный тестовый возврат.
                            </p>

                            <button>Забронировать</button>
                        </form>
                    ) : (
                        <p>
                            Для бронирования войдите как заказчик.
                            Доступных слотов: {p.slots.length}.
                        </p>
                    )}
                </section>
            </div>
        </>
    );
}
