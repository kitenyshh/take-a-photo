'use client';

import { useRef, useState } from 'react';
import type { FormEvent, ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { getErrorInfo } from '../../lib/errors';

type ActionFormProps = {
    action: string;
    id?: string;
    children: ReactNode;
    resetOnSuccess?: boolean;
    successMessage?: string;
    className?: string;
    onSuccess?: () => void;
};

export default function ActionForm({
    action,
    id,
    children,
    resetOnSuccess = false,
    successMessage = 'Изменения сохранены',
    onSuccess,
    className = 'mb-3'
}: ActionFormProps) {
    const router = useRouter();

    const submitting = useRef(false);

    const [pending, setPending] = useState(false);
    const [error, setError] = useState('');
    const [success, setSuccess] = useState('');

    async function handleSubmit(
        event: FormEvent<HTMLFormElement>
    ) {
        event.preventDefault();

        if (submitting.current) return;

        const form = event.currentTarget;
        const formData = new FormData(form);

        submitting.current = true;
        setPending(true);
        setError('');
        setSuccess('');

        try {
            const response = await fetch('/api/action', {
                method: 'POST',
                headers: {
                    Accept: 'application/json'
                },
                body: formData,
                credentials: 'same-origin'
            });

            const contentType =
                response.headers.get('content-type') || '';

            if (!contentType.includes('application/json')) {
                setError(
                    'Не удалось получить ответ сервера. Обновите страницу перед повторной попыткой.'
                );
                return;
            }

            const result = await response.json();

            if (!response.ok || !result.ok) {
                if (response.status === 401) {
                    setError(
                        'Сессия истекла. Войдите в аккаунт в другой вкладке и повторите попытку.'
                    );
                    return;
                }

                const info = getErrorInfo(result.code);

                setError(info.message);
                return;
            }

            if (resetOnSuccess) {
                form.reset();
            }

            setSuccess(successMessage);

            router.refresh();
            onSuccess?.();

        } catch {
            setError(
                'Не удалось подтвердить результат операции. Проверьте соединение и состояние данных перед повторной попыткой.'
            );
        } finally {
            submitting.current = false;
            setPending(false);
        }
    }

    return (
        <form
            action="/api/action"
            method="post"
            encType="multipart/form-data"
            onSubmit={handleSubmit}
            className={className}
            aria-busy={pending}
        >
            <input
                type="hidden"
                name="action"
                value={action}
            />

            {id && (
                <input
                    type="hidden"
                    name="id"
                    value={id}
                />
            )}

            <fieldset
                disabled={pending}
                className="min-w-0 border-0 p-0 disabled:opacity-60"
            >
                {children}
            </fieldset>

            {pending && (
                <p
                    role="status"
                    className="mt-2 text-sm text-stone-500"
                >
                    Выполняется...
                </p>
            )}

            {error && (
                <div
                    role="alert"
                    className="mt-3 rounded-lg bg-red-50 p-3 text-sm text-red-700"
                >
                    {error}
                </div>
            )}

            {success && (
                <div
                    role="status"
                    className="mt-3 rounded-lg bg-green-50 p-3 text-sm text-green-700"
                >
                    {success}
                </div>
            )}
        </form>
    );
}
