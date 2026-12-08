
'use client';

import { useState } from 'react';
import Form from './ActionForm';

const descriptions = [
    'Выберите оценку',
    'Очень плохо',
    'Плохо',
    'Нормально',
    'Хорошо',
    'Отлично'
];

const MAX_LENGTH = 1000;

export default function ReviewForm({
    bookingId
}: {
    bookingId: string;
}) {
    const [rating, setRating] = useState(0);
    const [hover, setHover] = useState(0);
    const [text, setText] = useState('');
    const [submitted, setSubmitted] = useState(false);

    const displayedRating = hover || rating;
    const canSubmit = rating > 0 && text.trim().length > 0;

    if (submitted) {
        return (
            <div
                role="status"
                className="mt-4 rounded-xl bg-green-50 p-4 text-green-700"
            >
                Спасибо! Ваш отзыв опубликован.
            </div>
        );
    }

    return (
        <div className="mt-4 rounded-xl border border-stone-200 bg-stone-50 p-4">
            <h3 className="font-semibold text-lg mb-1">
                Как прошла ваша фотосессия?
            </h3>

            <p className="text-sm text-stone-500 mb-4">
                Оцените работу фотографа и поделитесь впечатлениями.
            </p>

            <Form
                action="review"
                id={bookingId}
                successMessage="Отзыв успешно опубликован"
                onSuccess={() => setSubmitted(true)}
                className="mb-0"
            >
                <div
                    role="radiogroup"
                    aria-label="Оценка фотографа"
                    className="flex flex-wrap items-center gap-1"
                    onMouseLeave={() => setHover(0)}
                >
                    {[1, 2, 3, 4, 5].map(star => (
                        <label
                            key={star}
                            className="relative cursor-pointer"
                            onMouseEnter={() => setHover(star)}
                        >
                            <input
                                type="radio"
                                name="rating"
                                value={star}
                                checked={rating === star}
                                onChange={() => setRating(star)}
                                required
                                className="peer sr-only"
                                aria-label={`${star} из 5 — ${descriptions[star]}`}
                            />

                            <span
                                aria-hidden="true"
                                className={`flex h-11 w-11 items-center justify-center rounded-lg text-4xl transition-colors peer-focus-visible:ring-2 peer-focus-visible:ring-amber-500 ${
                                    star <= displayedRating
                                        ? 'text-amber-500'
                                        : 'text-stone-300'
                                }`}
                            >
                                ★
                            </span>
                        </label>
                    ))}
                </div>

                <p
                    className="text-sm font-medium mt-2 mb-4"
                    aria-live="polite"
                >
                    {displayedRating > 0
                        ? `${displayedRating}/5 — ${descriptions[displayedRating]}`
                        : descriptions[0]}
                </p>

                <label htmlFor={`review-${bookingId}`}>
                    Ваш отзыв
                </label>

                <textarea
                    id={`review-${bookingId}`}
                    name="text"
                    value={text}
                    onChange={event => setText(event.target.value)}
                    maxLength={MAX_LENGTH}
                    rows={4}
                    required
                    placeholder="Расскажите, как прошла съёмка, понравился ли результат и работа фотографа..."
                    className="resize-y"
                />

                <div className="flex flex-wrap justify-between gap-2 text-xs text-stone-500 mb-4">
                    <span>
                        Отзыв будет виден в профиле фотографа
                    </span>

                    <span>
                        {text.length}/{MAX_LENGTH}
                    </span>
                </div>

                <button
                    type="submit"
                    disabled={!canSubmit}
                    className="disabled:opacity-40 disabled:cursor-not-allowed"
                >
                    Опубликовать отзыв
                </button>
            </Form>
        </div>
    );
}
