# Research: технология загрузки записи встречи

| Field   | Value                                                                        |
| ------- | ---------------------------------------------------------------------------- |
| Plan    | [docs/plan/meeting-recording-upload.md](../plan/meeting-recording-upload.md) |
| PRD     | [docs/prd/meeting-recording-upload.md](../prd/meeting-recording-upload.md)   |
| Created | 2026-12-17                                                                   |

Цель — проверить технические решения плана (прямая загрузка в S3 по подписанным URL, multipart, MinIO, BullMQ, throttler) и найти подводные камни до начала фаз 1–8. Раздел 1 — выводы, которые меняют план; остальное — как делать.

## 1. Главные выводы (что поправить в плане)

1. **MinIO community больше не распространяется в собранном виде.** По нескольким источникам, с осени 2025 MinIO перестал публиковать бинарники и Docker-образы community-редакции, репозиторий переведён в maintenance/archived, образы `minio/minio` на Docker Hub могли быть удалены. Фаза 1 не должна жёстко опираться на `minio/minio:latest`. См. раздел 2.
2. **AWS SDK v3 ≥ 3.729.0 по умолчанию добавляет CRC32-чексуммы** в запросы загрузки. В подписанных URL для `PutObject`/`UploadPart` это даёт параметры `x-amz-checksum-crc32` / `x-amz-sdk-checksum-algorithm`, которые браузер не присылает, и S3-совместимые хранилища отвечают `SignatureDoesNotMatch` или `XAmzContentChecksumMismatch`. Клиент нужно создавать с `requestChecksumCalculation: 'WHEN_REQUIRED'` и `responseChecksumValidation: 'WHEN_REQUIRED'` и проверять e2e-тестом, что в URL нет `x-amz-checksum-*`. См. раздел 3.3.
3. **Подписывать все части сразу при старте рискованно.** Файл 2 ГБ на медленном канале (10 Мбит/с ≈ 30 мин, 2 Мбит/с ≈ 2,5 ч) может не уложиться в TTL ссылок. Лучше добавить маршрут `POST …/recording/parts` (подписать пачку номеров частей по запросу) или подписывать при старте только первую пачку. Это небольшое расширение фазы 2. См. раздел 4.2.
4. **BullMQ игнорирует задачу с уже существующим `jobId`.** План ставит `jobId` = id записи. Если завершённая или упавшая задача хранится в Redis, повтор обработки (фаза 7) и восстановление (фаза 4) молча ничего не поставят. Нужно `removeOnComplete: true`, `removeOnFail: true` (статус живёт в Postgres, а не в Redis) или `jobId` вида `<recordingId>-<attempt>`. Двоеточие в custom `jobId` запрещено, числовые id тоже; UUIDv7 из Prisma подходит. См. раздел 6.
5. **Lifecycle-правило `AbortIncompleteMultipartUpload` может не поддерживаться** локальным хранилищем (для MinIO подтверждения не нашлось; у MinIO есть свой механизм `MINIO_API_STALE_UPLOADS_EXPIRY`, по умолчанию 24 ч). Основой очистки остаётся задача фазы 8; правило бакета — только страховка, и init-скрипт не должен падать, если оно не поддержано.
6. **Throttler по умолчанию считает лимит по IP и в памяти процесса.** Для «10 в час на пользователя» нужен свой `getTracker` (id пользователя из JWT), а для нескольких инстансов API — Redis-хранилище (Redis появляется в фазе 4, фаза 2 раньше, поэтому сначала in-memory). См. раздел 7.

## 2. Локальное S3-хранилище

Код приложения зависит только от S3 API через `StorageService`, так что хранилище в `docker-compose.yml` можно сменить без изменений в коде. Требования к нему: presigned `PUT` для `UploadPart`, multipart (create/upload part/complete/abort/list), CORS на бакете с `ExposeHeaders: ETag`, `Range`-запросы для `<video>`, по возможности `ListMultipartUploads` (нужен для e2e AC-6 и AC-17).

