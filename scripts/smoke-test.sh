#!/usr/bin/env bash
# Сквозная проверка всего контура (главы 1–4):
# регистрация -> вход -> refresh -> пополнение -> перевод -> недостаток средств -> Saga-статусы.
# Требование: инфраструктура и все три сервиса уже запущены (локально или в Docker).
# Использование:
#   ./scripts/smoke-test.sh                 # адреса по умолчанию: localhost:9000/9001/9002
#   ACCOUNT_URL=http://localhost:9000/api/account \
#   AUTH_URL=http://localhost:9001/api/auth \
#   TRANSACTION_URL=http://localhost:9002/api/transaction ./scripts/smoke-test.sh
set -u

ACCOUNT_URL="${ACCOUNT_URL:-http://localhost:9000/api/account}"
AUTH_URL="${AUTH_URL:-http://localhost:9001/api/auth}"
TRANSACTION_URL="${TRANSACTION_URL:-http://localhost:9002/api/transaction}"

LOGIN="${SMOKE_LOGIN:-smoke_$RANDOM$RANDOM}"
PASSWORD="S7tvZsVm1q"
PHONE="${SMOKE_PHONE:-7900$((RANDOM % 900000 + 100000))}"

PASS=0
FAIL=0
ok()   { echo "  [OK]   $1"; PASS=$((PASS + 1)); }
fail() { echo "  [FAIL] $1"; FAIL=$((FAIL + 1)); }

# Пробуем jq, если его нет — используем python3
json_get() { # json_get <json> <key>
  if command -v jq >/dev/null 2>&1; then
    printf '%s' "$1" | jq -r ".$2 // empty"
  else
    printf '%s' "$1" | python3 -c "import sys,json; d=json.load(sys.stdin); print(d.get('$2') or '')" 2>/dev/null
  fi
}

echo "== 0. Проверка доступности сервисов"
for url in "$ACCOUNT_URL/docs" "$AUTH_URL/docs" "$TRANSACTION_URL/docs"; do
  code=$(curl -s -o /dev/null -m 5 -w '%{http_code}' "$url")
  [ "$code" = "200" ] && ok "Swagger доступен: $url" || fail "Swagger недоступен: $url (HTTP $code)"
done

echo "== 1. Регистрация пользователя ($LOGIN)"
resp=$(curl -s -m 10 -w '\n%{http_code}' -X POST "$ACCOUNT_URL/user" \
  -H 'Content-Type: application/json' \
  -d "{\"login\":\"$LOGIN\",\"password\":\"$PASSWORD\",\"phone\":\"$PHONE\",\"firstName\":\"Smoke\",\"lastName\":\"Test\"}")
code=$(printf '%s' "$resp" | tail -1)
[ "$code" = "201" ] && ok "POST /user -> 201" || fail "POST /user -> $code"

users=$(curl -s -m 10 "$ACCOUNT_URL/user?login=$LOGIN")
# items — массив; достаём userId из первого элемента
if command -v jq >/dev/null 2>&1; then
  USER_ID=$(printf '%s' "$users" | jq -r '.items[0].userId // empty')
else
  USER_ID=$(printf '%s' "$users" | python3 -c "import sys,json; print(json.load(sys.stdin)['items'][0]['userId'])" 2>/dev/null)
fi
[ -n "$USER_ID" ] && ok "userId получен: $USER_ID" || { fail "не удалось получить userId"; exit 1; }

echo "== 2. Вход (Auth -> Account по HTTP, JWT-пара)"
resp=$(curl -s -m 10 -X POST "$AUTH_URL/login" -H 'Content-Type: application/json' \
  -d "{\"login\":\"$LOGIN\",\"password\":\"$PASSWORD\"}")
REFRESH=$(json_get "$resp" "refresh")
[ -n "$REFRESH" ] && ok "login вернул пару access/refresh" || fail "login не вернул токены: $resp"

echo "== 3. Неверный пароль -> 401"
code=$(curl -s -o /dev/null -m 10 -w '%{http_code}' -X POST "$AUTH_URL/login" \
  -H 'Content-Type: application/json' -d "{\"login\":\"$LOGIN\",\"password\":\"wrong\"}")
[ "$code" = "401" ] && ok "неверный пароль -> 401" || fail "неверный пароль -> $code"

echo "== 4. Обновление пары токенов"
resp=$(curl -s -m 10 -X POST "$AUTH_URL/refresh/token" -H 'Content-Type: application/json' \
  -d "{\"refresh\":\"$REFRESH\"}")
[ -n "$(json_get "$resp" "access")" ] && ok "refresh/token вернул новую пару" || fail "refresh/token: $resp"

echo "== 5. Пополнение баланса на 5000 (Saga: Transaction -> Kafka -> Account)"
code=$(curl -s -o /dev/null -m 10 -w '%{http_code}' -X POST "$TRANSACTION_URL" \
  -H 'Content-Type: application/json' \
  -d "{\"userId\":\"$USER_ID\",\"amount\":\"5000\",\"transactionType\":\"DEPOSIT\"}")
[ "$code" = "201" ] && ok "DEPOSIT создан -> 201" || fail "DEPOSIT -> $code"

wait_status() { # wait_status <userId> <amount> <type> <timeout_s>
  local user="$1" amount="$2" type="$3" limit="${4:-20}" i=0 status=""
  while [ "$i" -lt "$limit" ]; do
    status=$(curl -s -m 10 "$TRANSACTION_URL?userIds[]=$user&take=100" | python3 -c '
import sys, json
items = json.load(sys.stdin)["items"]
for t in items:
    if t["amount"] == "'"$amount"'" and t["type"] == "'"$type"'":
        print(t["status"])
        break
' 2>/dev/null)
    case "$status" in COMPLETED|FAILED) break ;; esac
    sleep 1; i=$((i + 1))
  done
  printf '%s' "$status"
}

