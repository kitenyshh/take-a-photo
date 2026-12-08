'use client';

import { useState, useId } from 'react';
import ActionForm from './ActionForm';

const MOSCOW_TIMEZONE = 'Europe/Moscow';

const DURATIONS = [
    { value: '30', label: '30 мин' },
    { value: '60', label: '1 час' },
    { value: '90', label: '1,5 часа' },
    { value: '120', label: '2 часа' },
    { value: '180', label: '3 часа' }
];

function getMoscowDateTime(date: Date) {
    const parts = new Intl.DateTimeFormat('en-GB', {
        timeZone: MOSCOW_TIMEZONE,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        hourCycle: 'h23'
    }).formatToParts(date);

    const get = (type: string) =>
        parts.find(part => part.type === type)?.value ?? '';

    return `${get('year')}-${get('month')}-${get('day')}T${get('hour')}:${get('minute')}`;
}

function formatDate(date: Date) {
    return date.toLocaleDateString('ru-RU', {
        timeZone: MOSCOW_TIMEZONE,
        day: 'numeric',
        month: 'long',
        year: 'numeric'
    });
}

function formatTime(date: Date) {
    return date.toLocaleTimeString('ru-RU', {
        timeZone: MOSCOW_TIMEZONE,
        hour: '2-digit',
        minute: '2-digit'
    });
}

export default function SlotForm({
    today, slot, onDone
}: {
    today: string;
    slot?: {id:string;start:string;end:string};
    onDone?: () => void;
}) {
    const uid = useId();
    const initial = slot ? getMoscowDateTime(new Date(slot.start)) : '';
    const initialMinutes = slot ? String((Date.parse(slot.end)-Date.parse(slot.start))/60000) : '60';
    const [date, setDate] = useState(initial.slice(0,10) || today);
    const [time, setTime] = useState(initial.slice(11));
    const [duration, setDuration] = useState(DURATIONS.some(d=>d.value===initialMinutes)?initialMinutes:'custom');
    const [customDuration, setCustomDuration] = useState(initialMinutes);

    const minutes = Number(
        duration === 'custom'
            ? customDuration
            : duration
    );

    const validDuration =
        Number.isInteger(minutes) &&
        minutes > 0 &&
        minutes <= 1440;

    const startValue =
        date && time ? `${date}T${time}` : '';

    const start = startValue
        ? new Date(`${startValue}+03:00`)
        : null;

    const validStart =
        start !== null &&
        Number.isFinite(start.getTime());

    const end =
        start && validStart && validDuration
            ? new Date(
                start.getTime() + minutes * 60000
            )
            : null;

    const endValue = end
        ? getMoscowDateTime(end)
        : '';

    const crossesMidnight =
        start && end
            ? startValue.slice(0, 10) !== endValue.slice(0, 10)
            : false;

    const canSubmit =
        validStart &&
        validDuration &&
        date >= today;

    return (
        <ActionForm
            action={slot ? "editSlot" : "slot"}
            id={slot?.id}
            onSuccess={onDone}
            successMessage={slot ? "Слот изменён" : "Слот успешно добавлен"}
        >
            <div className="space-y-3">
                {slot && <><input type="hidden" name="originalStart" value={slot.start}/><input type="hidden" name="originalEnd" value={slot.end}/></>}

                <p className="text-sm text-stone-500">
                    Московское время (UTC+3)
                </p>

                <div>
                    <label htmlFor={uid+"-date"}>
                        Дата съёмки
                    </label>

                    <input
                        id={uid+"-date"}
                        type="date"
                        min={today}
                        value={date}
                        onChange={event =>
                            setDate(event.target.value)
                        }
                        required
                    />
                </div>

                <div>
                    <label htmlFor={uid+"-time"}>
                        Время начала
                    </label>

                    <input
                        id={uid+"-time"}
                        type="time"
                        value={time}
                        onChange={event =>
                            setTime(event.target.value)
                        }
                        required
                    />
                </div>

                <div>
                    <p className="text-sm font-medium mb-2">
                        Продолжительность
                    </p>

                    <div className="flex flex-wrap gap-2">
                        {DURATIONS.map(item => (
                            <button
                                key={item.value}
                                type="button"
                                aria-pressed={
                                    duration === item.value
                                }
                                onClick={() =>
                                    setDuration(item.value)
                                }
                                className={`!px-3 !py-2 !text-sm border ${
                                    duration === item.value
                                        ? '!bg-stone-900 !text-white border-stone-900'
                                        : '!bg-white !text-stone-700 border-stone-300 hover:!bg-stone-100'
                                }`}
                            >
                                {item.label}
                            </button>
                        ))}

                        <button
                            type="button"
                            aria-pressed={
                                duration === 'custom'
                            }
                            onClick={() =>
                                setDuration('custom')
                            }
                            className={`!px-3 !py-2 !text-sm border ${
                                duration === 'custom'
                                    ? '!bg-stone-900 !text-white border-stone-900'
                                    : '!bg-white !text-stone-700 border-stone-300 hover:!bg-stone-100'
                            }`}
                        >
                            Другая
                        </button>
                    </div>
                </div>

                {duration === 'custom' && (
                    <div>
                        <label htmlFor={uid+"-duration"}>
                            Продолжительность в минутах
                        </label>

                        <input
                            id={uid+"-duration"}
                            type="number"
                            min={1}
                            max={1440}
                            step={1}
                            value={customDuration}
                            onChange={event =>
                                setCustomDuration(
                                    event.target.value
                                )
                            }
                            required
                        />

                        {!validDuration && (
                            <p className="text-sm text-red-600">
                                Укажите целое число от 1 до 1440.
                            </p>
                        )}
                    </div>
                )}

                {start && end && validStart && (
                    <div className="rounded-xl bg-stone-100 p-4">
                        <p className="text-sm text-stone-500">
                            Итоговый интервал
                        </p>

                        <p className="text-2xl font-semibold my-2">
                            {formatTime(start)} — {formatTime(end)}
                        </p>

                        <p className="text-sm text-stone-600">
                            {formatDate(start)}
                        </p>

                        {crossesMidnight && (
                            <p className="mt-2 text-sm text-orange-700">
                                Окончание: {formatDate(end)},
                                {' '}{formatTime(end)}
                            </p>
                        )}

                        <p className="mt-2 text-sm text-stone-500">
                            Продолжительность: {minutes} мин.
                        </p>
                    </div>
                )}

                <input
                    type="hidden"
                    name="start"
                    value={startValue}
                />

                <input
                    type="hidden"
                    name="end"
                    value={endValue}
                />

                <button
                    type="submit"
                    disabled={!canSubmit}
                    className="w-full disabled:opacity-40 disabled:cursor-not-allowed"
                >
                    {slot ? "Сохранить изменения" : "+ Добавить слот"}
                </button>

                {slot && <button type="button" onClick={onDone} className="!bg-stone-100 !text-stone-700">Отмена</button>}
            </div>
        </ActionForm>
    );
}
