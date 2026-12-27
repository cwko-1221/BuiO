'use strict';
// Cantonese words with more than one reading. Neither the voice nor the dictionary is
// right by itself. On 2026-12-27 about 560 primary school words were recorded with Azure
// and each compared with the same word forced to its right and its likely wrong reading.
// The voice read 薯片 as in 片面, 背書 as in 背包, 奇數 as in 奇怪. The dictionary was
// wrong about one hard word in eight, 長高 and 數星星 among them. So only what was
// measured, or is plainly the same case, is set here.
//
// One line each: the word, its reading, and what must not stand right before (<) or
// after (>) it, because 生命中 and 學校對面 are different words.
const table = lines => lines.trim().split('\n').map(line => {
  const [word, ...rest] = line.trim().split(' '), sounds = [], edge = {};
  for (const part of rest) if (/^[<>]/.test(part)) edge[part[0] === '<' ? 'before' : 'after'] = part.slice(1); else sounds.push(part);
  return { word, jyutping: sounds.join(' '), ...edge };
});

// The voice reads these wrongly, so the reading is given to it. For words ending in 片 it
// changes its mind from sentence to sentence, so all of them are here.
const FORCED = table(`
  薯片 syu4 pin2
  肉片 juk6 pin2
  刀片 dou1 pin2
  麥片 mak6 pin2
  紙片 zi2 pin2
  木片 muk6 pin2
  竹片 zuk1 pin2
  薑片 goeng1 pin2
  芝士片 zi1 si2 pin2
  粟米片 suk1 mai5 pin2
  玻璃片 bo1 lei1 pin2
  蘋果片 ping4 gwo2 pin2
  水果片 seoi2 gwo2 pin2
  雪梨片 syut3 lei4 pin2
  香蕉片 hoeng1 ziu1 pin2
  檸檬片 ning4 mung1 pin2
  青瓜片 ceng1 gwaa1 pin2
  番茄片 faan1 ke2 pin2
  朱古力片 zyu1 gu1 lik1 pin2
  魚片 jyu4 pin2
  藥片 joek6 pin2
  尿片 niu6 pin2
  影片 jing2 pin2
  圖片 tou4 pin2
  相片 soeng3 pin2
  照片 ziu3 pin2
  卡片 kaat1 pin2
  唱片 coeng3 pin2
  名片 ming4 pin2
  短片 dyun2 pin2
  鏡片 geng3 pin2
  晶片 zing1 pin2
  明信片 ming4 seon3 pin2
  書袋 syu1 doi2
  口袋 hau2 doi2
  沙袋 saa1 doi2
  米袋 mai5 doi2
  郵袋 jau4 doi2
  錢袋 cin4 doi2
  環保袋 waan4 bou2 doi2
  塑膠袋 sou3 gaau1 doi2
  洗衣袋 sai2 ji1 doi2
  糖果袋 tong4 gwo2 doi2
  士多啤梨 si6 do1 be1 lei2
  背書 bui6 syu1 >包袋架櫃桌
  背默 bui6 mak6
  背詩 bui6 si1
  背熟 bui6 suk6
  背課文 bui6 fo3 man4
  數綿羊 sou2 min4 joeng4
  數星星 sou2 sing1 sing1
  數到十 sou2 dou3 sap6 <次分人倍個總歲
  奇數 gei1 sou3 <神驚好新稀 >字學碼據量
  偶數 ngau5 sou3 <木玩人布 >字學碼據量
  單數 daan1 sou3 <簡訂帳名清菜 >字學碼據量
  乘數表 sing4 sou3 biu2
  量度 loeng4 dok6 <重質數力音
  丈量 zoeng6 loeng4
  校對 gaau3 deoi3 <學全本母貴該 >面抗賽手
  利是 lai6 si6 <勝權順便福水專鋒盈流銳有毒大意吉犀暴不
  命中 ming6 zung3 <生人性救 >注
  處理 cyu2 lei5 <到相壞
  處罰 cyu2 fat6 <到
  請假 cing2 gaa3 >裝如若使冒
  愛好 oi3 hou3 <可喜心疼熱親最敬 >吃玩看聽笑喝人友奇學動
  間中 gaan3 zung1 <時房期空中晚夜人世瞬林民車之這那洞兩三坊
  一行字 jat1 hong4 zi6
  乾隆 kin4 lung4
  華山 waa6 saan1 <中九
  創傷 cong1 soeng1
  盛載 sing4 zoi3
  豬圈 zyu1 gyun6
  牛圈 ngau4 gyun6
  羊圈 joeng4 gyun6
  星宿 sing1 sau3
  倒立 dou3 laap6
  投降 tau4 hong4
  朝陽 ziu1 joeng4 <唐宋明清漢元王皇
  積累 zik1 leoi5
  累積 leoi5 zik1
  石磨 sek6 mo6 <岩寶
  裂縫 lit6 fung6
  丟三落四 diu1 saam1 laai6 sei3
  供奉 gung3 fung6
  參與 caam1 jyu6
  種樹 zung3 syu6 <這那一二兩三四五六七八九十幾多各何某品此每種
  可汗 hak1 hon4`);

