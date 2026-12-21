# Plan: Загрузка записи встречи

| Field   | Value                                                                      |
| ------- | -------------------------------------------------------------------------- |
| Status  | Draft                                                                      |
| PRD     | [docs/prd/meeting-recording-upload.md](../prd/meeting-recording-upload.md) |
| Created | 2026-12-11                                                                 |
| Updated | 2026-12-21                                                                 |

## 1. Overview

Первая фаза закладывает фундамент и снимает главный риск: MinIO, модуль хранилища, модель `MeetingRecording` и чтение записи с подписанными ссылками. Затем параллельно идут API загрузки и web-страница встречи (она от записей не зависит). Обработка (BullMQ), UI просмотра и UI загрузки опираются на них. Should-требования (повтор обработки, замена, очистка брошенных загрузок) идут последними.

Решения, принятые при планировании: обработка — `@nestjs/bullmq` + Redis; загрузка — напрямую в S3 по подписанным URL (значение по умолчанию из PRD); хранилище — `@aws-sdk/client-s3` + `@aws-sdk/s3-request-presigner` за собственным интерфейсом `StorageService`; `GET …/recording` без записи отвечает `{ recording: null }`, запись читается отдельным запросом; очистка брошенных загрузок — повторяемая задача BullMQ; удаление объекта при удалении встречи отложено, потому что маршрута удаления встречи нет (см. раздел 5).

## 2. Phases

