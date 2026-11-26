#!/bin/zsh
# Запуск локального стенда проверки качества: база с тестовыми данными, dev-сервер на 4597 и вход под админом на 4598.
cd "$(dirname "$0")/../.." || exit 1
npm run db:local >/dev/null 2>&1
npx wrangler d1 execute DB --local --config .openai/local-db.json --persist-to .wrangler/state --file scripts/dev-checks/seed.sql >/dev/null 2>&1
printf 'ROBOT_CHECK_PROVIDER=mock\nROBOT_MOCK_DELAY_MS=15000\n' > .dev.vars
pkill -f "vinext dev -p 4597" 2>/dev/null; pkill -f "dev-checks/proxy.mjs" 2>/dev/null
(WRANGLER_LOG_PATH=.wrangler/wrangler.log npx vinext dev -p 4597 >/tmp/dafru-dev.log 2>&1 &)
(node scripts/dev-checks/proxy.mjs >/tmp/dafru-proxy.log 2>&1 &)
echo "Готово через ~15 секунд: http://localhost:4598/robot  (трактат Брахот, перек 1, лист 2a)"
