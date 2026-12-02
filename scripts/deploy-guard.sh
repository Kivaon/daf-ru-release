#!/bin/zsh
# Защита перед выкладкой: не даёт затереть чужие коммиты и выложить недоделанное.
# Запуск: scripts/deploy-guard.sh  (из папки ветки, откуда собираетесь выкладывать)
# Печатает «ОК» только если всё чисто; после «ОК» можно: npm run build:cloudflare && npx wrangler deploy --config dist/server/wrangler.json --message "$(git rev-parse --short HEAD)"
cd "$(dirname "$0")/.." || exit 1
BASE=${DEPLOY_BASE:-test-vocalized}
fail() { echo "СТОП: $1"; exit 1; }

[ -z "$(git status --porcelain)" ] || fail "в папке есть незакоммиченные изменения (или недоделанное слияние):
$(git status --short | head -10)"
git rev-parse -q --verify MERGE_HEAD >/dev/null && fail "идёт слияние, завершите или отмените"

MISSING=$(git log --oneline HEAD.."$BASE")
[ -z "$MISSING" ] || fail "в $BASE есть коммиты, которых нет в этой ветке (деплой их затрёт). Влейте $BASE:
$(echo "$MISSING" | head -8)
… всего: $(echo "$MISSING" | wc -l | tr -d ' ')"

LAST=$(npx wrangler deployments list --config dist/server/wrangler.json 2>/dev/null | grep "^Created:" | tail -1 | sed 's/Created: *//')
echo "Последний деплой на прод: ${LAST:-неизвестно}"
echo "Ветка: $(git rev-parse --abbrev-ref HEAD) $(git rev-parse --short HEAD)"

npm test 2>&1 | grep -E "^ℹ (pass|fail)" | tee /tmp/dafru-guard-tests.txt
grep -q "ℹ fail 0" /tmp/dafru-guard-tests.txt || fail "тесты не зелёные"
npx tsc --noEmit || fail "tsc не прошёл"
echo "ОК: можно выкладывать (проверьте, что последний деплой не моложе 10 минут назад)"
