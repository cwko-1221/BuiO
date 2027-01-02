// Everything that can be found, made or asked for in and around Moonbay. zh first; the English follows.
const all = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12], span = (a, b) => a <= b ? all.filter(m => m >= a && m <= b) : all.filter(m => m >= a || m <= b), day = [0, 24];
const critter = (id, kind, zh, en, price, where, months, hours, size, rare, fact, factEn) => ({ id: `${kind}-${id}`, kind, name: { 'zh-HK': zh, 'en-US': en }, price, where, months, hours, size, rare, fact: { 'zh-HK': fact, 'en-US': factEn } });
export const CRITTERS = [
  critter('crucian', 'fish', '鯽魚', 'Crucian carp', 160, 'river', all, day, 1, 1, '沒有鬍鬚，是分辨鯽魚和鯉魚的好方法。', 'It has no whiskers; a carp does.'),
  critter('sweetfish', 'fish', '香魚', 'Sweetfish', 900, 'river', span(7, 9), day, 2, 3, '身上帶着像青瓜的清香，因此叫香魚。', 'It really does smell of cucumber.'),
  critter('bass', 'fish', '大口黑鱸', 'Black bass', 400, 'river', all, day, 3, 1, '張開口時，嘴角會伸到眼睛後面。', 'Its mouth reaches back past its eyes.'),
  critter('trout', 'fish', '虹鱒', 'Rainbow trout', 800, 'river', [3, 4, 5, 6, 9, 10, 11], [4, 21], 3, 2, '身體兩側有一條粉紅色的彩帶。', 'A pink stripe runs down each side.'),
  critter('salmon', 'fish', '三文魚', 'Salmon', 700, 'river', [9, 10], day, 4, 2, '在河裏出生，到大海長大，再游回家鄉產卵。', 'Born in a river, raised at sea, it swims home to lay eggs.'),
  critter('eel', 'fish', '鰻魚', 'Eel', 1000, 'river', span(4, 11), [16, 9], 3, 3, '牠會游幾千公里到深海產卵。', 'It crosses an ocean to lay its eggs.'),
  critter('carp', 'fish', '鯉魚', 'Carp', 300, 'pond', all, day, 3, 1, '嘴邊有兩對小鬍鬚，用來尋找食物。', 'Two pairs of whiskers help it find food.'),
  critter('goldfish', 'fish', '金魚', 'Goldfish', 1300, 'pond', all, day, 1, 3, '金魚的祖先是鯽魚，由人慢慢培育出來。', 'People bred goldfish from wild crucian carp.'),
  critter('koi', 'fish', '錦鯉', 'Koi', 4000, 'pond', all, [16, 9], 3, 4, '每一條錦鯉的花紋都不一樣。', 'No two koi wear the same pattern.'),
  critter('catfish', 'fish', '鯰魚', 'Catfish', 800, 'pond', span(5, 10), [16, 9], 4, 2, '全身都能嘗到味道，就像一條會游泳的舌頭。', 'It can taste with its whole skin.'),
  critter('seabass', 'fish', '鱸魚', 'Sea bass', 400, 'sea', all, day, 5, 1, '年幼時會游進河口尋找食物。', 'Young ones swim into river mouths to feed.'),
  critter('snapper', 'fish', '真鯛', 'Red snapper', 3000, 'sea', all, day, 4, 3, '鮮紅色在深水中看起來反而是黑色，很難被發現。', 'In deep water its red looks black, which hides it.'),
  critter('barred', 'fish', '石鯛', 'Barred knifejaw', 5000, 'sea', span(3, 11), day, 3, 4, '牙齒連成鳥嘴一樣，咬得開貝殼。', 'Its teeth form a beak that cracks shells.'),
  critter('clown', 'fish', '小丑魚', 'Clownfish', 650, 'sea', span(4, 9), day, 1, 2, '住在海葵裏，身上的黏液令牠不怕被刺。', 'Slime on its skin keeps it safe among stinging anemones.'),
  critter('tang', 'fish', '藍倒吊', 'Blue tang', 1000, 'sea', span(4, 9), day, 2, 2, '尾巴旁邊藏着一對像小刀的尖刺。', 'It hides a sharp blade on each side of its tail.'),
  critter('butterfly', 'fish', '蝴蝶魚', 'Butterflyfish', 1000, 'sea', span(4, 9), day, 2, 2, '很多蝴蝶魚一生只有一位伴侶。', 'Many stay with one partner for life.'),
  critter('puffer', 'fish', '河豚', 'Pufferfish', 1800, 'sea', span(11, 3), day, 3, 3, '遇到危險會吞水，把自己脹成一個刺球。', 'In danger it gulps water and becomes a spiky ball.'),
  critter('seahorse', 'fish', '海馬', 'Seahorse', 1100, 'sea', span(4, 11), day, 1, 2, '負責懷孕和生寶寶的是海馬爸爸。', 'It is the father who carries the babies.'),
  critter('squid', 'fish', '魷魚', 'Squid', 500, 'sea', span(12, 8), day, 3, 1, '有三個心臟，血液是藍色的。', 'It has three hearts and blue blood.'),
  critter('octopus', 'fish', '八爪魚', 'Octopus', 1200, 'sea', all, day, 3, 2, '能在一秒內改變皮膚的顏色和質感。', 'It changes colour and texture in a second.'),
  critter('tuna', 'fish', '吞拿魚', 'Tuna', 7000, 'sea', span(11, 4), day, 6, 5, '一停下來就不能呼吸，所以要一直游。', 'It must keep swimming in order to breathe.'),
  critter('sunfish', 'fish', '翻車魚', 'Ocean sunfish', 4000, 'sea', span(7, 9), [4, 21], 6, 4, '一次能產下三億顆卵。', 'It can lay three hundred million eggs.'),
  critter('shark', 'fish', '鯊魚', 'Shark', 9000, 'sea', span(6, 9), [16, 9], 6, 5, '一生會換幾千顆牙齒，從不怕蛀牙。', 'It grows thousands of teeth in a lifetime.'),
  critter('white', 'bug', '白粉蝶', 'Common white', 160, 'flower', span(9, 6), [4, 19], 1, 1, '幼蟲最愛吃椰菜葉。', 'Its caterpillars love cabbage.'),
  critter('yellow', 'bug', '黃粉蝶', 'Yellow butterfly', 160, 'flower', [3, 4, 5, 6, 9, 10, 11, 12], [4, 19], 1, 1, '在香港的郊外全年都有機會見到。', 'It can be seen in the Hong Kong countryside all year.'),
  critter('swallowtail', 'bug', '鳳蝶', 'Swallowtail', 240, 'flower', span(3, 9), [4, 19], 1, 1, '翅膀末端像燕子的尾巴。', 'Its wings end like the tail of a swallow.'),
  critter('bluebottle', 'bug', '青鳳蝶', 'Common bluebottle', 300, 'flower', span(4, 8), [4, 19], 1, 2, '喜歡到水邊喝水，補充礦物質。', 'It drinks at puddles for the minerals.'),
  critter('monarch', 'bug', '虎斑蝶', 'Tiger butterfly', 240, 'flower', span(9, 2), [4, 19], 1, 1, '冬天會成群飛到香港的山谷過冬。', 'Great flocks spend the winter in Hong Kong valleys.'),
  critter('emperor', 'bug', '大藍閃蝶', 'Emperor butterfly', 4000, 'flower', [12, 1, 2, 3, 6, 7, 8, 9], [17, 8], 1, 5, '藍色不是顏料，而是鱗片反光造成的。', 'Its blue is not a pigment but light bouncing off scales.'),
  critter('moth', 'bug', '飛蛾', 'Moth', 130, 'lamp', all, [19, 4], 1, 1, '停下時多把翅膀攤平，蝴蝶則會合起來。', 'It rests with wings flat; a butterfly folds them.'),
  critter('ladybug', 'bug', '瓢蟲', 'Ladybird', 200, 'ground', [3, 4, 5, 6, 10, 11, 12], [8, 17], 1, 1, '一天可以吃掉幾十隻蚜蟲，是農夫的好幫手。', 'It eats dozens of greenfly a day.'),
  critter('snail', 'bug', '蝸牛', 'Snail', 250, 'ground', all, day, 1, 2, '一隻蝸牛有一萬多顆細小的牙齒。', 'A snail has over ten thousand tiny teeth.'),
  critter('mantis', 'bug', '螳螂', 'Mantis', 430, 'ground', span(3, 11), [8, 17], 1, 2, '頭可以轉動一百八十度。', 'It can turn its head half a circle.'),
  critter('hopper', 'bug', '草蜢', 'Grasshopper', 160, 'ground', span(7, 9), [8, 17], 1, 1, '耳朵長在肚子的兩旁。', 'Its ears are on its belly.'),
  critter('cricket', 'bug', '蟋蟀', 'Cricket', 130, 'ground', span(9, 11), [17, 8], 1, 1, '唱歌的是雄性，靠翅膀互相磨擦。', 'Only males sing, by rubbing their wings.'),
  critter('spider', 'bug', '蜘蛛', 'Spider', 600, 'ground', all, [19, 8], 1, 3, '有八隻腳，所以不是昆蟲。', 'Eight legs, so it is not an insect.'),
  critter('reddragon', 'bug', '紅蜻蜓', 'Red dragonfly', 180, 'water', span(9, 11), [8, 19], 1, 1, '四隻翅膀可以各自拍動，能停在半空。', 'Each wing beats by itself, so it can hover.'),
  critter('bluedragon', 'bug', '藍蜻蜓', 'Blue dragonfly', 230, 'water', span(4, 11), [8, 17], 1, 1, '幼蟲住在水中，會捉小魚吃。', 'Its young live in water and hunt tiny fish.'),
  critter('firefly', 'bug', '螢火蟲', 'Firefly', 300, 'water', [5, 6, 7], [19, 4], 1, 2, '發光時幾乎不會發熱。', 'It makes light with almost no heat.'),
  critter('cicada', 'bug', '蟬', 'Cicada', 250, 'tree', span(5, 9), [8, 17], 1, 1, '在泥土裏住幾年，出來後只活幾星期。', 'Years underground, then a few weeks of song.'),
  critter('rhino', 'bug', '獨角仙', 'Rhinoceros beetle', 1350, 'tree', span(6, 8), [17, 8], 1, 3, '能舉起比自己重很多倍的東西。', 'It can lift many times its own weight.'),
  critter('stag', 'bug', '鍬形蟲', 'Stag beetle', 2000, 'tree', span(6, 8), [17, 8], 1, 3, '大顎用來摔角，不是用來咬人。', 'Its great jaws are for wrestling.'),
  critter('jewel', 'bug', '吉丁蟲', 'Jewel beetle', 2400, 'tree', span(4, 8), day, 1, 4, '古時的人用牠的翅膀裝飾寶盒。', 'Its wings once decorated treasure boxes.'),
  critter('scarab', 'bug', '金龜子', 'Scarab beetle', 900, 'tree', span(7, 9), [23, 8], 1, 3, '外殼像金屬一樣閃亮。', 'Its shell shines like metal.'),
  critter('bee', 'bug', '蜜蜂', 'Bee', 2500, 'nest', all, day, 1, 3, '用跳舞告訴同伴花在哪裏。', 'It dances to tell the others where flowers are.'),
];
export const critterOf = new Map(CRITTERS.map(c => [c.id, c]));
const thing = (id, zh, en, price, group = 'thing') => ({ id, name: { 'zh-HK': zh, 'en-US': en }, price, group });
export const THINGS = [
  thing('thing-wood', '木材', 'Wood', 60), thing('thing-twig', '樹枝', 'Twig', 5), thing('thing-stone', '石頭', 'Stone', 75), thing('thing-clay', '黏土', 'Clay', 100), thing('thing-iron', '鐵礦石', 'Iron ore', 375), thing('thing-gold', '金礦石', 'Gold ore', 3000), thing('thing-weed', '雜草', 'Weeds', 10), thing('thing-petals', '花瓣', 'Petals', 40), thing('thing-acorn', '橡果', 'Acorn', 200), thing('thing-snow', '雪花晶', 'Snowflake', 200),
  thing('fruit-apple', '蘋果', 'Apple', 100, 'fruit'), thing('fruit-orange', '橙', 'Orange', 100, 'fruit'), thing('fruit-pear', '梨', 'Pear', 100, 'fruit'), thing('fruit-peach', '桃', 'Peach', 100, 'fruit'), thing('fruit-cherry', '車厘子', 'Cherries', 100, 'fruit'),
  thing('shell-scallop', '扇貝殼', 'Scallop shell', 600, 'shell'), thing('shell-conch', '海螺', 'Conch', 700, 'shell'), thing('shell-spiral', '旋螺', 'Spiral shell', 90, 'shell'), thing('shell-star', '海星', 'Sea star', 180, 'shell'), thing('shell-coral', '珊瑚', 'Coral', 500, 'shell'),
  thing('fossil-ammonite', '菊石化石', 'Ammonite', 1100, 'fossil'), thing('fossil-skull', '恐龍頭骨', 'Dinosaur skull', 6000, 'fossil'), thing('fossil-leaf', '蕨葉化石', 'Fossil fern', 1300, 'fossil'), thing('fossil-foot', '恐龍腳印', 'Dinosaur track', 1000, 'fossil'), thing('fossil-bone', '恐龍腿骨', 'Dinosaur bone', 3000, 'fossil'), thing('fossil-amber', '蟲珀', 'Amber', 1200, 'fossil'),
  thing('fish-boot', '舊靴子', 'Old boot', 10),
];
export const thingOf = new Map([...THINGS, ...CRITTERS].map(t => [t.id, t]));
export const FOSSILS = THINGS.filter(t => t.group === 'fossil').map(t => t.id), FRUITS = THINGS.filter(t => t.group === 'fruit').map(t => t.id), SHELLS = THINGS.filter(t => t.group === 'shell').map(t => t.id);