| Вариант                                                             | Плюсы                                                                                               | Минусы                                                                                                                                                            |
| ------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| MinIO, закреплённый релиз (последний образ, community-форк/зеркало) | Знакомый, лучшая совместимость с S3, `mc` для init, `MINIO_API_STALE_UPLOADS_EXPIRY`                | Не получает обновлений и патчей безопасности; доступность образа надо проверить на старте фазы 1; форки (например, `pgsty/silo`) поддерживаются сторонними людьми |
| Garage                                                              | Активно развивается, лёгкий, `PutBucketCors` и multipart реализованы, неподдержанное отвечает `501` | Нужен init: layout кластера, создание ключа и бакета через `garage` CLI; lifecycle-правила — проверить по актуальной таблице совместимости                        |
| RustFS                                                              | Apache 2.0, позиционируется как замена MinIO, multipart и presigned заявлены                        | Молодой проект; оговорки о пограничных случаях multipart; CORS настраивается env-переменными — проверить `ExposeHeaders`                                          |
| SeaweedFS / LocalStack                                              | SeaweedFS зрелый; LocalStack ближе всего к AWS                                                      | SeaweedFS тяжелее в настройке; LocalStack — эмулятор, бесплатная редакция ограничена                                                                              |

**Рекомендация:** в начале фазы 1 сделать короткий spike (≤ 0,5 дня): поднять кандидата, прогнать скрипт «create multipart → presigned PUT части из браузерного `fetch`/curl → complete → presigned GET с `Range` → list multipart uploads». Первым пробовать закреплённый по digest образ MinIO (если он доступен), вторым — Garage. Тег образа закреплять, не `latest`. Названия переменных в плане (`STORAGE_*`) уже нейтральны — оставить; в документации писать «S3-совместимое хранилище (MinIO)», чтобы замена не требовала переименований.

Init-контейнер: настраивать CORS и lifecycle через S3 API (`aws s3api put-bucket-cors`, `put-bucket-lifecycle-configuration` в образе `amazon/aws-cli`) или `mc`, если остаётся MinIO. S3 API переносим между хранилищами. Пример CORS:

```json
{
  "CORSRules": [
    {
      "AllowedOrigins": ["http://localhost:3000"],
      "AllowedMethods": ["PUT", "GET", "HEAD"],
      "AllowedHeaders": ["*"],
      "ExposeHeaders": ["ETag"],
      "MaxAgeSeconds": 3600
    }
  ]
}
```

Без `ExposeHeaders: ETag` браузер не прочитает `ETag` из ответа `PUT`, и `complete` собрать нельзя: это самая частая поломка прямой multipart-загрузки. У MinIO по умолчанию глобальный CORS `*`, а после задания CORS на бакете глобальные настройки для этого бакета перестают действовать.

## 3. Серверная часть хранилища (`StorageModule`)

### 3.1. Библиотеки

- `@aws-sdk/client-s3`, `@aws-sdk/s3-request-presigner` — как в плане. `@aws-sdk/lib-storage` (`Upload`) не нужен: он для загрузки с сервера, а у нас сервер файл не трогает.
- Один `S3Client` на модуль (provider), конфиг:

```ts
new S3Client({
  endpoint: env.STORAGE_ENDPOINT, // http://localhost:9000
  region: env.STORAGE_REGION, // us-east-1 для MinIO
  forcePathStyle: true, // http://host/bucket/key вместо bucket.host
  credentials: { accessKeyId, secretAccessKey },
  requestChecksumCalculation: 'WHEN_REQUIRED',
  responseChecksumValidation: 'WHEN_REQUIRED',
});
```

### 3.2. Хост в подписи

Подпись SigV4 включает `Host`. Сейчас API запускается на хосте (`npm run dev:api`), а не в Docker, поэтому `STORAGE_ENDPOINT=http://localhost:9000` годится и для запросов API, и для браузера. Если API когда-нибудь уедет в контейнер (`http://minio:9000`), понадобится второй клиент только для подписи с публичным адресом (`STORAGE_PUBLIC_ENDPOINT`). Это стоит описать одной строкой в `apps/api/AGENTS.md`, но сейчас не реализовывать.

### 3.3. Чексуммы (SDK ≥ 3.729.0)

С версии 3.729.0 SDK сам считает CRC32 для операций загрузки. Для presigned URL это значит:

- в URL `UploadPart` могут попасть `x-amz-checksum-crc32=…` и `x-amz-sdk-checksum-algorithm`, рассчитанные для пустого тела → хранилище отвергает часть;
- для S3-совместимых хранилищ были отдельные баги с новыми заголовками (см. `aws-sdk-js-v3#6888`, `minio#20944`).

Что делать: флаги `WHEN_REQUIRED` выше; unit-тест `StorageService`, который проверяет, что подписанный URL части не содержит `x-amz-checksum`; e2e с реальным `PUT` по ссылке. Целостность обеспечивается сверкой размера в `complete` и в обработке (FR-8); per-part чексуммы в v1 не нужны.

### 3.4. Операции `StorageService`

```ts
interface StorageService {
  createMultipartUpload(key, contentType): Promise<{ uploadId }>;
  signUploadParts(key, uploadId, partNumbers: number[], ttl): Promise<{ partNumber; url }[]>;
  completeMultipartUpload(key, uploadId, parts: { partNumber; etag }[]): Promise<void>;
  abortMultipartUpload(key, uploadId): Promise<void>;
  listUploadedParts(key, uploadId): Promise<{ partNumber; etag; size }[]>; // возобновление, проверка
  headObject(key): Promise<{ size; contentType } | null>;
  deleteObject(key): Promise<void>;
  signDownload(key, { fileName, contentType, disposition: 'inline' | 'attachment', ttl }): Promise<string>;
}
```

- Ошибки сети и `5xx` SDK переводить в доменную ошибку → `503` (как в плане). `NoSuchUpload` при abort — не ошибка (идемпотентное удаление). `NoSuchKey` в `headObject` → `null`.
- `uploadId` хранить в `MeetingRecording` (новое поле `uploadId String?`, в плане его нет): без него нельзя сделать abort, complete и очистку брошенных загрузок. Очищать после `complete`.
- `ContentType` задаётся в `CreateMultipartUpload`, его потом отдаёт `GET` — важно для `<video>`.

### 3.5. Ссылки на просмотр и скачивание

- Две ссылки из одного ключа: `playbackUrl` с `ResponseContentDisposition: inline` и `downloadUrl` с `attachment`. Обе через `GetObjectCommand` + `getSignedUrl(…, { expiresIn: RECORDING_URL_TTL_SECONDS })`. Максимум SigV4 — 7 суток; FR-15 требует ≤ 900 с — ограничить в zod-схеме (`max(900)`).
- Имя файла может быть кириллическим: `Content-Disposition` собирать по RFC 6266/5987 — `attachment; filename="<ascii-фолбэк>"; filename*=UTF-8''<encodeURIComponent(name)>`. Кавычки и `\` в ASCII-фолбэке заменять. Добавить unit-тест на имя «Встреча 12.12.mp4».
- `<video>` сам делает `Range`-запросы по presigned GET, S3/MinIO их поддерживают. Ссылка истекает во время просмотра → следующий `Range`-запрос получит `403`; страница может перезапросить `GET …/recording` по событию `error` у `<video>` (фаза 5, опционально; PRD требует только обновления при перезагрузке).
- Опрос статуса каждые 5–10 с (FR-16) выдаёт новые ссылки при каждом ответе: на клиенте не менять `src` плеера, если запись уже `ready` и `src` задан, иначе видео начнёт загружаться заново.

## 4. Протокол загрузки (API ↔ браузер ↔ хранилище)

### 4.1. Поток

```
Browser                       API                                 S3
  | POST /meetings/:id/recording {fileName, mimeType, size}
  |----------------------------->| проверки (владелец, 409, тип, размер)
  |                              | INSERT recording(uploading)       |
  |                              | CreateMultipartUpload ------------>| uploadId
  |<---- {recordingId, partSize, partCount, parts:[{n,url}] (первая пачка)}
  | PUT part n (XHR, 3–4 параллельно) ------------------------------->| ETag
  | POST …/recording/parts {partNumbers}  (если URL кончились/истекли)
  | POST …/recording/complete {parts:[{partNumber, etag}]}
  |----------------------------->| CompleteMultipartUpload ---------->|
  |                              | HeadObject: size == заявленный? -->|
  |                              | UPDATE status=uploaded, uploadId=null; enqueue (фаза 4)
  |<---- recording
