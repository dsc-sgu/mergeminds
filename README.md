# MergeMinds

## Кто сделал MergeMinds возможным

**ATTENTION, НЕЙРОСЛОП, ЭТОТ РАЗДЕЛ НУЖДАЕТСЯ В ДОРАБОТКЕ!!!**

До нынешней версии MergeMinds было две попытки создать платформу. В них
разбирались, как студенты сдают работы через Git, как преподаватели их проверяют
и как обновлять курс, когда по нему уже учатся. Код нынешней версии написан
заново, но она опирается на то, что выяснили предыдущие команды. Спасибо всем,
кто писал код, предлагал решения, проверял прототипы и разбирал ошибки!

- [Александр Железко](https://github.com/Aljel) — API заданий и попыток, сдача работ через Git и тесты Git-интеграции.
- [Андрей Гущин](https://github.com/vasthecat) — ранний Git-сервис, серверные хуки, поддержка SSH-ключей и сдача попыток через Git.
- [Андрей Ткаченко](https://github.com/andreytkachenko) — прототип слоя доступа к данным и ревью раннего бэкенда.
- [Артём Кудяков](https://github.com/t3m8ch) — фронтенд предыдущих версий, прототипы оценивания и дедлайнов, проработка ролей и доступа к заданиям, нынешняя реализация.
- [Артём Рудяк](https://github.com/ProstoLive) — API блоков, курсов и дисциплин, работа над аутентификацией в раннем бэкенде.
- [Артемий Гранат](https://github.com/granatam) — начальная реализация бэкенда на Rust, настройка PostgreSQL и авторизация.
- [Данила Григорьев](https://github.com/danilasar) — работа над инфраструктурой и обсуждение поддержки внешних провайдеров входа.
- [Евгений Мангасарян](https://github.com/evgenymng) — запуск раннего бэкенда в Docker, проверки в CI и ревью.
- [Михаил Чернигин](https://github.com/mchernigin) — переработка ранней схемы БД, архитектурные ревью и разбор интерфейса проверки работ.
- [Никита Рыданов](https://github.com/nrydanov) — ранняя статья о платформе вокруг Git, схема данных, проработка публикации и редактирования курсов, архитектурные ревью.
- [Радомир Тюменцев](https://github.com/Ezhkin-Kot) — проектирование и реализация редактирования курсов со снапшотами, обсуждение ролей и модели заданий, проверка API.
- [Роберт Толстов](https://github.com/tolstovrob) — ранний фронтенд и прототип с моковым API, отчёты об ошибках регистрации и CORS.
- [alexandra18-ux](https://github.com/alexandra18-ux) — вёрстка дашборда и сохранение выбранной темы.
- [Deepak Singh](https://github.com/Deepak8858) — исправление несовпадения версий `golangci-lint`.
- [gohy907](https://github.com/gohy907) — предложенная переработка обработки ошибок в Go-бэкенде.
- [XsenIva](https://github.com/XsenIva) — API попыток и работа над конфигурацией бэкенда.

Публичные репозитории предыдущих версий: [бэкенд на Rust](https://github.com/MergeMinds/mm-backend),
[Git-сервис](https://github.com/MergeMinds/mm-git),
[бэкенд на Go](https://github.com/dsc-sgu/mm-backend) и
[фронтенд](https://github.com/dsc-sgu/mm-frontend).

## Текущая версия

Каркас платформы курсов: TanStack Start, Mantine, oRPC и настоящий Postgres.

## Локальный запуск

Нужны Podman, [mise](https://mise.jdx.dev/getting-started.html) и системный
C/C++ toolchain для сборки Easement из исходников. Rust устанавливает mise.

`compose.dev.yaml` поднимает только Postgres для локальной разработки.
Само приложение запускается отдельно командой `pnpm dev`, как показано ниже.

```sh
mise trust
mise install
mise exec -- pnpm install --frozen-lockfile
mise exec -- hk install --mise
mise exec -- podman compose -f compose.dev.yaml up -d
mise exec -- pnpm db:migrate
mise exec -- pnpm dev
```

Приложение слушает порт 3000. Postgres доступен только на loopback:54329.
Локальные значения DATABASE_URL и TEST_DATABASE_URL заданы в mise.toml;
образец приведён в `.env.example`. Вне mise переменные можно передать напрямую.
Тестовый пользователь Postgres должен иметь CREATEDB; тесты создают временные
БД с префиксом `mm_template_`/`mm_test_` и удаляют их по завершении.

## Production-запуск

`pnpm build` создаёт `.output/` через Nitro; `pnpm start` запускает готовую сборку.
Сервер и миграции требуют `DATABASE_URL` из окружения. Для сборки БД не нужна.
HTTP-порт задаётся через `HOST`/`PORT`, миграции выполняются отдельным процессом.
Порядок выпуска, сигналы завершения и применение 12 факторов описаны в
[договорённостях о запуске](docs/development/deployment.md).

## Проверки

```sh
mise run check
mise exec -- pnpm test:guards
mise exec -- pnpm test:bundle
mise exec -- pnpm test
mise exec -- pnpm build
mise exec -- pnpm test:runtime
mise exec -- pnpm exec playwright install chromium
mise exec -- pnpm test:e2e
mise exec -- lychee --no-progress README.md 'docs/**/*.md'
```

`pnpm typecheck` запускает oxlint с `--type-aware --type-check`, включая
исчерпывающий switch. Отдельного tsc или ESLint нет. `test:guards` проверяет запрещённые примеры в отдельной временной копии проекта.
`pnpm test` проверяет кодстайл, границы сред, проекты Vitest, типы и миграции в изолированных фикстурах.
Временные копии удаляются после выполнения; исходное дерево проекта не меняется.

Git-хуки: pre-commit форматирует и проверяет линт/Actions; commit-msg проверяет
Conventional Commits; pre-push проверяет типы, архитектуру и неиспользуемый код.
Тесты Postgres, сборка и ссылки выполняются в CI.

## Миграции

Конфигурация `drizzle.config.ts` собирает схемы из `src/data/**/schema.server.ts`.
После добавления или изменения схемы создать и проверить миграцию:

```sh
mise exec -- pnpm db:generate --name add_course_title
mise exec -- pnpm db:migrate
```

Новые каталоги в `migrations/` с SQL и снимком схемы нужно коммитить вместе.
Drizzle применяет миграции через штатный `drizzle-orm/node-postgres/migrator`
и хранит историю в `drizzle.__drizzle_migrations`. Тестовая БД-шаблон создаётся
тем же мигратором. Миграции запускаются отдельной командой, а не при старте
каждого экземпляра приложения.

## Инструменты

Точные версии зависимостей закреплены в `package.json` и `pnpm-lock.yaml`,
системных инструментов — в `mise.toml`. Совместимость проверяется сборкой,
проверкой типов и API-тестами на Postgres.

[Форк Easement](https://github.com/t3m8ch/easement) устанавливается через Cargo backend
mise из закреплённого Git-коммита с `--locked`; версия Rust также задана в `mise.toml`.
Одинаковая установка используется локально и в CI через `mise install`.
Индексатор `@sourcegraph/scip-typescript` берётся без патчей из devDependencies;
команды pnpm добавляют `node_modules/.bin` в PATH.
Форк нужен для [узких исключений регистрации типов маршрутов](docs/development/architecture.md#регистрация-типов-маршрутов).
Исключения knip учитывают запуск индексатора из Easement и commitlint из hk.

[Плагин Oxlint](https://oxc.rs/docs/guide/usage/linter/js-plugins.html) запрещает
сырой SQL и прямой драйвер Postgres вне инфраструктурного модуля. Схемы и
запросы размещаются в `src/data`; Easement проверяет [границы слоёв](docs/development/architecture.md#три-слоя).

Для установленного Drizzle подключение передаётся как `drizzle({ client: pool })`;
прежняя сигнатура с Pool не проходит проверку типов. Браузерный раннер —
Playwright с Chromium: сервер занимает отдельный порт 4312 со `strictPort`
и без переиспользования чужого процесса.

## Добавление операций

Компоненты и типизированные RPC-клиенты пишем в `src/ui`, контракты, схемы
и обработчики в `src/api`, юзкейсы в `src/use-cases`,
схемы и запросы в `src/data`. Группы RPC регистрируем вручную в
`src/app/contract.shared.ts` и `src/app/api.server.ts`, операции подключаем
в `src/app/bind-use-cases.server.ts`. См. [пример авторизации](docs/development/architecture.md#пример-авторизация).

ID и ссылки на пользователей используют PostgreSQL `bigint` и JavaScript `bigint`;
контракт ограничивает их положительным диапазоном знакового 64-битного числа.
`IDENTITY` автоматически выдаёт ID, oRPC сохраняет `bigint` при передаче. В URL
ID представляется десятичной строкой; преобразовывать его через `Number` нельзя.

## Тесты

API-тесты работают с мигрированной БД-шаблоном, отдельной БД воркера и откатом
транзакции на тест. Гонки используют отдельную БД и независимые соединения.
Часы передаются при сборке контекста. Транзакции открывают юзкейсы.
Интеграционные тесты вызывают публичный API, в том числе через HTTP-адаптер oRPC
(`pnpm test:integration`).
`pnpm test:api` сохраняется как alias для integration.

Оба проекта Vitest используют суффикс `.test.ts`. Каталог определяет, как запустить тест.

- `pnpm test:unit` запускает тесты рядом с кодом в `src`, `devtools` и `tests/helpers` без PostgreSQL.
- `pnpm test:integration` запускает все тесты в [tests/integration](tests/integration), включая вложенные каталоги, и готовит шаблон PostgreSQL.
- `pnpm exec vitest run` запускает оба проекта.

В CI `pnpm test` запускает unit с недоступной БД и сверяет списки обоих проектов
с файлами на диске. Сценарии Playwright в `tests/browser` и `tests/e2e` проверяются отдельно.
Чистые часы импортируются из `tests/helpers/clock`, DB-помощники — из
`tests/helpers/database`.

`pnpm test:browser` проверяет навигацию, Markdown-редактор и выбор эмодзи
в отдельном приложении без Postgres. Сценарии лежат в `tests/browser`,
стенды — в `tests/fixtures/navigation` и `tests/fixtures/markdown`, конфигурация запуска —
`playwright.browser.config.ts`.

`pnpm test:e2e` проверяет вход, сессию, перезагрузку и выход через настоящее
приложение. Сценарии лежат в `tests/e2e`, конфигурация — `playwright.config.ts`.
Перед запуском нужны доступный Postgres, миграции и seed. Оба Playwright-набора
запускаются в CI после установки Chromium и поднимают собственные серверы;
занятый порт приводит к ошибке. Пустой набор E2E также считается ошибкой.

[Архитектура](docs/development/architecture.md) · [Словарь](GLOSSARY.md)