st=$(wait_status "$USER_ID" "5000" "DEPOSIT")
[ "$st" = "COMPLETED" ] && ok "DEPOSIT -> статус Saga COMPLETED" || fail "DEPOSIT -> статус '$st' (ожидался COMPLETED)"

bal=$(curl -s -m 10 "$ACCOUNT_URL/user/$USER_ID" | python3 -c 'import sys,json; print(json.load(sys.stdin)["balance"])' 2>/dev/null)
[ "$bal" = "5000" ] && ok "баланс после пополнения: $bal" || fail "баланс: $bal (ожидалось 5000)"

echo "== 6. Перевод 1000 второму пользователю (2 записи + 2 события)"
LOGIN2="${LOGIN}_r"
PHONE2="${PHONE}9"
curl -s -o /dev/null -m 10 -X POST "$ACCOUNT_URL/user" -H 'Content-Type: application/json' \
  -d "{\"login\":\"$LOGIN2\",\"password\":\"$PASSWORD\",\"phone\":\"$PHONE2\",\"firstName\":\"Smoke\",\"lastName\":\"Recipient\"}"
USER_ID2=$(curl -s -m 10 "$ACCOUNT_URL/user?login=$LOGIN2" | python3 -c 'import sys,json; print(json.load(sys.stdin)["items"][0]["userId"])' 2>/dev/null)

code=$(curl -s -o /dev/null -m 10 -w '%{http_code}' -X POST "$TRANSACTION_URL" \
  -H 'Content-Type: application/json' \
  -d "{\"userId\":\"$USER_ID\",\"recipient\":\"$USER_ID2\",\"amount\":\"1000\",\"transactionType\":\"TRANSFER\"}")
[ "$code" = "201" ] && ok "TRANSFER создан -> 201" || fail "TRANSFER -> $code"

st=$(wait_status "$USER_ID" "-1000" "TRANSFER")
[ "$st" = "COMPLETED" ] && ok "TRANSFER (списание) -> COMPLETED" || fail "TRANSFER (списание) -> '$st'"
st2=$(wait_status "$USER_ID2" "1000" "TRANSFER")
[ "$st2" = "COMPLETED" ] && ok "TRANSFER (зачисление) -> COMPLETED" || fail "TRANSFER (зачисление) -> '$st2'"

bal1=$(curl -s -m 10 "$ACCOUNT_URL/user/$USER_ID" | python3 -c 'import sys,json; print(json.load(sys.stdin)["balance"])' 2>/dev/null)
bal2=$(curl -s -m 10 "$ACCOUNT_URL/user/$USER_ID2" | python3 -c 'import sys,json; print(json.load(sys.stdin)["balance"])' 2>/dev/null)
[ "$bal1" = "4000" ] && ok "баланс отправителя: $bal1" || fail "баланс отправителя: $bal1 (ожидалось 4000)"
[ "$bal2" = "1000" ] && ok "баланс получателя: $bal2" || fail "баланс получателя: $bal2 (ожидалось 1000)"

echo "== 7. Списание больше баланса -> Saga FAILED, баланс не меняется"
curl -s -o /dev/null -m 10 -X POST "$TRANSACTION_URL" -H 'Content-Type: application/json' \
  -d "{\"userId\":\"$USER_ID\",\"amount\":\"999999\",\"transactionType\":\"WITHDRAWL\"}"
st=$(wait_status "$USER_ID" "999999" "WITHDRAWL")
[ "$st" = "FAILED" ] && ok "WITHDRAWL сверх баланса -> FAILED" || fail "WITHDRAWL сверх баланса -> '$st'"
bal1=$(curl -s -m 10 "$ACCOUNT_URL/user/$USER_ID" | python3 -c 'import sys,json; print(json.load(sys.stdin)["balance"])' 2>/dev/null)
[ "$bal1" = "4000" ] && ok "баланс не изменился: $bal1" || fail "баланс изменился: $bal1 (ожидалось 4000)"

echo "== 8. Валидация: TRANSFER без получателя -> 400"
code=$(curl -s -o /dev/null -m 10 -w '%{http_code}' -X POST "$TRANSACTION_URL" \
  -H 'Content-Type: application/json' \
  -d "{\"userId\":\"$USER_ID\",\"amount\":\"10\",\"transactionType\":\"TRANSFER\"}")
[ "$code" = "400" ] && ok "TRANSFER без recipient -> 400" || fail "TRANSFER без recipient -> $code"

echo "== 9. Мягкое удаление пользователя -> 404 и сброс кеша Redis"
code=$(curl -s -o /dev/null -m 10 -w '%{http_code}' -X DELETE "$ACCOUNT_URL/user/$USER_ID")
[ "$code" = "200" ] && ok "DELETE /user/:id -> 200" || fail "DELETE /user/:id -> $code"
code=$(curl -s -o /dev/null -m 10 -w '%{http_code}' "$ACCOUNT_URL/user/$USER_ID")
[ "$code" = "404" ] && ok "удалённый пользователь -> 404" || fail "удалённый пользователь -> $code"

echo
echo "Итого: OK=$PASS, FAIL=$FAIL"
[ "$FAIL" -eq 0 ]
