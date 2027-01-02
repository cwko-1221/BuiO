# 月灣居民圖鑑 · 新角色提案

[開啟圖鑑](index.html)　·　[查看總覽](overview.png)

## 目前分布

按[地區](../../src/coast3d/island.ts)、[居民配置](../../src/coast3d/trial-placements.ts)及[對話資料](../../src/coast3d/npc-stories.ts)核對，17 位居民均有對應 GLB。統計單位為設定有固定所屬地區、可交談的居民，不包括同學、場景動物及任務道具。實際畫面會受載入距離及居民走動影響。

| 地區 | 現有 | 居民 | 提案新增 |
|---|---:|---|---:|
| 天空之城 | 0 | — | 3 |
| 海底世界 | 0 | — | 3 |
| 星帆港 | 1 | 波波 | 2 |
| 翡翠觀星台 | 2 | 阿星、奧利 | 1 |
| 潮光碼頭 | 2 | 阿浪、阿呱 | 1 |
| 月灣廣場 | 3 | 阿熊、阿麥、小緋 | 0 |
| 橘帆市集 | 3 | 小栗、阿橘、阿奇 | 0 |
| 風鈴花圃 | 3 | 露露、雲朵、呱芽 | 0 |
| 松影村 | 3 | 阿白、紅豆、阿柚 | 0 |

[任務資料](../../src/coast3d/deeds/deeds.ts)顯示「神殿聖火」由觀星台的阿星派發，「海底食物鏈」由碼頭的阿浪派發。[目前互動程式](../../src/coast3d/view.ts)在天空及海底會跳過小鎮居民的偵測與交談。日後如要加入這兩區的 NPC，還需接入當地的居民載入及互動邏輯。

## 角色正面圖

暫以每區 3 位作為設計目標。以下為概念圖，尚未加入遊戲。

| 地區 | 建議位置 | 角色 | 動物 |
|---|---|---|---|
| 天空之城 | 眾神之門 | [熱氣球領航員小晴](sky-swallow-aeronaut-front.png) | 家燕 |
| 天空之城 | 太陽神殿 | [聖火守護者曦曦](sky-lion-sunwarden-front.png) | 獅子 |
| 天空之城 | 金蘋果園 | [金蘋果園丁蜜梨](sky-chinchilla-orchardist-front.png) | 龍貓 |
| 海底世界 | 潛水鐘灣 | [潛水鐘技師阿潛](sea-turtle-mechanic-front.png) | 海龜 |
| 海底世界 | 珍珠螺宮 | [珍珠保管員珠珠](sea-axolotl-curator-front.png) | 六角恐龍 |
| 海底世界 | 彩虹珊瑚園 | [珊瑚護理員小葵](sea-clownfish-reefkeeper-front.png) | 小丑魚 |
| 星帆港 | 帆船旁 | [修帆師帆帆](harbour-seal-sailmaker-front.png) | 海豹 |
| 星帆港 | 燈籠街 | [燈籠匠阿燈](harbour-beaver-lanternmaker-front.png) | 河狸 |
| 翡翠觀星台 | 觀星台階梯 | [星圖師小弦](observatory-fennec-cartographer-front.png) | 耳廓狐 |
| 潮光碼頭 | 碼頭棧橋 | [潮汐觀測員小汐](marina-puffin-tidewatcher-front.png) | 海鸚 |

## 生成提示詞

使用內建 imagegen，每張指定透明背景，參考[現有三位居民的正面渲染](reference-existing.png)。每次的完整提示詞依序拼接共用開頭、該角色描述和共用結尾。

### 共用開頭

Use case: stylized-concept. One ORIGINAL animal villager NPC for Moonbay, a cozy 3D children's adventure. Create a single clean full-body FRONT elevation suitable for 3D modeling. Use the supplied existing game lineup for style and body proportions only, especially the red panda and corgi: warm hand-painted stylized 3D game character render, softly sculpted tufts, luminous large dark oval eyes with small bright catchlights, peachy blush and a warm little smile. Two and a half heads tall, oversized rounded head, compact pear-shaped torso and short sturdy legs, carefully tailored matte cloth, simple chunky color blocking with a few beautiful details legible at a distance.

### 角色描述

**熱氣球領航員小晴**

Subject: a cheerful anthropomorphic barn swallow hot air balloon pilot. Midnight indigo feather cap with two swept crests, cinnamon forehead spot and cheeks, cream face, tiny triangular amber beak. Distinct vintage round brass goggles with sky blue lenses perched high ABOVE the eyes on a brown aviator cap. Ivory flight jacket with a burnt orange scarf fluttering just a little to one side, cobalt trousers and brown ankle boots. A gold hot-air-balloon pin. Short feathered wings as hands.

