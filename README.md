# Node.js: разработка приложений в микросервисной архитектуре с нуля

Реализация заданий из книги **Юлии Поповой «Node.js: разработка приложений в
микросервисной архитектуре с нуля»** (БХВ-Петербург, 2024): цельное рабочее
приложение из трёх микросервисов с интеграцией через HTTP, Redis и Kafka,
распределёнными транзакциями (паттерн **Saga**) и развёртыванием в
Docker / Kubernetes.

> **Разворачиваете на новой машине?** Пошаговая инструкция со всеми командами,
> тестами и проверкой — в [GUIDE.md](GUIDE.md). Сквозная проверка API:
> `./scripts/smoke-test.sh`.

## Архитектура

```
                 ┌──────────────────────────────────────────────────────┐
                 │                      Клиент                         │
                 └──────┬───────────────────┬───────────────────┬───────┘
                        │                   │                   │
              POST /api/auth/login   /api/account/user   /api/transaction
                        │                   │                   │
                 ┌──────▼──────┐     ┌──────▼──────┐     ┌──────▼───────┐
                 │    Auth     │────▶│   Account   │◀────│ Transaction  │
                 │  :9001      │HTTP │   :9000     │     │   :9002      │
                 │  JWT + Redis│     │  PostgreSQL │     │  PostgreSQL  │
                 └─────────────┘     │  account-db │     │ transaction-db│
                                     │  + Redis    │     └──────▲───────┘
                                     └──────▲──────┘            │
                                            │   Kafka          │
                                            │  TransactionSaved│
                                            │  BalanceChanged  │
                                     ┌──────┴──────────────────┴───────┐
                                     │  Kafka (Zookeeper + broker)     │
                                     └─────────────────────────────────┘
```

| Сервис | Порт | Префикс | База данных | Назначение | Глава книги |
|---|---|---|---|---|---|
| **account** | 9000 | `/api/account` | PostgreSQL `account-db` | CRUD пользователей, баланс, проверка пароля (argon2), индексы, миграции | 1, 2, 3, 4 |
| **auth** | 9001 | `/api/auth` | — (Redis) | Аутентификация (JWT access/refresh), интеграция с Account по HTTP, кеш `login → userId` в Redis | 2, 3 |
| **transaction** | 9002 | `/api/transaction` | PostgreSQL `transaction-db` | Записи о транзакциях (WITHDRAWL / DEPOSIT / TRANSFER), статусы, паттерн Saga через Kafka | 4 |

**Инфраструктура** (`docker/docker-compose.yaml`):
PostgreSQL 16 (порты 5132→5432, базы создаёт `docker/sql/init.sql`),
Redis 7 + redis-commander (UI на :29094), Zookeeper + Kafka 7.6.1 (хост-доступ на
:29092), Kafka UI (на :29093). Версии образов закреплены, т. к. `:latest`
со временем перестали быть совместимы с конфигурацией из книги (PostgreSQL 18+
изменил каталог данных, Kafka 8 требует KRaft вместо Zookeeper, тег
`bitnami/redis:7.0` удалён с Docker Hub).

**Полный стек в Docker** (`docker/docker-compose.full.yaml`): та же
инфраструктура + три микросервиса (собираются из `Dockerfile` в их каталогах) +
контейнеры миграций `account_migration` и `transaction_migration`
(`Dockerfile.migration`), которые один раз применяют миграции и завершаются.
См. раздел «Запуск всего стека в Docker».

## Стек

Node.js · NestJS · TypeScript · PostgreSQL · TypeORM (миграции) · Redis (ioredis)
· Apache Kafka (@nestjs/microservices) · JWT (access/refresh) · argon2 ·
class-validator · Swagger · Docker · Docker-Compose · Kubernetes

## Быстрый старт (локально)

Требуются: Node.js ≥ 18, Docker с Docker Compose.