/** The workbench. `from`: known at the start, or learnt from a friend, a bottle on the beach, a balloon, the mile shop or a snowman. */
export const RECIPES = [
  { id: 'life-logstool', needs: { 'thing-wood': 4 }, from: 'start' }, { id: 'life-campfire', needs: { 'thing-twig': 5 }, from: 'start' }, { id: 'life-planter', needs: { 'thing-wood': 3, 'thing-petals': 2 }, from: 'start' }, { id: 'life-workbench', needs: { 'thing-wood': 6, 'thing-iron': 1 }, from: 'start' },
  { id: 'life-logbench', needs: { 'thing-wood': 8 }, from: 'friend' }, { id: 'life-logtable', needs: { 'thing-wood': 10, 'thing-twig': 4 }, from: 'friend' }, { id: 'life-birdhouse', needs: { 'thing-wood': 5, 'thing-twig': 3 }, from: 'friend' },
  { id: 'life-shelllamp', needs: { 'shell-scallop': 2, 'thing-clay': 3 }, from: 'bottle' }, { id: 'life-shellrug', needs: { 'shell-spiral': 3, 'shell-star': 1, 'thing-weed': 6 }, from: 'bottle' }, { id: 'life-wreath', needs: { 'thing-twig': 6, 'thing-petals': 4 }, from: 'balloon' },
  { id: 'life-tree', needs: { 'thing-wood': 6, 'thing-snow': 4, 'thing-gold': 1 }, from: 'snowman' }, { id: 'life-iceseat', needs: { 'thing-snow': 6 }, from: 'snowman' }, { id: 'life-snowman', needs: { 'thing-snow': 8, 'thing-twig': 2 }, from: 'snowman' },
  { id: 'life-sunflower', needs: { 'thing-petals': 4, 'thing-clay': 2 }, from: 'friend' }, { id: 'life-gifts', needs: { 'thing-petals': 3, 'thing-weed': 5 }, from: 'friend' }, { id: 'life-rug-star', needs: { 'thing-weed': 8, 'shell-star': 2 }, from: 'friend' }, { id: 'life-rug-paw', needs: { 'thing-weed': 10, 'thing-petals': 2 }, from: 'friend' }, { id: 'life-guitar', needs: { 'thing-wood': 6, 'thing-iron': 1 }, from: 'friend' }, { id: 'life-sink', needs: { 'thing-stone': 6, 'thing-iron': 2 }, from: 'friend' }, { id: 'life-counter', needs: { 'thing-stone': 5, 'thing-wood': 6, 'thing-iron': 1 }, from: 'friend' }, { id: 'life-bed', needs: { 'thing-wood': 14, 'thing-weed': 10 }, from: 'friend' }, { id: 'life-fishtank', needs: { 'thing-stone': 6, 'thing-clay': 4, 'shell-coral': 1 }, from: 'bottle' }, { id: 'life-radio', needs: { 'thing-iron': 3, 'shell-coral': 1 }, from: 'bottle' }, { id: 'life-snowglobe', needs: { 'thing-snow': 5, 'thing-stone': 2 }, from: 'snowman' }, { id: 'life-fan', needs: { 'thing-iron': 3 }, from: 'balloon' },
  { id: 'life-chair', needs: { 'thing-wood': 5, 'thing-clay': 1 }, from: 'friend' }, { id: 'life-table', needs: { 'thing-wood': 8, 'thing-stone': 2 }, from: 'friend' }, { id: 'life-fireplace', needs: { 'thing-stone': 10, 'thing-clay': 8, 'thing-iron': 2 }, from: 'miles' }, { id: 'life-bath', needs: { 'thing-clay': 8, 'thing-iron': 3 }, from: 'miles' }, { id: 'life-gramophone', needs: { 'thing-gold': 1, 'thing-wood': 5, 'thing-iron': 2 }, from: 'miles' }, { id: 'life-telescope', needs: { 'thing-iron': 5, 'thing-gold': 1 }, from: 'miles' }, { id: 'life-screen', needs: { 'thing-wood': 6, 'thing-twig': 6 }, from: 'balloon' },
];
export const recipeOf = new Map(RECIPES.map(r => [r.id, r]));

