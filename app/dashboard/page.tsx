import {user} from '../../lib/auth';import {db} from '../../lib/db';import {redirect} from 'next/navigation';
function Form({action,id,children}:{action:string;id?:string;children:React.ReactNode}){return <form action="/api/action" method="post" className="mb-3"><input type="hidden" name="action" value={action}/>{id&&<input type="hidden" name="id" value={id}/>}{children}</form>}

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
export default async function Dashboard(){const u=await user();if(!u)redirect('/login');const p=u.profile?await db.profile.findUnique({where:{id:u.profile.id},include:{services:true,photos:{select:{id:true}},slots:true}}):null;const now = new Date();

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
});const bookings=await db.booking.findMany({where:p?{profileId:p.id}:{customerId:u.id},include:{slot:true,service:true,review:true,payment:true,profile:{include:{user:{select:{name:true}}}}},orderBy:{created:'desc'}});return <><h1>Привет, {u.name}</h1>{p&&<div className="grid md:grid-cols-2 gap-4 mb-8"><section className="panel"><h2>Профиль</h2><Form action="profile"><textarea name="bio" defaultValue={p.bio}/><input name="style" defaultValue={p.style}/><label className="flex gap-2"><input className="!w-auto" type="checkbox" name="published" defaultChecked={p.published}/>Опубликовать</label><button>Сохранить</button></Form><div className="mt-5 border-t pt-4">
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
        <div className="rounded-xl bg-gray-50 p-4">
            <p className="text-sm text-gray-500">
                До окончания подписки
            </p>

            <p className="text-2xl font-bold my-2">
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
</div></section><section className="panel"><h2>Портфолио</h2><form action="/api/action" method="post" encType="multipart/form-data"><input type="hidden" name="action" value="photo"/><input type="file" name="file" accept="image/jpeg,image/png" required/><button>Загрузить</button></form><div className="grid grid-cols-3 gap-2 mt-3">{p.photos.map(x=><div key={x.id}><img src={'/api/photo/'+x.id} alt="Фото"/><Form action="deletePhoto" id={x.id}><button>Удалить</button></Form></div>)}</div></section><section className="panel"><h2>Услуги</h2>{p.services.map(x=><p key={x.id}>{x.title} — {x.price} ₽</p>)}<Form action="service"><input name="title" placeholder="Название" required/><input name="price" type="number" placeholder="Цена ₽" required/><input name="minutes" type="number" placeholder="Минуты" required/><button>Добавить</button></Form></section><section className="panel"><h2>Календарь (Москва)</h2><Form action="slot"><label>Начало<input type="datetime-local" name="start" required/></label><label>Конец<input type="datetime-local" name="end" required/></label><button>Добавить слот</button></Form>{p.slots.map(x=><p key={x.id}>{x.start.toLocaleString('ru-RU',{timeZone:'Europe/Moscow'})}</p>)}</section></div>}<h2>Бронирования</h2><div className="grid gap-3">{bookings.map(b=><article className="panel" key={b.id}><h2>{b.service.title} · {b.profile.user.name}</h2>
<div className="flex flex-wrap items-center gap-2 my-2">
    <span className="text-sm text-gray-500">
        {b.slot.start.toLocaleString('ru-RU', {
            timeZone: 'Europe/Moscow'
        })}
    </span>

    <BookingStatus
        status={b.status}
        expires={b.expires}
    />
</div>
<p>Стоимость {b.price} ₽ · депозит {b.deposit} ₽ · комиссия {b.commission} ₽</p><p className="muted">{b.comment}</p><div className="flex flex-wrap gap-2 mt-3">{!p&&b.status==='PENDING'&&b.expires>new Date()&&<Form action="pay" id={b.id}><button>Тестовая оплата</button></Form>}{['PENDING','CONFIRMED'].includes(b.status)&&<Form action="cancel" id={b.id}><button>Отменить</button></Form>}{p&&b.status==='CONFIRMED'&&b.slot.end<=new Date()&&<Form action="complete" id={b.id}><button>Завершить</button></Form>}</div>{!p&&b.status==='COMPLETED'&&!b.review&&<Form action="review" id={b.id}><input type="number" name="rating" min={1} max={5} required/><textarea name="text" required placeholder="Отзыв"/><button>Оставить отзыв</button></Form>}</article>)}</div></>}
