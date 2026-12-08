# DiplomNavigator

**Выбор тем и сопровождение выпускных квалификационных работ**

DiplomNavigator собирает темы, заявки на ВКР, закрепления и прогресс работ.
Студент видит, что происходит с его заявкой и работой. Научный руководитель
ведёт список дипломников. Заведующий кафедрой видит распределение студентов
и нагрузку преподавателей.

**Тема → заявка → решение → закрепление → сопровождение ВКР**

[Что можно посмотреть](#что-можно-посмотреть) ·
[Локальный запуск](#локальный-запуск) ·
[Документация и проверки](#документация-и-проверки)

## Что можно посмотреть

| Роль | Основной сценарий |
| --- | --- |
| Студент | Выбрать тему, подать заявку и проследить её статус и свою работу. |
| Научный руководитель | Рассмотреть заявки, открыть список дипломников, обновить прогресс. |
| Заведующий кафедрой | Следить за темами и нагрузкой кафедры, вручную закреплять студентов. |
| Администратор | Управлять учётными записями и назначать роли. |

- **В этой ветке** (`review/backend-invariants-and-inventory`) серверные сценарии
  доступны в Swagger. Интерфейс здесь работает на демонстрационных данных.
  Сервер проверяет окно подачи заявок, нагрузку руководителя и уникальность
  активного закрепления. Ход работы и отзыв допуска журналируются.
- **В интеграционной ветке** подключены вход по ролям, каталог, подача и
  рассмотрение заявки, закрепление и часть экранов прогресса.
  Для запуска и границ сценариев см. [инструкцию интеграции][integration].
- **В разработке** настраиваемые этапы, командные темы и расширенная модерация.
  Они вынесены в [PR №13][pr13]. Подключение новых этапов к интерфейсу предстоит.

## Локальный запуск

### Сервер и PostgreSQL

Потребуются Git и запущенный Docker с Docker Compose. Команды для PowerShell.

```powershell
git clone --branch review/backend-invariants-and-inventory https://github.com/Darknesslog/DiplomNavigator.git
Set-Location DiplomNavigator
if (-not (Test-Path .env)) { Copy-Item .env.example .env }
```

В `.env` задайте случайный `SECRET_KEY` длиной от 32 байт, свой
`POSTGRES_PASSWORD` и `SEED_PASSWORD` длиной 12–128 символов. Для запуска
Python вне Docker укажите тот же пароль в `DATABASE_URL`. Шаблон задаёт
таймаут рассмотрения заявки **2 минуты** для демонстрации истечения.
Для обычного сценария до загрузки данных задайте
`APPLICATION_DECISION_TIMEOUT_MINUTES=20160` (14 дней).

```powershell
docker compose up -d --build
docker compose exec app alembic upgrade head
docker compose exec app python -m backend.scripts.seed
```

Откройте [Swagger](http://127.0.0.1:8000/docs) и нажмите **Authorize**.
Для подачи заявки используйте `seed.student.1@example.com`, для решения —
`seed.supervisor.pi@example.com`. Пароль берётся из `SEED_PASSWORD` на момент
первой загрузки. Для административного сценария создайте пользователя
командой `docker compose exec app python -m backend.scripts.create_admin`.
[Тестовые аккаунты](backend/seed/README.md) · [Доступность API](http://127.0.0.1:8000/health)

Для остановки с сохранением данных выполните `docker compose stop`.

### Интерфейс на демонстрационных данных

Потребуется Node.js 24 с npm. Выполните команды из корня репозитория
в отдельном терминале.

```powershell
Set-Location frontend
npm ci
npm run dev -- --host 127.0.0.1 --port 5173 --strictPort
```

Откройте [интерфейс](http://127.0.0.1:5173/). Для запуска интерфейса с API
используйте [инструкцию интеграционной ветки][integration].

## Документация и проверки

**Стек** · React, TypeScript, Vite · Python, FastAPI, SQLAlchemy, Alembic, PostgreSQL.

- [Руководство](USER.md) и [сценарий демонстрации](TRY1.md).
- [Архитектура](docs/architecture.md), [API и права](docs/api-endpoints.md),
  [модель данных](docs/er.md) и [состояния ВКР](docs/workflow.md).
- [Backend-ревью и решения Q1–Q12](docs/backend-review-appts.md),
  [сроки заявок](docs/application-transactions.md) и
  [модерация тем и перевод кафедры](docs/topic-department-contract.md).

```powershell
uv sync
uv run ruff check
uv run pytest
./backend/tests/integration/run_postgresql.ps1
```

Последняя команда поднимает отдельную PostgreSQL для тестов через Docker.
Для ручного PostgreSQL-прогона задайте `TEST_DATABASE_URL` изолированной
базы данных. [Интеграционные тесты](backend/tests/integration/README.md) ·
[Протокол проверок](docs/test-summary.md)

[integration]: https://github.com/Darknesslog/DiplomNavigator/blob/fullstack/frontend-backend-integration/docs/frontend-integration.md
[pr13]: https://github.com/Darknesslog/DiplomNavigator/pull/13
