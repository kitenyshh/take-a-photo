'use client';

import { useState } from 'react';
import SlotForm from './SlotForm';
import ActionForm from './ActionForm';

type SlotStatus =
    | 'free'
    | 'pending'
    | 'confirmed'
    | 'completed'
    | 'past';

type SlotFilter =
    | 'upcoming'
    | 'free'
    | 'past'
    | 'all';

type ScheduleSlot = {
    id: string;
    start: string;
    end: string;
    status: SlotStatus;
    canManage: boolean;
    canArchive: boolean;
};

const TIMEZONE = 'Europe/Moscow';

const STATUSES = {
    free: {
        label: 'Свободен',
        className: 'bg-green-100 text-green-700'
    },
    pending: {
        label: 'Ожидает оплаты',
        className: 'bg-yellow-100 text-yellow-800'
    },
    confirmed: {
        label: 'Забронирован',
        className: 'bg-blue-100 text-blue-700'
    },
    completed: {
        label: 'Завершён',
        className: 'bg-stone-200 text-stone-600'
    },
    past: {
        label: 'Прошёл',
        className: 'bg-stone-100 text-stone-500'
    }
};

const FILTERS: {
    value: SlotFilter;
    label: string;
}[] = [
    { value: 'upcoming', label: 'Предстоящие' },
    { value: 'free', label: 'Свободные' },
    { value: 'past', label: 'Прошедшие' },
    { value: 'all', label: 'Все' }
];

function formatTime(value: string) {
    return new Date(value).toLocaleTimeString('ru-RU', {
        timeZone: TIMEZONE,
        hour: '2-digit',
        minute: '2-digit'
    });
}

function formatDate(value: string) {
    return new Date(value).toLocaleDateString('ru-RU', {
        timeZone: TIMEZONE,
        weekday: 'long',
        day: 'numeric',
        month: 'long',
        year: 'numeric'
    });
}

function getDateKey(value: string) {
    const parts = new Intl.DateTimeFormat('en-GB', {
        timeZone: TIMEZONE,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit'
    }).formatToParts(new Date(value));

    const get = (type: string) =>
        parts.find(part => part.type === type)?.value ?? '';

    return `${get('year')}-${get('month')}-${get('day')}`;
}

function getDuration(start: string, end: string) {
    const minutes = Math.round(
        (new Date(end).getTime() -
            new Date(start).getTime()) / 60000
    );

    const hours = Math.floor(minutes / 60);
    const rest = minutes % 60;

    return [
        hours > 0 ? `${hours} ч` : '',
        rest > 0 ? `${rest} мин` : ''
    ].filter(Boolean).join(' ') || '0 мин';
}

