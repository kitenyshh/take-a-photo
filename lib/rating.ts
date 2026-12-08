
type RatingBooking = {
    review: {
        rating: number;
    } | null;
};

export function getRating(bookings: RatingBooking[]) {
    const ratings = bookings
        .map(b => b.review?.rating)
        .filter((r): r is number => typeof r === 'number');

    const count = ratings.length;

    const average = count > 0
        ? ratings.reduce((sum, rating) => sum + rating, 0) / count
        : null;

    return {
        count,
        average,
        formatted: average === null
            ? null
            : average.toLocaleString('ru-RU', {
                minimumFractionDigits: 1,
                maximumFractionDigits: 1
            })
    };
}

export function getReviewLabel(count: number): string {
    const lastDigit = count % 10;
    const lastTwoDigits = count % 100;

    if (lastTwoDigits >= 11 && lastTwoDigits <= 14) {
        return `${count} отзывов`;
    }

    if (lastDigit === 1) {
        return `${count} отзыв`;
    }

    if (lastDigit >= 2 && lastDigit <= 4) {
        return `${count} отзыва`;
    }

    return `${count} отзывов`;
}