// The voice reads these correctly by itself; only the dictionary is mistaken.
const DICTIONARY = table(`
  吃飯 hek3 faan6
  相處 soeng1 cyu5
  分散 fan1 saan3
  宿舍 suk1 se3
  便宜 pin4 ji4
  測量 cak1 loeng4
  店鋪 dim3 pou3
  打量 daa2 loeng4
  老少 lou5 siu3
  泥濘 nai4 ning6
  猜中 caai1 zung3
  水滸傳 seoi2 wu2 zyun6
  三年五載 saam1 nin4 ng5 zoi2
  背書包 bui3 syu1 baau1
  長高 zoeng2 gou1
  長滿 zoeng2 mun5
  長得 zoeng2 dak1
  布袋 bou3 doi2
  紙袋 zi2 doi2
  膠片 gaau1 pin2
  重量 cung5 loeng6
  惡劣 ok3 lyut3
  草帽 cou2 mou2
  地毯 dei6 taan2`);

// Measured too: the voice reads these correctly, though a character in them has another
// reading elsewhere. The teacher is not asked to listen to them.
const CHECKED = `
  碎片 切片 膠袋 手袋 垃圾袋 睡袋 啤梨 金魚 飯盒 公園 花園 電話 圖畫 漫畫 畫畫 倒數 背誦 量詞 中獎 種花 調味 調整 傳記 自傳 長輩 生長
  好處 好奇 好學 興趣 高興 散文 部分 成分 假期 放假 暑假 樂器 音樂家 銀行 行列 品行 步行 更換 更改 應用 反應 答應 應付 供應 重複 重新
  重陽節 尊重 曾祖父 人參 效率 睡覺 正月 炮仗 打仗 彈琴 子彈 看守 難民 災難 幾乎 皇冠 轉彎 自行車 郵差 參差 長出 寶藏 西藏 倒後鏡 一切 朝早
  開會 機會 會計 聚會 可惡 厭惡 力量 大將 勝任 道觀 雞冠 相貌 相聲 首相 少女 青少年 要求 邀請 仔細 給予 予以 種菜 耕種 看中 中毒 遇難
  腦袋 大片 蛋撻 釣魚 鯊魚 三文魚 吞拿魚 幼稚園 豆腐 朱古力 廚房 書房 班房 病房 睡房 後門 座位 笑話 童話 畫家 妹妹 姐姐 哥哥 弟弟 爸爸 媽媽
  爺爺 公公 婆婆 路牌 名牌 價錢 金錢 錢包 眼鏡 文件 事件 條件 伙計 飲料 棉被 蝴蝶 長頸鹿 企鵝 白鴿 狐狸 綿羊 成長 隊長 班長 船長 家長
  重點 重要 行為 行人 旅行 飛行 行李 進行 排行 流行 認為 成為 以為 水分 充分 種植 請教 音樂 真相 打中 更新 當作 上當 恰當 時間 間隔
  適應 上課 上學 上網 上車 上山 一下 坐車 請坐 聆聽 醫生 衞生 生病 出生 花生 陌生 名字 姓名 著名 名勝 命運 生命 平安 平日 公平 太平山
  隨便 輕鬆 年輕 大聲 大使 天使 到處 少年 調皮 空調 數量 會議 社會 文件夾 作文 看護 勉強 倔強 鬆散 出差 今朝 對稱 名稱 稱職 從容 乾淨
  盡量 悄悄 什麼 穿着 轉動 轉身 漂亮 漂白 衣食住行 揣度 玩具 遊玩 湯匙 蛋糕 芒果 薯條 燒賣 湯圓`.trim().split(/\s+/).map(word => ({ word }));

const fits = (text, from, { word, before, after }) => !(before && from && before.includes(text[from - 1])) && !(after && after.includes(text[from + word.length] || '\n'));
// Where the words of a list stand in a text. Longer words win, and none overlap.
function found(text, list) {
  const hits = [];
  for (const item of [...list].sort((a, b) => b.word.length - a.word.length)) {
    for (let at = text.indexOf(item.word); at >= 0; at = text.indexOf(item.word, at + 1)) {
      const to = at + item.word.length;
      if (fits(text, at, item) && !hits.some(hit => at < hit.to && to > hit.at)) hits.push({ at, to, word: item.word, jyutping: item.jyutping });
    }
  }
  return hits.sort((a, b) => a.at - b.at);
}
module.exports = { FORCED, DICTIONARY, CHECKED, found };
