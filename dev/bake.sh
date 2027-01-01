#!/bin/sh
# Holds the net of ways against the drawn city, then checks it. After any change to the plan, a place or a house.
cd "$(dirname "$0")/.." || exit 1
BAKE=1 npx vitest run --maxWorkers=1 --minWorkers=1 tests/hold-bake.test.ts 2>&1 | grep -E "CUT (road|stair|gate)|doors|broad|cut off|Error|NEAR" | cut -c1-900
BAKE=1 npx vitest run --maxWorkers=1 --minWorkers=1 tests/hold-bake-beasts.test.ts 2>&1 | grep -E "^round|^best|Error" | cut -c1-600
npx vitest run --maxWorkers=1 --minWorkers=1 tests/hold-walk.test.ts tests/hold-ground.test.ts tests/hold-people.test.ts tests/hold-beasts.test.ts 2>&1 | grep -E "→|^\+  |passed|failed|Error"
