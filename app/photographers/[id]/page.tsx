import { db } from '../../../lib/db';
import { notFound } from 'next/navigation';
import { user } from '../../../lib/auth';
import { getRating, getReviewLabel } from '../../../lib/rating';
import StarRating from '../../components/StarRating';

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
                orderBy: [{ position: 'asc' }, { id: 'asc' }],
                select: { id: true }
            },
            services: {
                where: { active: true }
            },
            slots: {
                where: {
                    archivedAt: null,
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


<div className="flex flex-wrap items-center gap-2 mb-3">
    {rating.count > 0 && rating.average !== null ? (
        <>
            <StarRating
                rating={rating.average}
                className="text-2xl"
            />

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


<h2 className="mt-5">Отзывы клиентов</h2>

{rating.count === 0 ? (
    <div className="rounded-xl border border-dashed border-stone-200 p-4 text-center">
        <p className="text-3xl text-stone-300 mb-2">
            ☆
        </p>

        <p className="font-medium">
            Пока нет отзывов
        </p>

        <p className="muted mt-1">
            Здесь появятся отзывы после завершённых фотосессий.
        </p>
    </div>
) : (
    <>
        <div className="flex flex-wrap items-center gap-4 rounded-xl bg-stone-50 p-4 mb-4">
            <span className="text-4xl font-semibold">
                {rating.formatted}
            </span>

            <div>
                <StarRating
                    rating={rating.average ?? 0}
                    className="text-2xl"
                />

                <p className="muted mt-1">
                    {getReviewLabel(rating.count)}
                </p>
            </div>
        </div>

        <div className="space-y-3">
            {p.bookings.map(b => {
                const review = b.review;

                if (!review || review.hidden) return null;

                return (
                    <article
                        key={review.id}
                        className="rounded-xl border border-stone-200 p-4 min-w-0"
                    >
                        <div className="flex items-center gap-3 mb-3">
                            <div
                                aria-hidden="true"
                                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-stone-100 text-stone-600 font-semibold"
                            >
                                З
                            </div>

                            <div>
                                <p className="font-medium">
                                    Заказчик
                                </p>

                                <p className="text-xs text-green-700">
                                    ✓ Подтверждённая съёмка
                                </p>
                            </div>
                        </div>

                        <div className="flex items-center gap-2 mb-3">
                            <StarRating
                                rating={review.rating}
                                className="text-xl"
                            />

                            <span className="text-sm font-medium">
                                {review.rating}/5
                            </span>
                        </div>

                        <p className="text-sm leading-relaxed whitespace-pre-wrap break-words">
                            {review.text}
                        </p>
                    </article>
                );
            })}
        </div>
    </>
)}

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
                                        <option key={x.id} value={`${x.id}|${encodeURIComponent(JSON.stringify([x.title,x.price,x.minutes]))}`}>
                                            {x.title} — {x.price} ₽
                                        </option>
                                    ))}
                                </select>
                            </label>

                            <label>
                                Время (Москва)
                                <select name="slot">
                                    {p.slots.map(x => (
                                        <option
                                        key={x.id}
                                        value={`${x.id}|${x.start.toISOString()}|${x.end.toISOString()}`}>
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