| #   | Phase                                      | Covers                                  | Depends on | Status | Milestone                                                      |
| --- | ------------------------------------------ | --------------------------------------- | ---------- | ------ | -------------------------------------------------------------- |
| 1   | Хранилище, модель и чтение записи          | FR-6 (модель), FR-15                    | —          | Done   | [#1](https://github.com/StepanAndrosov/video-meet/milestone/1) |
| 2   | API загрузки и удаления записи             | FR-1…FR-5, FR-6, FR-7 (частично), FR-11 | 1          | Done   | [#3](https://github.com/StepanAndrosov/video-meet/milestone/3) |
| 3   | Web: список встреч и страница встречи      | FR-17, FR-18                            | —          | Done   | [#2](https://github.com/StepanAndrosov/video-meet/milestone/2) |
| 4   | Обработка-заглушка на BullMQ               | FR-7, FR-8, FR-9                        | 2          | Done   | [#4](https://github.com/StepanAndrosov/video-meet/milestone/4) |
| 5   | Web: блок записи (просмотр, статус, опрос) | FR-13, FR-14, FR-16                     | 1, 3       | Done   | [#5](https://github.com/StepanAndrosov/video-meet/milestone/5) |
| 6   | Web: загрузка и удаление записи            | FR-2…FR-5 (UI), FR-11 (UI), FR-20       | 2, 5       | Done   | [#6](https://github.com/StepanAndrosov/video-meet/milestone/6) |
| 7   | Повтор обработки и замена записи           | FR-10, FR-12                            | 4, 6       | Done   | [#7](https://github.com/StepanAndrosov/video-meet/milestone/7) |
| 8   | Очистка брошенных загрузок                 | FR-19                                   | 2, 4, 6    | Done   | [#8](https://github.com/StepanAndrosov/video-meet/milestone/8) |

Dependency graph: `1 → 2 → 4`; `{1, 3} → 5`; `{2, 5} → 6`; `{4, 6} → 7`; `{2, 4, 6} → 8`.
Параллельно: 1 и 3; затем 2 и 5; затем 4 и 6; затем 7 и 8.

## 3. Phase details

### Phase 1: Хранилище, модель и чтение записи

- **Goal:** локально поднимается MinIO с бакетом; `GET /meetings/:id/recording` отдаёт метаданные записи и рабочие подписанные ссылки на воспроизведение и скачивание.
- **Covers:** FR-6 (модель), FR-15; AC-3 (для `GET`), AC-14.
- **Depends on:** —
- **Branch:** `feat/recording-storage`
- **Milestone:** [Загрузка записи встречи · 1. Хранилище, модель и чтение записи](https://github.com/StepanAndrosov/video-meet/milestone/1)
- **Issues:**
  - #4 MinIO в docker-compose: бакет, CORS, lifecycle
  - #5 Модель MeetingRecording и миграция
  - #6 StorageModule: подписанные ссылки и проверка multipart
  - #7 GET /meetings/:id/recording в модуле recordings
- **Scope:**
  - Infra: сервис `minio` в `docker-compose.yml` + одноразовый init-контейнер, который создаёт бакет, закрывает публичный доступ, задаёт CORS на `WEB_ORIGIN` (`PUT`, заголовок `ETag` в expose) и lifecycle-правило для незавершённых multipart-загрузок. Корневые скрипты `db:up`/`db:down` поднимают и MinIO (решено: отдельных `storage:up` нет, добавлен только `storage:logs`). Образ — `pgsty/minio` с закреплённым релизом (официальные образы MinIO больше не публикуются), init — `amazon/aws-cli` через S3 API.
  - API: `StorageModule` на `@aws-sdk/client-s3` + `@aws-sdk/s3-request-presigner` за собственным интерфейсом `StorageService` (для MinIO — `forcePathStyle: true`): подпись `GET` с `Content-Disposition` и presigned multipart (`CreateMultipartUpload`, подпись `UploadPart`, `Complete`/`Abort`). Недоступность хранилища → `503`.
  - API: модуль `recordings` (CQRS), `GetRecordingQuery` + `GET /meetings/:id/recording`; доступ через `GetMeetingQuery` на `QueryBus` (`404` для чужих). Ответ без записи — `200 { recording: null }` (отличает «нет записи» от «нет доступа»), зафиксировать в README.
  - Data: модель `MeetingRecording` (уникальный `meetingId`, `onDelete: Cascade`), enum `RecordingStatus`, миграция.
  - Config: `STORAGE_ENDPOINT`, `STORAGE_REGION`, `STORAGE_BUCKET`, `STORAGE_ACCESS_KEY`, `STORAGE_SECRET_KEY`, `RECORDING_URL_TTL_SECONDS` в `src/config/env.ts`, `apps/api/.env.example`; MinIO-переменные в корневом `.env.example`.
  - Docs: `README.md` (сервис MinIO, порты, скрипты), `CLAUDE.md`, `apps/api/AGENTS.md` (модуль `recordings`, `storage`, e2e требует MinIO), `apps/api/README.md` (маршрут, env).
- **Out of scope:** загрузка, статусы и обработка, UI.
- **Verification:**
  - Unit: `GetRecordingHandler` — запись есть, записи нет, встреча не видна (ошибка из `GetMeetingQuery`), ссылки с TTL из env.
  - E2E `test/recordings.e2e-spec.ts`: запись создаётся напрямую через Prisma + объект кладётся в бакет; владелец и участник получают `200` и рабочую ссылку (скачивание по ней возвращает файл с исходным именем); чужой — `404`; без токена — `401`; невалидный id — `400`.
  - Вручную: `docker compose up`, бакет создан, анонимный доступ к объекту запрещён; ссылка с TTL 60 с перестаёт работать (AC-14).
- **Done when:**
  - [x] MinIO и бакет поднимаются одной командой, CORS и lifecycle заданы.
  - [x] Миграция применяется, клиент Prisma перегенерирован.
  - [x] `GET /meetings/:id/recording` отвечает по правилам доступа; ссылки истекают через `RECORDING_URL_TTL_SECONDS`.
  - [x] Хендлеры зависят от интерфейса `StorageService`, а не от AWS SDK.
  - [x] `npm run lint`, `npm test`, `npm run test:e2e -w @video-meet/api` проходят; документация обновлена.

### Phase 2: API загрузки и удаления записи

- **Goal:** через API (curl/скрипт) можно загрузить файл частями прямо в MinIO, завершить загрузку, отменить её или удалить запись.
- **Covers:** FR-1, FR-2, FR-3, FR-4, FR-5 (сервер), FR-6, FR-7 (`uploading` → `uploaded`), FR-11 (запись); NFR производительности, безопасности, лимитов, надёжности; AC-2 (API), AC-3, AC-4 (API), AC-5 (API), AC-6, AC-6a, AC-7, AC-12 (удаление записи).
- **Depends on:** 1
- **Branch:** `feat/recording-upload-api`
- **Milestone:** [Загрузка записи встречи · 2. API загрузки и удаления записи](https://github.com/StepanAndrosov/video-meet/milestone/3)
- **Issues:**
  - #12 POST /meetings/:id/recording: старт multipart-загрузки
  - #13 POST …/recording/complete: завершение загрузки
  - #14 DELETE /meetings/:id/recording: отмена и удаление
  - #15 Ограничение частоты старта загрузки (throttler, 429)
  - #16 E2E полного цикла загрузки и проверка памяти API
- **Scope:**
  - API: `StartRecordingUploadCommand` → `POST /meetings/:id/recording` (тело: имя, MIME, размер; проверка типа по MIME и расширению, лимита, «только владелец» → `403`, вторая запись → `409`; создаёт запись в `uploading`, multipart-загрузку с ключом `meetings/<meetingId>/<recordingId>` и подписанные URL частей). `CompleteRecordingUploadCommand` → `POST …/complete` (список частей с `ETag`, сверка размера, статус `uploaded`). `DeleteRecordingCommand` → `DELETE` (в `uploading` — abort multipart, иначе удаление объекта; затем строка).
  - API: `@nestjs/throttler` на `POST` старта — 10 в час на пользователя, `429`.
  - Config: `RECORDING_MAX_SIZE_BYTES` (по умолчанию 2 ГБ).
  - Docs: `apps/api/AGENTS.md`, `apps/api/README.md` (маршруты, env, throttler как новая зависимость).
  - Решено при реализации: части по 10 МиБ (больше, если иначе выйдет > 10 000 частей), разбиение общее для старта и завершения (`recording-file.ts`); подписанные URL частей живут 6 ч (константа, не `RECORDING_URL_TTL_SECONDS`: 2 ГиБ на медленной сети не успеть за 15 мин); id записи генерирует API (`randomUUID`), а не БД, чтобы ключ был известен до строки; лимит 2 ГиБ (`2147483648`), поэтому «2,1 ГБ» в тестах — 2,1 ГиБ; отказ хранилища по частям → `400`, пропавшая multipart → `409` (`MultipartUploadRejectedError`, а не `503`); размер объекта не совпал с заявленным → объект и строка удаляются, `400`; `DELETE` удаляет сначала файл, потом строку; лимит стартов считает сам handler после всех проверок через `ThrottlerStorage` из `@nestjs/throttler` (по `user.sub`, скользящий час, в памяти процесса), отклонённые запросы (`400`/`403`/`404`/`409`) не считаются; части подписываются с точным `Content-Length`; повтор complete после уже собранного объекта завершает загрузку; скрипт ручной загрузки — `apps/api/scripts/upload-recording.ts`.
  - Найдено: MinIO отдаёт `ListMultipartUploads` только по полному ключу или пустому префиксу, не по «папке» `meetings/<id>/` — учесть в фазе 8.
- **Out of scope:** постановка в обработку (фаза 4), UI.
- **Verification:**
  - Unit: каждый новый handler — успех, `403`, `404`, `409`, `400` (тип, размер), `503` при ошибке хранилища, что уходит на `QueryBus`.
  - E2E: полный цикл start → `PUT` частей по ссылкам → complete → `GET` показывает `uploaded` и верные метаданные (AC-6a); отмена → нет строки, нет объекта, нет незавершённой multipart (`ListMultipartUploads`) (AC-6); `403` для участника, `404` для чужого, `401`, `409`, `400` на `.avi` и 2,1 ГБ, `429` на 11-й старт.
  - Вручную: загрузка файла ~1 ГБ скриптом, память процесса API растёт < 50 МБ.
- **Done when:**
  - [x] Все маршруты отвечают по PRD, файл не проходит через процесс API (1 ГиБ скриптом: память API +3 МБ).
  - [x] После отмены и удаления в бакете ничего не остаётся.
  - [x] Тесты и lint проходят; документация обновлена.

### Phase 3: Web: список встреч и страница встречи

- **Goal:** с главной можно перейти на `/meetings/:id` и увидеть название, дату, владельца и участников; чужая встреча — «Встреча не найдена».
- **Covers:** FR-17 (без блока записи), FR-18; AC-16 (без блока записи).
- **Depends on:** — (использует существующие `GET /meetings`, `GET /meetings/:id`)
- **Branch:** `feat/web-meeting-page`
- **Milestone:** [Загрузка записи встречи · 3. Web: список встреч и страница встречи](https://github.com/StepanAndrosov/video-meet/milestone/2)
- **Issues:**
  - #8 Вынести сессию и редирект на /login в общий слой
  - #9 Главная: список встреч со ссылками
  - #10 Страница встречи /meetings/:id
  - #11 UI-ревью и Playwright-проверка страниц встреч
- **Scope:**
  - Web: маршрут `app/meetings/[id]/page.tsx` → `_pages/meeting` (данные встречи, skeleton, ошибка с «Повторить», not-found, редирект на `/login` без сессии); на главной (`_pages/home`) список встреч со ссылками вместо одного счётчика. Общие сессия/редирект — вынести в `shared` или `entities`, раз они нужны второй странице (по правилам `fsd`). `shared/api/endpoints/meetings.ts` — `getMeeting`.
  - Docs: `apps/web/CLAUDE.md`, `apps/web/README.md` (новый маршрут, слайс, перенос сессии).
  - Решено при реализации: сессия — `shared/lib/session` (`useSession`, `useRequireSession` с редиректом и `signOut`), а не `entities`: бизнес-модели в ней нет; дата — `shared/lib/date`. API отдаёт только id пользователей, поэтому на странице встречи текущий пользователь — «You», остальные — по id (эндпоинта поиска пользователей нет). `400` на невалидный id показывается как not-found. `params` читаются внутри `Suspense` (требование `cacheComponents`). UI на английском, как остальной web: «Встреча не найдена» → «Meeting not found». Playwright-проверка шла на подменённых ответах API (перехват запросов), без запущенного API.
- **Out of scope:** блок записи.
- **Verification:** `npm run lint`, `npm run lint:fsd`, `npm run typecheck`; UI-ревью по `ui-ux-pro-max`; Playwright: главная со списком и пустым списком, страница встречи, not-found, загрузка и ошибка — desktop и 375 px, скриншоты в `screenshots/`.
- **Done when:**
  - [x] AC-16 выполняется (кроме блока записи).
  - [x] Проверки FSD и UI-ревью пройдены, скриншоты сделаны.
  - [x] Документация web обновлена.

### Phase 4: Обработка-заглушка на BullMQ

- **Goal:** после `complete` запись сама проходит `uploaded` → `processing` → `ready`/`failed`, в том числе после рестарта API.
- **Covers:** FR-7, FR-8, FR-9; AC-8, AC-9, AC-10.
- **Depends on:** 2
- **Branch:** `feat/recording-processing`
- **Milestone:** [Загрузка записи встречи · 4. Обработка-заглушка на BullMQ](https://github.com/StepanAndrosov/video-meet/milestone/4)
- **Issues:**
  - #17 Redis в docker-compose
  - #18 Очередь recording-processing и процессор-заглушка
  - #19 Постановка в очередь после complete и восстановление при старте
  - #20 E2E обработки: ready, failed, рестарт
- **Scope:**
  - Infra: сервис `redis` в `docker-compose.yml`.
  - API: `@nestjs/bullmq`, очередь `recording-processing` за абстракцией «обработчик записи» (точка расширения для транскрипции — цель 2 PRD). Заглушка проверяет наличие объекта и размер, пишет `failed` с причиной. `CompleteRecordingUploadCommand` ставит задачу. Восстановление: при старте записи в `uploaded`/`processing` без активной задачи ставятся снова (идемпотентно, `jobId` = id записи).
  - Config: `REDIS_URL` (или `REDIS_HOST`/`REDIS_PORT`) в `env.ts`, `.env.example`.
  - Docs: `README.md` (Redis), `CLAUDE.md`, `apps/api/AGENTS.md` (очередь, e2e требует Redis), `apps/api/README.md`.
  - Решено при реализации: Redis — `redis:8.2-alpine` с append-only, скрипт `redis:logs`; `REDIS_URL` (по умолчанию `redis://localhost:6379`), разбор в `config/redis-connection.ts`. BullMQ 6 требует отдельно установленный `ioredis` (необязательный peer), иначе воркер падает в цикле (OOM в e2e). Хендлеры зависят от абстракций `RecordingProcessingQueue` и `RecordingProcessor`, поэтому `npm test` без Redis; consumer только шлёт `ProcessRecordingCommand`, восстановление — `RecoverRecordingProcessingCommand` из `onApplicationBootstrap` без ожидания (API стартует и без Redis). Задача: 3 попытки с экспоненциальной паузой, на последней исключение → `failed` («Processing could not finish; try again later»); `removeOnComplete`/`removeOnFail`, чтобы ту же запись можно было поставить снова (восстановление, повтор в фазе 7). Ошибка очереди при `complete` не ломает ответ (`200`, запись ждёт в `uploaded` до старта). E2E существующей загрузки теперь допускают `uploaded`/`processing`/`ready` после `complete`.
- **Out of scope:** повтор обработки (фаза 7), реальная обработка.
- **Verification:**
  - Unit (без Redis): процессор-заглушка — `ready`, `failed` при отсутствии объекта и при несовпадении размера; восстановление ставит нужные записи.
  - E2E: загрузка → `ready` за ≤ 30 с (AC-8); удалённый из бакета объект → `failed` с причиной (AC-9); запись в `processing` + новый инстанс приложения → доходит до финального статуса (AC-10).
- **Done when:**
  - [x] Записи не зависают в `uploaded`/`processing`.
  - [x] `npm test` не требует Redis; e2e с Redis проходят.
  - [x] Документация обновлена.

### Phase 5: Web: блок записи (просмотр, статус, опрос)

- **Goal:** на странице встречи владелец и участники видят запись, её статус, плеер и «Скачать»; статус обновляется сам.
- **Covers:** FR-13, FR-14, FR-16, FR-15 (обновление ссылки при перезагрузке); AC-13, AC-14 (UI), AC-15, AC-9 (причина в UI); состояния блока из раздела 8 PRD, кроме загрузки.
- **Depends on:** 1, 3
- **Branch:** `feat/web-recording-view`
- **Milestone:** [Загрузка записи встречи · 5. Web: блок записи (просмотр, статус, опрос)](https://github.com/StepanAndrosov/video-meet/milestone/5)
- **Issues:**
  - #21 Блок «Запись»: карточка, плеер, пустые состояния
  - #22 Опрос статуса записи и объявление через aria-live
  - #23 UI-ревью и Playwright-проверка блока записи
- **Scope:**
  - Web: блок «Запись» в `_pages/meeting` (или `entities/recording`, если понадобится в фазе 6 из `features`) — карточка (имя, размер, дата, статус текстом), `<video>`/`<audio>`, фолбэк «Воспроизведение недоступно в этом браузере» + «Скачать», пустые состояния для владельца и участника, skeleton, ошибка с «Повторить», `aria-live` для статуса. Опрос раз в 5–10 с в `uploaded`/`processing`, стоп в `ready`/`failed`. `shared/api/endpoints/recordings.ts` — `getRecording`.
  - Запись читается отдельным запросом `GET …/recording`; `GET /meetings/:id` не меняется.
  - Docs: `apps/web/CLAUDE.md`, `apps/web/README.md`.
  - Решено при реализации: блок остался в `_pages/meeting` (`ui/recording-section.tsx`, `ui/recording-player.tsx`, `model/use-recording.ts`) — фаза 6 сможет передать загрузку из `features` через композицию на странице; размер — `shared/lib/file-size`. Опрос раз в 5 с и в `uploading` тоже (запись грузит владелец в другой вкладке), стоп в `ready`/`failed`; неудачный повтор оставляет показанное и пробует снова. Каждый ответ приносит новые подписанные ссылки, поэтому показанные ссылки той же записи сохраняются, пока до их истечения больше 2 минут (иначе плеер перезагружался бы на каждом опросе); перед истечением ссылки обновляются запросом, плеер продолжает с той же позиции. Ошибка плеера или клик по «Скачать» с истёкшей ссылкой запрашивают новые ссылки; иначе ошибка `MEDIA_ERR_SRC_NOT_SUPPORTED` → «Playback is not available in this browser» + «Скачать». Плеер — в `uploaded`/`processing`/`ready`; в `uploading` и `failed` — только статус и пояснение (в `failed` — причина). Статус — `Chip` внутри `role="status"` с `aria-atomic` («Status: Ready»). Playwright-проверка — на подменённых ответах API и файлах (сгенерированные mp4/mp3, «mov» из мусорных байтов для фолбэка в Chromium, `403` для истёкшей ссылки).
- **Out of scope:** загрузка и удаление (фаза 6).
- **Verification:** lint, `lint:fsd`, typecheck; UI-ревью; Playwright на записях, созданных через API фаз 1–2 или напрямую в БД: `ready` (видео и аудио), `processing` с переходом в `ready` без перезагрузки, `failed` с причиной, `mov` в Firefox-подобном фолбэке, пустое состояние участника — desktop и 375 px.
- **Done when:**
  - [x] AC-13 и AC-15 проверены в браузере; опрос останавливается.
  - [x] Проверки FSD и UI-ревью пройдены, скриншоты сделаны.

### Phase 6: Web: загрузка и удаление записи

- **Goal:** владелец загружает файл со страницы встречи (перетаскивание или диалог), видит прогресс, может отменить и удалить запись.
- **Covers:** FR-2 (UI), FR-3 и FR-4 (клиент), FR-5, FR-11 (UI), FR-20; NFR multipart с повтором частей до 3 раз и доступности; AC-1, AC-2 (UI), AC-4, AC-5, AC-6 (UI), AC-12 (UI).
- **Depends on:** 2, 5
- **Branch:** `feat/web-recording-upload`
- **Milestone:** [Загрузка записи встречи · 6. Web: загрузка и удаление записи](https://github.com/StepanAndrosov/video-meet/milestone/6)
- **Issues:**
  - #24 features/upload-recording: область загрузки и проверка файла
  - #25 Загрузка частей с прогрессом, повтором и отменой
  - #26 Удаление записи с подтверждением
  - #27 UI-ревью и Playwright-проверка загрузки и удаления
- **Scope:**
  - Web: `features/upload-recording` — область загрузки (клавиатура, 44×44 px), проверка типа и размера, `PUT` частей по подписанным URL с прогрессом (`XMLHttpRequest`, т. к. `fetch` не даёт прогресс отправки), повтор части до 3 раз, «Отменить» (abort + `DELETE`), «Загрузка прервалась» + «Повторить»/«Отменить», `beforeunload`. Удаление с диалогом подтверждения. Лимит и форматы на клиенте — с комментарием на схему API. Эндпоинты start/complete/delete в `shared/api/endpoints/recordings.ts`.
  - Docs: `apps/web/CLAUDE.md`, `apps/web/README.md` (первый слайс `features`).
  - Решено при реализации: слайс `features/upload-recording` не создан — его использует одна страница, и Steiger (`fsd/insignificant-slice`) требует слить его со страницей; загрузка живёт в `_pages/meeting` (`model/use-recording-upload.ts`, `model/recording-file.ts`, `lib/put-part.ts`, `ui/recording-upload.tsx`), удаление — `ui/delete-recording-button.tsx`. В `features` её вынесут, когда появится вторая страница. Область загрузки — без новой зависимости: кнопка «Choose file» (HeroUI `Button`, Enter/Space) открывает скрытый `<input type="file">`, перетаскивание — обработчики `drag*` на области. Лимит на клиенте — `NEXT_PUBLIC_RECORDING_MAX_SIZE_BYTES` (по умолчанию 2 ГиБ), равный `RECORDING_MAX_SIZE_BYTES` API; файл без MIME-типа получает тип своего расширения. Части уходят по 3 параллельно, каждая повторяется до 3 раз с паузой 1/2/4 с; запрос старта не прерывается отменой — если отмена пришла во время старта, созданная запись сразу удаляется. «Повторить» после обрыва удаляет незавершённую загрузку (`DELETE`) и начинает заново. Прогресс объявляется скрытой `aria-live`-строкой с шагом 10 %. Когда сфокусированная кнопка исчезает (старт, завершение, отмена, удаление), фокус переходит на заголовок блока «Recording». `AlertDialog` HeroUI по умолчанию не закрывается по Escape — включено явно. `useRecording.update` показывает запись после загрузки или удаления и перезапускает опрос. Playwright-проверка — на настоящих API и MinIO с лимитом 60 МБ через env; обрыв сети — `route.abort` запросов к хранилищу; бакет после отмены проверен через `ListObjectsV2` и `ListMultipartUploads`.
- **Out of scope:** «Заменить» (фаза 7), брошенные загрузки из другой сессии (фаза 8).
- **Verification:** lint, `lint:fsd`, typecheck; UI-ревью; Playwright (`browser_file_upload`): загрузка mp4 ~50 МБ до карточки, ошибка `.avi` и слишком большого файла (лимит снижен через env), отмена, обрыв сети (offline в DevTools/route abort), удаление, вид участника — desktop и 375 px. Проверить бакет после отмены (AC-6).
- **Done when:**
  - [x] AC-1, AC-4, AC-5, AC-6, AC-12 (UI) проверены в браузере.
  - [x] Загрузку можно пройти с клавиатуры, прогресс объявляется.
  - [x] Проверки FSD и UI-ревью пройдены, скриншоты сделаны.

### Phase 7: Повтор обработки и замена записи

- **Goal:** владелец перезапускает упавшую обработку и заменяет запись одним действием.
- **Covers:** FR-10, FR-12; AC-11.
- **Depends on:** 4, 6
- **Branch:** `feat/recording-retry-replace`
- **Milestone:** [Загрузка записи встречи · 7. Повтор обработки и замена записи](https://github.com/StepanAndrosov/video-meet/milestone/7)
- **Issues:**
  - #28 POST …/recording/retry: повтор обработки
  - #29 Web: «Повторить обработку» и «Заменить»
- **Scope:**
  - API: `RetryRecordingProcessingCommand` → `POST …/retry` (только владелец, только из `failed`, иначе `409`).
  - Web: «Повторить обработку» в состоянии `failed`; «Заменить» с подтверждением = `DELETE` + запуск загрузки фазы 6 (`useRecordingUpload` в `_pages/meeting`).
  - Docs: `apps/api/README.md` (маршрут), web-доки при новых слайсах.
  - Решено при реализации: переход `failed` → `uploaded` — одним условным `updateMany`, поэтому два одновременных повтора ставят запись в очередь один раз (второй получает `409`); сбой очереди, как и после `complete`, не ошибка ответа — запись ждёт в `uploaded` следующего старта. E2E маршрута — в `recording-processing.e2e-spec.ts` (нужен воркер). Web: `ui/retry-processing-button.tsx` (только в `failed`; `409`/`404` → тихий перезапрос) и `ui/replace-recording-button.tsx`: сначала выбор файла и его проверка (неподходящий файл не удаляет запись), затем подтверждение, `DELETE` и загрузка через `useRecordingUpload` страницы. Если новый файл не начнёт загружаться (например, `429`), старая запись уже удалена — блок показывает область загрузки с ошибкой.
- **Verification:** unit на handler (успех, `403`, `404`, `409`); e2e на маршрут; Playwright: `failed` → повтор → `ready`, замена — desktop и 375 px; UI-ревью.
- **Done when:** [x] AC-11 проверен; [x] замена оставляет ровно одну запись и один объект; [x] тесты, lint, UI-ревью пройдены.

### Phase 8: Очистка брошенных загрузок

- **Goal:** записи в `uploading` старше 24 ч исчезают вместе с частичными данными; владелец видит незавершённую загрузку и может начать заново.
- **Covers:** FR-19; AC-17.
- **Depends on:** 2, 4, 6
- **Branch:** `feat/recording-stale-cleanup`
- **Milestone:** [Загрузка записи встречи · 8. Очистка брошенных загрузок](https://github.com/StepanAndrosov/video-meet/milestone/8)
- **Issues:**
  - #30 Периодическая очистка брошенных загрузок
  - #31 Web: состояние «Загрузка не завершена»
- **Scope:**
  - API: команда очистки (abort multipart и удаление строки), которую запускает повторяемая задача BullMQ (job scheduler) — выполняется один раз даже при нескольких инстансах API; порог в env (`RECORDING_STALE_UPLOAD_HOURS`, по умолчанию 24).
  - Web: состояние «Загрузка не завершена» для записи в `uploading`, открытой не в той сессии, что загружает, с «Начать заново» (`DELETE` + новая загрузка).
  - Docs: `apps/api/AGENTS.md`, `apps/api/README.md` (задача, env, зависимость).
  - Решено при реализации: отдельная очередь `recording-cleanup` с job scheduler `stale-upload-cleanup` (раз в час), который каждый инстанс upsert-ит при старте (`StaleUploadCleanupScheduler`, без ожидания, как восстановление обработки); работа — `CleanUpStaleUploadsCommand`. Строка удаляется первой и только если ещё `uploading` (условный `deleteMany`): `complete`, пришедший позже, не найдёт строки и удалит свой файл; затем abort multipart и удаление объекта, сбой хранилища логируется (ключ и upload id) и не останавливает остальные. `RECORDING_STALE_UPLOAD_HOURS` — от 7 (части подписаны на 6 ч, живая загрузка не обрывается) до 720. Web: состояние для владельца, когда запись `uploading`, а эта вкладка её не грузит, — `Alert` «The upload was not finished» и «Start over» (`ReplaceRecordingButton` в режиме `restart`: выбор файла, подтверждение, `DELETE`, загрузка); участник видит прежний текст.
- **Verification:** unit на команду очистки (выбирает только старые `uploading`); e2e: запись с `createdAt` в прошлом → после запуска очистки нет строки и multipart (AC-17); Playwright для нового состояния; UI-ревью.
- **Done when:** [x] AC-17 проверен; [x] тесты, lint, UI-ревью пройдены; документация обновлена.

## 4. Requirement coverage

| Requirement | Phase                                        |
| ----------- | -------------------------------------------- |
| FR-1        | 2                                            |
| FR-2        | 2 (API), 6 (UI)                              |
| FR-3        | 2 (сервер), 6 (клиент)                       |
| FR-4        | 2 (сервер), 6 (клиент)                       |
| FR-5        | 2 (сервер), 6 (UI)                           |
| FR-6        | 1 (модель), 2                                |
| FR-7        | 2 (`uploading` → `uploaded`), 4              |
| FR-8        | 4                                            |
| FR-9        | 4                                            |
| FR-10       | 7                                            |
| FR-11       | 2 (API), 6 (UI); удаление встречи — частично |
| FR-12       | 7                                            |
| FR-13       | 5                                            |
| FR-14       | 5                                            |
| FR-15       | 1                                            |
| FR-16       | 5                                            |
| FR-17       | 3, 5 (блок записи)                           |
| FR-18       | 3                                            |
| FR-19       | 8                                            |
| FR-20       | 6                                            |
| AC-1        | 6                                            |
| AC-2        | 2 (API), 6 (UI)                              |
| AC-3        | 1, 2                                         |
| AC-4        | 2 (API), 6 (UI)                              |
| AC-5        | 2 (API), 6 (UI)                              |
| AC-6        | 2, 6                                         |
| AC-6a       | 2                                            |
| AC-7        | 2                                            |
| AC-8        | 4                                            |
| AC-9        | 4, 5 (причина в UI)                          |
| AC-10       | 4                                            |
| AC-11       | 7                                            |
| AC-12       | 2, 6 — кроме удаления встречи                |
| AC-13       | 5                                            |
| AC-14       | 1, 5                                         |
| AC-15       | 5                                            |
| AC-16       | 3, 5                                         |
| AC-17       | 8                                            |

Deferred: часть FR-11 / AC-12 «удаление встречи удаляет объект записи в хранилище» — в API нет маршрута удаления встречи. Схема (`onDelete: Cascade`, фаза 1) удаляет метаданные; удаление объекта добавляется вместе с будущим маршрутом удаления встречи. Пока это так, Done из раздела 13 PRD считается выполненным без второй половины AC-12.

## 5. Risks and open questions

- [x] Хранилище — решено: `@aws-sdk/client-s3` + `@aws-sdk/s3-request-presigner` за интерфейсом `StorageService`; `@nestjs/storage` не используется.
- [ ] Удаление объекта при удалении встречи — отложено до маршрута `DELETE /meetings/:id` (решение пользователя); при его появлении обработчик удаления встречи должен удалять объект (например, через команду модуля `recordings` на шине).
- [x] Ответ `GET …/recording` без записи — решено: `{ recording: null }`, чтобы отличать «нет записи» от «нет доступа».
- [x] Поле `recording` в `GET /meetings/:id` — решено: не добавлять, запись читается отдельным запросом.
- [x] Планировщик очистки брошенных загрузок (фаза 8) — решено: повторяемая задача BullMQ, не `@nestjs/schedule`; фаза 8 зависит от фазы 4.
- [x] E2E начинают требовать MinIO (фаза 1) и Redis (фаза 4) — таблица «Needs» в `apps/api/AGENTS.md` обновлена; `npm test` (pre-commit) должен оставаться без внешних сервисов.
- [ ] В web нет тест-раннера — логика multipart (разбиение, повтор частей) проверяется только Playwright; при желании добавить Vitest в web отдельной задачей.
- [ ] Сколько хранить записи и квоты на пользователя — не блокируют фазы, по умолчанию бессрочно и без квот (PRD).