```bash
# 1. Поднять инфраструктуру (PostgreSQL, Redis, Kafka + UI)
cd docker
docker compose up -d
cd ..

# 2. Установить зависимости и собрать сервисы (в каждом каталоге — свой .env)
for s in account auth transaction; do (cd $s && npm ci && npm run build); done

# 3. Запустить три сервиса — каждый из своего каталога (три терминала),
#    т.к. .env читается из текущего рабочего каталога
cd account     && npm run start:prod   # :9000
cd auth        && npm run start:prod   # :9001
cd transaction && npm run start:prod   # :9002
# либо одной командой из корня: npm --prefix account run start:prod &
```

Миграции выполняются автоматически при старте (`DB_MIGRATIONS_RUN=true`);
можно запустить их и вручную: `npm run migration:run` (в каталоге сервиса).

Подробный пошаговый гайд для новой машины — [GUIDE.md](GUIDE.md).

## Тесты, линтер, CI (главы 1 и 5)

В каждом сервисе настроены ESLint + Prettier (`.eslintrc.js`, `.prettierrc`) и
Jest (`jest` в `package.json`, `*.spec.ts` рядом с кодом):

```bash
cd transaction   # или account, auth
npm run lint     # ESLint + Prettier --fix
npm run test     # unit-тесты (Jest + @nestjs/testing + jest-mock-extended)
npm run test:cov # с покрытием
npm run build    # сборка (nest build)
```

Покрыто тестами: `TransactionService` (create DEPOSIT/TRANSFER/WITHDRAWL,
публикация событий, updateStatus по `BalanceChanged`), `UserService`
(регистрация/хеширование argon2, проверка пароля, изменение баланса,
Saga-обработчик `applyTransactionSaved` с COMPLETED/FAILED, мягкое удаление +
сброс Redis), `AuthService` (login через Account + кеш Redis, refresh-токен).

GitHub Actions (`.github/workflows/`): `account.yaml`, `auth.yaml`,
`transaction.yaml` — на `push` и `workflow_dispatch` выполняют
`npm ci` → `lint` → `test` → `build` (глава 5 книги); `deploy.yaml` —
сборка Docker-образов и публикация в Docker Hub (нужны секреты
`DOCKERHUB_USERNAME`, `DOCKERHUB_TOKEN`).

## Запуск всего стека в Docker (глава 5)

```bash
cd docker
docker compose -f docker-compose.full.yaml up -d --build
```

Поднимаются: PostgreSQL, Redis, Zookeeper, Kafka, Kafka UI, redis-commander,
контейнеры миграций (`account_migration`, `transaction_migration` — завершаются
с кодом 0), а затем сервисы `account`, `auth`, `transaction` на портах
9000/9001/9002. Сервисы ждут успешного завершения миграций
(`condition: service_completed_successfully`). Остановка:
`docker compose -f docker-compose.full.yaml down`.

## Развёртывание в Kubernetes (глава 5)

```bash
# 1. Собрать образы сервисов и миграций
docker build -t account:1.0.0 ./account
docker build -t account-migration:1.0.0 -f ./account/Dockerfile.migration ./account
docker build -t auth:1.0.0 ./auth
docker build -t transaction:1.0.0 ./transaction
docker build -t transaction-migration:1.0.0 -f ./transaction/Dockerfile.migration ./transaction

# 2. Загрузить образы в кластер (kind / minikube)
kind load docker-image account:1.0.0 account-migration:1.0.0 auth:1.0.0 transaction:1.0.0 transaction-migration:1.0.0
# или: minikube image load account:1.0.0 account-migration:1.0.0 auth:1.0.0 transaction:1.0.0 transaction-migration:1.0.0

# 3. Развернуть
kubectl apply -f k8s/namespace.yaml
kubectl apply -f k8s/configmap.yaml -f k8s/secrets.yaml
kubectl apply -f k8s/postgres.yaml -f k8s/redis.yaml -f k8s/kafka.yaml
kubectl apply -f k8s/migrations.yaml               # Job'ы миграций
kubectl -n book wait --for=condition=complete job/account-migration job/transaction-migration --timeout=180s
kubectl apply -f k8s/services.yaml
kubectl apply -f k8s/ingress.yaml     # опционально (ingress-nginx)

# Проверка
kubectl -n book get pods
kubectl -n book port-forward svc/auth 9001:9001
```

