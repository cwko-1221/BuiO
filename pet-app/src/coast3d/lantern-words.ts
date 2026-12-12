import type { QuestDifficulty } from './coast-quests';

export interface LanternWord { word: string; zh: string; en: string }

/** Spelling words for the lighthouse game, by grade band. Clues never contain the answer. */
export const LANTERN_WORDS: Readonly<Record<QuestDifficulty, readonly LanternWord[]>> = {
  low: [
    { word: 'SUN', zh: '太陽，白天掛在天上，又光又暖', en: 'It shines in the sky in the daytime.' },
    { word: 'CAT', zh: '貓，喜歡喵喵叫的寵物', en: 'A pet that says meow.' },
    { word: 'DOG', zh: '狗，喜歡汪汪叫的寵物', en: 'A pet that says woof.' },
    { word: 'SEA', zh: '海，又大又藍，裡面有很多魚', en: 'Big, blue and salty water.' },
    { word: 'EGG', zh: '雞蛋，母雞生下來的', en: 'A hen lays this.' },
    { word: 'HAT', zh: '帽子，戴在頭上', en: 'You wear it on your head.' },
    { word: 'BED', zh: '床，晚上睡覺的地方', en: 'You sleep in it at night.' },
    { word: 'RED', zh: '紅色，蘋果和交通燈的顏色', en: 'The colour of a ripe apple.' },
    { word: 'FISH', zh: '魚，住在水裡，會游泳', en: 'It lives in water and swims.' },
    { word: 'BIRD', zh: '小鳥，有翅膀，會飛', en: 'It has wings and can fly.' },
    { word: 'STAR', zh: '星星，晚上在天上一閃一閃', en: 'It twinkles in the night sky.' },
    { word: 'MOON', zh: '月亮，晚上掛在天上，有時圓有時彎', en: 'Round or curved, it glows at night.' },
    { word: 'BOAT', zh: '小船，在水上行走', en: 'It carries people on water.' },
    { word: 'CAKE', zh: '蛋糕，生日時會吃', en: 'You eat it on your birthday.' },
    { word: 'TREE', zh: '樹，有樹幹、樹枝和葉子', en: 'It has a trunk, branches and leaves.' },
    { word: 'MILK', zh: '牛奶，白色的飲品', en: 'A white drink from a cow.' },
  ],
  mid: [
    { word: 'BEACH', zh: '沙灘，可以堆沙堡的地方', en: 'A sandy place beside the sea.' },
    { word: 'SHELL', zh: '貝殼，在海邊可以撿到', en: 'You can pick it up on the sand.' },
    { word: 'CLOUD', zh: '雲，飄在天上，像棉花', en: 'White and fluffy, it floats in the sky.' },
    { word: 'BREAD', zh: '麵包，麵包店裡賣的', en: 'A baker makes it from flour.' },
    { word: 'HOUSE', zh: '房屋，人們居住的地方', en: 'People live in it.' },
    { word: 'CLOCK', zh: '時鐘，會告訴你時間', en: 'It tells you the time.' },
    { word: 'OCEAN', zh: '海洋，比海更大更深', en: 'A very large area of salt water.' },
    { word: 'LIGHT', zh: '光，有了它就不再黑暗', en: 'It lets you see in the dark.' },
    { word: 'BRIDGE', zh: '橋，帶你走到對岸', en: 'You cross it to reach the other side.' },
    { word: 'FLOWER', zh: '花，有漂亮的花瓣和香味', en: 'It has pretty petals and smells nice.' },
    { word: 'GARDEN', zh: '花園，種花和植物的地方', en: 'A place where plants are grown.' },
    { word: 'SUMMER', zh: '夏天，四季中最熱的一季', en: 'The hottest season of the year.' },
    { word: 'MARKET', zh: '市集，可以買蔬菜和水果', en: 'You buy fruit and vegetables there.' },
    { word: 'LETTER', zh: '信，郵差會派送給你', en: 'A postman brings it to you.' },
    { word: 'ISLAND', zh: '島，四面都是水的陸地', en: 'Land with water all around it.' },
    { word: 'TURTLE', zh: '龜，揹著硬殼慢慢走', en: 'It walks slowly and carries a hard shell.' },
  ],
  high: [
    { word: 'HARBOUR', zh: '港口，船隻停泊的地方', en: 'A safe place where ships stay.' },
    { word: 'LANTERN', zh: '燈籠，中秋節會提著它', en: 'A light you can carry in your hand.' },
    { word: 'CAPTAIN', zh: '船長，負責指揮整艘船', en: 'The person in charge of a ship.' },
    { word: 'DOLPHIN', zh: '海豚，聰明又友善的海洋動物', en: 'A clever, friendly sea animal.' },
    { word: 'PENGUIN', zh: '企鵝，不會飛但很會游泳的鳥', en: 'A bird that swims but cannot fly.' },
    { word: 'COMPASS', zh: '指南針，幫你分辨方向', en: 'It shows you which way is north.' },
    { word: 'LIBRARY', zh: '圖書館，可以借書的地方', en: 'You can borrow books there.' },
    { word: 'WEATHER', zh: '天氣，可以是晴天、雨天或大風', en: 'It may be sunny, rainy or windy.' },
    { word: 'JOURNEY', zh: '旅程，由一處地方去到另一處', en: 'A long trip from one place to another.' },
    { word: 'TREASURE', zh: '寶藏，海盜最想找到的東西', en: 'Gold and jewels that pirates look for.' },
    { word: 'WINDMILL', zh: '風車，風吹時帆葉會轉動', en: 'Its sails turn when the wind blows.' },
    { word: 'MOUNTAIN', zh: '高山，比小山丘高得多', en: 'Much higher than a hill.' },
    { word: 'SANDWICH', zh: '三文治，兩片麵包夾著餡料', en: 'Two slices of bread with a filling.' },
    { word: 'UMBRELLA', zh: '雨傘，下雨時要打開它', en: 'You open it when it rains.' },
    { word: 'ELEPHANT', zh: '大象，鼻子很長的大動物', en: 'A huge animal with a long trunk.' },
    { word: 'FESTIVAL', zh: '節日，大家一起慶祝的日子', en: 'A special time when people celebrate.' },
  ],
};

export function pickLanternWord(difficulty: QuestDifficulty, previous?: string): LanternWord {
  const pool = LANTERN_WORDS[difficulty].filter(item => item.word !== previous);
  return pool[Math.floor(Math.random() * pool.length)];
}
