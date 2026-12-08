export const ERROR_MESSAGES = {
    INVALID_DATE_RANGE: {title:'Некорректный период',message:'Выберите период от сегодняшней даты до 366 дней включительно.'},
    SLOT_NOT_FOUND: {title:'Слот не найден',message:'Слот больше не существует. Обновите расписание.'},
SLOT_LOCKED: {
    title: 'Изменение недоступно',
    message: 'Слот занят, прошёл, архивирован или имеет ограничения из-за истории заказов.'
},    SLOT_CHANGED: {title:'Слот изменился',message:'Обновите расписание перед повторной попыткой.'},
    SLOT_TAKEN: {
        title: 'Слот уже занят',
        message: 'Выбранное время уже забронировано. Выберите другой свободный слот.'
    },
    SLOT_UNAVAILABLE: {
        title: 'Слот недоступен',
        message: 'Выбранное время больше недоступно. Выберите другой слот.'
    },
    SLOT_OVERLAP: {
        title: 'Пересечение интервалов',
        message: 'Новый слот пересекается с существующим. Измените время начала или окончания.'
    },
    INVALID_INTERVAL: {
        title: 'Некорректный интервал',
        message: 'Начало съёмки должно быть в будущем, а окончание — позже начала.'
    },
    SERVICE_CHANGED: {title:'Услуга изменилась',message:'Обновите страницу и проверьте актуальные условия услуги.'},
    SERVICE_UNAVAILABLE: {
        title: 'Услуга недоступна',
        message: 'Выбранная услуга недоступна или её продолжительность превышает время слота.'
    },
    PHOTO_LIMIT: {
        title: 'Лимит портфолио достигнут',
        message: 'Удалите ненужные фотографии или подключите Pro, если используете бесплатный тариф.'
    },
    FILE_SIZE: {
        title: 'Недопустимый размер файла',
        message: 'Загрузите непустую фотографию размером не более 3 МБ.'
    },
    FILE_FORMAT: {
        title: 'Неподдерживаемый формат',
        message: 'Загрузите фотографию в формате JPEG или PNG.'
    },
    BOOKING_NOT_FOUND: {
        title: 'Бронирование не найдено',
        message: 'Запрошенное бронирование не существует или больше недоступно.'
    },
    ACCESS_DENIED: {
        title: 'Доступ запрещён',
        message: 'У вас нет прав для выполнения этого действия.'
    },
    BOOKING_EXPIRED: {title: 'Срок бронирования истёк', message: 'Просроченное бронирование нельзя отменить. Обновите страницу.'},
    PAYMENT_EXPIRED: {
        title: 'Время оплаты истекло',
        message: 'Оплатить это бронирование больше нельзя. Создайте новое бронирование.'
    },
    EMAIL_EXISTS: {
        title: 'Email уже зарегистрирован',
        message: 'Используйте другой email или войдите в существующий аккаунт.'
    },
    VALIDATION_ERROR: {
        title: 'Некорректные данные',
        message: 'Проверьте правильность заполнения полей и попробуйте снова.'
    },
    CONSENT_REQUIRED: {
        title: 'Необходимо согласие',
        message: 'Для регистрации необходимо предоставить согласие на обработку данных.'
    },
    INVALID_ACTION: {
        title: 'Действие недоступно',
        message: 'Это действие невозможно выполнить в текущем состоянии.'
    },
    OPERATION_FAILED: {
        title: 'Операция не выполнена',
        message: 'Не удалось выполнить операцию. Попробуйте ещё раз позже.'
    }
} as const;

export type ErrorCode = keyof typeof ERROR_MESSAGES;

export class AppError extends Error {
    constructor(public readonly code: ErrorCode) {
        super(code);
        this.name = 'AppError';
    }
}

export function getErrorInfo(code?: string) {
    if (
        code &&
        Object.prototype.hasOwnProperty.call(ERROR_MESSAGES, code)
    ) {
        return ERROR_MESSAGES[code as ErrorCode];
    }

    return ERROR_MESSAGES.OPERATION_FAILED;
}