Состав манифестов (`k8s/`): namespace, ConfigMap/Secret с переменными
окружения, PostgreSQL (PVC + init.sql для создания баз), Redis, Zookeeper +
Kafka + Kafka UI, Job'ы миграций (`migrations.yaml`), деплойменты и сервисы трёх
микросервисов (ClusterIP, пробы готовности/живучести), Ingress с маршрутизацией
по префиксам. В деплойментах `account`/`transaction` `DB_MIGRATIONS_RUN=false` —
миграции выполняются только Job'ами. Все манифесты проверены
`kubeconform -strict`.

Swagger каждого сервиса:

- Account: <http://localhost:9000/api/account/docs>
- Auth: <http://localhost:9001/api/auth/docs>
- Transaction: <http://localhost:9002/api/transaction/docs>
- Kafka UI: <http://localhost:29093>
- Redis Commander: <http://localhost:29094>

## Сценарий использования (проверка всего контура)

```bash
# 1. Регистрация пользователя
curl -X POST http://localhost:9000/api/account/user \
  -H 'Content-Type: application/json' \
  -d '{"login":"ivanov","password":"S7tvZsVm1q","phone":"79001110102",
       "firstName":"Иван","lastName":"Иванов","email":"ivanov@example.com"}'
# => 201

# 2. Вход: Auth проверяет пароль в Account и выдаёт JWT-пару
curl -X POST http://localhost:9001/api/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"login":"ivanov","password":"S7tvZsVm1q"}'
# => {"access":"...","refresh":"..."}

# 3. Обновление пары токенов
curl -X POST http://localhost:9001/api/auth/refresh/token \
  -H 'Content-Type: application/json' \
  -d '{"refresh":"<refresh из шага 2>"}'

# 4. Пополнение баланса (Saga: Transaction -> Kafka -> Account)
curl -X POST http://localhost:9002/api/transaction \
  -H 'Content-Type: application/json' \
  -d '{"userId":"<userId из /api/account/user>","amount":"5000",
       "transactionType":"DEPOSIT"}'

# 5. Перевод средств (две записи + два события Saga)
curl -X POST http://localhost:9002/api/transaction \
  -H 'Content-Type: application/json' \
  -d '{"userId":"<senderId>","recipient":"<recipientId>","amount":"1000",
       "transactionType":"TRANSFER"}'

# 6. Список транзакций (после обработки событий статус COMPLETED/FAILED)
curl 'http://localhost:9002/api/transaction?userIds[]=<userId>&take=20'

# 7. Баланс пользователя
curl http://localhost:9000/api/account/user/<userId>
```

## Как работает распределённая транзакция (Saga, глава 4)

1. `Transaction` создаёт запись со статусом **IN_PROGRESS** и публикует
   событие `TransactionSaved` в Kafka.
2. `Account` подписывается на событие, изменяет баланс (при нехватке средств —
   ошибка) и публикует `BalanceChanged` со статусом `COMPLETED` или `FAILED`.
3. `Transaction` подписывается на `BalanceChanged` и переводит транзакцию в
   **COMPLETED** либо **FAILED** (компенсирующий сценарий).

Каждый сервис хранит свои данные и общается только по событиям — распределённая
транзакция не блокирует участников (в отличие от двухфазной фиксации).

## Структура репозитория

```
account/          # микросервис Account (главы 1–4)
  src/config/     #   конфигурация, Redis, Kafka, orm.datasource.ts
  src/module/user/#   entity, DTO, repository, service, controller, kafka-controller
  src/module/database/migrations/  # 4 миграции (таблица, индексы, баланс)
auth/             # микросервис Auth (главы 2–3)
  src/internal/account/  # HTTP-клиент Account
  src/module/auth/       # login / refresh, JWT
transaction/      # микросервис Transaction (глава 4)
  src/module/transaction/  # entity, DTO, repository, service, Saga-контроллер
docker/           # docker-compose.yaml (инфраструктура), docker-compose.full.yaml (весь стек), .env, sql/init.sql
k8s/              # манифесты Kubernetes (глава 5), в т.ч. migrations.yaml (Job'ы миграций)
.github/workflows/# GitHub Actions: lint + test + build, сборка образов (глава 5)
scripts/          # smoke-test.sh — сквозная проверка API (21 проверка)
GUIDE.md          # полный гайд по развёртыванию и проверке на новой машине
```

