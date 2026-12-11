# Навигация по проекту DiplomNavigator

**Проверено:** 12 декабря 2026 года, `bbe45da` — head кандидата PR #18
**Назначение:** быстро найти папку или файл, отвечающий за нужную часть системы,
и проследить действие от интерфейса до базы данных.

Это карта основных областей и точек входа, а не исчерпывающий справочник каждой
строки кода. Эта ветка содержит rehearsal-кандидат; наличие его операторской
панели не означает, что стенд развёрнут. Реализация и тесты текущей ветки важнее
описаний: перед изменением повторно проверьте вызывающие файлы и тесты.

## Быстрый выбор точки входа

| Если нужно изменить… | Начать здесь |
|---|---|
| Backend HTTP endpoint | `backend/app/api/` |
| Проверку входных данных или формат ответа | `backend/app/schemas/` |
| Бизнес-правило или транзакцию | `backend/app/services/` |
| Таблицу, связь или ограничение БД | `backend/app/models/`, затем Alembic migration |
| Backend-тест | `backend/tests/` |
| Роутинг и общий запуск frontend | `frontend/src/main.tsx`, `frontend/src/app/` |
| Экран конкретной роли | `frontend/src/pages/` |
| API-вызов из frontend | `frontend/src/shared/api/` |
| Общий тип или UI-элемент | `frontend/src/entities/`, `frontend/src/shared/`, `frontend/src/widgets/` |
| Контракт или бизнес-процесс | `docs/`, начиная с раздела [Документация](#документация-и-рабочие-правила) |
| Изменение кода и нужная документация | [`README.md`](../README.md), затем релевантный раздел ниже |

## Верхний уровень репозитория

| Путь | Назначение |
|---|---|
| `backend/` | FastAPI-приложение, модели, миграции, тесты, seed-данные и служебные команды |
| `frontend/` | React + TypeScript + Vite: роли, страницы, API-клиент, локальные моки |
| `docs/` | Архитектура, API, БД, сценарии, проверки и продуктовые решения |
| `sql/` | SQL-снимок схемы и вспомогательные SQL-файлы. Рабочую схему изменять через Alembic |
| `feature/` | Документы контрактов отдельных frontend/backend-сценариев |
| `.github/workflows/` | GitHub Actions; backend pipeline находится в `backend-checks.yml` |
| `pyproject.toml`, `uv.lock` | Python-зависимости и настройки инструментов |
| `alembic.ini` | Конфигурация Alembic |
| `docker-compose*.yml`, `Dockerfile` | Локальные сервисы и контейнерный запуск |
| `README.md` | Вводная информация, quick start и ссылки на актуальные документы |
| `.github/copilot-instructions.md` | Инструкции Copilot: навигация, проверка источников истины и обновление документации |
| `frontend/package.json`, `frontend/package-lock.json` | Frontend-зависимости и команды npm |

Локальный `.env` не является документацией и не должен читаться, копироваться или
добавляться в коммиты. Для примеров конфигурации предназначен `.env.example`.

## Backend

### Запуск и базовая инфраструктура

| Файл/папка | Ответственность |
|---|---|
| `backend/app/main.py` | Создаёт FastAPI-приложение, подключает middleware и API-роутеры, объявляет `/health` |
| `backend/app/config.py` | Читает и валидирует настройки окружения |
| `backend/app/db.py` | Настраивает SQLAlchemy engine и получение DB-сессии |
| `backend/app/dependencies.py` | Зависимости запросов: текущий пользователь, DB-сессия и проверка ролей |
| `backend/app/security.py` | JWT и вспомогательные механизмы безопасности |

### HTTP-слой, схемы и модели

| Путь | Ответственность |
|---|---|
| `backend/app/api/` | HTTP-маршруты, роли и связывание запроса со схемой и сервисом |
| `backend/app/api/auth.py` | Маршруты аутентификации |
| `backend/app/api/accounts.py` | Профили и операции с аккаунтами |
| `backend/app/api/topics.py` | Каталог, создание/модерация тем, заявки и запросы удаления темы |
| `backend/app/api/topic_proposals.py` | Предложения тем студентами, приглашения участников и решения завкафедры |
| `backend/app/api/stages.py` | Настройка плана этапов, отправка работы и принятие этапа |
| `backend/app/api/work_comments.py`, `work_files.py` | Комментарии руководителя и файлы закреплённой работы |
| `backend/app/api/workflows.py` | Заявки, закрепления, прогресс и операции руководителя/завкафедры |
| `backend/app/api/supervisor.py` | Заявки, закреплённые работы и студенты кабинета руководителя |
| `backend/app/api/read_models.py` | Маршруты выдачи заявок, дашбордов и сводных данных |
| `backend/app/api/stand.py` | Опциональные операции репетиционного стенда; роутер включается только при rehearsal-конфигурации |
| `backend/app/schemas/` | Pydantic-схемы входных данных и HTTP-ответов; не хранит бизнес-процесс |
| `backend/app/schemas/stages.py` | Контракты плана этапов, отправки студента и решения руководителя |
| `backend/app/models/` | SQLAlchemy ORM, enum-типы, связи, индексы и ограничения БД |
| `backend/app/models/accounts.py` | Пользователи, роли, профили студента и руководителя |
| `backend/app/models/topic.py` | Темы, их состояние и связанные справочные данные |
| `backend/app/models/workflow.py` | Заявки, закрепления и история прогресса |
| `backend/app/models/stages.py` | Этапы плана темы, персональное выполнение и история отправок |
| `backend/app/models/topic_proposal.py` | Предложения тем студентов, приглашения и история решений |
| `backend/app/models/attention.py`, `feedback.py` | Сигналы внимания и отзывы по принятым этапам |
| `backend/app/models/work_comment.py` | Комментарии научного руководителя к закреплённой работе |
| `backend/app/models/period.py`, `refs.py` | Учебные периоды и справочные сущности |
| `backend/app/models/misc.py` | Вспомогательные сущности, уведомления, вложения и блоки содержимого файлов |
| `backend/app/models/enums.py` | Общие перечисления статусов и ролей |

### Бизнес-логика

Маршрут должен делегировать бизнес-правило в `services`, а не реализовывать
параллельное правило только в API или frontend.

| Файл | Основные действия |
|---|---|
| `backend/app/services/authentication.py` | Аутентификация и выдача/проверка пользовательского доступа при входе |
| `backend/app/services/accounts.py`, `profiles.py` | Проверки области кафедры и получение профилей ролей |
| `backend/app/services/account_management.py` | Управление аккаунтами и профилями |
| `backend/app/services/topic.py` | Создание, чтение, видимость и модерация тем |
| `backend/app/services/topic_deletion.py` | Запросы и решения об удалении/архивации темы |
| `backend/app/services/application.py` | Создание и истечение заявок, их сроки и уведомления |
| `backend/app/services/supervisor.py` | Решение руководителя по заявке с проверками владения и транзакционными правилами |
| `backend/app/services/management.py` | Ручные закрепления, лимиты и действия завкафедры |
| `backend/app/services/workflow.py` | Общие правила закрепления и завершения workflow |
| `backend/app/services/assignment_records.py` | Создание записи закрепления и начальной истории |
| `backend/app/services/progress.py` | Смена этапа/процента прогресса, аудит и отзыв допуска |
| `backend/app/services/stages.py` | Управление этапами темы, синхронизация активных планов и проверка отправок/принятия |
| `backend/app/services/activity.py`, `attention.py` | Значимые действия студента и сверка сигналов внимания |
| `backend/app/services/feedback.py` | Отзывы, история редактирования и сигналы по низкой оценке |
| `backend/app/services/topic_proposals.py` | Создание/решение предложений и подтверждение приглашений команды |
| `backend/app/services/read_models.py` | Запросы и проекции для дашбордов, заявок и списков |
| `backend/app/services/locking.py` | Общие блокировки строк для конкурентных операций |
| `backend/app/services/lifecycle_guards.py` | Защита инвариантов жизненного цикла |
| `backend/app/services/directories.py` | Справочники для экранов и форм |

Названия маршрутов вроде `booking`/`reservation` не означают отдельную сущность:
источник истины о заявке — модель `Application`; о факте закрепления —
`Assignment`.

### Миграции, данные и проверки

| Путь | Ответственность |
|---|---|
| `backend/migrations/env.py` | Подключение ORM metadata к Alembic |
| `backend/migrations/versions/` | Версионируемые изменения схемы; новую схему добавлять миграцией |
| `backend/seed/` | Начальное наполнение БД; `data/` содержит исходные наборы данных |
| `backend/scripts/seed.py` | Загрузка seed-данных |
| `backend/scripts/expire_applications.py` | Ручной/внешний запуск обработки просроченных заявок |
| `backend/scripts/create_admin.py` | Создание администратора |
| `backend/scripts/export_demo_docs.py`, `dump_docs.py`, `dump_ddl.py` | Генерация документации и SQL-снимка |
| `backend/tests/` | Основные unit/API-тесты на SQLite |
| `backend/tests/integration/` | PostgreSQL-тесты: миграции, транзакции и конкуренция |
| `.github/workflows/backend-checks.yml` | Автоматические backend-проверки в GitHub Actions |

`sql/schema.sql` — снимок, а не способ обновить рабочую БД. Изменения схемы
выполняются через Alembic и проверяются на применимость к существующим данным.

## Frontend

### Какая точка входа активна

Рабочая React-точка входа:

```text
frontend/src/main.tsx
  → frontend/src/app/App.tsx
  → frontend/src/app/router.tsx
  → frontend/src/pages/...
```

`frontend/src/main.tsx` монтирует именно `./app/App`. Файл
`frontend/src/App.tsx` — отдельная старая демонстрационная оболочка и не является
активным корневым приложением, пока точка входа его не импортирует. Перед
изменением страниц всегда сверяйте импорты с `main.tsx` и `app/router.tsx`.

### Основные папки и файлы

| Путь | Ответственность |
|---|---|
| `frontend/src/main.tsx` | Монтирует React и BrowserRouter |
| `frontend/src/app/App.tsx` | Восстанавливает сессию, хранит профиль и состояние приложения, передаёт их роутеру |
| `frontend/src/app/router.tsx` | Выбирает страницы по URL и роли, связывает общий layout с роль-специфичными экранами |
| `frontend/src/app/Stand.tsx`, `StandTools.tsx` | UI организатора репетиционного стенда; включается `VITE_STAND_ENABLED=true` |
| `frontend/src/app/routes.ts` | Таблица путей, домашний маршрут и преобразование URL в раздел |
| `frontend/src/app/styles/` | Глобальные стили активного приложения и CSS-переменные |
| `frontend/src/pages/student/` | Экраны каталога, заявок, своей работы, этапов, поддержки и роль-специфичные компоненты |
| `frontend/src/pages/supervisor/` | Дашборд, студенты, темы/заявки, отчёты и дополнительные экраны руководителя |
| `frontend/src/pages/zavkaf/` | Дашборд завкафедры, список руководителей и связанные экраны |
| `frontend/src/pages/login/`, `settings/`, `notifications/` | Вход, настройки и общие экраны соответствующих сценариев |
| `frontend/src/features/` | Логика пользовательских действий; перед изменением проверьте, подключена ли конкретная feature активным экраном |
| `frontend/src/entities/` | Типы и представление доменных сущностей: студент, тема, заявка, пользователь, работа |
| `frontend/src/shared/api/` | HTTP-клиент и адаптеры API по сценариям; здесь искать реальную интеграцию с backend |
| `frontend/src/shared/WorkFiles.tsx`, `WorkComments.tsx` | UI файлов и комментариев к работе, доступный в ветке-кандидате PR #18 |
| `frontend/src/shared/mocks/` | Локальные демонстрационные данные/реализации; наличие экрана не доказывает сохранение данных в backend |
| `frontend/src/shared/ui/` | Переиспользуемые простые UI-элементы |
| `frontend/src/widgets/` | Составные блоки интерфейса: layout, карточки и панели |
| `frontend/src/components/` | Компоненты, включая части старой оболочки; перед изменением проверьте, где они импортируются |
| `frontend/src/demo/` | Данные старого демонстрационного интерфейса |
| `frontend/public/` | Статические ресурсы |
| `frontend/dist/` | Результат сборки; не редактировать вручную |

`shared/api` и `shared/mocks` могут описывать параллельные реализации одного
сценария. Чтобы установить, что использует пользователь, проследите импорт от
активной страницы через feature к API-адаптеру или mock.

## Как проследить действие целиком

Для нового или изменяемого сценария проверяйте цепочку:

```text
активный экран → feature/handler → shared/api → backend/app/api
→ backend/app/schemas → backend/app/services → backend/app/models → БД
```

Затем проверьте обратный путь ответа: API response → frontend adapter/type →
отображение состояния, ошибки и успешного результата.

Практические ориентиры:

- **Вход:** `pages/login/` → `shared/api/auth.ts` → `backend/app/api/auth.py` →
  `services/authentication.py`; восстановление сессии подключено через
  `app/App.tsx`.
- **Каталог и заявка:** страницы студента → `shared/api/topics.ts` и/или
  `applications.ts` → `api/topics.py` или `api/read_models.py` →
  `services/topic.py` / `application.py`.
- **Решение по заявке:** экран заявок руководителя → API-адаптер заявок →
  `api/workflows.py` или совместимые маршруты `api/read_models.py` →
  `services/supervisor.py`.
- **Этап ВКР:** `api/stages.py` → `services/stages.py` → модели `stages.py`;
  названия и дедлайны хранятся как данные темы, а выполнение и отправки — отдельно
  для каждого закрепления.
- **Предложение темы:** экран/адаптер темы → `api/topic_proposals.py` →
  `services/topic_proposals.py` → предложение; после решения создаются Topic и
  закрепления в одной транзакции.
- **Внимание и отзывы:** `api/read_models.py` → `services/attention.py` и
  `feedback.py` → модели сигналов/отзывов; наличие backend API не гарантирует
  подключённый ролевой экран.
- **Файлы работы:** `WorkFiles.tsx` → `api/work_files.py` → `Attachment` и
  `AttachmentChunk`; в PR #18 содержимое хранится в PostgreSQL, а не во внешнем
  файловом сервисе.
- **Обновление workflow:** экран руководителя → `api/workflows.py` →
  `services/progress.py` → `Assignment` и `AssignmentProgressHistory`.

Названия могут встречаться в нескольких совместимых URL. Проверяйте конкретный
активный frontend-вызов и его API-маршрут, а не только имя endpoint в документации.

## Документация и рабочие правила

| Документ | Для чего открывать |
|---|---|
| `README.md` | Назначение, текущий объём и локальный quick start |
| `.github/copilot-instructions.md` | Правила работы Copilot с кодом и документацией |
| `docs/architecture.md` | Текущая архитектура frontend/backend, хранилища и rehearsal-компонента |
| `docs/api-endpoints.md` | Список маршрутов и ролей |
| `docs/backend-interaction.md`, `docs/workflow.md` | Пользовательские сценарии и статусы |
| `docs/er.md`, `docs/dbdiagram.dbml`, `sql/schema.sql` | Сущности и структура данных |
| `docs/migration-history.md` | История и вершина миграций |
| `docs/application-transactions.md` | Гонки, блокировки и атомарность заявок |
| `docs/topic-department-contract.md` | Контракт тем и области кафедры |
| `docs/frontend-integration.md` | Какие экраны реально подключены к backend, а где остались mocks |
| `docs/business-workflow-revision-2026-12-03.md` | Текущее поведение, целевые правила и открытые решения — статусы отделены |
| `docs/frontend-integration.md` | Фактическое подключение UI к backend на конкретной ветке |
| `docs/dnam-checklist.md`, `docs/guzenko-acceptance.md` | Репетиция и сценарии приёмки текущего кандидата стенда |
| `docs/test-summary.md` | Проверки с датой, commit/branch и ограничениями результата |
| `feature/` | Исторические и предметные контракты; проверяйте указанный в них commit |

Документы `docs/architecture.md`, `docs/workflow.md` и `docs/frontend-integration.md`
должны описывать подтверждённое состояние этой ветки, а не старый checkout.
Исторические аудиты и интервью сохраняют дату и контекст исходного материала;
их результаты не переписываются под текущий код.