```

Порядок в старте: сначала строка в БД (уникальный `meetingId` даёт `409` даже при гонке двух запросов — ловить `P2002`), потом `CreateMultipartUpload`; если хранилище упало — удалить строку и вернуть `503`. Ключ `meetings/<meetingId>/<recordingId>` без имени файла — как в плане, имя только в БД и в `Content-Disposition`.

### 4.2. Размер части и подпись

Ограничения S3 (MinIO те же): часть от 5 МиБ до 5 ГиБ (последняя может быть меньше), не больше 10 000 частей, номера 1…10 000.

- Размер части вычисляет **сервер** и возвращает клиенту: `partSize = max(8 МиБ, ceil(size / 10 000))` с округлением до МиБ. Для 2 ГБ при 8 МиБ — 239 частей; при 16 МиБ — 120. Рекомендация: 10 МиБ — компромисс между накладными расходами и ценой повтора при обрыве (повторяется ≤ 10 МиБ).
- PRD: multipart для файлов > 100 МБ. Проще всегда использовать multipart (файл ≤ 10 МиБ — одна часть): один код-путь на клиенте и сервере, а отмена и очистка работают одинаково. Требование NFR этим выполняется.
- Подпись: при старте вернуть URL для первых N частей (например, 20), остальные клиент берёт через `POST …/recording/parts` пачками. Этот маршрут: только владелец, только в `uploading`, номера в `1…partCount`. TTL ссылок частей — отдельный от ссылок просмотра, например 15 мин (`RECORDING_UPLOAD_URL_TTL_SECONDS`). Альтернатива без нового маршрута — подписать все части сразу с TTL в несколько часов; это проще, но длинные TTL противоречат духу FR-15, а 2 ГБ на медленном канале всё равно могут не уложиться.
- Размер части подписью не ограничивается. Лимит соблюдается так: число частей ограничено `partCount`, а в `complete` сервер сверяет `HeadObject.ContentLength` с заявленным `size`; при несовпадении — удалить объект и запись, `400`. Злоупотребление «залить гигабайты и не вызвать complete» ограничено числом выданных URL × 5 ГиБ и очисткой фазы 8. Для v1 приемлемо, зафиксировать в разделе рисков.

### 4.3. Complete

- Тело: `parts: [{ partNumber, etag }]`, отсортировано по `partNumber`, без дыр, `length === partCount` — проверять zod-схемой. ETag передаётся как есть (с кавычками).
- Можно не доверять клиенту и собрать список через `ListParts` на сервере — это устойчивее к потерянным ETag. Рекомендация: принимать от клиента, но при `InvalidPart` вернуть `400`; `ListParts` пригодится для возобновления (раздел 5.3).
- Повторный `complete` для уже `uploaded` — `409` (или идемпотентный `200`; выбрать и описать в README).

### 4.4. Отмена и удаление

`DELETE` в `uploading`: `AbortMultipartUpload` (игнорировать `NoSuchUpload`) → удалить строку. AWS предупреждает, что части, загружаемые в момент abort, могут «пережить» его, поэтому клиент сначала прерывает свои XHR, затем вызывает `DELETE`. Для e2e AC-6 после abort проверять `ListMultipartUploads` по префиксу ключа. В других статусах: `DeleteObject` → удалить строку. Если хранилище упало после удаления строки — объект осиротеет; порядок «сначала хранилище, потом строка» безопаснее (как в плане).

## 5. Клиент (web)

### 5.1. Своя реализация или Uppy

| Вариант                                       | За                                                                                                                                                                                          | Против                                                                                                           |
| --------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| Своя на `XMLHttpRequest` (как в плане)        | ~200 строк, полный контроль над UI на HeroUI, нет новой зависимости, хорошо ложится в `features/upload-recording`                                                                           | Параллельность, повторы, прогресс, отмену писать и тестировать самому; в web нет тест-раннера                    |
| `@uppy/core` + `@uppy/aws-s3` (без Dashboard) | Готовые multipart, параллельность, повтор, пауза/возобновление; хуки `createMultipartUpload`, `signPart`, `completeMultipartUpload`, `abortMultipartUpload`, `listParts` ложатся на наш API | Зависимость с собственной моделью состояния; UI всё равно свой; размер бандла; конфликт с FSD-обёрткой минимален |

**Рекомендация:** своя реализация — объём небольшой, а учебный проект выигрывает от прозрачности. Логику (разбиение, очередь частей, повтор) вынести в чистые функции в `features/upload-recording/lib`, чтобы их можно было покрыть Vitest, если его добавят (риск из плана). Если сроки поджимают — Uppy `aws-s3` с `shouldUseMultipart: () => true` и своими хуками; протокол API из раздела 4 подходит под оба варианта без изменений.

### 5.2. Детали реализации

- `file.slice(start, end)` — `Blob` без чтения в память; отправлять `xhr.send(blob)`. Не задавать `Content-Type` на `PUT` части (он не подписан; браузер для `Blob` без типа его не ставит).
- Прогресс: `xhr.upload.onprogress` по каждой части; общий процент = сумма загруженных байт / размер. Байты части при повторе обнулять. `fetch` не даёт прогресса отправки (streaming upload в `fetch` есть только в Chromium и требует HTTP/2) — XHR оправдан.
- Параллельность 3–4 части. Повтор части до 3 раз с экспоненциальной задержкой (1, 2, 4 с) на сетевые ошибки и `5xx`; на `403` (истёк URL) — запросить новую подпись и повторить без расхода попыток.
- `ETag` из `xhr.getResponseHeader('ETag')`; `null` → почти всегда нет `ExposeHeaders` в CORS — понятная ошибка в консоли.
- Отмена: `AbortController`-подобный флаг + `xhr.abort()` для всех активных, затем `DELETE`. `beforeunload` (FR из плана) — только предупреждение; `DELETE` при закрытии вкладки надёжно не отправить (`fetch(…, { keepalive: true })` возможен, но с JWT в заголовке и `DELETE` — не гарантируется), поэтому брошенные загрузки закрывает фаза 8.
- Проверка до старта: расширение и `file.type` по списку из PRD; `file.type` для `.mkv`, `.m4a`, `.mov` в разных ОС бывает пустым или нестандартным (`audio/x-m4a`, `video/quicktime`) — разрешать по расширению и нормализовать MIME перед отправкой на сервер.
- Опрос и загрузка в одной вкладке: пока идёт загрузка, опрос статуса не нужен (статус `uploading` знает клиент).

### 5.3. Возобновление после обрыва

В фазе 6 достаточно «Загрузка прервалась» + «Повторить»: повтор продолжает тот же `uploadId`, пропуская уже загруженные части (их номера клиент знает). После перезагрузки страницы `File` потерян, поэтому полноценное возобновление между сессиями не делать — это и есть «Начать заново» фазы 8. Маршрут/операция `ListParts` полезны, если позже захочется возобновлять по повторно выбранному файлу.

## 6. Обработка: BullMQ

- `@nestjs/bullmq` + `bullmq`; процессор — класс с `@Processor('recording-processing')`, наследник `WorkerHost`. Подключение — `BullModule.forRootAsync` с данными из `ConfigService`.
- **`jobId`:** custom id не может быть числом и содержать `:`; задача с существующим id **игнорируется**, если она ещё хранится (waiting, active, completed, failed). Поэтому: `jobId: recordingId`, `removeOnComplete: true`, `removeOnFail: true`. Тогда восстановление при старте и повтор (фаза 7) ставят задачу заново, а пока она в очереди/в работе — дубликат отбрасывается. Альтернатива — встроенная дедупликация (`deduplication: { id }`), но `jobId` проще.
- Статус — источник истины в Postgres. Процессор: `uploaded → processing` условным `updateMany({ where: { id, status: { in: ['uploaded', 'processing'] } } })` (если запись удалили или статус другой — выйти), проверка `headObject`, `ready`/`failed` с причиной. Повторная доставка задачи (stalled job после рестарта) должна быть безопасна — так и выходит.
- Восстановление (FR-9): `OnApplicationBootstrap` → найти записи `uploaded`/`processing` → `queue.add` для каждой. BullMQ сам возвращает «зависшие» active-задачи в очередь (stalled-проверка), а сканирование БД закрывает случай «строка обновилась, а `add` не дошёл до Redis».
- Ретраи BullMQ (`attempts: 3`, `backoff: exponential`) — для временных ошибок хранилища; «объекта нет» и «размер не совпал» — сразу `failed` (бросать `UnrecoverableError`).
- Redis для BullMQ: `maxmemory-policy noeviction` (иначе Redis может выбросить ключи очереди); для worker-соединения `maxRetriesPerRequest: null`. Образ `redis:8-alpine` или `valkey/valkey` — тоже закреплённый тег.
- Unit-тесты без Redis (требование плана): процессор тестировать как класс с моками `PrismaService`/`StorageService`, очередь подменять через `getQueueToken('recording-processing')`.
- Фаза 8: `queue.upsertJobScheduler('stale-uploads-cleanup', { every: 60 * 60 * 1000 }, { name: 'cleanup' })` — идемпотентно при каждом старте и выполняется один раз при нескольких инстансах. Удобно держать в отдельной очереди `recording-maintenance`, чтобы не смешивать с обработкой.

## 7. Ограничение частоты (`@nestjs/throttler`)

- Подключить `ThrottlerModule.forRoot([{ name: 'recording-start', ttl: 3_600_000, limit: 10 }])`, guard вешать только на маршрут старта (`@UseGuards(JwtAuthGuard, UserThrottlerGuard)` + `@Throttle`), не глобально — иначе лимит ударит по всем маршрутам.
- `UserThrottlerGuard extends ThrottlerGuard` с `getTracker(req) { return req.user?.id ?? req.ip }`; JWT-guard должен идти раньше, чтобы `req.user` был заполнен.
- Хранилище — in-memory по умолчанию; при нескольких инстансах лимит считается на инстанс. После фазы 4 можно перейти на Redis-хранилище (`@nest-lab/throttler-storage-redis`) — отметить в рисках, в v1 не обязательно.
- E2E «429 на 11-й старт»: между стартами удалять запись (`DELETE`), иначе 2-й старт получит `409`.

## 8. Тестирование

- E2E фаз 1–2 требуют хранилища: в `beforeAll` создавать бакет с уникальным именем или чистить префикс `meetings/` после теста. Реальный `PUT` частей делать из Node (`fetch` с `Blob`/`Buffer`) — проверяет подписи без браузера. Минимальная часть 5 МиБ → тестовый файл из двух частей ≈ 5 МиБ + 1 байт генерировать в памяти.
- Проверка AC-14 (истечение ссылки) — не ждать 15 мин: в e2e подписать с `expiresIn: 1` и подождать 2 с.
- Проверка памяти API (NFR, 50 МБ) — скрипт, который грузит файл ~1 ГБ и снимает `process.memoryUsage().rss` через debug-маршрут или `--inspect`; так как байты идут мимо API, рост должен быть около нуля.
- Playwright (фаза 6): `browser_file_upload` + файл 50 МБ, сгенерированный в `screenshots/`-соседней git-ignored папке (`mkfile`/`dd`); обрыв сети — `page.route('**/meetings/**', r => r.abort())` на URL хранилища.

## 9. Конфигурация (итог)

| Переменная                           | Где | По умолчанию             | Примечание                                         |
| ------------------------------------ | --- | ------------------------ | -------------------------------------------------- |
| `STORAGE_ENDPOINT`                   | API | —                        | `http://localhost:9000`                            |
| `STORAGE_REGION`                     | API | `us-east-1`              |                                                    |
| `STORAGE_BUCKET`                     | API | `recordings`             |                                                    |
| `STORAGE_ACCESS_KEY` / `_SECRET_KEY` | API | —                        | не root-ключи хранилища, если оно позволяет        |
| `RECORDING_URL_TTL_SECONDS`          | API | `900`                    | zod `max(900)` (FR-15)                             |
| `RECORDING_UPLOAD_URL_TTL_SECONDS`   | API | `900`                    | новое: TTL ссылок частей                           |
| `RECORDING_PART_SIZE_BYTES`          | API | `10485760` (10 МиБ)      | новое, `min(5 МиБ)`                                |
| `RECORDING_MAX_SIZE_BYTES`           | API | `2147483648`             | клиент получает лимит из ответа API или из env web |
| `REDIS_URL`                          | API | `redis://localhost:6379` | фаза 4                                             |
| `RECORDING_STALE_UPLOAD_HOURS`       | API | `24`                     | фаза 8                                             |

