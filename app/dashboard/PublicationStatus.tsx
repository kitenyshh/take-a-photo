
'use client';

import { useState } from 'react';
import Form from './ActionForm';

export default function PublicationStatus({
    published
}: {
    published: boolean;
}) {
    const [confirm, setConfirm] = useState(false);

    return (
        <section className="panel min-w-0 mb-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <h2>Статус профиля</h2>

                <span className={`rounded-full px-3 py-1 text-sm font-medium ${
                    published
                        ? 'bg-green-100 text-green-700'
                        : 'bg-gray-100 text-gray-600'
                }`}>
                    {published ? 'Опубликован' : 'Скрыт'}
                </span>
            </div>

            <p className="text-sm text-gray-500 mt-3 mb-4">
                {published
                    ? 'Ваш профиль отображается в каталоге и доступен заказчикам для бронирования.'
                    : 'Ваш профиль скрыт из каталога. Новые бронирования недоступны.'}
            </p>

            {published ? (
                confirm ? (
                    <div className="rounded-xl border border-red-100 bg-red-50 p-4">
                        <p className="font-semibold mb-2">
                            Скрыть профиль из каталога?
                        </p>

                        <p className="text-sm text-gray-600 mb-3">
                            Новые заказчики не смогут забронировать
                            съёмку. Существующие бронирования,
                            фотографии, услуги и отзывы сохранятся.
                        </p>

                        <Form
                            action="unpublishProfile"
                            successMessage="Профиль скрыт"
                            onSuccess={() => setConfirm(false)}
                            className="mb-0"
                        >
                            <div className="flex flex-wrap gap-2">
                                <button
                                    type="submit"
                                    className="!bg-red-600 !text-white"
                                >
                                    Скрыть профиль
                                </button>

                                <button
                                    type="button"
                                    onClick={() => setConfirm(false)}
                                    className="!bg-white !text-gray-700 border"
                                >
                                    Отмена
                                </button>
                            </div>
                        </Form>
                    </div>
                ) : (
                    <button
                        type="button"
                        onClick={() => setConfirm(true)}
                        className="!bg-white !text-gray-700 border"
                    >
                        Скрыть профиль
                    </button>
                )
            ) : (
                <Form
                    action="publishProfile"
                    successMessage="Профиль опубликован"
                    className="mb-0"
                >
                    <button type="submit">
                        Опубликовать профиль
                    </button>
                </Form>
            )}
        </section>
    );
}