const folk = (zh, en, mood, likes, theme, hum, humEn, voice, colour) => ({ name: { 'zh-HK': zh, 'en-US': en }, mood, likes, theme, catch: { 'zh-HK': hum, 'en-US': humEn }, voice, colour });
/** The people of Moonbay a pupil can befriend, by the same ids as in the town. The grocer keeps the shop; the owl keeps the museum. */
export const FOLK = {
  'bear-explorer': folk('探險家阿熊', 'Barnaby', 'jolly', 'fruit', 'forest-treehouse', '呼嚕', 'hrrm', .72, '#e09a3e'),
  'corgi-baker': folk('麵包師阿麥', 'Milo', 'peppy', 'fruit', 'candy-workshop', '汪', 'woof', 1.34, '#e38a42'),
  'fox-painter': folk('畫家小緋', 'Fennec', 'arty', 'bug', 'cloud-loft', '沙沙', 'swish', 1.18, '#2e9c99'),
  'squirrel-scout': folk('松鼠小栗', 'Pip', 'peppy', 'fruit', 'forest-treehouse', '吱吱', 'chip-chip', 1.42, '#e57b4e'),
  'cat-grocer': folk('三花貓阿橘', 'Marmalade', 'keeper', 'fish', 'sunny-oak', '喵', 'mew', 1.05, '#e08448'),
  'raccoon-tinker': folk('工匠阿奇', 'Rocco', 'jolly', 'fossil', 'space-pod', '叮叮', 'clink', .88, '#8f7254'),
  'garden-deer': folk('花鹿露露', 'Lulu', 'gentle', 'fruit', 'bamboo-room', '呦', 'bleep', 1.24, '#6fb35b'),
  'alpaca-florist': folk('花藝師雲朵', 'Cloud', 'gentle', 'shell', 'cloud-loft', '咩', 'hmm-hmm', 1.1, '#8a7cc8'),
  'frog-gardener': folk('小青蛙呱芽', 'Sprout', 'peppy', 'bug', 'bamboo-room', '呱', 'ribbit', 1.3, '#5ea84f'),
  'hedgehog-scout': folk('刺蝟阿星', 'Bramble', 'wise', 'bug', 'aurora-observatory', '嗖', 'snuff', 1.2, '#3ba592'),
  'owl-astronomer': folk('貓頭鷹博士奧利', 'Professor Ollie', 'wise', 'fossil', 'moon-magic-attic', '咕', 'hoo', .82, '#3b8c7c'),
  'fennec-cartographer': folk('耳廓狐小弦', 'Lyra', 'arty', 'fossil', 'aurora-observatory', '唔嗯', 'mm-hm', 1.28, '#c98b4a'),
  'dock-otter': folk('水獺阿浪', 'Ollie', 'salty', 'shell', 'ocean-cabin', '咔咔', 'clack', 1.08, '#4aa9cf'),
  'pelican-captain': folk('老船長阿呱', 'Captain Quack', 'salty', 'fish', 'ocean-cabin', '呱呱', 'quack', .76, '#3d86b8'),
  'puffin-tidewatcher': folk('海鸚小汐', 'Tilly', 'salty', 'fish', 'ocean-cabin', '噗噗', 'arr', 1.14, '#4f7fae'),
  'rabbit-mailman': folk('郵差阿白', 'Clover', 'peppy', 'fruit', 'sunny-oak', '蹦', 'hop-hop', 1.38, '#d0845c'),
  'redpanda-teahouse': folk('茶師紅豆', 'Azuki', 'gentle', 'fruit', 'bamboo-room', '呼呼', 'ahh', .98, '#c95c3c'),
  'capybara-traveler': folk('水豚旅人阿柚', 'Yuzu', 'jolly', 'fruit', 'lava-den', '唔', 'mmm', .68, '#d49a45'),
  'penguin-keeper': folk('守塔人波波', 'Poppy', 'salty', 'fish', 'ocean-cabin', '啵', 'bop', 1.16, '#d9684a'),
  'seal-sailmaker': folk('海豹帆帆', 'Finn', 'gentle', 'shell', 'ocean-cabin', '嗷', 'arf', .9, '#6b8fa8'),
  'beaver-lanternmaker': folk('河狸阿燈', 'Glow', 'jolly', 'fossil', 'moon-magic-attic', '咔嚓', 'chomp', .8, '#a9743f'),
};
/** Where each resident is usually found. */
export const AREAS = { square: ['月灣廣場', 'Crescent Square'], market: ['橘帆市集', 'Tangerine Market'], garden: ['風鈴花圃', 'Windbell Gardens'], observatory: ['翡翠觀星台', 'Jade Observatory'], marina: ['潮光碼頭', 'Tideglass Marina'], village: ['松影村', 'Pineshade Village'], harbour: ['星帆港', 'Starsail Harbour'] };
export const areaOf = who => AREAS[Object.entries({ square: ['bear-explorer', 'corgi-baker', 'fox-painter'], market: ['squirrel-scout', 'cat-grocer', 'raccoon-tinker'], garden: ['garden-deer', 'alpaca-florist', 'frog-gardener'], observatory: ['hedgehog-scout', 'owl-astronomer', 'fennec-cartographer'], marina: ['dock-otter', 'pelican-captain', 'puffin-tidewatcher'], village: ['rabbit-mailman', 'redpanda-teahouse', 'capybara-traveler'] }).find(([, list]) => list.includes(who))?.[0] ?? 'harbour'];
export const TASKS = [
  { id: 'fish', goal: 3, miles: 150, zh: '釣 3 條魚', en: 'Catch 3 fish' }, { id: 'bug', goal: 2, miles: 150, zh: '捉 2 隻昆蟲', en: 'Catch 2 bugs' }, { id: 'fossil', goal: 2, miles: 150, zh: '挖出 2 件化石', en: 'Dig up 2 fossils' }, { id: 'water', goal: 4, miles: 120, zh: '為 4 個花圃澆水', en: 'Water 4 flower beds' }, { id: 'talk', goal: 3, miles: 120, zh: '和 3 位居民聊天', en: 'Talk to 3 residents' },
  { id: 'shell', goal: 3, miles: 120, zh: '拾 3 個貝殼', en: 'Pick up 3 shells' }, { id: 'rock', goal: 5, miles: 150, zh: '敲石頭 5 次', en: 'Hit rocks 5 times' }, { id: 'wood', goal: 4, miles: 150, zh: '收集 4 塊木材', en: 'Collect 4 pieces of wood' }, { id: 'fruit', goal: 6, miles: 120, zh: '摘 6 個水果', en: 'Pick 6 fruits' }, { id: 'craft', goal: 1, miles: 200, zh: '做 1 件手工', en: 'Craft 1 thing' }, { id: 'sell', goal: 5, miles: 120, zh: '賣出 5 件東西', en: 'Sell 5 things' }, { id: 'weed', goal: 3, miles: 100, zh: '拔 3 棵雜草', en: 'Pull 3 weeds' }, { id: 'help', goal: 1, miles: 250, zh: '幫居民完成一件事', en: 'Do a resident a favour' }, { id: 'gift', goal: 1, miles: 150, zh: '送 1 份禮物', en: 'Give 1 present' },
];
export const STAMPS = [
  { id: 'fish', steps: [5, 25, 100, 300], zh: '釣魚高手', en: 'Angler' }, { id: 'bug', steps: [5, 25, 100, 300], zh: '捉蟲高手', en: 'Bug catcher' }, { id: 'kinds', steps: [5, 15, 30, 45], zh: '生物圖鑑', en: 'Field naturalist' }, { id: 'given', steps: [5, 15, 30, 50], zh: '博物館贊助人', en: 'Museum patron' }, { id: 'fossil', steps: [3, 15, 50], zh: '化石獵人', en: 'Fossil hunter' }, { id: 'craft', steps: [1, 10, 40], zh: '手工達人', en: 'Maker' }, { id: 'talk', steps: [10, 50, 200], zh: '好鄰居', en: 'Good neighbour' }, { id: 'help', steps: [3, 15, 50], zh: '熱心助人', en: 'Helping hand' }, { id: 'days', steps: [3, 7, 30, 100], zh: '小鎮居民', en: 'Moonbay regular' }, { id: 'balloon', steps: [1, 10, 50], zh: '氣球射手', en: 'Balloon popper' }, { id: 'home', steps: [3000, 7000, 12000], zh: '家居設計師', en: 'Interior designer' }, { id: 'wish', steps: [1, 20, 60], zh: '許願的人', en: 'Star wisher' },
];
export const MILE_SHOP = [
  { id: 'pockets', cost: 1500, zh: '加大口袋（+10 格）', en: 'Bigger pockets (+10)', once: true }, { id: 'pockets2', cost: 5000, zh: '再加大口袋（+10 格）', en: 'Even bigger pockets (+10)', once: true, after: 'pockets' }, { id: 'piece', cost: 1200, zh: '神秘傢俱禮盒', en: 'Mystery furniture box' }, { id: 'gold', cost: 900, zh: '金礦石', en: 'Gold nugget' }, { id: 'recipe:life-fireplace', cost: 2000, once: true }, { id: 'recipe:life-bath', cost: 1800, once: true }, { id: 'recipe:life-gramophone', cost: 2400, once: true }, { id: 'recipe:life-telescope', cost: 1600, once: true }, { id: 'shells', cost: 500, zh: '3,000 貝幣兌換券', en: '3,000 shell voucher' },
];
/** House extensions; the size is an index into ROOM_SIZES. */
export const LOANS = [{ size: 1, price: 36000 }, { size: 2, price: 120000 }];