Лимит размера и список форматов нужны и на клиенте: чтобы не дублировать числа, их можно отдавать в ответе `GET …/recording` (`limits: { maxSizeBytes, formats }`) или задать `NEXT_PUBLIC_RECORDING_MAX_SIZE_BYTES` с комментарием-ссылкой на схему API (как в плане).

## 10. Изменения в модели данных к плану

`MeetingRecording` дополнительно к полям FR-6: `uploadId String?` (id multipart-загрузки, `null` после complete), `partSize Int` и `partCount Int` (чтобы сервер мог проверять номера частей и выдавать новые подписи), индекс `(status, createdAt)` для очистки фазы 8. Размер — `BigInt` (2 ГБ > `Int` 2³¹−1 = 2 147 483 647; лимит 2 ГиБ = 2 147 483 648 уже не влезает) — в JSON отдавать числом (`Number(size)`, безопасно до 2⁵³).

## 11. Открытые вопросы

- [ ] Какое хранилище в `docker-compose.yml` — решить по итогам spike в начале фазы 1 (раздел 2).
- [ ] Маршрут `POST …/recording/parts` для пачечной подписи — добавить в фазу 2 (рекомендуется) или подписывать всё при старте с длинным TTL.
- [ ] Повторный `complete`: `409` или идемпотентный `200`.
- [ ] Свой XHR-загрузчик или Uppy `aws-s3` (рекомендация — свой).

