
import Link from 'next/link';
import { getErrorInfo } from '../../lib/errors';

export default async function ErrorPage({
    searchParams
}: {
    searchParams: Promise<{
        reason?: string | string[];
    }>;
}) {
    const params = await searchParams;

    const reason =
        typeof params.reason === 'string'
            ? params.reason
            : undefined;

    const error = getErrorInfo(reason);

    const isBookingError = [
        'SLOT_TAKEN',
        'SLOT_UNAVAILABLE',
        'SERVICE_UNAVAILABLE',
        'PAYMENT_EXPIRED'
    ].includes(reason ?? '');

    const isRegisterError = [
        'EMAIL_EXISTS',
        'CONSENT_REQUIRED'
    ].includes(reason ?? '');

    return (
        <div className="max-w-xl mx-auto mt-10">
            <div className="panel text-center">
                <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-orange-100 text-3xl font-bold text-orange-600">
                    !
                </div>

                <h1 className="mb-3">
                    {error.title}
                </h1>

                <p className="text-gray-600 mb-6">
                    {error.message}
                </p>

                <div className="flex flex-col gap-3">
                    {isBookingError && (
                        <Link
                            href="/photographers"
                            className="btn"
                        >
                            Перейти в каталог фотографов
                        </Link>
                    )}

                    {isRegisterError && (
                        <>
                            <Link
                                href="/register"
                                className="btn"
                            >
                                Вернуться к регистрации
                            </Link>

                            <Link
                                href="/login"
                                className="btn"
                            >
                                Войти в аккаунт
                            </Link>
                        </>
                    )}

                    <Link
                        href="/dashboard"
                        className="btn"
                    >
                        Вернуться в личный кабинет
                    </Link>

                    <Link
                        href="/"
                        className="text-sm text-gray-500 underline"
                    >
                        На главную
                    </Link>
                </div>
            </div>
        </div>
    );
}
