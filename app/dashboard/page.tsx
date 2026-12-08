import {user} from '../../lib/auth';
import {db} from '../../lib/db';
import {redirect} from 'next/navigation';
import SlotForm from './SlotForm';
import SlotList from './SlotList';
import Form from './ActionForm';
import PublicationStatus from './PublicationStatus';
import ReviewForm from './ReviewForm';
import StarRating from '../components/StarRating';
import Portfolio from './Portfolio';

function BookingStatus({
    status,
    expires
}: {
    status: string;
    expires: Date;
}) {
    const currentStatus =
        status === 'PENDING' && expires <= new Date()
            ? 'EXPIRED'
            : status;

    const statuses: Record<
        string,
        { label: string; className: string }
    > = {
        PENDING: {
            label: 'Ожидает оплаты',
            className: 'bg-yellow-100 text-yellow-800'
        },
        CONFIRMED: {
            label: 'Подтверждено',
            className: 'bg-green-100 text-green-700'
        },
        CANCELLED: {
            label: 'Отменено',
            className: 'bg-red-100 text-red-700'
        },
        COMPLETED: {
            label: 'Съёмка завершена',
            className: 'bg-blue-100 text-blue-700'
        },
        EXPIRED: {
            label: 'Время оплаты истекло',
            className: 'bg-gray-200 text-gray-600'
        }
    };

    const config = statuses[currentStatus] ?? {
        label: 'Неизвестный статус',
        className: 'bg-gray-100 text-gray-600'
    };

    return (
        <span
            className={`inline-flex rounded-full px-3 py-1 text-xs font-medium ${config.className}`}
        >
            {config.label}
        </span>
    );
}
export default async function Dashboard() {
    const u = await user();
    if (!u) redirect('/login');
    const p = u.profile ? await db.profile.findUnique({
        where: { id: u.profile.id },
        include: { services: true, photos: { select: { id: true } }, slots: { where: { archivedAt: null } } }
    }) : null;
    const now = new Date();
    const moscowToday = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Europe/Moscow',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit'
    }).format(now);

    const proUntil = p?.proUntil ?? null;

    const isPro = proUntil !== null && proUntil > now;

    const proExpired = proUntil !== null && proUntil <= now;

    const proDaysLeft = proUntil
        ? Math.max(
            0,
            Math.ceil(
                (proUntil.getTime() - now.getTime()) / 86400000
            )
        )
        : 0;

    const proProgress = Math.min(100, proDaysLeft / 30 * 100);

    const proDate = proUntil?.toLocaleDateString('ru-RU', {
        timeZone: 'Europe/Moscow'
    });
    const bookings = await db.booking.findMany({
        where: p ? { profileId: p.id } : { customerId: u.id },
        include: { slot: true, service: true, review: true, payment: true, profile: { include: { user: { select: { name: true } } } } },
        orderBy: { created: 'desc' }
    });
    const scheduleSlots = (p?.slots ?? []).map(slot => {
        const relatedBookings = bookings.filter(booking =>
            booking.slot.start < slot.end &&
            booking.slot.end > slot.start
        );

        const hasConfirmed = relatedBookings.some(
            booking => booking.status === 'CONFIRMED'
        );

        const hasPending = relatedBookings.some(
            booking =>
                booking.status === 'PENDING' &&
                booking.expires > now &&
                booking.slot.start > now
        );

        const hasCompleted = relatedBookings.some(
            booking =>
                booking.slotId === slot.id &&
                booking.status === 'COMPLETED'
        );

        const status =
            hasConfirmed
                ? 'confirmed' as const
                : hasPending && slot.start > now
                    ? 'pending' as const
                    : hasCompleted
                        ? 'completed' as const
                        : slot.start <= now
                            ? 'past' as const
                            : 'free' as const;

        return {
            id: slot.id,
            start: slot.start.toISOString(),
            end: slot.end.toISOString(),
            status,
            canManage: status === 'free' && !bookings.some(b => b.slotId === slot.id),
            canArchive: status === 'free' && bookings.some(b => b.slotId === slot.id)
        };
    });

    return (
        <>
            <h1>Привет, {u.name}</h1>
            {p && (
                <PublicationStatus published={p.published}/>
            )}
            {p && (
                <div className="grid grid-cols-1 md:grid-cols-2 items-stretch gap-4 mb-8">
                    <section className="panel min-w-0">
                        <h2>Профиль</h2>
                        <Form action="profile" successMessage="Профиль успешно сохранён">
                            <textarea name="bio" defaultValue={p.bio}/>
                            <input name="style" defaultValue={p.style}/>
                            <button>Сохранить</button>
                        </Form>
                    </section>

                    <section className="panel min-w-0">
                        <div className="flex items-center justify-between mb-3">
                                <h2>Тариф {isPro ? 'Pro' : 'Free'}</h2>

                                {isPro ? (
                                    <span className="rounded-full bg-green-100 px-3 py-1 text-sm text-green-700">
                                        Активен
                                    </span>
                                ) : proExpired ? (
                                    <span className="rounded-full bg-orange-100 px-3 py-1 text-sm text-orange-700">
                                        Истёк
                                    </span>
                                ) : (
                                    <span className="rounded-full bg-gray-100 px-3 py-1 text-sm text-gray-600">
                                        Бесплатный
                                    </span>
                                )}
                            </div>

                            {isPro ? (
                                <div className="rounded-xl bg-gray-50 p-3">
                                    <p className="text-sm text-gray-500">
                                        До окончания подписки
                                    </p>

                                    <p className="text-xl font-semibold my-2">
                                        Осталось дней: {proDaysLeft}
                                    </p>

                                    <div className="h-2 w-full rounded-full bg-gray-200 overflow-hidden">
                                        <div
                                            className="h-full rounded-full bg-orange-500"
                                            style={{ width: `${proProgress}%` }}
                                        />
                                    </div>

                                    <p className="text-sm text-gray-500 mt-3">
                                        Действует до {proDate}
                                    </p>

                                    <p className="mt-3 text-green-700 font-medium">
                                        Подписка уже подключена
                                    </p>
                                </div>
                            ) : (
                                <>
                                    {proExpired && (
                                        <p className="text-sm text-orange-700 mb-3">
                                            Срок подписки истёк. Продлите Pro,
                                            чтобы восстановить его возможности.
                                        </p>
                                    )}

                                    <p className="text-2xl font-bold">
                                        399 ₽
                                        <span className="text-sm font-normal text-gray-500">
                                            {' '}/ месяц
                                        </span>
                                    </p>

                                    <div className="my-3 space-y-1 text-sm">
                                        <p>✓ До 50 фотографий в портфолио</p>
                                        <p>✓ Доступ к тарифу на 30 дней</p>
                                    </div>

                                    <Form action="pro">
                                        <button>
                                            {proExpired
                                                ? 'Тестовое продление Pro — 399 ₽'
                                                : 'Тестовое подключение Pro — 399 ₽'}
                                        </button>
                                    </Form>
                                </>
                            )}

                            <p className="text-sm text-gray-500 mt-3">
                                Фотографий в портфолио: {p.photos.length} / {isPro ? 50 : 15}
                            </p>
                    </section>

                    <section className="panel min-w-0 md:col-span-2">
                        <h2>Услуги</h2>
                        {p.services.map(x => (
                            <p key={x.id}>{x.title} — {x.price} ₽</p>
                        ))}
                        <Form action="service" resetOnSuccess successMessage="Услуга успешно добавлена" className="mb-0">
                            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                                <input name="title" placeholder="Название" required/>
                                <input name="price" type="number" placeholder="Цена ₽" required/>
                                <input name="minutes" type="number" placeholder="Минуты" required/>
                            </div>
                            <button>Добавить</button>
                        </Form>
                    </section>

                    <div className="min-w-0 md:col-span-2">
                        <Portfolio photos={p.photos} isPro={isPro}/>
                    </div>
                </div>
            )}
            {p && (
                <section className="panel min-w-0 mb-8">
                    <h2>Управление расписанием</h2>
                    <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] items-start gap-6 mt-4">
                        <div className="min-w-0">
                            <h3 className="font-semibold mb-3">Добавить слот</h3>
                            <SlotForm today={moscowToday}/>
                        </div>
                        <div className="min-w-0 border-t border-stone-200 pt-4 lg:border-t-0 lg:pt-0 lg:border-l lg:pl-6">
                            <SlotList slots={scheduleSlots} now={now.toISOString()}/>
                        </div>
                    </div>
                </section>
            )}
            <h2>Бронирования</h2>
            <div className="grid gap-3">
                {bookings.map(b => (
                    <article className="panel" key={b.id}>
                        <h2>{b.service.title} · {b.profile.user.name}</h2>
                        <div className="flex flex-wrap items-center gap-2 my-2">
                            <span className="text-sm text-gray-500">
                                {b.slot.start.toLocaleString('ru-RU', { timeZone: 'Europe/Moscow' })}
                            </span>
                            <BookingStatus status={b.status} expires={b.expires}/>
                        </div>
                        <p>Стоимость {b.price} ₽ · депозит {b.deposit} ₽ · комиссия {b.commission} ₽</p>
                        <p className="muted">{b.comment}</p>
                        <div className="flex flex-wrap gap-2 mt-3">
                            {!p && b.status === 'PENDING' && b.expires > new Date() && (
                                <Form action="pay" id={b.id}><button>Тестовая оплата</button></Form>
                            )}
                            {['PENDING', 'CONFIRMED'].includes(b.status) && (
                                <Form action="cancel" id={b.id}><button>Отменить</button></Form>
                            )}
                            {p && b.status === 'CONFIRMED' && b.slot.end <= new Date() && (
                                <Form action="complete" id={b.id}><button>Завершить</button></Form>
                            )}
                        </div>

                        {!p && b.status === 'COMPLETED' && !b.review && (
                            <ReviewForm bookingId={b.id}/>
                        )}

                        {b.review && !b.review.hidden && (
                            <div className="mt-4 rounded-xl border border-stone-200 bg-stone-50 p-4">
                                <h3 className="font-semibold mb-2">
                                    {p ? 'Отзыв заказчика' : 'Ваш отзыв'}
                                </h3>

                                <div className="flex items-center gap-2 mb-2">
                                    <StarRating
                                        rating={b.review.rating}
                                        className="text-xl"
                                    />

                                    <span className="text-sm font-medium">
                                        {b.review.rating}/5
                                    </span>
                                </div>

                                <p className="text-sm whitespace-pre-wrap break-words">
                                    {b.review.text}
                                </p>

                                {!p && (
                                    <p className="text-xs text-green-700 mt-3">
                                        ✓ Отзыв опубликован
                                    </p>
                                )}
                            </div>
                        )}

                        {b.review?.hidden && !p && (
                            <p className="mt-3 text-sm text-stone-500">
                                Ваш отзыв скрыт из публичного профиля.
                            </p>
                        )}

                    </article>
                ))}
            </div>
        </>
    );
}
