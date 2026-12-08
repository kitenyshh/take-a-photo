# Take a Photo! — HTTP API v0.1.6

Источник: TECH-005-source.txt, app/api/action/route.ts, app/api/photo/[id]/route.ts, lib/auth.ts, lib/booking.ts. Спецификация фактической реализации, не проект будущего REST API.

## Протокол

Локальный origin: http://localhost:3000 (или APP_ORIGIN). POST /api/action требует точного совпадения Origin; иначе 403 Forbidden (текст). Тело: multipart/form-data или application/x-www-form-urlencoded, не JSON. Поле action обязательно; строковые поля не принимают File. Accept: application/json включает JSON-режим. Успех 200 {"ok":true}; ошибка {"ok":false,"code":"..."}. Без JSON-режима — 303 на /dashboard, /, /login или /error?reason=CODE. Идентификаторы созданных объектов не возвращаются.

Сессия: cookie photo_session, HttpOnly, SameSite=Lax, Path=/, срок 7 дней, Secure при APP_ORIGIN с https:. В БД SHA-256 токена; пароль scrypt с солью. Неавторизованный запрос защищённой команды: 401 ACCESS_DENIED в JSON-режиме. Неверный логин также 401 ACCESS_DENIED. Logout доступен без сессии.

## Команды (24)

| action | Доступ | Поля кроме action | Правила |
|---|---|---|---|
| register | публичный | email,password,name,role,consent | email до 254, пароль 10–128, имя после trim 2–80, CUSTOMER/PHOTOGRAPHER, consent=on; создаёт сессию |
| login | публичный | email,password | email в нижний регистр; проверка пароля, замена текущей сессии |
| logout | публичный | — | удаление текущей сессии и cookie |
| profile | фотограф | bio,style | bio до 2000, style 1–80 |
| publishProfile | фотограф | — | published=true; повтор безопасен |
| unpublishProfile | фотограф | — | published=false; повтор безопасен |
| service | фотограф | title,price,minutes | title после trim 2–100, целая цена 100–1000000, целые минуты 15–480 |
| editService | владелец | id,title,price,minutes | те же пределы; сохраняет исторические снимки |
| activateService | владелец | id | active=true |
| deactivateService | владелец | id | active=false |
| slot | фотограф | start,end | YYYY-MM-DDTHH:mm, Москва UTC+3; начало в будущем, конец позже, максимум 24 часа, без пересечения |
| editSlot | владелец | id,originalStart,originalEnd,start,end | исходные даты ISO UTC; будущий неархивный слот без истории; проверка пересечений |
| deleteSlot | владелец | id,originalStart,originalEnd | будущий неархивный слот без истории |
| archiveSlot | владелец | id,originalStart,originalEnd | будущий неархивный слот с историей, без активной брони на этом слоте |
| bulkCloseSlots | фотограф | from,to | YYYY-MM-DD, Москва, обе даты включены, максимум 366 дней, не ранее сегодня; удаляет свободные без истории, архивирует с историей, сохраняет пересекающиеся активные брони |
| photo | фотограф | file | multipart; 4–3000000 байт, JPEG/PNG по сигнатурам и структуре; лимит 15/50 |
| deletePhoto | владелец | id | удаляет и переупорядочивает |
| movePhoto | владелец | id,direction | left/right, на границе без изменений |
| pro | фотограф | — | тестовая активация на 30 дней; активная подписка не продлевается |
| book | заказчик | slot,service,comment (необязательно) | токены ниже; опубликованный профиль, активная услуга, будущий свободный слот достаточной длительности; comment обрезается до 1000 |
| pay | заказчик брони | id | эффективный PENDING → CONFIRMED, тестовый PAID |
| cancel | участник брони | id | эффективный PENDING/CONFIRMED → CANCELLED; существующий платёж REFUNDED |
| complete | фотограф брони | id | CONFIRMED и конец слота <= now → COMPLETED |
| review | заказчик брони | id,rating,text | COMPLETED, один отзыв, целая оценка 1–5, текст после trim 1–1000 |

## Бронирование

`slot = id + '|' + start.toISOString() + '|' + end.toISOString()`.
`service = id + '|' + encodeURIComponent(JSON.stringify([title,price,minutes]))`.
В текущем API также принимается service без снимка (legacy); тогда проверка изменения предложения не выполняется. Цена всегда берётся с сервера. Депозит round(price*0.25), комиссия round(deposit*0.2). Срок оплаты 15 минут, эффективная граница — минимум срока и начала слота. EXPIRED вычисляется, не сохраняется. Блокировка Profile и транзакция защищают от конкурентного бронирования через приложение.

## Ошибки

| HTTP | code |
|---|---|
| 401 | ACCESS_DENIED (нет сессии / неверный логин) |
| 403 | ACCESS_DENIED (нет прав); Forbidden (Origin, не JSON) |
| 404 | BOOKING_NOT_FOUND, SLOT_NOT_FOUND |
| 409 | SLOT_LOCKED, SLOT_CHANGED, SERVICE_CHANGED, SLOT_TAKEN, SLOT_OVERLAP, EMAIL_EXISTS |
| 400 | VALIDATION_ERROR, CONSENT_REQUIRED, INVALID_INTERVAL, INVALID_DATE_RANGE, FILE_SIZE, FILE_FORMAT, PHOTO_LIMIT, SLOT_UNAVAILABLE, SERVICE_UNAVAILABLE, PAYMENT_EXPIRED, BOOKING_EXPIRED, INVALID_ACTION |
| 500 | OPERATION_FAILED |

Zod и ошибки разбора формы дают VALIDATION_ERROR. Неизвестная команда после авторизации — INVALID_ACTION. Таблица отражает коды, наблюдаемые в обработчике, а не все возможные ошибки инфраструктуры.

## GET /api/photo/[id]

Параметр пути id. 200: бинарное содержимое, Content-Type из Photo.mime, X-Content-Type-Options: nosniff, Cache-Control: private, no-store. 404 с пустым телом при отсутствии фото или неопубликованном профиле, если запрашивающий не владелец. Опубликованные фото доступны без сессии.

## Пример (PowerShell)

```powershell
$origin = 'http://localhost:3000'
$headers = @{ Origin = $origin; Accept = 'application/json' }
Invoke-RestMethod -Uri "$origin/api/action" -Method Post -Headers $headers -Body @{action='login';email='demo-client-1@example.invalid';password=$env:DEMO_PASSWORD} -SessionVariable session
Invoke-RestMethod -Uri "$origin/api/action" -Method Post -Headers $headers -Body @{action='logout'} -WebSession $session
```

## Границы

Каталог и страницы читают данные серверными компонентами, отдельного JSON API каталога нет. Нет реального эквайринга, webhook, публичного API-токена, отдельного API модерации, автоматического обновления статуса по таймеру. Проверка сигнатуры фото не является полным декодированием. Документация статическая, не заменяет тестирование API.
