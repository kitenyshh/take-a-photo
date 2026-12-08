# 4.1 Руководство программиста по серверной части

## Стек и структура

Next.js 15, React 19, TypeScript, Tailwind CSS, Zod, Prisma 6.19.0, PostgreSQL 16. Модульно организованный монолит. Серверные страницы читают данные через Prisma; изменения выполняются преимущественно через POST /api/action. GET /api/photo/[id] возвращает бинарное изображение.

| Путь | Назначение |
|---|---|
| app/api/action/route.ts | Команды, валидация, права, транзакции |
| app/api/photo/[id]/route.ts | Выдача изображений |
| lib/auth.ts | scrypt, хеширование токенов SHA-256, сессии |
| lib/booking.ts | Эффективные состояния, активность брони |
| lib/ranking.ts | Байесовский рейтинг и релевантность |
| lib/rating.ts | Средняя оценка и форматирование |
| lib/db.ts | Prisma Client |
| prisma/schema.prisma | Десять сущностей |
| prisma/sql/ | Дополнительные ограничения и SQL-тест |
| scripts/ | Тесты, демонстрационный набор, очистка |

См. [архитектуру](architecture.md), [модель данных](data-model.md), [API](api.md), [автомат бронирования](booking-state.md).

## Правила изменений

Рабочая ветка develop, стабильная master. Перед изменением проверить git status; не добавлять .env, резервные копии и персональные данные. При изменении схемы сначала резервная копия, анализ SQL и проверка на отдельной БД. Prisma schema не описывает все SQL-ограничения. Не применять db push к существующей БД без анализа. После изменений проверить `npx prisma validate`, `npx prisma generate`, `npx tsc --noEmit` и `npm run build`.

## Инварианты

Интервалы полуоткрытые [start,end), start < end. PostgreSQL запрещает пересечение неархивных слотов одного профиля. При бронировании блокируется строка Profile; проверяются опубликованность, актуальность слота, услуга, длительность и пересечения активных броней. При изменении брони порядок блокировок Profile → Booking. События ключевых операций записываются в той же транзакции. Не обходить эти правила прямыми записями, кроме контролируемых фикстур.

Депозит round(price*0.25), комиссия round(deposit*0.2). Снимки названия и длительности услуги сохраняются вместе с ценой. PENDING истекает на min(expires,slot.start) или при архивации слота; EXPIRED вычисляется, не сохраняется. Оплата тестовая.

Рейтинг: (vR+10C)/(v+10), где C — среднее видимых отзывов опубликованных профилей с активными услугами (при отсутствии отзывов 3). Веса релевантности 0.35/0.10/0.20/0.20/0.15: скорректированный рейтинг, log1p числа отзывов, соответствие стилю, бюджет, ближайший подходящий слот. Это экспертные параметры, не обученная модель. Горячий слот — строго менее 48 часов и в будущем.

## Тестирование

Запускать HTTP-тесты на отдельной локальной тестовой БД при работающем npm run dev; не на реальных данных. Скрипты создают фикстуры, события QA могут оставаться. Для ranking сервер не нужен. SQL-тест выполняется в транзакции с откатом.

```powershell
npm run test:ranking
$tests = [ordered]@{
 'auth'='ALLOW_AUTH_TESTS'; 'security'='ALLOW_SECURITY_TESTS';
 'booking'='ALLOW_BOOKING_TESTS'; 'slots'='ALLOW_SLOT_TESTS';
 'publication-reviews'='ALLOW_PUBLICATION_REVIEW_TESTS';
 'services'='ALLOW_SERVICE_TESTS'; 'portfolio'='ALLOW_PORTFOLIO_TESTS';
 'bulk-slots'='ALLOW_BULK_SLOT_TESTS'; 'expiry'='ALLOW_EXPIRY_TESTS'
}
foreach ($t in $tests.GetEnumerator()) {
 Set-Item "Env:$($t.Value)" YES
 try { npm run "test:$($t.Key)"; if ($LASTEXITCODE -ne 0) { throw "Failed: $($t.Key)" } }
 finally { Remove-Item "Env:$($t.Value)" -ErrorAction SilentlyContinue }
}
Get-Content -Raw -Encoding UTF8 prisma/sql/test_slot_integrity.sql | docker compose exec -T db psql -U photo -d photo -v ON_ERROR_STOP=1
```

После тестов остановить dev, выполнить npm run build и npm run start; проверить пользовательские сценарии. Не считать успешную сборку доказательством безопасности или производительности.

## Известные ограничения

Нет rate limiting, полноценной проверки декодирования изображений, атрибуции событий, реального эквайринга и фонового обновления просроченных заказов. Legacy-запрос book с одним ID услуги не проверяет снимок условий. Уникальность позиции фото поддерживается приложением, не UNIQUE. Для публикации нужны дополнительные меры защиты.