## Sources

- [MinIO Is in Maintenance Mode: S3-Compatible Storage Alternatives (Elest.io)](https://blog.elest.io/minio-is-in-maintenance-mode-your-guide-to-s3-compatible-storage-alternatives/)
- [MinIO Maintenance Mode Explained (alexandre-vazquez.com)](https://alexandre-vazquez.com/minio-maintenance-mode-s3-open-source-alternatives/)
- [MinIO Nuked Its Docker Hub Repos (vonng.com)](https://vonng.com/en/db/silo-is-coming/)
- [MinIO — Wikipedia](https://en.wikipedia.org/wiki/MinIO)
- [MinIO AIStor: CORS Configuration](https://docs.min.io/aistor/administration/cors-configuration/)
- [MinIO config reference (stale_uploads_expiry)](https://go-mod-viewer.appspot.com/github.com/minio/minio@v0.0.0-20240328213742-3f72439b8a27/docs/config/README.md)
- [Garage: S3 Compatibility status](https://garagehq.deuxfleurs.fr/reference_manual/s3_compatibility.html)
- [RustFS: S3 protocol](https://docs.rustfs.com/administration/protocols/s3)
- [AWS SDK for JavaScript v3: Data integrity protection with S3 checksums](https://docs.aws.amazon.com/sdk-for-javascript/v3/developer-guide/s3-checksums.html)
- [@aws-sdk/s3-request-presigner README](https://npmjs.com/package/@aws-sdk/s3-request-presigner)
- [SignatureDoesNotMatch with pre-signed URL (Fly.io community)](https://community.fly.io/t/signaturedoesnotmatch-when-using-pre-signed-url-with-aws-sdk/23549)
- [XAmzContentChecksumMismatch with MinIO (AWS re:Post)](https://repost.aws/questions/QU5H7iryj4S3q4u5-UCsmasQ/xamzcontentchecksummismatch-the-provided-x-amz-checksum-header-does-not-match-what-was-computed)
- [S3 SignatureDoesNotMatch causes (Encore)](https://encore.dev/articles/s3-signature-does-not-match)
- [AWS: Abort incomplete multipart uploads with lifecycle](https://docs.aws.amazon.com/AmazonS3/latest/userguide/mpu-abort-incomplete-mpu-lifecycle-config.html)
- [BullMQ: Job IDs](https://docs.bullmq.io/guide/jobs/job-ids)
- [BullMQ: Deduplication](https://docs.bullmq.io/guide/jobs/deduplication)
- [NestJS: Rate limiting](https://docs.nestjs.com/security/rate-limiting)
- [@nestjs/throttler README](https://cdn.jsdelivr.net/npm/@nestjs/throttler@6.8.0/README.md)
