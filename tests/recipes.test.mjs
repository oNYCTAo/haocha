// 材料計算機和路線資料的測試：node tests/recipes.test.mjs
import assert from 'node:assert/strict';
import { RECIPES, countMaterials } from '../public/recipes.js';
import { STAGES } from '../src/routes.js';

const raw = (g, items) => Object.fromEntries(countMaterials(g, items).raw.map((r) => [r.id, r.qty]));

// 配方裡用到的東西都要有定義
for (const book of Object.values(RECIPES)) {
  for (const r of Object.values(book)) {
    assert.ok(r.in ? r.out > 0 : r.h);
    for (const k of Object.keys(r.in || {})) assert.ok(book[k], k);
  }
}
// 一次做好幾個的東西要無條件進位，剩下的留給後面用
assert.deepEqual(raw('mc', [['torch', 5]]), { log: 1, coal: 2 });
assert.deepEqual(raw('mc', [['crafting_table', 1], ['wood_pickaxe', 1]]), { log: 3 });
assert.deepEqual(raw('mc', [['enchanting_table', 1], ['bookshelf', 15]]), { log: 23, diamond: 2, obsidian: 4, leather: 46, cane: 138 });
// 聯機版煉金引擎：木板 4、石磚 2、電子元件 2（每個是金塊 2、石磚 1）
assert.deepEqual(raw('dst', [['alchemy_engine', 1]]), { log: 16, rocks: 12, gold: 4 });
// 同時要鎬子和暖石：暖石會用掉一把，所以要做兩把
assert.deepEqual(raw('dst', [['pickaxe', 1], ['thermal_stone', 1]]), { twigs: 4, rocks: 10, flint: 7 });
assert.equal(countMaterials('dst', [['alchemy_engine', 1]]).station, 1);
assert.deepEqual(countMaterials('mc', []).raw, []);

for (const [g, stages] of Object.entries(STAGES)) {
  for (const s of stages) for (const [id, n] of s.make) assert.ok(RECIPES[g][id]?.in && n > 0, `${s.id} ${id}`);
}
console.log('材料計算機測試通過');