В каждом сервисе дополнительно: `Dockerfile`, `Dockerfile.migration`,
`.eslintrc.js`, `.prettierrc`, `.env` / `.env.example`, unit-тесты `src/**/*.spec.ts`.

## Отличия от листингов книги (исправленные ошибки опечаток)

Книга содержит ряд опечаток, из-за которых код из листингов не запускается.
В проекте они исправлены:

1. `checkExistUser` возвращал `ConflictException` при **отсутствии** пользователя
   (инвертированное условие) — исправлено на `if (userExist)`.
2. Внутренние вызовы Auth шли на `/v1/user/...`, тогда как маршруты Account
   находятся под префиксом `/api/account/user/...` — URL приведены в соответствие.
3. `argon.verify(пароль, хеш)` — аргументы переданы в правильном порядке
   (`verify(hash, password)`), лишний `salt` убран (он уже зашит в хеш).
4. `refreshToken`: `if (users.length) throw NotFound` — инвертированное условие.
5. Контроллер Auth `@Controller('auth')` при глобальном префиксе `/api/auth`
   давал дубль префикса (`/api/auth/auth/login`) — путь контроллера сделан пустым.
6. `UserService.create` в главе 1 дублировал объявление метода — исправлено.
7. Арифметика баланса `+balance + amount` со строкой склеивалась как строка —
   используется числовая арифметика; добавлена проверка `TRANSFER` без `recipient`.
8. `@InjectRepository(TransactionRepository)` вместо `TransactionEntity` — исправлено.
9. `if (users.length)` / `amounts.length` без проверки на `undefined` — исправлено.
10. `UpdateUserDto` наследовал `password` — обновление пароля отдельной логикой
    (`OmitType`), чтобы TypeORM не пытался обновить несуществующую колонку.
11. `UserDto` не содержал `login`, из-за чего Auth не мог получить логин из
    ответа Account — поле добавлено; также `balance` и `isDeleted` приведены к
    согласованной схеме.
12. В `TransactionEntity` колонка первичного ключа названа `transaction_id`
    (в книге — `user_id`).
13. Фильтры DTO (`take/skip`) конвертируются из query-строк в числа
    (`@Type(() => Number)`), иначе валидация падала бы на строках.
14. `GET /user/:id` возвращал `UserEntity` с `passwordHash` — возвращается
    `UserDto` (книга сама предупреждает о небезопасности).
15. Redis: книга завершала процесс при обрыве (`kill(pid)` в retryStrategy) —
    используются экспоненциальные повторные подключения.
16. `CreateUserDto`: поля `middleName` и `email` объявлены необязательными, но
    без `@IsOptional()` валидатор отклонял регистрацию без них (400) — добавлен
    `@IsOptional()`.
17. `TransactionEntity`: колонка `userId` не имела `name: 'user_id'`, хотя
    миграция создаёт `user_id` — TypeORM обращался к несуществующей колонке
    `"userId"` (500 на создании и выборке транзакций) — добавлен маппинг.
18. Docker/Kubernetes: закреплены версии образов (`postgres:16`,
    `confluentinc/cp-zookeeper:7.6.1`, `confluentinc/cp-kafka:7.6.1`,
    `redis:7` вместо удалённого `bitnami/redis:7.0`), т. к. `:latest` перестали
    работать с конфигурацией из книги.
19. `k8s/postgres.yaml`: блок `volumes` находился внутри контейнера, а не на
    уровне пода — манифест был невалиден, вынесен на уровень `spec.template.spec`.
