// 通關路線。內容整理自 App 收錄的 wiki 頁面，每階段的出處寫在 src。
// steps：[做法, 大約幾分鐘]，分鐘數是我們自己的估計。大家打勾的進度是用順序記的，所以新步驟只能加在最後面。
// make：這個階段要做的東西（配方在 public/recipes.js）
// src：[英文頁名, 英文網址, 中文頁名, 中文網址]，沒有的填 null
export const STAGES = {
  mc: [
    {
      id: 'night', t: '出生第一天', g: '做工作台，撐過第一個晚上', need: ['木頭', '工作台', '石製工具', '床', '火把'], q: '第一個晚上怎麼活下來？',
      steps: [
        ['找一棵樹，按住滑鼠左鍵打樹幹，收集 10 塊左右的原木。', 3],
        ['打開物品欄，把原木變成木板，用 4 塊木板做工作台，再做一把木鎬。', 2],
        ['用木鎬挖石頭拿鵝卵石，回工作台換成石鎬、石斧和石劍。', 5],
        ['找綿羊拿 3 塊同顏色的羊毛，加 3 塊木板做一張床。', 5],
        ['挖煤炭，或把原木放進熔爐燒成木炭，加木棍做火把。', 5],
        ['天黑前躲進封起來的地方，插上火把，躺上床睡到天亮。', 5],
      ],
      tips: [
        '徒手挖石頭不會掉東西，一定要用鎬。',
        '在床上睡過之後，死掉會在床邊重生。',
        '附近有村莊的話，可以直接借村民的床過夜。',
      ],
      make: [['crafting_table', 1], ['wood_pickaxe', 1], ['stone_pickaxe', 1], ['stone_axe', 1], ['stone_sword', 1], ['bed', 1], ['torch', 8]],
      src: [
        ["Crafting Table","https://minecraft.wiki/w/Crafting_Table","工作台","https://zh.minecraft.wiki/w/%E5%B7%A5%E4%BD%9C%E5%8F%B0"],
        ["Bed","https://minecraft.wiki/w/Bed","床","https://zh.minecraft.wiki/w/%E5%BA%8A"],
        ["Torch","https://minecraft.wiki/w/Torch","火把","https://zh.minecraft.wiki/w/%E7%81%AB%E6%8A%8A"],
        ["Tutorial:Beginner's guide","https://minecraft.wiki/w/Tutorial:Beginner's_guide","Tutorial:新手手册","https://zh.minecraft.wiki/w/Tutorial:%E6%96%B0%E6%89%8B%E6%89%8B%E5%86%8C"],
      ],
    },
    {
      id: 'food', t: '食物與基地', g: '有穩定的食物和家', need: ['熔爐', '熟肉', '小麥田', '箱子'], q: '食物不夠怎麼辦？',
      steps: [
        ['用 8 塊鵝卵石做熔爐，放煤炭或木頭當燃料。', 3],
        ['打牛、豬、羊或雞拿生肉，放進熔爐烤熟再吃。', 8],
        ['打草拿小麥種子，用鋤頭在水邊耕地種下去。', 10],
        ['小麥成熟後做麵包，留一些小麥餵兩頭牛或兩隻羊，讓牠們生小孩。', 10],
        ['做箱子放多的東西，在家附近插滿火把。', 5],
      ],
      tips: [
        '水源旁邊 4 格以內的耕地會保持濕潤，作物長得比較快。',
        '收成後記得留種子再種回去，才會一直有得吃。',
        '煙燻爐烤食物的速度是熔爐的 2 倍，但只能烤食物。',
      ],
      make: [['furnace', 1], ['smoker', 1], ['chest', 2], ['stone_hoe', 1], ['bread', 3]],
      src: [
        ["Furnace","https://minecraft.wiki/w/Furnace","熔炉","https://zh.minecraft.wiki/w/%E7%86%94%E7%82%89"],
        ["Food","https://minecraft.wiki/w/Food","食物","https://zh.minecraft.wiki/w/%E9%A3%9F%E7%89%A9"],
        ["Farmland","https://minecraft.wiki/w/Farmland","耕地","https://zh.minecraft.wiki/w/%E8%80%95%E5%9C%B0"],
        ["Wheat","https://minecraft.wiki/w/Wheat","小麦","https://zh.minecraft.wiki/w/%E5%B0%8F%E9%BA%A6"],
        ["Smoker","https://minecraft.wiki/w/Smoker","烟熏炉","https://zh.minecraft.wiki/w/%E7%83%9F%E7%86%8F%E7%82%89"],
      ],
    },
    {
      id: 'iron', t: '鐵器時代', g: '換上鐵裝備', need: ['鐵鎬', '盾牌', '水桶', '鐵盔甲'], q: '鐵礦要去哪裡挖？',
      steps: [
        ['帶石鎬、火把和食物，找洞穴或往下挖到 Y=16 附近，那裡鐵礦最多。', 20],
        ['把挖到的鐵原礦放進熔爐，燒成鐵錠。', 5],
        ['先用 7 個鐵錠做鐵鎬、盾牌和鐵桶。', 3],
        ['再挖 24 個鐵，做頭盔、胸甲、護腿和靴子。', 20],
        ['用鐵桶裝水，之後下礦坑都帶著。', 2],
      ],
      tips: [
        '鐵礦要用石鎬以上的鎬挖，用木鎬挖不會掉東西。',
        '住在高山附近的話，Y=80 以上也有很多鐵，越高越多。',
        '水桶可以滅火，也可以擋岩漿。',
      ],
      make: [['iron_pickaxe', 1], ['shield', 1], ['bucket', 1], ['iron_helmet', 1], ['iron_chestplate', 1], ['iron_leggings', 1], ['iron_boots', 1]],
      src: [
        ["Iron Ore","https://minecraft.wiki/w/Iron_Ore","铁矿石","https://zh.minecraft.wiki/w/%E9%93%81%E7%9F%BF%E7%9F%B3"],
        ["Iron Ingot","https://minecraft.wiki/w/Iron_Ingot","铁锭","https://zh.minecraft.wiki/w/%E9%93%81%E9%94%AD"],
        ["Shield","https://minecraft.wiki/w/Shield","盾牌","https://zh.minecraft.wiki/w/%E7%9B%BE%E7%89%8C"],
        ["Bucket","https://minecraft.wiki/w/Bucket","铁桶","https://zh.minecraft.wiki/w/%E9%93%81%E6%A1%B6"],
        ["Armor","https://minecraft.wiki/w/Armor","盔甲","https://zh.minecraft.wiki/w/%E7%9B%94%E7%94%B2"],
      ],
    },
    {
      id: 'diamond', t: '鑽石與附魔', g: '拿到鑽石鎬，蓋附魔台', need: ['鑽石', '鑽石鎬', '黑曜石', '附魔台'], q: '鑽石在哪一層最多？',
      steps: [
        ['帶鐵鎬、水桶、火把和食物，往下挖到 Y=-59 附近。', 10],
        ['在這一層挖長長的隧道找鑽石，至少拿 5 顆。', 30],
        ['用 3 顆鑽石做鑽石鎬。把水倒在靜止的岩漿上會變成黑曜石，挖 14 塊帶走。', 10],
        ['用甘蔗做紙，加皮革做書，再加 2 顆鑽石和 4 塊黑曜石做附魔台。', 10],
        ['在附魔台周圍放書櫃，中間要空一格，最多放 15 個就夠。', 20],
      ],
      tips: [
        'Y=-55 到 Y=-63 之間的空洞都是岩漿，挖的時候慢一點。',
        '黑曜石一定要用鑽石鎬以上的鎬挖，不然不會掉。',
        '14 塊黑曜石剛好夠做附魔台（4 塊）和下一階段的傳送門（10 塊）。',
      ],
      make: [['diamond_pickaxe', 1], ['enchanting_table', 1], ['bookshelf', 15]],
      src: [
        ["Diamond Ore","https://minecraft.wiki/w/Diamond_Ore","钻石矿石","https://zh.minecraft.wiki/w/%E9%92%BB%E7%9F%B3%E7%9F%BF%E7%9F%B3"],
        ["Tutorial:Mining","https://minecraft.wiki/w/Tutorial:Mining","Tutorial:采矿技术","https://zh.minecraft.wiki/w/Tutorial:%E9%87%87%E7%9F%BF%E6%8A%80%E6%9C%AF"],
        ["Obsidian","https://minecraft.wiki/w/Obsidian","黑曜石","https://zh.minecraft.wiki/w/%E9%BB%91%E6%9B%9C%E7%9F%B3"],
        ["Enchanting Table","https://minecraft.wiki/w/Enchanting_Table","附魔台","https://zh.minecraft.wiki/w/%E9%99%84%E9%AD%94%E5%8F%B0"],
        ["Bookshelf","https://minecraft.wiki/w/Bookshelf","书架","https://zh.minecraft.wiki/w/%E4%B9%A6%E6%9E%B6"],
      ],
    },
    {
      id: 'nether', t: '前往地獄', g: '蓋傳送門，進入地獄', need: ['黑曜石 ×10', '打火石', '金裝備 1 件'], q: '地獄傳送門怎麼做？',
      steps: [
        ['挖沙礫拿燧石，加 1 個鐵錠做打火石。', 5],
        ['用黑曜石排出寬 4 格、高 5 格的門框，四個角可以不放，剛好 10 塊。', 5],
        ['用 5 個金錠做金頭盔，或準備任何一件金裝備。', 10],
        ['帶盾牌、弓、食物和很多方塊，用打火石點燃門框內側，走進去。', 5],
        ['先記下傳送門的座標，再去找地獄要塞，它有很高的橋和深色磚塊。', 20],
      ],
      tips: [
        '不要在地獄睡床，床會爆炸，比 TNT 還強。',
        '穿一件金裝備，豬布林就不會主動打你。',
        '沙礫只有一成的機率掉燧石，多挖幾塊。',
      ],
      make: [['flint_and_steel', 1], ['golden_helmet', 1]],
      src: [
        ["The Nether","https://minecraft.wiki/w/The_Nether","下界","https://zh.minecraft.wiki/w/%E4%B8%8B%E7%95%8C"],
        ["Flint and Steel","https://minecraft.wiki/w/Flint_and_Steel","打火石","https://zh.minecraft.wiki/w/%E6%89%93%E7%81%AB%E7%9F%B3"],
        ["Piglin","https://minecraft.wiki/w/Piglin","猪灵","https://zh.minecraft.wiki/w/%E7%8C%AA%E7%81%B5"],
        ["Nether Fortress","https://minecraft.wiki/w/Nether_Fortress","下界要塞","https://zh.minecraft.wiki/w/%E4%B8%8B%E7%95%8C%E8%A6%81%E5%A1%9E"],
      ],
    },
    {
      id: 'blaze', t: '烈焰桿與珍珠', g: '收集做終界之眼的材料', need: ['烈焰桿', '終界珍珠'], q: '烈焰桿要去哪裡拿？',
      steps: [
        ['在地獄要塞找烈焰使者的生怪磚，先用方塊蓋好可以躲的牆。', 10],
        ['打烈焰使者，至少拿 6 根烈焰桿，平均打 2 隻掉 1 根。', 25],
        ['打終界使者拿終界珍珠，至少 12 顆，平均打 2 隻掉 1 顆。', 30],
        ['有多的金錠可以丟給豬布林交換，運氣好會一次給 2 到 4 顆珍珠。', 15],
        ['把烈焰桿變成烈焰粉，每份加 1 顆珍珠，做成終界之眼。', 2],
      ],
      tips: [
        '雪球打得傷烈焰使者，一顆扣 3 點血。',
        '戴著雕刻南瓜看終界使者，牠不會生氣。',
        '終界之眼會用掉幾顆，材料盡量多準備 3 份。',
      ],
      make: [['blaze_powder', 12], ['eye_of_ender', 12]],
      src: [
        ["Blaze","https://minecraft.wiki/w/Blaze","烈焰人","https://zh.minecraft.wiki/w/%E7%83%88%E7%84%B0%E4%BA%BA"],
        ["Blaze Rod","https://minecraft.wiki/w/Blaze_Rod","烈焰棒","https://zh.minecraft.wiki/w/%E7%83%88%E7%84%B0%E6%A3%92"],
        ["Ender Pearl","https://minecraft.wiki/w/Ender_Pearl","末影珍珠","https://zh.minecraft.wiki/w/%E6%9C%AB%E5%BD%B1%E7%8F%8D%E7%8F%A0"],
        ["Bartering","https://minecraft.wiki/w/Bartering","以物易物","https://zh.minecraft.wiki/w/%E4%BB%A5%E7%89%A9%E6%98%93%E7%89%A9"],
        ["Eye of Ender","https://minecraft.wiki/w/Eye_of_Ender","末影之眼","https://zh.minecraft.wiki/w/%E6%9C%AB%E5%BD%B1%E4%B9%8B%E7%9C%BC"],
      ],
    },
    {
      id: 'stronghold', t: '找要塞', g: '跟著終界之眼找到終界傳送門', need: ['終界之眼', '火把'], q: '要塞怎麼找？',
      steps: [
        ['回到主世界，對著天空丟出終界之眼，記住它飛的方向。', 5],
        ['往那個方向走，走一段路再丟一次，直到它往地下飛。', 20],
        ['往下挖進要塞，一路插火把做記號，找有岩漿池的傳送門房間。', 20],
        ['在傳送門房間附近放床睡一下，把重生點設在這裡。', 2],
        ['把空的框架都放上終界之眼，12 格放滿就會打開。', 2],
      ],
      tips: [
        '每丟一次有 20% 的機率碎掉，沒碎的記得撿回來。',
        'Java 版最近的要塞，大約在離世界中心 1,239 到 2,857 格的地方。',
        '傳送門房間裡有會跑出蠹魚的生怪磚，先拆掉比較安全。',
      ],
      make: [['eye_of_ender', 15], ['torch', 32], ['bed', 1]],
      src: [
        ["Stronghold","https://minecraft.wiki/w/Stronghold","要塞","https://zh.minecraft.wiki/w/%E8%A6%81%E5%A1%9E"],
        ["Eye of Ender","https://minecraft.wiki/w/Eye_of_Ender","末影之眼","https://zh.minecraft.wiki/w/%E6%9C%AB%E5%BD%B1%E4%B9%8B%E7%9C%BC"],
        ["End portal","https://minecraft.wiki/w/End_portal","末地传送门","https://zh.minecraft.wiki/w/%E6%9C%AB%E5%9C%B0%E4%BC%A0%E9%80%81%E9%97%A8"],
      ],
    },
    {
      id: 'dragon', t: '打終界龍', g: '打掉水晶，擊敗終界龍', need: ['弓和箭', '水桶', '雕刻南瓜', '方塊'], q: '終界龍怎麼打？',
      steps: [
        ['準備劍、弓、箭、盾牌、整套盔甲、熟食、2 個水桶和很多方塊。', 20],
        ['跳進傳送門，從黑曜石平台搭方塊走到主島。', 5],
        ['先破壞黑曜石柱上的 10 顆終界水晶，不然龍會一直回血。', 15],
        ['龍停在中間的基座時，靠近用劍打牠的頭。牠飛起來就改用弓。', 15],
        ['撿經驗，從中間打開的傳送門回主世界。', 5],
      ],
      tips: [
        '有 2 顆水晶被鐵柵欄圍住，要爬上柱子才打得到。',
        '近距離打水晶會爆炸，可能直接炸死你，先放幾塊方塊擋著。',
        '龍停下來的時候，箭對牠沒有用。',
      ],
      make: [['bow', 1], ['arrow', 64], ['bucket', 2], ['iron_sword', 1], ['shield', 1]],
      src: [
        ["Tutorial:Defeating the ender dragon","https://minecraft.wiki/w/Tutorial:Defeating_the_ender_dragon","Tutorial:打败末影龙","https://zh.minecraft.wiki/w/Tutorial:%E6%89%93%E8%B4%A5%E6%9C%AB%E5%BD%B1%E9%BE%99"],
        ["Ender Dragon","https://minecraft.wiki/w/Ender_Dragon","末影龙","https://zh.minecraft.wiki/w/%E6%9C%AB%E5%BD%B1%E9%BE%99"],
        ["End Crystal","https://minecraft.wiki/w/End_Crystal","末地水晶","https://zh.minecraft.wiki/w/%E6%9C%AB%E5%9C%B0%E6%B0%B4%E6%99%B6"],
      ],
    },
    {
      id: 'elytra', t: '拿鞘翅', g: '到終界城的終界船找鞘翅', need: ['終界珍珠', '緩降藥水或牛奶', '煙火'], q: '鞘翅在哪裡拿？',
      steps: [
        ['找打敗龍之後出現的終界折躍門，把終界珍珠丟進去，就會傳到外島。', 10],
        ['在外島找紫色的終界城，旁邊有停著終界船的才有鞘翅。', 30],
        ['往上爬並登上船，用盾牌擋界伏蚌的子彈。', 15],
        ['到船的寶藏室，從物品展示框拿下鞘翅，順便打開兩個箱子。', 10],
        ['用紙和火藥做煙火，飛的時候拿在手上使用就會加速。', 5],
      ],
      tips: [
        '被界伏蚌打中會往上飄 10 秒，掉下來會受傷，可以喝牛奶解除。',
        '不是每座終界城都有船，沒有就找下一座。',
        '鞘翅穿在胸甲的位置，所以飛的時候沒有胸甲保護。',
      ],
      make: [['firework', 16], ['shield', 1]],
      src: [
        ["End City","https://minecraft.wiki/w/End_City","末地城","https://zh.minecraft.wiki/w/%E6%9C%AB%E5%9C%B0%E5%9F%8E"],
        ["Elytra","https://minecraft.wiki/w/Elytra","鞘翅","https://zh.minecraft.wiki/w/%E9%9E%98%E7%BF%85"],
        ["Shulker","https://minecraft.wiki/w/Shulker","潜影贝","https://zh.minecraft.wiki/w/%E6%BD%9C%E5%BD%B1%E8%B4%9D"],
        ["The End","https://minecraft.wiki/w/The_End","末地","https://zh.minecraft.wiki/w/%E6%9C%AB%E5%9C%B0"],
        ["Firework Rocket","https://minecraft.wiki/w/Firework_Rocket","烟花火箭","https://zh.minecraft.wiki/w/%E7%83%9F%E8%8A%B1%E7%81%AB%E7%AE%AD"],
      ],
    },
  ],
  dst: [
    {
      id: 'firstday', t: '出生第一天', g: '做工具，天黑前生火', need: ['乾草', '樹枝', '燧石', '斧頭', '營火'], q: '第一天要做什麼才不會死？',
      steps: [
        ['一邊走一邊撿樹枝、乾草和燧石，各拿 10 個左右。', 3],
        ['用 1 根樹枝加 1 個燧石做斧頭，再用各 2 個做鎬子。', 1],
        ['砍樹拿木頭，路上看到的漿果和胡蘿蔔也帶走。', 3],
        ['留 2 塊木頭和 3 份乾草，黃昏時先準備好營火的材料。', 1],
        ['天完全黑之前點起營火，整晚待在亮的地方。', 2],
      ],
      tips: [
        '待在完全黑暗的地方會被查理攻擊，手上隨時留一支火把的材料。',
        '遊戲裡的一天是現實的 8 分鐘。',
      ],
      make: [['axe', 1], ['pickaxe', 1], ['campfire', 1], ['torch', 1]],
      src: [
        ["Day-Night Cycle","https://dontstarve.wiki.gg/wiki/Day-Night_Cycle",null,null],
        ["Axe","https://dontstarve.wiki.gg/wiki/Axe","斧頭","https://dontstarve.wiki.gg/zh/wiki/%E6%96%A7%E9%A0%AD"],
        ["Pickaxe","https://dontstarve.wiki.gg/wiki/Pickaxe","鹤嘴锄","https://dontstarve.wiki.gg/zh/wiki/%E9%B9%A4%E5%98%B4%E9%94%84"],
        ["Campfire","https://dontstarve.wiki.gg/wiki/Campfire","營火","https://dontstarve.wiki.gg/zh/wiki/%E7%87%9F%E7%81%AB"],
        ["Torch","https://dontstarve.wiki.gg/wiki/Torch","火炬","https://dontstarve.wiki.gg/zh/wiki/%E7%81%AB%E7%82%AC"],
      ],
    },
    {
      id: 'science', t: '科學機器', g: '挖金塊，蓋出第一台科學機器', need: ['金塊', '木頭', '石頭'], q: '科學機器怎麼做？',
      steps: [
        ['找側面有金色紋路的大石頭，用鎬子挖出金塊、石頭和燧石。', 8],
        ['收集 4 塊木頭和 4 個石頭，選一個資源多的地方當基地。', 4],
        ['蓋科學機器，站在旁邊就能解鎖新的配方。', 1],
        ['用 2 塊木頭和 12 個石頭蓋火坑，以後可以重複點火。', 2],
        ['做背包，多 8 格可以放東西。', 2],
      ],
      tips: [
        '第一次做出新東西會加 15 點理智，理智低的時候可以留著用。',
        '墓地和石頭多的地方，地上也可能直接撿到金塊。',
        '白天可以拿肉跟豬王換金塊。',
      ],
      make: [['science_machine', 1], ['fire_pit', 1], ['backpack', 1], ['rope', 2]],
      src: [
        ["Science Machine","https://dontstarve.wiki.gg/wiki/Science_Machine","科学机器","https://dontstarve.wiki.gg/zh/wiki/%E7%A7%91%E5%AD%A6%E6%9C%BA%E5%99%A8"],
        ["Gold Nugget","https://dontstarve.wiki.gg/wiki/Gold_Nugget","金塊","https://dontstarve.wiki.gg/zh/wiki/%E9%87%91%E5%A1%8A"],
        ["Campfire","https://dontstarve.wiki.gg/wiki/Campfire","營火","https://dontstarve.wiki.gg/zh/wiki/%E7%87%9F%E7%81%AB"],
        ["Backpack","https://dontstarve.wiki.gg/wiki/Backpack","背包","https://dontstarve.wiki.gg/zh/wiki/%E8%83%8C%E5%8C%85"],
      ],
    },
    {
      id: 'food', t: '穩定的食物', g: '陷阱、烹飪鍋，學會做料理', need: ['陷阱', '烹飪鍋', '肉丸'], q: '烹飪鍋怎麼做？',
      steps: [
        ['做 2 個陷阱，放在兔子洞旁邊抓兔子。', 4],
        ['點火燒幾棵樹，燒完再砍，每棵拿 1 個木炭，要 6 個以上。', 4],
        ['用 3 塊石磚、6 個木炭和 6 根樹枝蓋烹飪鍋。', 2],
        ['放 1 份肉加 3 份漿果或冰，煮成肉丸。', 2],
        ['蓋晾肉架，把生肉晾成肉乾，可以放比較久。', 4],
      ],
      tips: [
        '烹飪鍋一定要 4 格都放滿才能煮。',
        '怪物肉放 2 份以上會煮出怪物千層麵，肉丸最多放 1 份。',
        '一份肉丸可以補 62.5 點飢餓值。',
      ],
      make: [['trap', 2], ['crock_pot', 1], ['drying_rack', 2]],
      src: [
        ["Trap","https://dontstarve.wiki.gg/wiki/Trap","陷阱","https://dontstarve.wiki.gg/zh/wiki/%E9%99%B7%E9%98%B1"],
        ["Crock Pot","https://dontstarve.wiki.gg/wiki/Crock_Pot","烹飪鍋","https://dontstarve.wiki.gg/zh/wiki/%E7%83%B9%E9%A3%AA%E9%8D%8B"],
        ["Meatballs","https://dontstarve.wiki.gg/wiki/Meatballs","肉丸","https://dontstarve.wiki.gg/zh/wiki/%E8%82%89%E4%B8%B8"],
        ["Drying Rack","https://dontstarve.wiki.gg/wiki/Drying_Rack","乾肉架","https://dontstarve.wiki.gg/zh/wiki/%E4%B9%BE%E8%82%89%E6%9E%B6"],
        ["Charcoal","https://dontstarve.wiki.gg/wiki/Charcoal","木炭","https://dontstarve.wiki.gg/zh/wiki/%E6%9C%A8%E7%82%AD"],
      ],
    },
    {
      id: 'hound', t: '保護自己', g: '做好武器和護甲，應付獵犬', need: ['長矛', '木甲', '橄欖球頭盔'], q: '獵犬來了怎麼辦？',
      steps: [
        ['用 2 根樹枝、1 條繩子和 1 個燧石做長矛。', 2],
        ['用 8 塊木頭和 2 條繩子做木甲，可以擋掉 80% 的傷害。', 2],
        ['打豬人拿豬皮，有煉金引擎之後做橄欖球頭盔。', 8],
        ['聽到低吼聲，就離開基地到空地，穿好裝備等獵犬來。', 3],
        ['等獵犬咬空再打牠兩下，然後往後退，重複這個動作。', 5],
        ['先做幾份治療藥膏，每份補 20 點血。', 3],
      ],
      tips: [
        '獵犬跑得比你快，用走的甩不掉。可以把牠們引去牛群，牛會幫你打。',
        '紅色獵犬死掉時會讓周圍起火，不要在木頭建築旁邊打。',
        '藍色獵犬死掉時會讓周圍結冰，打完先退開。',
      ],
      make: [['spear', 1], ['log_suit', 1], ['football_helmet', 1], ['healing_salve', 2]],
      src: [
        ["Hound","https://dontstarve.wiki.gg/wiki/Hound","獵犬","https://dontstarve.wiki.gg/zh/wiki/%E7%8D%B5%E7%8A%AC"],
        ["Spear","https://dontstarve.wiki.gg/wiki/Spear","長矛","https://dontstarve.wiki.gg/zh/wiki/%E9%95%B7%E7%9F%9B"],
        ["Log Suit","https://dontstarve.wiki.gg/wiki/Log_Suit","木製護甲","https://dontstarve.wiki.gg/zh/wiki/%E6%9C%A8%E8%A3%BD%E8%AD%B7%E7%94%B2"],
        ["Football Helmet","https://dontstarve.wiki.gg/wiki/Football_Helmet","橄榄球头盔","https://dontstarve.wiki.gg/zh/wiki/%E6%A9%84%E6%A6%84%E7%90%83%E5%A4%B4%E7%9B%94"],
        ["Healing Salve","https://dontstarve.wiki.gg/wiki/Healing_Salve",null,null],
      ],
    },
    {
      id: 'alchemy', t: '煉金引擎', g: '升級科技，做背包和冰箱', need: ['木板', '石磚', '電子元件'], q: '煉金引擎怎麼做？',
      steps: [
        ['準備 4 塊木板、2 塊石磚和 2 個電子元件。', 10],
        ['在科學機器旁邊蓋煉金引擎，解鎖更多配方。', 1],
        ['找有發條怪物的地方，穿好護甲打牠們拿齒輪。', 10],
        ['用 1 個齒輪、1 塊石磚和 2 個金塊蓋冰箱。', 2],
        ['蓋幾個箱子，把材料分類放好。', 3],
      ],
      tips: [
        '單機版的煉金引擎是用金塊做的，聯機版要用電子元件，看攻略時別搞混。',
        '放在冰箱裡的食物，壞掉的速度會慢一半。',
      ],
      make: [['alchemy_engine', 1], ['ice_box', 1], ['chest', 2]],
      src: [
        ["Alchemy Engine","https://dontstarve.wiki.gg/wiki/Alchemy_Engine","炼金引擎","https://dontstarve.wiki.gg/zh/wiki/%E7%82%BC%E9%87%91%E5%BC%95%E6%93%8E"],
        ["Ice Box","https://dontstarve.wiki.gg/wiki/Ice_Box","冰箱","https://dontstarve.wiki.gg/zh/wiki/%E5%86%B0%E7%AE%B1"],
        ["Gears","https://dontstarve.wiki.gg/wiki/Gears","齒輪","https://dontstarve.wiki.gg/zh/wiki/%E9%BD%92%E8%BC%AA"],
        ["Backpack","https://dontstarve.wiki.gg/wiki/Backpack","背包","https://dontstarve.wiki.gg/zh/wiki/%E8%83%8C%E5%8C%85"],
      ],
    },
    {
      id: 'winter', t: '準備過冬', g: '保暖裝備、食物和燃料', need: ['冬帽', '暖石', '剃刀', '木頭'], q: '冬天要怎麼保暖？',
      steps: [
        ['做剃刀，晚上等牛睡著再剃毛，一頭可以拿 3 份牛毛。', 8],
        ['打蜘蛛和蜘蛛巢，拿 4 份以上的蜘蛛絲。', 8],
        ['用 4 份牛毛和 4 份蜘蛛絲做冬帽。', 2],
        ['用 10 個石頭、1 把鎬子和 3 個燧石做暖石。', 3],
        ['在基地囤滿木頭和放得久的食物，例如肉乾。', 10],
        ['出門前把暖石放在火邊加熱，變冷就回來加熱或馬上生火。', 5],
      ],
      tips: [
        '照預設設定，冬天從第 21 天開始，總共 15 天，大約是現實的 2 小時。',
        '畫面邊緣結冰就是警告。體溫低於 0 度會一直扣血。',
        '冬天農作物不會長，漿果叢和草也幾乎不長，食物要先存好。',
      ],
      make: [['razor', 1], ['winter_hat', 1], ['thermal_stone', 1]],
      src: [
        ["Winter","https://dontstarve.wiki.gg/wiki/Winter","季節/冬天","https://dontstarve.wiki.gg/zh/wiki/%E5%AD%A3%E7%AF%80/%E5%86%AC%E5%A4%A9"],
        ["Freezing","https://dontstarve.wiki.gg/wiki/Freezing","寒冷","https://dontstarve.wiki.gg/zh/wiki/%E5%AF%92%E5%86%B7"],
        ["Thermal Stone","https://dontstarve.wiki.gg/wiki/Thermal_Stone",null,null],
        ["Winter Hat","https://dontstarve.wiki.gg/wiki/Winter_Hat","冬帽","https://dontstarve.wiki.gg/zh/wiki/%E5%86%AC%E5%B8%BD"],
        ["Beefalo Wool","https://dontstarve.wiki.gg/wiki/Beefalo_Wool","野牛毛","https://dontstarve.wiki.gg/zh/wiki/%E9%87%8E%E7%89%9B%E6%AF%9B"],
        ["Silk","https://dontstarve.wiki.gg/wiki/Silk","蜘蛛絲","https://dontstarve.wiki.gg/zh/wiki/%E8%9C%98%E8%9B%9B%E7%B5%B2"],
      ],
    },
    {
      id: 'deerclops', t: '打鹿角怪', g: '在冬天打倒鹿角怪', need: ['長矛', '木甲', '回血食物'], q: '鹿角怪怎麼打？',
      steps: [
        ['做火腿棒，新鮮時一下 59.5 點傷害，比長矛的 34 點高。', 3],
        ['準備 2 套木甲和橄欖球頭盔，打到一半壞掉可以換。', 5],
        ['準備 10 份左右的肉乾或治療藥膏。', 10],
        ['第 30 天左右聽到低沉的聲音，馬上離開基地，到空曠的地方等。', 3],
        ['等鹿角怪揮空，靠近打兩下就退開，重複到打倒牠。', 10],
        ['撿走鹿角怪眼球和肉，春天可以拿眼球做眼球傘。', 3],
      ],
      tips: [
        '牠的攻擊會打壞附近的建築，千萬不要在基地裡打。',
        '靠近牠理智會掉很快，先把理智補滿再去打。',
        '打不贏可以先躲開，牠只在冬天出現。',
      ],
      make: [['ham_bat', 1], ['log_suit', 2], ['football_helmet', 2], ['healing_salve', 5]],
      src: [
        ["Deerclops","https://dontstarve.wiki.gg/wiki/Deerclops","獨眼巨鹿","https://dontstarve.wiki.gg/zh/wiki/%E7%8D%A8%E7%9C%BC%E5%B7%A8%E9%B9%BF"],
        ["Ham Bat","https://dontstarve.wiki.gg/wiki/Ham_Bat","火腿棒","https://dontstarve.wiki.gg/zh/wiki/%E7%81%AB%E8%85%BF%E6%A3%92"],
        ["Log Suit","https://dontstarve.wiki.gg/wiki/Log_Suit","木製護甲","https://dontstarve.wiki.gg/zh/wiki/%E6%9C%A8%E8%A3%BD%E8%AD%B7%E7%94%B2"],
        ["Football Helmet","https://dontstarve.wiki.gg/wiki/Football_Helmet","橄榄球头盔","https://dontstarve.wiki.gg/zh/wiki/%E6%A9%84%E6%A6%84%E7%90%83%E5%A4%B4%E7%9B%94"],
      ],
    },
    {
      id: 'spring', t: '春天', g: '防雨、防雷', need: ['雨傘', '避雷針'], q: '春天下雨要注意什麼？',
      steps: [
        ['用 6 根樹枝、1 張豬皮和 2 份蜘蛛絲做雨傘。', 3],
        ['用 4 個金塊和 1 塊石磚做避雷針，蓋在基地中間。', 2],
        ['把食物和工具放進箱子，才不會被淋濕。', 2],
        ['雨水會讓作物長得比較快，趁這時候多種菜。', 10],
        ['冰河融化前，用鎬子多挖一些冰放進冰箱，夏天會用到。', 8],
      ],
      tips: [
        '春天有 20 天。潮濕度到 35 之後，工具會變滑，理智也會一直掉。',
        '春天是牛的發情期，會主動攻擊人，離牛群遠一點。',
        '下青蛙雨的時候趕快離開，被一群青蛙圍住很容易死。',
      ],
      make: [['umbrella', 1], ['lightning_rod', 1], ['straw_hat', 1], ['eyebrella', 1]],
      src: [
        ["Spring","https://dontstarve.wiki.gg/wiki/Spring","季節/春天","https://dontstarve.wiki.gg/zh/wiki/%E5%AD%A3%E7%AF%80/%E6%98%A5%E5%A4%A9"],
        ["Wetness","https://dontstarve.wiki.gg/wiki/Wetness","潮濕","https://dontstarve.wiki.gg/zh/wiki/%E6%BD%AE%E6%BF%95"],
        ["Umbrella","https://dontstarve.wiki.gg/wiki/Umbrella","雨傘","https://dontstarve.wiki.gg/zh/wiki/%E9%9B%A8%E5%82%98"],
        ["Lightning Rod","https://dontstarve.wiki.gg/wiki/Lightning_Rod","避雷針","https://dontstarve.wiki.gg/zh/wiki/%E9%81%BF%E9%9B%B7%E9%87%9D"],
        ["Eyebrella","https://dontstarve.wiki.gg/wiki/Eyebrella","眼球傘","https://dontstarve.wiki.gg/zh/wiki/%E7%9C%BC%E7%90%83%E5%82%98"],
      ],
    },
    {
      id: 'summer', t: '夏天', g: '防過熱、防火，挺過第一年', need: ['草帽', '雪球機'], q: '夏天怎麼避免過熱？',
      steps: [
        ['用 12 份乾草做草帽，可以延後過熱。', 1],
        ['用 2 個齒輪、15 塊冰和 2 個電子元件做雪球機，蓋在基地中間。', 10],
        ['用 2 個硝石和 3 份乾草點冰火，站在旁邊會變涼。', 3],
        ['把暖石放進冰箱冰過再帶出門，就會變成涼石。', 3],
        ['中午待在樹下，或到洞穴裡，等黃昏再出門。', 10],
      ],
      tips: [
        '夏天有 15 天，過完就是第 71 天，你就挺過第一年了。',
        '體溫到 70 度會開始扣血，畫面邊緣變橘色就要降溫。',
        '雪球機會把範圍內的營火和火坑也澆熄，火坑要蓋遠一點。',
      ],
      make: [['straw_hat', 1], ['ice_flingomatic', 1], ['cold_fire', 1], ['thermal_stone', 1]],
      src: [
        ["Summer","https://dontstarve.wiki.gg/wiki/Summer","季節/夏天","https://dontstarve.wiki.gg/zh/wiki/%E5%AD%A3%E7%AF%80/%E5%A4%8F%E5%A4%A9"],
        ["Overheating","https://dontstarve.wiki.gg/wiki/Overheating","過熱","https://dontstarve.wiki.gg/zh/wiki/%E9%81%8E%E7%86%B1"],
        ["Ice Flingomatic","https://dontstarve.wiki.gg/wiki/Ice_Flingomatic",null,null],
        ["Endothermic Fire","https://dontstarve.wiki.gg/wiki/Endothermic_Fire",null,null],
        ["Thermal Stone","https://dontstarve.wiki.gg/wiki/Thermal_Stone",null,null],
      ],
    },
  ],
  ter: [
    {
      id: 'day1', t: '出生第一天', g: '蓋一間小屋，撐過第一個晚上', need: ['木材', '火把', '工作檯', '木門'], q: '第一天要做什麼？',
      steps: [
        ['用一開始就有的銅斧砍樹，先收集 80 塊以上的木材。', 6],
        ['用銅短劍打史萊姆，拿凝膠。凝膠加木材可以做火把。', 4],
        ['用 10 塊木材做工作檯，放在平坦的地面上。', 1],
        ['用木材圍出房子的牆壁、地板和屋頂，後面也要補滿背景牆。', 8],
        ['放上木門、木桌、木椅和火把，嚮導就能住進來。', 3],
        ['天黑後待在屋子裡，等到早上再出門。', 9],
      ],
      tips: [
        '遊戲裡的一整天是現實的 24 分鐘，其中晚上占 9 分鐘。',
        '不知道材料能做什麼，就拿給嚮導看。',
      ],
      make: [['wood_torch', 10], ['work_bench', 1], ['wood_door', 1], ['wood_table', 1], ['wood_chair', 1]],
      src: [
      ],
    },
    {
      id: 'base', t: '工具升級和招人', g: '做出熔爐和鐵砧，讓更多 NPC 搬進來', need: ['熔爐', '鐵砧', '鐵鎬', 'NPC 房間'], q: '怎麼讓 NPC 搬進來？',
      steps: [
        ['挖 20 塊石頭，加木材和火把做熔爐。', 4],
        ['往洞穴裡走，邊走邊挖鐵礦或鉛礦，沿路插火把。', 15],
        ['在熔爐把礦燒成錠，用 5 個鐵錠做鐵砧。', 2],
        ['在鐵砧旁做鐵鎬，挖礦會快很多。', 1],
        ['多蓋幾間有門、桌、椅、光源的房間，一間住一個 NPC。', 12],
        ['身上帶超過 50 銀幣，商人就會搬來。', 5],
      ],
      tips: [
        '有些世界是鉛礦不是鐵礦，兩種用法差不多。',
        '錢死掉會掉，記得常放進箱子。',
      ],
      make: [['furnace', 1], ['iron_anvil', 1], ['iron_pickaxe', 1], ['wood_chest', 2]],
      src: [
      ],
    },
    {
      id: 'cave', t: '探洞補血量', g: '找生命水晶，換上更好的裝備', need: ['生命水晶', '金礦', '抓鉤', '金盔甲'], q: '生命水晶在哪裡找？',
      steps: [
        ['帶火把、繩子和補血藥水往地下層走。', 5],
        ['看到紅色心形的生命水晶就用鎬子挖下來，用掉後血量上限加 20。', 25],
        ['打開沿路的箱子，常有靴子、藥水等好東西。', 10],
        ['用鐵錠做鏈條，加上骷髏掉的鉤子，做出抓鉤。', 10],
        ['收集金礦或鉑金礦，做一整套金盔甲。', 25],
      ],
      tips: [
        '生命水晶最多把血量補到 400。',
        '別直接往下挖，容易掉進岩漿或摔死。',
      ],
      make: [['grappling_hook', 1], ['gold_pickaxe', 1], ['lesser_healing', 4]],
      src: [
      ],
    },
    {
      id: 'eye', t: '克蘇魯之眼', g: '打贏第一個大魔王', need: ['可疑的眼球', '弓箭', '平台'], q: '克蘇魯之眼怎麼打？',
      steps: [
        ['晚上打惡魔眼，收集 6 個晶狀體。', 12],
        ['在腐化之地或猩紅之地找到祭壇，把晶狀體做成可疑的眼球。', 10],
        ['在地面上蓋兩三排長長的平台當戰場，準備弓和很多箭。', 10],
        ['晚上使用可疑的眼球召喚牠，邊跑邊射。', 5],
      ],
      tips: [
        '要在天亮前打完，不然牠會飛走。',
        '血量一半以下會進入第二階段，衝得更快。',
      ],
      make: [['suspicious_eye', 1], ['flaming_arrow', 100]],
      src: [
      ],
    },
    {
      id: 'evil', t: '腐化或猩紅的魔王', g: '拿到更強的鎬子材料', need: ['炸彈', '魔錠', '暗影鱗片'], q: '世界吞噬怪怎麼打？',
      steps: [
        ['看看你的世界是紫色的腐化之地，還是紅色的猩紅之地。', 5],
        ['用炸彈炸開岩石，往深處找暗影珠或猩紅之心。', 15],
        ['打破 3 個，就會出現世界吞噬怪或克蘇魯之腦。', 5],
        ['打贏後拿材料，做夢魘鎬或死亡使者鎬。', 5],
      ],
      tips: [
        '世界吞噬怪會分裂，用能打穿好幾節的武器比較快。',
        '離開那個環境太遠，魔王會消失或變得更強，要留在裡面打。',
      ],
      make: [['nightmare_pickaxe', 1], ['worm_food', 1]],
      src: [
      ],
    },
    {
      id: 'skeletron', t: '骷髏王和地牢', g: '打開地牢，拿裡面的寶物', need: ['金盔甲', '治療藥水', '平台'], q: '骷髏王怎麼打？',
      steps: [
        ['走到世界的其中一邊，找到地牢入口的老人。', 8],
        ['在入口旁邊蓋平台當戰場，準備治療藥水。', 10],
        ['晚上跟老人說話，選擇詛咒，召喚骷髏王。', 1],
        ['先打掉兩隻手，再打頭。', 6],
        ['進地牢開金箱子，鑰匙從裡面的怪物掉。', 20],
      ],
      tips: [
        '沒打贏骷髏王就走進地牢深處，會被地牢守護者秒殺。',
      ],
      make: [['healing_potion', 5]],
      src: [
      ],
    },
    {
      id: 'hell', t: '地獄和熔岩裝備', g: '挖獄石，做熔岩盔甲', need: ['夢魘鎬', '黑曜石', '獄石'], q: '獄石怎麼挖？',
      steps: [
        ['準備夢魘鎬、死亡使者鎬或更好的鎬子，獄石才挖得動。', 2],
        ['讓水碰到岩漿，做出黑曜石帶回來。', 8],
        ['一路往下挖到世界最底層的地獄。', 12],
        ['挖獄石，小心挖掉後會冒出岩漿。', 20],
        ['在廢墟裡找地獄熔爐，把獄石和黑曜石燒成獄石錠。', 8],
        ['做熔岩鎬和一整套熔岩盔甲。', 3],
      ],
      tips: [
        '喝黑曜石皮膚藥水，碰到岩漿就不會受傷。',
      ],
      make: [['molten_pickaxe', 1], ['molten_helmet', 1], ['molten_breast', 1], ['molten_greaves', 1]],
      src: [
      ],
    },
    {
      id: 'wall', t: '血肉牆', g: '進入困難模式', need: ['嚮導巫毒娃娃', '長橋', '熔岩盔甲'], q: '血肉牆怎麼召喚？',
      steps: [
        ['在地獄橫向蓋一條很長、很平的橋。', 20],
        ['打巫毒惡魔，拿到嚮導巫毒娃娃。', 10],
        ['帶滿治療藥水和最強的遠距離武器。', 5],
        ['站在橋的一端，把娃娃丟進岩漿召喚血肉牆。', 1],
        ['一邊往另一頭跑，一邊打牠的眼睛和嘴巴。', 6],
      ],
      tips: [
        '打贏後世界會變成困難模式，怪物變強，而且不能變回來。',
        '打之前先把家裡和 NPC 的房間整理好。',
      ],
      make: [['healing_potion', 10]],
      src: [
      ],
    },
    {
      id: 'hard', t: '困難模式', g: '新礦物、翅膀和機械魔王', need: ['神鎚', '秘銀砧', '翅膀', '機械魔眼'], q: '困難模式一開始要做什麼？',
      steps: [
        ['用血肉牆掉的神鎚打破惡魔祭壇或猩紅祭壇，世界才會長出新礦。', 10],
        ['依序挖鈷礦、秘銀礦、精金礦，每一種都要先做更好的鎬子。', 40],
        ['收集 20 個飛行之魂和其他材料，做第一雙翅膀。', 25],
        ['做機械魔眼等召喚物，晚上打三個機械魔王。', 30],
        ['三個都打贏後，到地下叢林找世紀之花的花苞。', 20],
        ['接著打石巨人和拜月教邪教徒，最後挑戰月亮領主。', 60],
      ],
      tips: [
        '剛進困難模式先別急著打魔王，先換一套新盔甲。',
      ],
      make: [['mythril_anvil', 1], ['mechanical_eye', 1]],
      src: [
      ],
    },
  ],
  sdv: [
    {
      id: 'spring', t: '第一個春天', g: '種下第一批作物', need: ['防風草種子', '澆水壺', '箱子'], q: '春天第一天要做什麼？',
      steps: [
        ['用鋤頭在家門口翻一小塊地，種下鎮長送的 15 顆防風草種子。', 3],
        ['每顆種子都要澆水，之後每天早上澆一次。', 2],
        ['砍樹、割草、敲石頭，收集木材和纖維。', 5],
        ['用 50 塊木材做箱子，把東西放進去。', 1],
        ['走去鎮上認識大家，到皮埃爾的雜貨店買種子。', 5],
        ['體力快用完就回家，晚上 12 點前上床睡覺。', 1],
      ],
      tips: [
        '遊戲裡一天大約是現實的 14 分鐘，凌晨 2 點還沒睡會昏倒。',
        '皮埃爾的店星期三休息。',
      ],
      make: [['chest', 1]],
      src: [
      ],
    },
    {
      id: 'fish', t: '釣魚和賺第一桶金', g: '靠釣魚和作物賺錢', need: ['竹釣竿', '背包升級', '草莓種子'], q: '前期怎麼賺錢最快？',
      steps: [
        ['春天第 2 天到海灘找威利，拿免費的竹釣竿。', 3],
        ['在海邊、河邊或湖邊釣魚，把綠色框框對準魚。', 15],
        ['把賺到的錢拿去買馬鈴薯、花椰菜等種子。', 3],
        ['存 2,000 金，把背包從 12 格升級到 24 格。', 20],
        ['春天第 13 天去復活節，買草莓種子，當天就種。', 8],
      ],
      tips: [
        '換季當天，不屬於新季節的作物會枯死，種之前先算日子。',
        '釣魚技能升級後，綠色框框會變長，會越來越好釣。',
      ],
      make: [['basic_fertilizer', 10]],
      src: [
      ],
    },
    {
      id: 'mines', t: '礦坑和升級工具', g: '拿到銅和鐵，升級工具', need: ['熔爐', '銅錠', '食物'], q: '礦坑要怎麼探險？',
      steps: [
        ['春天第 5 天礦坑會打開，從鎮的北邊進去。', 2],
        ['敲石頭找往下的梯子，每 5 層會有電梯可以存進度。', 20],
        ['挖到銅礦後，隔天克林特會教你做熔爐。', 3],
        ['用 5 個銅礦和 1 個煤炭燒成銅錠。', 5],
        ['拿 5 個銅錠和 2,000 金到鐵匠鋪升級工具，要等 2 天。', 5],
        ['40 層以下有鐵礦，80 層以下有金礦。', 40],
      ],
      tips: [
        '要升級澆水壺，挑隔天會下雨的時候送去。',
        '帶食物補體力，血量太低就先離開。',
      ],
      make: [['furnace', 1], ['copper_bar', 5], ['iron_bar', 5]],
      src: [
      ],
    },
    {
      id: 'sprinkler', t: '自動澆水', g: '用灑水器省下每天澆水的時間', need: ['灑水器', '稻草人', '精煉石英'], q: '灑水器怎麼做？',
      steps: [
        ['一直收成作物，農業技能會跟著升級。', 20],
        ['農業 1 級就能做稻草人，擋住會吃作物的烏鴉。', 2],
        ['農業 2 級可以做灑水器，每天早上澆旁邊 4 格。', 5],
        ['農業 6 級改做優質灑水器，一次澆周圍 8 格。', 15],
        ['把灑水器擺在田中間，作物種在周圍。', 5],
      ],
      tips: [
        '灑水器不用加水，也不用電。',
      ],
      make: [['scarecrow', 1], ['quality_sprinkler', 4]],
      src: [
      ],
    },
    {
      id: 'animals', t: '動物和農舍', g: '每天收蛋和牛奶', need: ['雞舍', '畜棚', '筒倉', '動物的乾草'], q: '雞舍要準備什麼？',
      steps: [
        ['先請羅賓蓋筒倉，之後割草會自動存成乾草。', 5],
        ['準備 300 塊木材、100 塊石頭和 4,000 金蓋雞舍。', 25],
        ['到瑪妮的牧場買雞，每天摸一摸牠們。', 5],
        ['錢夠了再蓋畜棚養牛，用擠奶桶擠牛奶。', 25],
        ['用蛋黃醬機、壓酪機把蛋和牛奶做成更貴的東西。', 10],
      ],
      tips: [
        '冬天外面沒有草，入冬前先把筒倉存滿。',
      ],
      make: [['silo_build', 1], ['coop_build', 1], ['barn_build', 1], ['mayo_machine', 1]],
      src: [
      ],
    },
    {
      id: 'center', t: '社區中心', g: '完成獻祭，解鎖溫室和巴士', need: ['獻祭清單', '當季作物', '魚'], q: '社區中心的獻祭怎麼完成？',
      steps: [
        ['春天第 5 天以後，晴天早上走進鎮上，會看到社區中心的劇情。', 3],
        ['去看裡面的金色卷軸，再到巫師塔，就能看懂獻祭清單。', 5],
        ['每種當季作物、魚和採集品都留一個。', 15],
        ['先完成茶水間，拿到整年都能種的溫室。', 40],
        ['缺的東西，每週五和週日到旅行貨車找找看。', 5],
      ],
      tips: [
        '在 Joja 超市辦會員，社區中心就會變成倉庫，不能再獻祭。',
      ],
      make: [['keg', 1], ['preserves_jar', 1]],
      src: [
      ],
    },
    {
      id: 'love', t: '村民好感和結婚', g: '送對禮物，找到另一半', need: ['喜歡的禮物', '花束', '美人魚墜飾'], q: '怎麼跟村民變熟？',
      steps: [
        ['每天跟村民說話，每人每週可以送 2 次禮物。', 5],
        ['看日曆記生日，生日當天送禮的效果是 8 倍。', 2],
        ['對象到 8 顆心時，跟皮埃爾買花束送給對方，開始交往。', 20],
        ['請羅賓升級房子一次，再花 300 塊木材修好海灘東邊的橋。', 15],
        ['10 顆心時，下雨天到海灘跟老水手買美人魚墜飾求婚。', 5],
      ],
      tips: [
        '先問問看對方喜歡什麼，送討厭的東西會扣好感。',
      ],
      make: [['crab_pot', 1]],
      src: [
      ],
    },
    {
      id: 'skull', t: '骷髏洞穴和銥礦', g: '拿到最好的材料', need: ['骷髏鑰匙', '炸彈', '銥錠'], q: '骷髏洞穴怎麼準備？',
      steps: [
        ['走到礦坑第 120 層，打開寶箱拿骷髏鑰匙。', 60],
        ['修好巴士，就能去卡利科沙漠。', 30],
        ['先看電視的算命節目，挑運氣好的日子去。', 1],
        ['帶炸彈、樓梯和補血食物，盡量往下層走。', 14],
        ['用銥錠做銥製灑水器，一個可以澆 24 格。', 10],
      ],
      tips: [
        '骷髏洞穴沒有電梯，每次都從第 1 層開始。',
      ],
      make: [['bomb', 10], ['staircase', 5], ['iridium_sprinkler', 2], ['lightning_rod', 2]],
      src: [
      ],
    },
    {
      id: 'island', t: '薑島和完美度', g: '後期目標', need: ['硬木', '銥錠', '電池組', '金色核桃'], q: '薑島怎麼去？',
      steps: [
        ['先完成社區中心或 Joja 的開發計畫。', 30],
        ['到威利店裡的後面房間，交出 200 塊硬木、5 個銥錠和 5 個電池組修船。', 40],
        ['花 1,000 金搭船去薑島。', 2],
        ['收集金色核桃，解鎖島上的農場和房子。', 60],
        ['集滿 100 顆核桃，打開齊先生的核桃房，查看完美度。', 60],
      ],
      tips: [
        '薑島一整年都能種任何季節的作物。',
      ],
      make: [['iridium_bar', 5]],
      src: [
      ],
    },
  ],
};