export default function SlotList({
    slots,
    now
}: {
    slots: ScheduleSlot[];
    now: string;
}) {
    const [filter, setFilter] =
        useState<SlotFilter>('upcoming');

    const [editing,setEditing] = useState<string|null>(null);
    const [deleting,setDeleting] = useState<string|null>(null);
    const today = getDateKey(now);
    const [from,setFrom] = useState(today);
    const [to,setTo] = useState(today);
    const [confirmBulk,setConfirmBulk] = useState(false);
    const validRange = Boolean(from && to && from>=today && to>=from && Date.parse(to)-Date.parse(from)<=365*86400000);
    const currentTime = new Date(now).getTime();

    const isUpcoming = (slot: ScheduleSlot) =>
        new Date(slot.end).getTime() > currentTime &&
        slot.status !== 'past' &&
        slot.status !== 'completed';

    const upcoming = slots.filter(isUpcoming);

    const free = upcoming.filter(
        slot => slot.status === 'free'
    );

    const occupied = upcoming.filter(
        slot =>
            slot.status === 'pending' ||
            slot.status === 'confirmed'
    );

    const inRange = slots.filter(slot=>validRange && getDateKey(slot.start)>=from && getDateKey(slot.start)<=to && Date.parse(slot.start)>currentTime);
    const closable = inRange.filter(slot=>slot.status==='free' && (slot.canManage || slot.canArchive));
    const visible = slots
        .filter(slot => {
            if (filter === 'upcoming') {
                return isUpcoming(slot);
            }

            if (filter === 'free') {
                return isUpcoming(slot) &&
                    slot.status === 'free';
            }

            if (filter === 'past') {
                return !isUpcoming(slot);
            }

            return true;
        })
        .sort(
            (a, b) =>
                new Date(a.start).getTime() -
                new Date(b.start).getTime()
        );

    const groups = new Map<string, ScheduleSlot[]>();

    for (const slot of visible) {
        const key = getDateKey(slot.start);

        const group = groups.get(key) ?? [];

        group.push(slot);

        groups.set(key, group);
    }

    return (
        <div className="min-w-0">

            <h2>Моё расписание</h2>

            <div className="grid grid-cols-3 gap-2 mb-4">
                {[
                    {
                        label: 'Предстоящие',
                        value: upcoming.length
                    },
                    {
                        label: 'Свободные',
                        value: free.length
                    },
                    {
                        label: 'Занятые',
                        value: occupied.length
                    }
                ].map(item => (
                    <div
                        key={item.label}
                        className="min-w-0 rounded-xl bg-stone-100 p-3"
                    >
                        <p className="text-xl font-semibold">
                            {item.value}
                        </p>

                        <p className="text-xs text-stone-500 break-words">
                            {item.label}
                        </p>
                    </div>
                ))}
            </div>

            <details className="mb-4 rounded-xl border border-stone-200 p-3">
                <summary className="cursor-pointer font-semibold">Массовое закрытие слотов</summary>
                <ActionForm action="bulkCloseSlots" className="mt-3" successMessage="Период обработан. Расписание обновляется." onSuccess={()=>{setConfirmBulk(false);setEditing(null);setDeleting(null);}}>
                    <p className="text-xs text-stone-500 mb-3">Даты начала слотов, включительно, по Москве. Действующие бронирования сохраняются.</p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <label>С даты<input type="date" name="from" min={today} value={from} required onChange={e=>{setFrom(e.target.value);setConfirmBulk(false);}}/></label>
                        <label>По дату<input type="date" name="to" min={from || today} value={to} required onChange={e=>{setTo(e.target.value);setConfirmBulk(false);}}/></label>
                    </div>
                    <p className="text-sm mt-2">Предварительно: закрыть {closable.length}, сохранить {inRange.length-closable.length}.</p>
                    {!validRange && <p className="text-sm text-red-700">Выберите корректный период (до 366 дней).</p>}
                    {confirmBulk ? <div className="mt-3 space-y-2">
                        <p className="text-sm">Закрыть все свободные слоты периода на момент обработки? История заказов сохранится.</p>
                        <button type="submit" disabled={!validRange || !closable.length} className="!bg-red-700">Подтвердить закрытие</button>
                        <button type="button" onClick={()=>setConfirmBulk(false)} className="ml-2">Отмена</button>
                    </div> : <button type="button" disabled={!validRange || !closable.length} onClick={()=>setConfirmBulk(true)} className="mt-3 disabled:opacity-40">Закрыть свободные слоты</button>}
                </ActionForm>
            </details>
            <div className="flex flex-wrap gap-2 mb-4">
                {FILTERS.map(item => (
                    <button
                        key={item.value}
                        type="button"
                        aria-pressed={filter === item.value}
                        onClick={() => setFilter(item.value)}
                        className={`!px-3 !py-2 !text-xs border ${
                            filter === item.value
                                ? '!bg-stone-900 !text-white border-stone-900'
                                : '!bg-white !text-stone-600 border-stone-300 hover:!bg-stone-100'
                        }`}
                    >
                        {item.label}
                    </button>
                ))}
            </div>

            {visible.length === 0 ? (
                <div className="rounded-xl border border-dashed border-stone-300 p-6 text-center">
                    <p className="font-medium">
                        Нет подходящих слотов
                    </p>

                    <p className="mt-2 text-sm text-stone-500">
                        {filter === 'past'
                            ? 'Здесь появятся прошедшие интервалы.'
                            : 'Добавьте свободное время или измените фильтр.'}
                    </p>
                </div>
            ) : (
                <div
                    className="max-h-[480px] overflow-y-auto overscroll-contain pr-2 space-y-5"
                    role="region"
                    aria-label="Список слотов расписания"
                    tabIndex={0}
                >
                    {Array.from(groups.entries()).map(
                        ([key, group]) => (
                            <div
                                key={key}
                                className="space-y-2"
                            >
                                <h3 className="text-sm font-semibold first-letter:uppercase text-stone-700">
                                    {formatDate(group[0].start)}
                                </h3>

                                {group.map(slot => {
                                    const config =
                                        STATUSES[slot.status];

                                    const crossesMidnight =
                                        getDateKey(slot.start) !==
                                        getDateKey(slot.end);

                                    return (
                                        <article
                                            key={slot.id}
                                            className="rounded-xl border border-stone-200 bg-white p-3"
                                        >
                                            <div className="flex flex-wrap items-start justify-between gap-2">

                                                <div>
                                                    <p className="text-lg font-semibold tabular-nums">
                                                        {formatTime(slot.start)}
                                                        {' — '}
                                                        {formatTime(slot.end)}
                                                    </p>

                                                    <p className="text-xs text-stone-500 mt-1">
                                                        {getDuration(
                                                            slot.start,
                                                            slot.end
                                                        )}
                                                    </p>
                                                </div>

                                                <span
                                                    className={`rounded-full px-2.5 py-1 text-xs font-medium ${config.className}`}
                                                >
                                                    {config.label}
                                                </span>

                                            </div>

                                            {crossesMidnight && (
                                                <p className="mt-2 text-xs text-stone-500">
                                                    Окончание: {formatDate(slot.end)}
                                                </p>
                                            )}

                                            {(slot.status === 'pending' ||
                                                slot.status === 'confirmed') && (
                                                <p className="mt-2 text-xs text-stone-500">
                                                    Интервал занят
                                                </p>
                                            )}
                                            {slot.canManage ? (
                                                <div className="mt-3 border-t pt-3">
                                                    {editing === slot.id ? <SlotForm key={slot.id} today={today} slot={slot} onDone={()=>setEditing(null)}/> : deleting === slot.id ? (
                                                        <ActionForm action="deleteSlot" id={slot.id} onSuccess={()=>setDeleting(null)}>
                                                            <input type="hidden" name="originalStart" value={slot.start}/>
                                                            <input type="hidden" name="originalEnd" value={slot.end}/>
                                                            <p className="text-sm mb-2">Удалить этот слот?</p>
                                                            <div className="flex flex-wrap gap-2"><button type="submit"className="!bg-red-700">Удалить</button><button type="button" onClick={()=>setDeleting(null)}>Отмена</button></div>
                                                        </ActionForm>
                                                    ) : <div className="flex flex-wrap gap-2"><button type="button" className="!text-xs" onClick={()=>{setDeleting(null);setEditing(slot.id)}}>Редактировать</button><button type="button" className="!text-xs !bg-red-50 !text-red-700" onClick={()=>{setEditing(null);setDeleting(slot.id)}}>Удалить</button></div>}
                                                </div>
                                            ) : slot.canArchive ? (
                                                <div className="mt-3 border-t pt-3">
                                                    <p className="text-xs text-stone-500 mb-2">Редактирование недоступно: есть история заказов.</p>
                                                    {deleting === slot.id ? (
                                                        <ActionForm action="archiveSlot" id={slot.id} onSuccess={()=>setDeleting(null)}>
                                                            <input type="hidden" name="originalStart" value={slot.start}/>
                                                            <input type="hidden" name="originalEnd" value={slot.end}/>
                                                            <p className="text-sm mb-2">Убрать слот из расписания? История заказов сохранится.</p>
                                                            <div className="flex flex-wrap gap-2"><button type="submit" className="!bg-red-700">Архивировать</button><button type="button" onClick={()=>setDeleting(null)}>Отмена</button></div>
                                                        </ActionForm>
                                                    ) : <button type="button" className="!text-xs !bg-red-50 !text-red-700" onClick={()=>{setEditing(null);setDeleting(slot.id)}}>Убрать из расписания</button>}
                                                </div>
                                            ) : null}
                                        </article>
                                    );
                                })}
                            </div>
                        )
                    )}
                </div>
            )}

            <p className="mt-3 text-xs text-stone-500">
                Показано: {visible.length} из {slots.length}
            </p>

        </div>
    );
}
