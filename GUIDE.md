# Полный гайд: развёртывание и проверка приложения на другом компьютере

Пошаговая инструкция, как поднять приложение (Account, Auth, Transaction) на
новой машине, прогнать тесты и проверить работу. Все команды проверены на
Linux (Linux Mint 22); для macOS/Windows (WSL2) отличия указаны в конце.

---

## 0. Что понадобится

| Инструмент | Версия | Зачем |
|---|---|---|
| Git | любая | получить код |
| Node.js + npm | **≥ 18**, рекомендуется **20 LTS** | сборка и запуск сервисов, тесты |
| Docker Engine + плагин Compose v2 | `docker compose version` | инфраструктура / весь стек |
| curl | любая | проверка API |
| python3 или jq | любая | разбор JSON в smoke-тесте |
| (опц.) kubectl, kind/minikube | — | проверка манифестов Kubernetes |

Проверить, что всё есть:

```bash
git --version
node -v        # v18.x или выше
npm -v
docker --version
docker compose version
```

**Linux:** чтобы работать с Docker без `sudo`, один раз выполните (и
перелогиньтесь):

```bash
sudo usermod -aG docker "$USER"
```

Проверка: `docker ps` должен работать без `sudo`. Если не хотите
перелогиниваться — просто добавляйте `sudo` перед `docker` в командах ниже.

> **Доступ к портам.** Приложение использует порты `9000, 9001, 9002`
> (сервисы), `5132` (PostgreSQL), `6379` (Redis), `29092` (Kafka),
> `29093` (Kafka UI), `29094` (Redis Commander). Они должны быть свободны.

---

## 1. Получить код

Код приложения лежит **не в ветке `main`** (там только PDF книги), а в ветке
`arena/231d9293-oni-labs`:

```bash
git clone https://github.com/Freekby/ONI_labs.git
cd ONI_labs
git checkout arena/231d9293-oni-labs
```

Проверка, что вы на нужной ветке:

```bash
grep -q "Smoke" scripts/smoke-test.sh && echo "OK: это ветка с кодом"
ls -a   # account  auth  transaction  docker  k8s  scripts  .github  README.md  GUIDE.md  ...
```

> Если ветка называется иначе — посмотрите `git branch -a` и выберите ту, где
> есть каталоги `account/`, `auth/`, `transaction/`.

---

## 2. Вариант A (рекомендуется): весь стек в Docker

Одна команда поднимает всё: PostgreSQL, Redis, Zookeeper, Kafka, Kafka UI,
Redis Commander, контейнеры миграций и три микросервиса.

```bash
cd docker
docker compose -f docker-compose.full.yaml up -d --build
cd ..
```

Первой сборке нужно несколько минут (скачаются образы `postgres:16`, Redis,
Kafka и `node:18-alpine`, соберутся 5 образов: 3 сервиса + 2 миграции).

Проверить состояние (подождите ~30–60 секунд после старта):

```bash
docker compose -f docker/docker-compose.full.yaml ps -a
```

Ожидаемая картина:

```
book-dbs                      Up ... (healthy)
book-redis                    Up ...
book-redis-commander          Up ...
book-kafka-zookeeper          Up ...
book-kafka                    Up ...
book-kafka-ui                 Up ...
book-account-migration        Exited (0)     <- миграции применились и завершились
book-transaction-migration    Exited (0)     <- это нормально
book-account                  Up ...
book-auth                     Up ...
book-transaction              Up ...
```

Сервисы стартуют **только после** успешного завершения миграций
(`condition: service_completed_successfully`).

Проверить, что API отвечает:

```bash
curl -s -o /dev/null -w "account:   %{http_code}\n" http://localhost:9000/api/account/docs
curl -s -o /dev/null -w "auth:      %{http_code}\n" http://localhost:9001/api/auth/docs
curl -s -o /dev/null -w "transaction: %{http_code}\n" http://localhost:9002/api/transaction/docs
```

Все три должны вернуть `200`.

**Остановить / очистить:**

```bash
# остановить (данные в томах сохраняются)
docker compose -f docker/docker-compose.full.yaml down

# остановить и удалить данные PostgreSQL (чистый старт «с нуля»)
docker compose -f docker/docker-compose.full.yaml down -v
sudo rm -rf docker/volumes/postgres
```

**Логи:**

```bash
docker compose -f docker/docker-compose.full.yaml logs -f account
docker logs book-account-migration        # лог миграций
docker logs book-transaction --tail 50
```

> В самом начале в логах `account`/`transaction` могут мелькать
> `The group coordinator is not available` / `leadership election` — это
> Kafka ещё договаривается о лидерстве; через несколько секунд проходит.

---

