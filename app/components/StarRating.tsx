
export default function StarRating({
    rating,
    className = ''
}: {
    rating: number;
    className?: string;
}) {
    const value = Number.isFinite(rating)
        ? Math.max(0, Math.min(5, rating))
        : 0;

    return (
        <span
            className={`inline-flex items-center gap-0.5 ${className}`}
            role="img"
            aria-label={`Оценка ${value.toLocaleString('ru-RU', {
                maximumFractionDigits: 1
            })} из 5`}
        >
            {[1, 2, 3, 4, 5].map(star => {
                const fill = Math.max(
                    0,
                    Math.min(1, value - star + 1)
                ) * 100;

                return (
                    <span
                        key={star}
                        className="relative inline-block leading-none"
                        aria-hidden="true"
                    >
                        <span className="text-stone-300">★</span>

                        <span
                            className="absolute inset-y-0 left-0 overflow-hidden whitespace-nowrap text-amber-500"
                            style={{ width: `${fill}%` }}
                        >
                            ★
                        </span>
                    </span>
                );
            })}
        </span>
    );
}
