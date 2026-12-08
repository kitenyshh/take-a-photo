'use client';

import { useState } from 'react';
import Form from './ActionForm';

type PortfolioProps = {
    photos: { id: string }[];
    isPro: boolean;
};

export default function Portfolio({
    photos,
    isPro
}: PortfolioProps) {
    const [confirmId, setConfirmId] = useState<string | null>(null);
    const [fileSelected, setFileSelected] = useState(false);

    const limit = isPro ? 50 : 15;
    const count = photos.length;
    const limitReached = count >= limit;
    const progress = Math.min(100, count / limit * 100);

    return (
        <section className="panel min-w-0">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                <h2 className="mb-0">Портфолио</h2>

                <span className="rounded-full bg-stone-100 px-3 py-1 text-sm font-medium text-stone-600">
                    {count} / {limit}
                </span>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] items-start gap-6">
                <div className="min-w-0 rounded-xl border border-dashed border-stone-300 bg-stone-50 p-4">
                    <h3 className="font-semibold mb-1">
                        Добавить фотографию
                    </h3>

                    <p className="text-sm text-stone-500 mb-3">
                        JPEG или PNG · до 3 МБ
                    </p>

                    {limitReached ? (
                        <div className="rounded-lg bg-orange-50 p-3 text-sm text-orange-800">
                            {isPro
                                ? 'Достигнут лимит портфолио. Удалите фотографию, чтобы загрузить новую.'
                                : 'Достигнут лимит тарифа Free. Удалите фотографию или подключите Pro.'}
                        </div>
                    ) : (
                        <Form
                            action="photo"
                            resetOnSuccess
                            successMessage="Фотография успешно загружена"
                            onSuccess={() => setFileSelected(false)}
                            className="mb-0"
                        >
                            <input
                                type="file"
                                name="file"
                                accept="image/jpeg,image/png"
                                required
                                aria-label="Выберите фотографию"
                                onChange={event => {
                                    setFileSelected(
                                        Boolean(event.target.files?.length)
                                    );
                                }}
                                className="min-w-0 text-sm file:mr-3 file:rounded-md file:border-0 file:bg-stone-200 file:px-3 file:py-2 file:text-sm file:font-medium file:text-stone-700"
                            />

                            <button
                                type="submit"
                                disabled={!fileSelected}
                                className="w-full disabled:opacity-40 disabled:cursor-not-allowed"
                            >
                                Загрузить фотографию
                            </button>
                        </Form>
                    )}
                </div>

                <div className="min-w-0 border-t border-stone-200 pt-4 lg:border-t-0 lg:pt-0 lg:border-l lg:pl-6">
                    <h3 className="font-semibold mb-3">Мои фотографии</h3>
                    <p className="text-xs text-stone-500 mb-3">Первая фотография — обложка каталога. Стрелки меняют порядок работ.</p>
                    {count === 0 ? (
                        <div className="rounded-xl border border-dashed border-stone-200 p-6 text-center">
                            <svg
                                viewBox="0 0 24 24"
                                fill="none"
                                stroke="currentColor"
                                strokeWidth="1.5"
                                className="mx-auto mb-3 h-12 w-12 text-stone-300"
                                aria-hidden="true"
                            >
                                <rect
                                    x="3"
                                    y="3"
                                    width="18"
                                    height="18"
                                    rx="3"
                                />
                                <circle cx="8.5" cy="8.5" r="1.5"/>
                                <path d="m21 16-5-5L5 21"/>
                            </svg>

                            <p className="font-medium">
                                В портфолио пока нет фотографий
                            </p>

                            <p className="text-sm text-stone-500 mt-2">
                                Добавьте свои лучшие работы,
                                чтобы познакомить заказчиков
                                с вашим стилем.
                            </p>
                        </div>
                    ) : (
                        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 items-start max-h-[440px] overflow-y-auto p-1">
                            {photos.map((photo, index) => (
                                <article
                                    key={photo.id}
                                    className="min-w-0 overflow-hidden rounded-xl border border-stone-200 bg-white"
                                >
                                    <div className="relative aspect-square overflow-hidden bg-stone-100">
                                        <img
                                            src={'/api/photo/' + photo.id}
                                            alt={`Работа фотографа ${index + 1}`}
                                            loading="lazy"
                                            className="absolute inset-0 block h-full w-full object-cover"
                                        />
                                    </div>

                                    <div className="p-2">
                                        <p className="text-xs font-medium mb-2">№ {index + 1}{index === 0 ? ' · Обложка' : ''}</p>
                                        <div className="grid grid-cols-2 gap-1 mb-2">
                                            {(['left', 'right'] as const).map(direction => (
                                                <Form key={direction} action="movePhoto" id={photo.id} className="mb-0" successMessage="Порядок сохранён">
                                                    <input type="hidden" name="direction" value={direction}/>
                                                    <button type="submit" aria-label={direction === 'left' ? 'Переместить раньше' : 'Переместить позже'} disabled={direction === 'left' ? index === 0 : index === count - 1} className="w-full px-1 py-1 text-sm disabled:opacity-30 disabled:cursor-not-allowed">
                                                        {direction === 'left' ? '←' : '→'}
                                                    </button>
                                                </Form>
                                            ))}
                                        </div>
                                        <button
                                            type="button"
                                            aria-label={`Удалить фотографию ${index + 1}`}
                                            aria-expanded={confirmId === photo.id}
                                            onClick={() => {
                                                setConfirmId(
                                                    confirmId === photo.id
                                                        ? null
                                                        : photo.id
                                                );
                                            }}
                                            className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-white px-2 py-2 text-sm text-red-600 hover:bg-red-50"
                                        >
                                            <svg
                                                viewBox="0 0 24 24"
                                                fill="none"
                                                stroke="currentColor"
                                                strokeWidth="1.7"
                                                className="h-4 w-4 shrink-0"
                                                aria-hidden="true"
                                            >
                                                <path d="M3 6h18M8 6V4h8v2M5 6l1 14h12l1-14M10 10v6M14 10v6"/>
                                            </svg>

                                            Удалить
                                        </button>
                                    </div>
                                </article>
                            ))}
                        </div>
                    )}

                    {confirmId && photos.some(photo => photo.id === confirmId) && (
                        <div className="mt-4 rounded-xl border border-red-200 bg-red-50 p-4">
                            <h3 className="font-semibold text-red-800 mb-2">
                                Удалить фотографию?
                            </h3>

                            <img
                                src={'/api/photo/' + confirmId}
                                alt="Фотография, выбранная для удаления"
                                className="mb-3 h-20 w-20 rounded-lg object-cover"
                            />

                            <p className="text-sm text-red-700 mb-3">
                                Фотография будет удалена из портфолио.
                                Отменить это действие нельзя.
                            </p>

                            <Form
                                key={confirmId}
                                action="deletePhoto"
                                id={confirmId}
                                successMessage="Фотография удалена"
                                onSuccess={() => setConfirmId(null)}
                                className="mb-0"
                            >
                                <div className="flex flex-wrap gap-2">
                                    <button
                                        type="submit"
                                        className="bg-red-600 px-4 py-2 text-sm hover:bg-red-700"
                                    >
                                        Да, удалить
                                    </button>

                                    <button
                                        type="button"
                                        onClick={() => setConfirmId(null)}
                                        className="border border-stone-300 bg-white px-4 py-2 text-sm text-stone-700 hover:bg-stone-100"
                                    >
                                        Отмена
                                    </button>
                                </div>
                            </Form>
                        </div>
                    )}
                </div>
            </div>

            <div className="mt-5 border-t border-stone-200 pt-4">
                <div className="flex flex-wrap items-center justify-between gap-2 text-sm mb-2">
                    <span className="text-stone-500">
                        Использовано фотографий
                    </span>

                    <span className="font-medium">
                        {count} из {limit}
                    </span>
                </div>

                <div
                    role="progressbar"
                    aria-label="Использование лимита портфолио"
                    aria-valuemin={0}
                    aria-valuemax={limit}
                    aria-valuenow={Math.min(count, limit)}
                    className="h-2 w-full overflow-hidden rounded-full bg-stone-200"
                >
                    <div
                        className={`h-full rounded-full transition-all ${
                            limitReached
                                ? 'bg-red-500'
                                : 'bg-orange-500'
                        }`}
                        style={{ width: `${progress}%` }}
                    />
                </div>

                <p className="mt-2 text-xs text-stone-500">
                    {count > limit
                        ? `Лимит превышен на ${count - limit}. Существующие фотографии сохранены.`
                        : limitReached
                            ? 'Свободных мест нет'
                            : `Свободных мест: ${limit - count}`}
                </p>
            </div>
        </section>
    );
}