## 3. Вариант B: локальная разработка (Node.js на хосте)

Удобно, когда хочется править код и перезапускать сервисы без пересборки
образов. Инфраструктура — в Docker, сервисы — через `npm`.

### 3.1. Поднять инфраструктуру

```bash
cd docker
docker compose up -d
cd ..
```

Это PostgreSQL (`postgres:16`, порт 5132), Redis (`redis:7`, 6379),
Zookeeper + Kafka (`7.6.1`, 29092), Kafka UI (29093), Redis Commander (29094).
База `account-db` и `transaction-db` создаются при первом старте из
`docker/sql/init.sql`.

Подождите ~15 секунд и проверьте:

```bash
docker ps --format '{{.Names}} {{.Status}}'
docker exec book-dbs psql -U postgres -c '\l'   # видны account-db и transaction-db
```

### 3.2. Установить зависимости и собрать сервисы

В каждом сервисе есть свой `package.json` и `package-lock.json`:

```bash
cd account     && npm ci && npm run build && cd ..
cd auth        && npm ci && npm run build && cd ..
cd transaction && npm ci && npm run build && cd ..
```

> Для `argon2` (нативный модуль) при `npm ci` может понадобиться
> `python3`, `make`, `g++` — на Linux Mint они обычно уже есть
> (`sudo apt install -y build-essential python3`). В Docker-образах
> это уже установлено.

### 3.3. Запустить три сервиса

В каждом сервисе свой `.env` уже лежит в репозитории и настроен на
`localhost` (PostgreSQL 5132, Kafka 29092, Redis 6379). **Запускайте каждый
сервис из его каталога** — `.env` читается из текущего рабочего каталога.

Откройте **три отдельных терминала**:

Терминал 1:
```bash
cd account
npm run start:prod        # http://localhost:9000
```

Терминал 2:
```bash
cd auth
npm run start:prod        # http://localhost:9001
```

Терминал 3:
```bash
cd transaction
npm run start:prod        # http://localhost:9002
```

Либо одной командой из трёх разных процессов (без `cd`):

```bash
npm --prefix account     run start:prod &
npm --prefix transaction run start:prod &
npm --prefix auth        run start:prod &
```

Миграции при локальном запуске применяются автоматически при старте
(`DB_MIGRATIONS_RUN=true` для account и transaction). Вручную:
`cd account && npm run migration:run` (аналогично для transaction).

Дождитесь в логах строки `Nest application successfully started` (10–30 секунд:
первый коннект к Kafka занимает несколько секунд). Проверка:

```bash
curl -s -o /dev/null -w "account: %{http_code}\n"     http://localhost:9000/api/account/docs
curl -s -o /dev/null -w "auth: %{http_code}\n"        http://localhost:9001/api/auth/docs
curl -s -o /dev/null -w "transaction: %{http_code}\n" http://localhost:9002/api/transaction/docs
```

---

## 4. Тесты, линтер, сборка

В каждом сервисе настроены ESLint + Prettier и Jest (`*.spec.ts` рядом с
кодом). Из каталога конкретного сервиса:

```bash
cd account        # или auth, или transaction
npm ci
npm run lint      # ESLint + Prettier --fix (ожидается код возврата 0)
npm run test      # unit-тесты Jest
npm run test:cov  # с покрытием (каталог coverage/)
npm run build     # сборка TypeScript -> dist/
```

Ожидаемые результаты:

| Сервис | Тестов | Что проверяется |
|---|---|---|
| `account` | 14 | регистрация + argon2, проверка пароля, баланс, Saga `applyTransactionSaved` (COMPLETED/FAILED), мягкое удаление + Redis |
| `auth` | 7 | login через Account + кеш Redis, refresh-токен, ошибки |
| `transaction` | 6 | создание DEPOSIT/TRANSFER, события Kafka, статусы по `BalanceChanged` |

Быстрый прогон всего сразу:

```bash
for s in account auth transaction; do
  echo "=== $s"; (cd "$s" && npm run lint && npm run test && npm run build) || break
done
```

Тесты не требуют запущенных PostgreSQL, Redis и Kafka — всё замокано.

---

## 5. Проверка сценария работы (smoke-тест)

Когда стек запущен (любым из вариантов A или B), выполните готовый сквозной
тест:

```bash
./scripts/smoke-test.sh
```

Он проверяет 21 пункт и печатает `[OK]`/`[FAIL]`, в конце — `Итого: OK=21, FAIL=0`:

- Swagger всех трёх сервисов отвечает;
- регистрация пользователя;
- вход (Auth → Account по HTTP) и выдача JWT-пары;
- неверный пароль → `401`;
- `refresh/token` выдаёт новую пару;
- пополнение → Saga `COMPLETED`, баланс вырос;
- перевод → две записи и два события, оба `COMPLETED`, балансы изменились;
- списание больше баланса → `FAILED`, баланс не изменился;
- `TRANSFER` без `recipient` → `400`;
- мягкое удаление → `404` и сброс кеша Redis.

Скрипт создаёт своих тестовых пользователей (`smoke_...`), поэтому его можно
запускать многократно. Используются `curl` + `python3` (или `jq`).

Для Docker-стека адреса по умолчанию подходят (`localhost:9000/9001/9002`).
Для другого хоста/портов:

```bash
ACCOUNT_URL=http://host:9000/api/account \
AUTH_URL=http://host:9001/api/auth \
TRANSACTION_URL=http://host:9002/api/transaction \
./scripts/smoke-test.sh
```

### Ручной сценарий (curl)

```bash
# 1. Регистрация
curl -X POST http://localhost:9000/api/account/user -H 'Content-Type: application/json' \
  -d '{"login":"ivanov","password":"S7tvZsVm1q","phone":"79001110102","firstName":"Иван","lastName":"Иванов","email":"ivanov@example.com"}'
# -> 201

# 2. userId по логину
curl 'http://localhost:9000/api/account/user?login=ivanov'

# 3. Вход (Auth проверяет пароль в Account и выдаёт JWT-пару)
curl -X POST http://localhost:9001/api/auth/login -H 'Content-Type: application/json' \
  -d '{"login":"ivanov","password":"S7tvZsVm1q"}'
# -> {"access":"...","refresh":"..."}

# 4. Обновление пары токенов
curl -X POST http://localhost:9001/api/auth/refresh/token -H 'Content-Type: application/json' \
  -d '{"refresh":"<refresh из шага 3>"}'

# 5. Пополнение (Saga)
curl -X POST http://localhost:9002/api/transaction -H 'Content-Type: application/json' \
  -d '{"userId":"<userId>","amount":"5000","transactionType":"DEPOSIT"}'

# 6. Перевод другому пользователю
curl -X POST http://localhost:9002/api/transaction -H 'Content-Type: application/json' \
  -d '{"userId":"<senderId>","recipient":"<recipientId>","amount":"1000","transactionType":"TRANSFER"}'

# 7. Транзакции (статус COMPLETED/FAILED после обработки события)
curl 'http://localhost:9002/api/transaction?userIds[]=<userId>&take=20'

# 8. Баланс пользователя
curl http://localhost:9000/api/account/user/<userId>
```

> Между шагами 5–6 и 7 дайте Saga 1–3 секунды: статус меняется из `IN_PROGRESS`
> на `COMPLETED`/`FAILED` асинхронно, по событию из Kafka.

---

## 6. Полезные адреса

| Что | Адрес |
|---|---|
| Swagger Account | <http://localhost:9000/api/account/docs> |
| Swagger Auth | <http://localhost:9001/api/auth/docs> |
| Swagger Transaction | <http://localhost:9002/api/transaction/docs> |
| Kafka UI | <http://localhost:29093> |
| Redis Commander | <http://localhost:29094> |

Учётные данные (только для локальной разработки, из `docker/.env`):
PostgreSQL — пользователь `postgres`, пароль `password`, порт 5132;
Redis — пароль `password`, порт 6379.
JWT-секреты и прочие переменные — в `*/\.env` и `k8s/secrets.yaml`.

---

## 7. Kubernetes (глава 5, опционально)

Проверено, что все манифесты валидны по схеме Kubernetes 1.31
(`kubeconform -strict`, 24 ресурса). Для запуска нужен кластер (kind /
minikube/docker-desktop) и образы, загруженные в него.

```bash
# 1. Собрать образы
docker build -t account:1.0.0 ./account
docker build -t account-migration:1.0.0 -f ./account/Dockerfile.migration ./account
docker build -t auth:1.0.0 ./auth
docker build -t transaction:1.0.0 ./transaction
docker build -t transaction-migration:1.0.0 -f ./transaction/Dockerfile.migration ./transaction

# 2. Загрузить образы в кластер (пример для kind)
kind load docker-image account:1.0.0 account-migration:1.0.0 auth:1.0.0 transaction:1.0.0 transaction-migration:1.0.0
# или для minikube:
# minikube image load account:1.0.0 account-migration:1.0.0 auth:1.0.0 transaction:1.0.0 transaction-migration:1.0.0

# 3. Развернуть
kubectl apply -f k8s/namespace.yaml
kubectl apply -f k8s/configmap.yaml -f k8s/secrets.yaml
kubectl apply -f k8s/postgres.yaml -f k8s/redis.yaml -f k8s/kafka.yaml

# 4. Миграции (Job'ы) и ожидание их завершения
kubectl apply -f k8s/migrations.yaml
kubectl -n book wait --for=condition=complete job/account-migration job/transaction-migration --timeout=180s

# 5. Сервисы
kubectl apply -f k8s/services.yaml
kubectl apply -f k8s/ingress.yaml        # опционально, нужен ingress-nginx

# Проверка
kubectl -n book get pods,jobs
kubectl -n book port-forward svc/auth 9001:9001
```