**聖火守護者曦曦**

Subject: a friendly young golden lion guardian of a classical sun temple. An orange sunburst mane in chunky petal-like tufts, small round ears, creamy muzzle, and a simple thin gold headband with a centered sun jewel. Ivory pleated Greek tunic with a deep peacock teal shoulder drape, gold sun disc brooch, brown belt and chunky leather sandals showing lion toes. Unarmed, slightly proud expression. Curled tufted tail visible beside leg.

**金蘋果園丁蜜梨**

Subject: a gentle round pearl-gray chinchilla orchard keeper, enormous circular pink-lined ears, cream muzzle, puffy curled tail to one side, lavender forelock. Tiny golden apple and a pair of olive leaves pinned beside one ear. Sage green pinafore with one large front pocket embroidered with a gold apple, ivory puff sleeves and a little russet waist pouch containing a single shiny yellow apple. Dark plum boots. A darling ancient Greek garden motif.

**潛水鐘技師阿潛**

Subject: a curious mint green sea turtle diving bell engineer. Broad round green head, a few darker sea-green hexagonal freckles on forehead, pale butter-yellow muzzle, huge brown eyes. Chunky vintage copper diver's collar with three brass rivets worn at neck (bare head), dark petrol-blue canvas overalls with a mustard bib and a small pressure gauge clipped on the chest. Rounded olive shell peeking behind shoulders, short green flipper hands, bare green toes.

**珍珠保管員珠珠**

Subject: a delightful pink axolotl keeper of the pearls. Broad light rose face with tiny freckles, three chunky branching raspberry-pink feathery external gills fanning symmetrically from EACH side of head. Small lavender scallop tiara with one luminous white pearl. Seafoam and periwinkle scallop-edged short cape with a pearl clasp over an ivory tunic with a shell-shaped pocket. Pink mitten hands, two short legs and bare rounded pink feet.

**珊瑚護理員小葵**

Subject: a plump tangerine clownfish coral gardener as a biped animal villager. Cute round orange head with a single cream vertical blaze edged in espresso and little fan-shaped cheek fins and a rounded striped dorsal fin. Turquoise work apron over cream shirt, small pink branching coral cutting neatly tucked in the apron pocket, knotted leaf green neckerchief. Orange striped side fins as hands, two short legs with yellow rubber boots.

**修帆師帆帆**

Subject: a fluffy white harbor seal sailmaker, round head, grey speckled cheeks, little black button nose and short whiskers. Red ribbed watch cap with folded brim and a cream sail patch, navy and ivory striped Breton shirt, caramel canvas dungarees with a red spool of thread in the bib pocket, yellow work boots. White seal flippers instead of hands.

**燈籠匠阿燈**

Subject: a bright chestnut beaver festival lantern craftsman, small rounded ears, creamy cheeks, two cute little buck teeth, flat brown paddle tail peeking out to one side. Mustard knotted craftsman's headband, indigo Chinese jacket with red frog closures and rolled cuffs, cinnamon trousers, dark cloth shoes. A single small plump red pleated Chinese lantern with gold caps hanging securely from his belt at one hip.

**星圖師小弦**

Subject: a sandy cream fennec fox star cartographer, very tall soft triangular ears with peach insides, tiny dark nose and a fluffy tail. Thin round brass spectacles over bright eyes, midnight blue short capelet with embroidered golden constellation dots and lines and a crescent clasp. Jade waistcoat with cream sleeves, dark trousers, brown boots. A rolled star chart tucked in a slim leather belt case at hip.

**潮汐觀測員小汐**

Subject: an Atlantic puffin tide surveyor. Charcoal navy feather crown and wings, heart-shaped white cheek patches, triangular tangerine beak with a small yellow band, warm happy eyes. A sou'wester yellow rain hat, short sunflower-yellow toggle raincoat with teal lining, a miniature round brass tide dial clipped to chest and an ocean green belt bag. Flipper-like wing hands and orange webbed feet.

### 共用結尾

Exactly ONE character. Strictly straight-on orthographic view, eyes level looking directly at viewer, centered nose, head upright, shoulders level, hips and both feet square to camera. Upright biped standing neutrally, arms relaxed slightly away from body with both hands visible and empty; two separate feet firmly side by side. Show entire silhouette including ears, headwear and toes, filling about 89% of height with clear margin on all sides. Soft warm studio light from upper left, subtle ambient occlusion, no contour ink, no photorealism. Transparent PNG with true alpha, no floor or ground shadow, no scenery, no particles, no other figures, no lettering, no border, no watermark.

