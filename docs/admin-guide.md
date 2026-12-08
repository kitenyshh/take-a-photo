# 4.2 Руководство системного администратора по развёртыванию и сопровождению

## Окружение

Локальная конфигурация Windows, Node.js 24, npm, Docker Compose, PostgreSQL 16. Приложение на хосте, БД в контейнере db. Порт 127.0.0.1:15432 → 5432, том pgdata. Не открывать БД и приложение в интернет. Для новой установки см. [README](../README.md). На существующем томе изменение DB_PASSWORD не меняет пароль уже созданной роли PostgreSQL.

## Запуск и остановка

```powershell
docker compose up -d db
docker compose ps
docker compose exec -T db pg_isready -U photo -d photo
npm run dev
```

Для локальной демонстрации production-сборки остановить dev, выполнить `npm run build`, затем `npm run start`. При ошибке сборки не продолжать. Остановка приложения Ctrl+C; `docker compose stop db` сохраняет том. Не использовать `docker compose down -v`, если данные нужны.

## Резервное копирование

Остановить приложение и другие пишущие процессы. Сохранять архив вне репозитория и синхронизируемых папок.

```powershell
$dir = "$env:LOCALAPPDATA\TakeAPhoto\backups"
New-Item -ItemType Directory -Force $dir | Out-Null
$backup = "$dir\photo-$(Get-Date -Format yyyyMMdd-HHmmss).dump"
docker compose exec -T db pg_dump -U photo -d photo -Fc -f /tmp/photo-backup.dump
if ($LASTEXITCODE -ne 0) { throw 'pg_dump failed' }
$cid = docker compose ps -q db
docker cp "${cid}:/tmp/photo-backup.dump" "$backup"
if ($LASTEXITCODE -ne 0) { throw 'docker cp failed' }
docker compose exec -T db pg_restore --list /tmp/photo-backup.dump
if ($LASTEXITCODE -ne 0) { throw 'Invalid archive' }
Get-FileHash $backup -Algorithm SHA256
```

Список содержимого и хеш не заменяют пробное восстановление. Архив содержит данные пользователей и хеши паролей; ограничить доступ.

## Пробное восстановление (не в рабочую БД)

Выбрать существующий файл $backup, остановить приложение. Следующие команды создают отдельную БД; при любой ошибке остановиться. Если photo_restore уже существует, выбрать другое имя, не удалять её автоматически.

```powershell
$cid = docker compose ps -q db
docker cp "$backup" "${cid}:/tmp/photo-restore.dump"
if ($LASTEXITCODE -ne 0) { throw 'Copy failed' }
docker compose exec -T db createdb -U photo photo_restore
if ($LASTEXITCODE -ne 0) { throw 'Create failed' }
docker compose exec -T db pg_restore -U photo -d photo_restore --exit-on-error --single-transaction /tmp/photo-restore.dump
if ($LASTEXITCODE -ne 0) { throw 'Restore failed' }
docker compose exec -T db psql -U photo -d photo_restore -c '\dt'
```

Проверить количество записей и ограничения, затем при необходимости подключить отдельный экземпляр приложения к восстановленной БД. Не перезаписывать рабочую БД без согласованного плана восстановления. Пробное восстановление ранее не подтверждено.

## Демонстрационные данные

Остановить приложение, создать резервную копию. Только локальная среда, NODE_ENV не production. Задать отдельный демонстрационный пароль 10–128 символов.

```powershell
$env:ALLOW_DEMO_SEED = 'YES'
$env:DEMO_PASSWORD = Read-Host 'Demo password'
try { npm run seed:demo; if ($LASTEXITCODE -ne 0) { throw 'Seed failed' } }
finally { Remove-Item Env:DEMO_PASSWORD,Env:ALLOW_DEMO_SEED -ErrorAction SilentlyContinue }
```

Ожидается 20 аккаунтов, 12 профилей, 36 услуг, 72 изображения, 160 слотов (96 будущих), 76 броней, 68 платежей, 60 отзывов. Повторный запуск заменяет собственные демонстрационные данные, сбрасывает их сессии и обновляет даты; при внешних связанных бронированиях отказывается от замены. Ожидающие оплаты истекают через 15 минут. Не использовать db:reset-test для обновления демонстрации: он удаляет данные всех профилей и события.

## Диагностика

- БД недоступна: docker compose ps, docker compose logs db, проверить порт 15432 и DATABASE_URL.
- Prisma EPERM на Windows: остановить Next.js и Studio, повторить generate; проверить блокировки файлов и синхронизацию OneDrive.
- 403 Origin: открывать приложение по точному APP_ORIGIN, не смешивать localhost и 127.0.0.1.
- Ошибки схемы: prisma validate, проверить наличие SQL-ограничений; не сбрасывать БД автоматически.
- Просроченная бронь: обновить страницу; фоновое изменение статуса не предусмотрено.

## Границы эксплуатации

Публичный VPS, HTTPS, мониторинг, автоматические внешние резервные копии, проверенный RTO и нагрузочное тестирование не реализованы. До публичного запуска необходимы отдельная конфигурация, TLS, ограничение доступа, rate limiting, аудит и проверка восстановления. Не использовать общие демо-пароли в публичной среде.
