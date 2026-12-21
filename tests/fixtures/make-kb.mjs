// 本機測試用的小型 wiki 資料
import { writeFile, mkdir } from 'node:fs/promises';
const dir = new URL('../../public/data/kb/', import.meta.url);
await mkdir(dir, { recursive: true });
const mc = { game: 'mc', pages: [
  { page: 'Crafting Table', url: 'https://minecraft.wiki/w/Crafting_Table', revid: 3953921, fetched: '2026-12-21', chunks: [
    { heading: '', body: 'A crafting table is a utility block that gives access to all crafting recipes, including many not available from the inventory\'s crafting grid.' },
    { heading: 'Crafting', body: 'Ingredients | Crafting recipe\nAny Planks | Recipe grid [empty, empty, empty] [Oak Planks, Oak Planks, empty] [Oak Planks, Oak Planks, empty] -> Crafting Table' } ] },
  { page: 'Diamond Ore', url: 'https://minecraft.wiki/w/Diamond_Ore', revid: 100, fetched: '2026-12-21', chunks: [
    { heading: 'Natural generation', body: 'Diamond ore is most common at Y=-59 in the deepslate layer. It requires an iron pickaxe or better to mine.' } ] },
] };
const dst = { game: 'dst', pages: [
  { page: 'Crock Pot', url: 'https://dontstarve.wiki.gg/wiki/Crock_Pot', revid: 582393, fetched: '2026-12-21', chunks: [
    { heading: '', body: 'The Crock Pot is a Structure used to cook a variety of belly-filling dishes from basic Foods. Found in the Food Tab, it requires a Science Machine to prototype, and costs 3 Cut Stone, 6 Charcoal, and 6 Twigs to build.' } ] },
] };
await writeFile(new URL('mc-01.json', dir), JSON.stringify(mc));
await writeFile(new URL('dst-01.json', dir), JSON.stringify(dst));
await writeFile(new URL('manifest.json', dir), JSON.stringify({ version: 'test' + Date.now(), generated: new Date().toISOString(), files: [
  { name: 'mc-01.json', game: 'mc', pages: 2 }, { name: 'dst-01.json', game: 'dst', pages: 1 } ] }));
console.log('fixture ok');
