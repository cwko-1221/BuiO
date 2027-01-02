import { lessonStories } from './deeds/lessons';

export interface NpcStoryLine {
  zh: string;
  en: string;
}

export interface NpcStoryProfile {
  id: string;
  name: { zh: string; en: string };
  title: { zh: string; en: string };
  accent: string;
  badge: string;
  chapters: readonly (readonly NpcStoryLine[])[];
}

export const NPC_STORIES: Readonly<Record<string, NpcStoryProfile>> = {
  ...lessonStories,
  'bear-explorer': {
    id: 'bear-explorer',
    name: { zh: '探險家阿熊', en: 'Barnaby the Explorer' },
    title: { zh: '月灣廣場嚮導', en: 'Crescent Square Guide' },
    accent: '#e09a3e',
    badge: '🧭',
    chapters: [
      [
        {
          zh: '嗨，小夥伴！歡迎來到月灣廣場！我背著這個指南針袋走遍了七座海島，卻還是在這裡停下了腳步。',
          en: 'Hey there, little friend! Welcome to Crescent Square! I crossed seven islands with this satchel, yet this plaza made me stay.',
        },
        {
          zh: '你看中央那座金色月牙噴水池——老水手都說，很久以前有一道月光落在海灣裡，照亮了迷航的小船，居民才把月牙刻成了地標。',
          en: 'See the golden crescent fountain? Old sailors say a moonbeam once guided a lost boat safely home here, so the town carved it in gold.',
        },
        {
          zh: '聽說每當海風吹過水柱、在池面畫出細細的漣漪時，向月牙許個小小的心願，就能遇見意想不到的好運呢！',
          en: 'They say whenever the sea breeze ripples the basin, making a small wish by the crescent brings unexpected good luck!',
        },
        {
          zh: '如果你往東北邊的石階一路爬上去，就能到達翡翠觀星台；那裡的風景可是全島最壯闊的喔！',
          en: 'If you climb the northeast stone stairs, you will reach Jade Observatory—the grandest view on the whole island!',
        },
      ],
      [
        {
          zh: '又見面啦！我剛才在廣場邊數了數，今天天空的雲朵形狀簡直像剛出爐的棉花糖。',
          en: 'Good to see you again! I was just cloud-watching by the plaza—today the clouds look like fresh cotton candy.',
        },
        {
          zh: '小鎮七個區域都有各自的故事：市集的鼓聲、花圃的風鈴、碼頭的潮聲……有空一定要和每位鄰居聊聊喔！',
          en: 'All seven districts have their own stories: market drums, garden windbells, harbor tides... be sure to chat with every neighbor!',
        },
      ],
    ],
  },
  'dock-otter': {
    id: 'dock-otter',
    name: { zh: '水獺阿浪', en: 'Ollie the Otter' },
    title: { zh: '潮光碼頭掌舵手', en: 'Tideglass Dockmaster' },
    accent: '#4aa9cf',
    badge: '⚓',
    chapters: [
      [
        {
          zh: '早安呀！潮光碼頭今天的海風鹹鹹暖暖的，木棧板曬過太陽還會散發淡淡松木香呢！',
          en: 'Ahoy there! The breeze at Tideglass Marina is warm and salty today, and the sunlit planks smell like pine.',
        },
        {
          zh: '你看到港灣裡那幾艘象牙色帆船了嗎？每天漲潮時，船身會隨著浪花輕輕搖晃，像在唱搖籃曲一樣。',
          en: 'See those ivory sailboats bobbing in the cove? Every high tide they sway gently like a lullaby on the waves.',
        },
        {
          zh: '昨天退潮時，我在棧橋柱子底下撿到一枚會反射彩虹光的小貝殼，已經收進腰間的小布袋裡當幸運物啦！',
          en: 'At low tide yesterday, I found a tiny iridescent shell tucked beneath the pier pilings—I keep it in my pouch for luck!',
        },
        {
          zh: '聽說橘帆市集的松鼠童軍最愛聽航海故事，等我巡完這趟碼頭，就帶些海鹽糖去找他換點心！',
          en: 'Squirrel Scout up at Tangerine Market loves sea tales—once my pier patrol is done, I am trading sea-salt candy for snacks!',
        },
      ],
      [
        {
          zh: '嘿嘿，別擔心我會掉進水裡——我可是天生游泳高手，只是這身碼頭圍裙沾濕了可不好曬乾呀！',
          en: 'Hehe, do not worry about me slipping in—I am a born swimmer, though drying this dock apron takes forever!',
        },
        {
          zh: '傍晚的潮水會把天上的雲朵倒映整片海灣，那時候站在棧橋盡頭發呆最舒服了。',
          en: 'At dusk the tide mirrors every cloud across the bay—nothing beats daydreaming at the tip of the pier.',
        },
      ],
    ],
  },
  'squirrel-scout': {
    id: 'squirrel-scout',
    name: { zh: '松鼠小栗', en: 'Pip the Scout' },
    title: { zh: '橘帆市集小隊長', en: 'Tangerine Market Scout' },
    accent: '#e57b4e',
    badge: '🍊',
    chapters: [
      [
        {
          zh: '敬禮！歡迎來到全島最熱鬧的橘帆市集！這裡的柑橘攤車每天清晨都會飄出甜甜的果香喔！',
          en: 'Salute! Welcome to bustling Tangerine Market! Every morning the citrus carts fill the lane with sweet orange scent.',
        },
        {
          zh: '你看到廣場中央石台上那面大鼓了嗎？每逢月圓祭典，大家就會圍著石台敲響節奏，連對岸的松影村都聽得見！',
          en: 'Spot the big drum on the stone stage? On full-moon festivals we beat rhythms loud enough for Pineshade Village to hear!',
        },
        {
          zh: '順帶一提，東邊角落那台復古街機是居民們一起修好的寶貝——不過我的尾巴太蓬鬆，每次玩都差點卡到按鈕呢。',
          en: 'By the way, that retro arcade machine in the corner was restored by the whole town—though my fluffy tail keeps bumping the buttons!',
        },
        {
          zh: '小隊筆記寫著：多跑多跳才會發現藏在巷口的驚喜！祝你在市集逛得開心！',
          en: 'Scout notebook rule #1: keep exploring every alley to find hidden surprises! Have a wonderful time at the market!',
        },
      ],
      [
        {
          zh: '報告！剛才清點完所有花盆和招牌，市集今天一切正常，橘子甜度滿分！',
          en: 'Reporting in! All flower pots and signposts checked—Tangerine Market is shipshape and the oranges are extra sweet!',
        },
        {
          zh: '等一下我打算去風鈴花圃採集落葉標本，聽說小鹿知道哪一棵粉花樹開得最美呢。',
          en: 'Later I am heading to Windbell Gardens for pressed leaves—rumor has it the deer knows the prettiest cherry tree.',
        },
      ],
    ],
  },
  'garden-deer': {
    id: 'garden-deer',
    name: { zh: '花鹿露露', en: 'Lulu the Fawn' },
    title: { zh: '風鈴花圃守護者', en: 'Windbell Gardens Keeper' },
    accent: '#6fb35b',
    badge: '🌼',
    chapters: [
      [
        {
          zh: '輕輕地……你聽見了嗎？海風穿過向日葵花拱時，木頭風鈴會發出清脆溫柔的叮噹聲。',
          en: 'Listen softly... when the coastal breeze slips through the sunflower arch, the wooden bell chimes ever so gently.',
        },
        {
          zh: '這片風鈴花圃種滿了薰衣草、藍繡球和小雛菊。每天清晨，露水會先在石噴泉邊聚成亮晶晶的小水珠。',
          en: 'Windbell Gardens blooms with lavender, blue hydrangea, and daisies. Each dawn, dew gathers like tiny jewels around the stone fountain.',
        },
        {
          zh: '如果你走累了，可以去翡翠涼亭歇一歇——從涼亭望向西邊的拱橋與海灣，就像一幅會動的水彩畫喔。',
          en: 'If your paws get tired, rest in the emerald gazebo—from there, the west stone bridge and cove look like a living watercolor.',
        },
        {
          zh: '謝謝你沒有踩壞花叢！溫柔對待植物的話，花瓣在陽光下都會特別閃亮呢。',
          en: 'Thank you for walking gently around the flower beds! When we care for them kindly, every petal shines brighter in the sun.',
        },
      ],
      [
        {
          zh: '今天的微風帶著紫薰衣草的香氣，連蝴蝶都比平常多飛了兩圈呢。',
          en: 'Today the breeze carries sweet lavender scent—even the butterflies are circling twice as happily.',
        },
        {
          zh: '往南走一小段沙路就能看到寧靜的淺灣，那裡的水面漂著粉色蓮花喔！',
          en: 'Follow the sandy path south and you will discover a quiet lagoon dotted with pink water lilies!',
        },
      ],
    ],
  },
  'hedgehog-scout': {
    id: 'hedgehog-scout',
    name: { zh: '刺蝟阿星', en: 'Bramble the Stargazer' },
    title: { zh: '翡翠觀星台記錄員', en: 'Jade Observatory Chronicler' },
    accent: '#3ba592',
    badge: '🔭',
    chapters: [
      [
        {
          zh: '哇，你真的爬上這麼多層石階來到翡翠觀星台了！先深呼吸一口山頂清爽的海風吧！',
          en: 'Whoa, you climbed all those stone flights up to Jade Observatory! Take a deep breath of that crisp summit breeze!',
        },
        {
          zh: '看見東邊那座金色天球儀了嗎？古時候的島民就是靠它記錄潮汐與星象，才算出最適合出海捕魚和辦慶典的日子。',
          en: 'See that golden orrery to the east? Long ago, islanders tracked tides and constellations with it to pick the best sailing days.',
        },
        {
          zh: '其實我背上的刺看起來尖尖的，但我心裡最喜歡安靜地畫星圖。白天的時候，我就把雲朵的流向記在筆記本裡。',
          en: 'My quills look prickly, I know, but I love quietly sketching star maps—and by day, I chart the drifting clouds instead.',
        },
        {
          zh: '站在這裡往西南邊眺望，可以把整座月灣廣場、雙座拱橋和兩片海灣盡收眼底，是不是很像童話模型呢？',
          en: 'Look southwest from the terrace: Crescent Square, both stone bridges, and both coves spread out like a storybook miniature!',
        },
      ],
      [
        {
          zh: '今天的能見度極佳！剛才透過望遠鏡，我甚至看見碼頭的水獺在幫帆船整理纜繩呢。',
          en: 'Visibility is crystal clear today! Through the dome lens I even spotted Ollie tidying ropes down at the marina.',
        },
        {
          zh: '等夜晚降臨時，月牙形星座會剛好升到圓頂正上方，那可是翡翠觀星台最珍貴的秘密喔。',
          en: 'When night falls, a crescent constellation rises right above the emerald dome—our observatory’s favorite secret.',
        },
      ],
    ],
  },
  'rabbit-mailman': {
    id: 'rabbit-mailman',
    name: { zh: '兔兔郵差阿白', en: 'Clover the Mailman' },
    title: { zh: '松影村飛毛腿信差', en: 'Pineshade Village Postman' },
    accent: '#d0845c',
    badge: '✉️',
    chapters: [
      [
        {
          zh: '叮咚！松影村的每日信件派送中！幸好我這雙長耳朵很靈敏，老遠就聽到你輕快的腳步聲啦！',
          en: 'Ding-dong! Daily mail run in Pineshade Village! Good thing my long ears heard your cheerful footsteps from down the lane!',
        },
        {
          zh: '別看松影村安安靜靜的，每座紅瓦和青綠門小屋之間，天天都有寫滿點心食譜、花園明信片和貝殼畫的信件往來喔。',
          en: 'Pineshade Village looks peaceful, yet every cottage exchanges letters packed with pastry recipes, garden postcards, and shell sketches!',
        },
        {
          zh: '我最喜歡送信經過東邊石橋的時候——橋下海風呼呼吹過，把我的藍郵差帽吹得差點起飛，幸好每次都即時壓住了！',
          en: 'My favorite stretch is crossing the east stone bridge—the sea breeze nearly lifts my blue postman cap every single time!',
        },
        {
          zh: '對了，剛才有一封寫給「最勇敢的小小旅人」的明信片……我想，收件人一定就是正在探索月灣的你吧！',
          en: 'Oh! There was a postcard addressed to "the bravest little traveler"—I am certain it belongs to you!',
        },
      ],
      [
        {
          zh: '呼——剛把最後一疊花籽包裹送進巷尾小屋，趁著太陽暖暖的在村道上散個步！',
          en: 'Phew—just delivered the last bundle of flower seeds down the lane. Time for a sunny stroll through the village!',
        },
        {
          zh: '松影村東邊的海岸步道視野非常棒，沿著柵欄慢慢走就能一直通往東橋喔。',
          en: 'The eastern coastal promenade has lovely sea views and leads straight back up to the east stone bridge.',
        },
      ],
    ],
  },
  'corgi-baker': {
    id: 'corgi-baker',
    name: { zh: '柯基麵包師阿麥', en: 'Milo the Corgi Baker' },
    title: { zh: '月灣廣場烘焙坊主廚', en: 'Crescent Square Baker' },
    accent: '#e38a42',
    badge: '🥐',
    chapters: [
      [
        {
          zh: '剛出爐囉！聞到那股甜甜的奶油和橘皮香氣了嗎？這是月灣廣場限定的「月牙可頌」喔！',
          en: 'Fresh out of the oven! Smell that warm butter and citrus zest? That is my Crescent Square signature croissant!',
        },
        {
          zh: '每天太陽還沒完全升起，我就戴著廚師帽揉麵團，讓麵香順著海風飄過整座石板廣場。',
          en: 'Before sunrise even warms the flagstones, I put on my chef hat and knead dough so the bakery scent drifts across the plaza.',
        },
        {
          zh: '別看我的腿短短的，跑去橘帆市集挑選新鮮柑橘果醬時，速度可一點都不輸兔兔郵差呢！',
          en: 'My legs may be short, yet when I dash to Tangerine Market for fresh marmalade, I can almost keep up with Clover!',
        },
      ],
      [
        {
          zh: '我剛剛試做了海鹽蜂蜜小餐包，等一下想請畫家狐狸和探險家阿熊一起試吃看看。',
          en: 'I just tested a batch of sea-salt honey rolls—I cannot wait to share them with Fox Painter and Barnaby!',
        },
        {
          zh: '走累了隨時來廣場轉一圈，聞聞剛出爐的麵包香，心情就會立刻暖起來喔！',
          en: 'Whenever your paws feel tired, take a stroll around the square—warm bread aroma lifts any mood!',
        },
      ],
    ],
  },
  'fox-painter': {
    id: 'fox-painter',
    name: { zh: '畫家狐狸小緋', en: 'Fennec the Street Painter' },
    title: { zh: '月灣廣場水彩寫生師', en: 'Crescent Square Artist' },
    accent: '#2e9c99',
    badge: '🎨',
    chapters: [
      [
        {
          zh: '噓，先別動——你站在陽光和噴水池水霧之間的樣子，光影美得剛好可以畫進我的速寫本裡！',
          en: 'Hold still just a second—the way sunlight and fountain mist frame you right now belongs straight in my sketchbook!',
        },
        {
          zh: '我最愛調一種叫「月灣藍」的顏料：三分晴空、五分海水，再加上兩分雲朵倒映在水池裡的銀白色。',
          en: 'My favorite pigment is "Moonbay Blue"—three parts sky, five parts sea, and two parts silvery cloud reflection.',
        },
        {
          zh: '你看我圍裙上五顏六色的點點，每一滴都是我在島上不同角落寫生時留下的紀念喔。',
          en: 'See all those paint speckles on my smock? Every single dot is a souvenir from painting around the island.',
        },
      ],
      [
        {
          zh: '今天的雲朵流動得好輕盈，我畫了三張水彩稿才抓到那種軟綿綿的雲邊。',
          en: 'The clouds are drifting so gracefully today—it took three watercolor studies just to catch their fluffy edges.',
        },
        {
          zh: '聽說風鈴花圃的羊駝花藝師換了新的向日葵配色，下午我也想去那裡寫生！',
          en: 'I heard Alpaca Florist arranged fresh sunflowers in Windbell Gardens—I am heading there to paint this afternoon!',
        },
      ],
    ],
  },
  'cat-grocer': {
    id: 'cat-grocer',
    name: { zh: '三花貓阿橘', en: 'Marmalade the Grocer' },
    title: { zh: '橘帆市集鮮果攤主', en: 'Tangerine Market Grocer' },
    accent: '#e08448',
    badge: '🧺',
    chapters: [
      [
        {
          zh: '喵～歡迎光臨橘帆市集！我籃子裡這些日曬蜜柑，每一顆都是今早才從南坡果園摘下來的喔！',
          en: 'Meow~ Welcome to Tangerine Market! Every honey tangerine in my basket was picked fresh from the south orchard this morning!',
        },
        {
          zh: '戴上這頂大草帽就不怕曬太陽啦，不過海風太大時，耳朵偶爾會把帽沿頂起來呢。',
          en: 'This wide straw hat keeps the sun off nicely, though a cheeky sea breeze sometimes lifts it right off my ears.',
        },
        {
          zh: '柯基麵包師常來買我的蜜柑做果醬，而松鼠小栗最愛把最圓的那顆橘子當成巡邏獎勵。',
          en: 'Milo buys my tangerines for pastry glaze, while Pip always picks the roundest one as a patrol reward.',
        },
      ],
      [
        {
          zh: '市集午後最迷人的時候，就是陽光斜斜照在紅白遮陽棚下，整個廣場都暖洋洋的。',
          en: 'The coziest hour in the market is mid-afternoon, when sunlight glows softly beneath the striped awnings.',
        },
        {
          zh: '記得多補充水果和水分，這樣才能更有精神跑遍整座月灣海岸喔！',
          en: 'Remember to snack on fresh fruit and stay hydrated so you have plenty of energy to explore the whole coast!',
        },
      ],
    ],
  },
  'raccoon-tinker': {
    id: 'raccoon-tinker',
    name: { zh: '浣熊工匠阿奇', en: 'Rocco the Tinker' },
    title: { zh: '橘帆市集古董修補師', en: 'Tangerine Market Tinker' },
    accent: '#8f7254',
    badge: '🔧',
    chapters: [
      [
        {
          zh: '嘿！別小看我這個斜背包，裡面裝滿了黃銅小齒輪、懷錶發條，還有撿來的亮晶晶鈕扣！',
          en: 'Hey! Do not underestimate this satchel—it is packed with brass gears, watch springs, and shiny salvaged buttons!',
        },
        {
          zh: '市集東角那台復古街機原本按鍵卡卡的，就是我熬了兩個晚上幫它換上新彈簧修好的喔！',
          en: 'That retro arcade machine over on the east corner used to stick—I stayed up two nights replacing its springs!',
        },
        {
          zh: '我覺得每一件舊東西都藏著上一段旅程的記憶，只要用心擦亮修好，它就能再次發光。',
          en: 'Every worn trinket holds memories of a past journey—polish it with care, and it shines like new again.',
        },
      ],
      [
        {
          zh: '剛才貓頭鷹天文學家托我幫他校準黃銅星盤的螺絲，待會兒我得爬上觀星台送回去呢。',
          en: 'Professor Owl asked me to tune a tiny brass screw on his astrolabe—I will hike up to the observatory later.',
        },
        {
          zh: '如果你在海邊撿到奇特的小零件，隨時拿來市集找我鑑定喔！',
          en: 'If you ever spot a curious brass trinket along the shore, bring it by the market and I will inspect it!',
        },
      ],
    ],
  },
  'alpaca-florist': {
    id: 'alpaca-florist',
    name: { zh: '羊駝花藝師雲朵', en: 'Cloud the Alpaca Florist' },
    title: { zh: '風鈴花圃花束設計師', en: 'Windbell Gardens Florist' },
    accent: '#8a7cc8',
    badge: '💐',
    chapters: [
      [
        {
          zh: '你好呀～輕輕聞聞我手上的薰衣草和洋甘菊花束，是不是有種像躺在軟綿綿雲朵上的感覺？',
          en: 'Hello there~ Take a gentle whiff of this lavender and chamomile bouquet—feels just like resting on a soft cloud!',
        },
        {
          zh: '我頭上這圈野花花環是每天早上跟著風鈴聲編織的，不同天氣會換上不同顏色的花瓣喔。',
          en: 'I weave this wildflower crown each morning to the chime of the windbell, matching the petals to the sky.',
        },
        {
          zh: '花鹿露露最懂每朵花什麼時候會綻放，而小青蛙學徒澆水總是特別認真，大家一起把花圃照顧得像畫一樣。',
          en: 'Lulu knows the exact hour each bloom opens, and Sprout waters every bed so faithfully—together we keep this garden glowing.',
        },
      ],
      [
        {
          zh: '今天的海風吹得剛剛好，把花圃裡藍繡球的清香一路送到了翡翠涼亭那頭。',
          en: 'Today the sea breeze is just right, carrying blue hydrangea fragrance all the way across to the emerald gazebo.',
        },
        {
          zh: '如果你喜歡哪一種花，我可以幫你紮一束迷你晴天花束帶去旅行喔！',
          en: 'Tell me your favorite blossom sometime, and I will tie a tiny sunny bouquet for your travels!',
        },
      ],
    ],
  },
  'frog-gardener': {
    id: 'frog-gardener',
    name: { zh: '小青蛙呱芽', en: 'Sprout the Frog Gardener' },
    title: { zh: '風鈴花圃見習園丁', en: 'Windbell Gardens Apprentice' },
    accent: '#5ea84f',
    badge: '🌱',
    chapters: [
      [
        {
          zh: '呱哈！你看我這頂荷葉帽酷不酷？晴天可以遮太陽，下雨天水珠還會順著葉尖滴答滴答滑下來喔！',
          en: 'Ribbit! How cool is my leaf hat? It shades the sun on bright days and lets raindrops plink right off the brim!',
        },
        {
          zh: '我每天穿著黃色雨靴巡邏花圃，檢查哪一株小苗渴了、哪片葉子上有迷路的小瓢蟲。',
          en: 'Every morning I stomp around in my yellow rain boots checking which sprouts are thirsty and helping lost ladybugs.',
        },
        {
          zh: '剛才我在石噴泉邊聽見水聲，差點忍不住想「噗通」跳進去游一圈，還好記起今天要先照顧向日葵！',
          en: 'The stone fountain sounded so splashy I almost hopped straight in—good thing I remembered to tend the sunflowers first!',
        },
      ],
      [
        {
          zh: '泥土曬過太陽的味道加上青草香，就是全島最棒的元氣來源！呱！',
          en: 'Sun-warmed soil and fresh green leaves are the best energy boost on the entire island! Ribbit!',
        },
        {
          zh: '穿過花圃南邊的小路可以走到淺灣蓮花池，那裡的荷葉比我的帽子還要大三倍呢！',
          en: 'Take the south path down to the quiet lagoon—the lily pads floating there are three times bigger than my hat!',
        },
      ],
    ],
  },
  'owl-astronomer': {
    id: 'owl-astronomer',
    name: { zh: '貓頭鷹博士奧利', en: 'Professor Ollie the Owl' },
    title: { zh: '翡翠觀星台首席星象師', en: 'Jade Observatory Astronomer' },
    accent: '#3b8c7c',
    badge: '✨',
    chapters: [
      [
        {
          zh: '咕呼～歡迎來到翡翠觀星台！你能一口氣爬上這麼高的石階，這份好奇心真像真正的星辰旅人呢。',
          en: 'Hoo-hoo~ Welcome to Jade Observatory! Climbing all those stone stairs shows the true curiosity of a stargazer.',
        },
        {
          zh: '我這件深綠星紋斗篷上繡的，正是月灣海岸四季更迭時最亮的幾座星座；每一顆星都在指引海上的小船。',
          en: 'My emerald cloak is embroidered with the brightest seasonal constellations above Moonbay—each star guides boats safely home.',
        },
        {
          zh: '白天我會和刺蝟阿星一起校對金色天球儀的刻度，記錄雲層高度與潮汐時間，為今晚的觀星做好準備。',
          en: 'By day, Bramble and I calibrate the golden orrery, logging cloud heights and tides ahead of tonight’s stargazing.',
        },
      ],
      [
        {
          zh: '別看我一臉嚴肅地拿著星圖卷軸，其實觀星最棒的部分，是在清風裡靜靜欣賞整片天際線。',
          en: 'I may look serious holding my star scroll, yet the true magic of astronomy is simply breathing in the wide horizon.',
        },
        {
          zh: '從觀星台向南望去，整座島嶼就像漂浮在藍寶石海面上的綠色貝殼，非常迷人喔。',
          en: 'Gaze south from this terrace—the whole island looks like an emerald shell resting on a sapphire sea.',
        },
      ],
    ],
  },
  'pelican-captain': {
    id: 'pelican-captain',
    name: { zh: '水手鴨船長阿呱', en: 'Captain Quack' },
    title: { zh: '潮光碼頭遠航老船長', en: 'Tideglass Marina Captain' },
    accent: '#3d86b8',
    badge: '⛵',
    chapters: [
      [
        {
          zh: '呀嗬，水手！歡迎登上潮光碼頭的松木長棧橋！今天的風向是溫和的東南微風，滿帆出航剛剛好！',
          en: 'Ahoy, matey! Welcome aboard Tideglass Marina’s pine pier! A gentle southeast breeze is blowing—prime sailing weather!',
        },
        {
          zh: '我頭上這頂船長帽陪我橫渡過七片珊瑚海，現在最喜歡做的事，就是和水獺阿浪一起打結纜繩、檢查每一艘白帆船。',
          en: 'This captain cap crossed seven coral seas with me; now my favorite pastime is tying neat knots with Ollie and inspecting every hull.',
        },
        {
          zh: '聽說遠方海平線之外還有會發光的月光魚群，等哪天潮汐對了，我一定帶大家揚帆去瞧瞧！',
          en: 'Legend speaks of glowing moonfish beyond the horizon—once the tide aligns, we will hoist sails and spot them together!',
        },
      ],
      [
        {
          zh: '走在木棧橋上記得聽聽腳下規律的海浪拍岸聲，那可是大海送給旅人最放鬆的節拍喔！',
          en: 'Listen to the steady lap of waves beneath these planks—that is the ocean’s most soothing rhythm for any traveler!',
        },
        {
          zh: '順風順水，小夥伴！祝你在月灣的每一步都像乘風破浪一樣暢快！',
          en: 'Fair winds and following seas, little pal! May every step around Moonbay feel as bright as an open-water breeze!',
        },
      ],
    ],
  },
  'redpanda-teahouse': {
    id: 'redpanda-teahouse',
    name: { zh: '小熊貓茶師紅豆', en: 'Azuki the Red Panda' },
    title: { zh: '松影村暖心茶館老闆', en: 'Pineshade Teahouse Host' },
    accent: '#c95c3c',
    badge: '🍵',
    chapters: [
      [
        {
          zh: '歡迎來到松影村！走進巷子裡是不是聞到一股淡淡的焙茶與松針清香？我正在幫大家準備下午茶喔！',
          en: 'Welcome to Pineshade Village! Smell that gentle roasted tea and pine aroma? I am brewing afternoon tea for the whole lane!',
        },
        {
          zh: '每當兔兔郵差送完信、或是旅人剛走過東邊石橋，總會停下來喝一杯溫熱的蜜柑花茶歇歇腳。',
          en: 'Whenever Clover finishes his mail route or travelers cross the east bridge, they love stopping for a warm cup of citrus blossom tea.',
        },
        {
          zh: '煮茶最重要的秘訣不是火候，而是不慌不忙的心情——就像松影村的午後陽光一樣溫柔。',
          en: 'The secret to great tea is not the kettle’s heat, it is an unhurried heart—gentle as Pineshade’s afternoon sun.',
        },
      ],
      [
        {
          zh: '今天我用風鈴花圃送來的洋甘菊泡了新茶，配著柯基麵包師的餅乾簡直是絕配！',
          en: 'Today I steeped fresh chamomile from Windbell Gardens—paired with Milo’s biscuits, it is pure bliss!',
        },
        {
          zh: '累的時候隨時回松影村坐坐，我的茶壺永遠留著一杯暖茶等你喔。',
          en: 'Come back to Pineshade anytime you need a breather—my kettle always keeps a warm cup waiting for you.',
        },
      ],
    ],
  },
  'capybara-traveler': {
    id: 'capybara-traveler',
    name: { zh: '水豚旅人阿柚', en: 'Yuzu the Capybara' },
    title: { zh: '松影村慢活溫泉旅人', en: 'Pineshade Slow Traveler' },
    accent: '#d49a45',
    badge: '🍊',
    chapters: [
      [
        {
          zh: '慢慢來……不用著急喔。你看，我頭上這顆小柚子只要走得夠穩，就算吹起海風也不會掉下來。',
          en: 'Easy does it... no rush at all. See this little yuzu on my head? Walk calmly enough and even a sea breeze will not tip it.',
        },
        {
          zh: '我披著彩紋披風、背著行囊環遊過許多海灣，最後發現松影村東邊這條看海步道最讓人安心。',
          en: 'In my woven poncho and backpack I have wandered many shores, yet Pineshade’s eastern sea promenade feels the most peaceful of all.',
        },
        {
          zh: '聽浪聲、曬太陽、看松樹影子隨著微風輕輕搖晃——原來最好的旅行，就是把每一刻都過得軟綿綿的。',
          en: 'Listening to waves, soaking in sunshine, watching pine shadows sway—the finest journey is savoring every gentle moment.',
        },
      ],
      [
        {
          zh: '剛才小熊貓紅豆端了一杯溫茶給我，喝完感覺整個人都要舒服地打起小盹來了呢。',
          en: 'Azuki just brought me a warm cup of tea—one sip and I nearly drifted into the coziest afternoon nap.',
        },
        {
          zh: '不管你接下來要去哪一區冒險，偶爾也可以像我一樣，停下來深呼吸一口海風喔。',
          en: 'Wherever your next adventure takes you, remember you can always pause beside the sea and take a slow, happy breath.',
        },
      ],
    ],
  },
  'penguin-keeper': {
    id: 'penguin-keeper',
    name: { zh: '企鵝守塔人波波', en: 'Poppy the Keeper' },
    title: { zh: '星帆港燈塔守護者', en: 'Starsail Lighthouse Keeper' },
    accent: '#d9684a',
    badge: '🏮',
    chapters: [
      [
        {
          zh: '歡迎來到星帆港！這裡的棧道剛剛建好，你們是第一批踏上小島的客人呢！',
          en: 'Welcome to Starsail Harbour! The pier has only just opened—you are among our very first visitors!',
        },
        {
          zh: '那座紅白條紋的燈塔由我看守。可是要點亮它，靠我一雙小翅膀是不夠的。',
          en: 'I look after the red-and-white lighthouse. But my two small flippers are not enough to light it.',
        },
        {
          zh: '街上的燈籠藏著英文字母。每串出一個詞語，就會為燈塔儲起一盞燈。全班合力，光柱就會照遍整個海灣！',
          en: 'The lanterns hide letters. Every word you spell saves one light for the tower. Together, your class can make it shine across the bay!',
        },
      ],
      [
        {
          zh: '山坡上的風車整天轉呀轉，會堂的大鐘也從不遲到。你有沒有聽見海風在唱歌？',
          en: 'The windmill turns all day, and the hall clock is never late. Can you hear the sea breeze singing?',
        },
        {
          zh: '累了就到南邊的小碼頭坐坐，那裡看帆船最舒服了。',
          en: 'If you are tired, rest on the little south pier. It is the best place to watch the sailboats.',
        },
      ],
    ],
  },
};

export function getNpcStory(id: string): NpcStoryProfile {
  return (
    NPC_STORIES[id] ?? {
      id,
      name: { zh: '月灣居民', en: 'Moonbay Villager' },
      title: { zh: '海岸小鎮夥伴', en: 'Coastal Neighbor' },
      accent: '#4da398',
      badge: '💬',
      chapters: [
        [
          {
            zh: '你好呀！今天月灣海岸的天氣真好，微風配著藍天白雲，最適合到處散步了！',
            en: 'Hello there! What lovely weather on Moonbay Coast today—blue skies, gentle breeze, perfect for a stroll!',
          },
          {
            zh: '小鎮裡每個角落都藏著不同的風景，祝你和寵物玩得開心喔！',
            en: 'Every corner of town holds a different view—hope you and your pet have a wonderful adventure!',
          },
        ],
      ],
    }
  );
}