> В деплойментах `account`/`transaction` `DB_MIGRATIONS_RUN=false` — миграции
> применяются только Job'ами из `k8s/migrations.yaml`.

Валидировать манифесты без кластера:

```bash
kubeconform -strict -summary -kubernetes-version 1.31.0 k8s/
```

---

## 8. Частые проблемы

| Симптом | Решение |
|---|---|
| `docker: command not found` | установить Docker Engine + Compose v2 (`docker.io docker-compose-v2` в Mint/Ubuntu, Docker Desktop для Win/Mac) |
| `permission denied ... docker.sock` | `sudo usermod -aG docker $USER`, затем перелогин (или используйте `sudo docker ...`) |
| `address already in use` | порт занят: остановите старый стек (`docker compose ... down`, локальные `node dist/main.js`) или поменяйте порт в compose/`.env` |
| `failed to resolve reference "docker.io/bitnami/redis:7.0"` / `postgres` не стартует | так было с `:latest`-образами — в репозитории версии уже закреплены (`redis:7`, `postgres:16`, `cp-kafka:7.6.1`); обновите ветку |
| `docker pull` зависает | проблема с доступом к Docker Hub/CDN — используйте VPN или повторите позже (образы кэшируются) |
| Kafka: `environment variable "KAFKA_PROCESS_ROLES" is not set` | используется `cp-kafka:latest` (8.x, KRaft); в репозитории закреплён `7.6.1` — обновите ветку |
| `column "userId" of relation "transaction" does not exist` | старая версия кода без `name: 'user_id'` в `TransactionEntity` — обновите ветку и пересоберите |
| `middleName must be a string` при регистрации | старая версия `CreateUserDto` — обновите ветку |
| `Migration ... has been executed successfully`, затем сервис не стартует | смотрите `docker logs book-account`; подождите, пока Kafka поднимется (10–30 с) |
| `argon2` ошибка сборки при `npm ci` |Linux: `sudo apt install -y build-essential python3`; на Windows используйте WSL2 |
| Тесты не видят `src/...` | запускайте `npm run test` из каталога сервиса (в `package.json` уже прописан `moduleNameMapper`) |
| `npm run test` не найден | убедитесь, что вы в каталоге сервиса (`account/`, `auth/`, `transaction/`), а не в корне репозитория |

---

## 9. Где что лежит

```
account/             микросервис Account (главы 1–4)
auth/                микросервис Auth (главы 2–3)
transaction/         микросервис Transaction (глава 4)
docker/
  docker-compose.yaml        только инфраструктура (для локальной разработки)
  docker-compose.full.yaml   весь стек: инфраструктура + сервисы + миграции
  .env, sql/init.sql
k8s/                 манифесты Kubernetes
scripts/smoke-test.sh  сквозная проверка API (21 проверка)
.github/workflows/   GitHub Actions: lint + test + build, сборка образов
README.md            описание проекта, архитектура, Saga, исправленные ошибки
GUIDE.md             этот гайд
```

---

## 10. macOS / Windows

- **macOS:** Docker Desktop (или Colima), Node через `brew install node@20` или nvm.
  Команды гайда те же. Замените `python3` (обычно уже есть) при необходимости на `jq`
  (`brew install jq`).
- **Windows:** используйте **WSL2** (Ubuntu) — внутри WSL2 гайд выполняется
  без изменений (Docker Desktop с интеграцией WSL2). В PowerShell без WSL
  команды `export`/shell-скрипты не работают.
- В `scripts/smoke-test.sh` на Windows можно запустить через Git Bash/WSL.

---

## 11. Коротко: TL;DR

```bash
git clone https://github.com/Freekby/ONI_labs.git && cd ONI_labs
git checkout arena/231d9293-oni-labs

# весь стек в Docker
cd docker && docker compose -f docker-compose.full.yaml up -d --build && cd ..
sleep 45

# тесты
for s in account auth transaction; do (cd $s && npm ci && npm run lint && npm run test && npm run build); done

# проверка
./scripts/smoke-test.sh
```

Или локально: `cd docker && docker compose up -d`, затем `npm ci && npm run build`
и `npm run start:prod` в каждом из трёх сервисов, затем `./scripts/smoke-test.sh`.
