import { parseHTML } from 'linkedom';
import { htmlToChunks } from '../scripts/clean.mjs';
import assert from 'node:assert';
const html = `<div class="mw-parser-output"><div class="hatnote">For other uses see X</div>
<div class="infobox"><pre class="history-json">{"title":"x"}</pre><table><tr><th>Stackable</th><td>Yes (64)</td></tr></table></div>
<p>A crafting table is a utility block that gives access to all crafting recipes.</p>
<p>“It makes me hungry just to look at it.”<br>–Wilson, examining an empty crock pot.</p>
<div class="mw-heading mw-heading2"><h2 id="Crafting">Crafting</h2><span class="mw-editsection">[edit]</span></div>
<ul><li>Needs <a title="Cut Stone"><img alt="Cut Stone.png"></a> ×3</li><li>Second item here</li></ul>
<span class="mcui"><span class="mcui-input"><span class="mcui-row"><span class="invslot"><span class="invslot-item"><a title="Oak Planks"><img alt="x"></a></span></span><span class="invslot"></span></span></span><span class="mcui-output"><span class="invslot"><span class="invslot-item"><a title="Crafting Table"></a></span></span></span></span>
<div class="mw-heading mw-heading2"><h2>History</h2></div><p>Old history text that should be skipped entirely.</p>
<div class="mw-heading mw-heading3"><h3>Java Edition</h3></div><p>Also skipped because inside History.</p>
<div class="mw-heading mw-heading2"><h2>Usage</h2></div><p>Place it on the ground and press use to open it.</p></div>`;
const { document } = parseHTML(`<!doctype html><html><body>${html}</body></html>`);
const ch = htmlToChunks(document.querySelector('.mw-parser-output'));
console.log(JSON.stringify(ch, null, 1));
const all = ch.map(c => c.body).join('\n');
assert(!all.includes('history'), 'history skipped');
assert(!all.includes('For other uses'), 'hatnote dropped');
assert(!all.includes('"title"'), 'json dropped');
assert(!all.includes('Wilson'), 'quote dropped');
assert(all.includes('Cut Stone'), 'icon name kept');
assert(all.includes('Recipe grid [Oak Planks, empty] -> Crafting Table'), 'recipe');
assert(ch.some(c => c.heading === 'Usage'), 'usage after skipped section');
console.log('clean ok');
