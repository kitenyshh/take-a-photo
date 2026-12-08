# Модель данных Take a Photo! (v0.1.6)
![ER-диаграмма](er-diagram.svg)
Типы указаны в нотации Prisma. `?` обозначает nullable.
## Атрибуты

### User
| Поле | Тип | Ограничения |
|---|---|---|
| id | String | PK |
| email | String | UK |
| password | String | — |
| name | String | — |
| role | String | — |
| consentAt | DateTime | — |

### Session
| Поле | Тип | Ограничения |
|---|---|---|
| token | String | PK |
| userId | String | FK |
| expires | DateTime | — |

### Profile
| Поле | Тип | Ограничения |
|---|---|---|
| id | String | PK |
| userId | String | FK UK |
| bio | String | — |
| style | String | — |
| published | Boolean | — |
| proUntil | DateTime? | — |

### Photo
| Поле | Тип | Ограничения |
|---|---|---|
| id | String | PK |
| profileId | String | FK |
| bytes | Bytes | — |
| mime | String | — |
| position | Int | — |

### Service
| Поле | Тип | Ограничения |
|---|---|---|
| id | String | PK |
| profileId | String | FK |
| title | String | — |
| price | Int | — |
| minutes | Int | — |
| active | Boolean | — |

### Slot
| Поле | Тип | Ограничения |
|---|---|---|
| id | String | PK |
| profileId | String | FK |
| start | DateTime | — |
| end | DateTime | — |
| archivedAt | DateTime? | — |

### Booking
| Поле | Тип | Ограничения |
|---|---|---|
| id | String | PK |
| customerId | String | FK |
| profileId | String | FK |
| serviceId | String | FK |
| slotId | String | FK |
| status | String | — |
| price | Int | — |
| serviceTitle | String? | — |
| serviceMinutes | Int? | — |
| deposit | Int | — |
| commission | Int | — |
| comment | String | — |
| expires | DateTime | — |
| created | DateTime | — |

### Payment
| Поле | Тип | Ограничения |
|---|---|---|
| id | String | PK |
| bookingId | String | FK UK |
| amount | Int | — |
| status | String | — |
| test | Boolean | — |

### Review
| Поле | Тип | Ограничения |
|---|---|---|
| id | String | PK |
| bookingId | String | FK UK |
| rating | Int | — |
| text | String | — |
| hidden | Boolean | — |

### Event
| Поле | Тип | Ограничения |
|---|---|---|
| id | String | PK |
| name | String | — |
| created | DateTime | — |

## Связи
| Родитель | Потомок | FK | Кардинальность |
|---|---|---|---|
| User | Session | userId | 1 : 0..N |
| User | Profile | userId | 1 : 0..1 |
| Profile | Photo | profileId | 1 : 0..N |
| Profile | Service | profileId | 1 : 0..N |
| Profile | Slot | profileId | 1 : 0..N |
| User | Booking | customerId | 1 : 0..N |
| Profile | Booking | profileId | 1 : 0..N |
| Service | Booking | serviceId | 1 : 0..N |
| Slot | Booking | slotId | 1 : 0..N |
| Booking | Payment | bookingId | 1 : 0..1 |
| Booking | Review | bookingId | 1 : 0..1 |

## Целостность
- 10 таблиц, 11 внешних ключей. Session.userId имеет ON DELETE CASCADE; остальные обязательные связи используют стандартное поведение Prisma (Restrict).
- Уникальны User.email, Profile.userId, Payment.bookingId, Review.bookingId (помимо PK).
- Индексы Photo(profileId, position) и Slot(profileId, archivedAt, start). Порядок фото не защищён уникальным индексом.
- Дополнительный SQL: slot_valid_interval (end > start), slot_no_overlap (GiST exclusion по profileId и tsrange(start,end,'[)') для неархивных слотов). Эти ограничения не описаны в Prisma Schema.
- Активные бронирования защищены логикой приложения и транзакционной блокировкой Profile, а не отдельным ограничением Booking.
- EXPIRED вычисляется из PENDING; отдельное значение не записывается. Снимки serviceTitle и serviceMinutes допускают NULL.
- Event не связан с другими таблицами. Статусы и роли — String, а не перечисления БД.
- Денежные суммы хранятся целыми рублями; депозит 25%, комиссия 20% депозита с округлением.

Источник: prisma/schema.prisma, lib/booking.ts и app/api/action/route.ts версии 0.1.6; дополнительные SQL-ограничения установлены в TECH-002.
