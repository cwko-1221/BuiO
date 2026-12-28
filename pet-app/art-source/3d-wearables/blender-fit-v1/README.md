# BuiO 四足飾物 · Blender 試裝與三視圖

用遊戲內的陽光金毛犬 GLB 作試裝基準。每件飾物先按設計製作 Blender 簡模，再從同一件簡模以相同尺度渲染正面、左側面及背面。每件都各有一張 2520 像素寬的 PNG。Tripo 建模時用「三視圖」欄的純飾物圖，穿戴的位置可對照「試裝」欄。

[全部三視圖 ZIP](tripo-three-views.zip) · [Blender 試裝檔](sunny-golden-wearable-prototypes.blend)

| 分類 | 款式 | 三視圖 | 試裝 | 造型及讓位 |
| --- | --- | --- | --- | --- |
| 頭部 | 海岸探險帽 | [PNG](references/01-head-coast-cap.png) | [戴上效果](try-on/01-head-coast-cap.png) | 抬高帽簷，避開眼睛，兩側留出耳根位置。 |
| 頭部 | 月牙葉冠 | [PNG](references/02-head-moon-tiara.png) | [戴上效果](try-on/02-head-moon-tiara.png) | 沿額頭的雙層冠架，支點高於耳根。 |
| 臉部 | 海玻璃護目鏡 | [PNG](references/03-face-coast-goggles.png) | [戴上效果](try-on/03-face-coast-goggles.png) | 眼眶貼合曲面，鼻樑留空。頭帶繞過後腦，背面有分離式扣件。 |
| 臉部 | 月影半面罩 | [PNG](references/04-face-moon-mask.png) | [戴上效果](try-on/04-face-moon-mask.png) | 保留兩個眼孔和吻部開口，側翼避開耳根，後帶可分離。 |
| 頸部 | 海岸領巾 | [PNG](references/05-neck-coast-bandana.png) | [戴上效果](try-on/05-neck-coast-bandana.png) | 領巾掛在頸帶前側，實際截面按頸部形狀做成斜環。 |
| 頸部 | 月光吊墜項圈 | [PNG](references/06-neck-moon-collar.png) | [戴上效果](try-on/06-neck-moon-collar.png) | 月牙吊墜掛在前扣，頸帶與吊墜各自留出胸頸空間。 |
| 衣服 | 海岸開腹雨衣 | [PNG](references/07-chest-coast-raincoat.png) | [戴上效果](try-on/07-chest-coast-raincoat.png) | 連接式肩背片，前胸短扣片。兩側用朝下開放的腿位讓出擺動空間，腹部露出。 |
| 衣服 | 星光開腹短背心 | [PNG](references/08-chest-moon-vest.png) | [戴上效果](try-on/08-chest-moon-vest.png) | 短身背片、絎縫分區和前扣片。前腿位從下方開放，腹部露出。 |
| 背部 | 海岸雙側鞍袋 | [PNG](references/09-back-coast-saddlebags.png) | [戴上效果](try-on/09-back-coast-saddlebags.png) | 鞍墊跨背，兩袋分置左右，袋底留出腿部活動空間。 |
| 背部 | 月光短翼背飾 | [PNG](references/10-back-moon-wings.png) | [戴上效果](try-on/10-back-moon-wings.png) | 小型鞍座固定在背上，左右翼向外伸展。 |
| 環繞特效 | 海玻璃貝殼粒子 | [PNG](references/11-aura-coast-shell.png) | [戴上效果](try-on/11-aura-coast-shell.png) | 獨立粒子模型，試裝圖示範其中一個空間位置。 |
| 環繞特效 | 月灣星晶粒子 | [PNG](references/12-aura-moon-star.png) | [戴上效果](try-on/12-aura-moon-star.png) | 獨立粒子模型，試裝圖示範其中一個空間位置。 |

## 護目鏡的穿戴方式

後帶是左右兩段，從兩側鏡框繞到後腦，在中間扣合。它可以打開後從前方定位到眼眶。這個簡模閉合後的外廓約為寬 0.598、前後深 0.667、高 0.209（GLB 模型單位），正面與側面採相同尺度。扣件在簡模中是兩個零件，正式版可以按圖做出扣件機構。

## 試裝範圍

- 以 GLB 綁定姿勢，加上 `Idle`、`Walk`、`CoastWalk`、`Run` 各 12 個取樣姿勢，逐件檢查飾物和寵物網格的表面交疊。每件共 49 個姿勢樣本。兩個環繞特效零件只檢查圖示位置的讓位。
- 改了護目鏡的前後深度與鏡框弧度、帽簷高度，以及兩件衣服的前腿與腹部開口。這些原型用作 Tripo 造型和比例參考。Tripo 重建的網格及其他寵物體型仍須各自試裝。
- Blender 檔預設顯示護目鏡。在 Outliner 每次顯示一個編號的飾物集合，即可看各款與現有掛點的位置。

[陽光金毛犬 GLB](../../../src/coast/assets/sunny-golden.glb) · [原有概念圖](../three-view-v1/README.md)
