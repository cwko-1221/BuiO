# BuiO 四足飾物 · 試裝後三視圖

此版先用九款遊戲 GLB 測試十款待驗證用品，再按實際可穿戴形狀製作新 ImageGen 三視圖。眼鏡和雙扣護胸沿用已在九款寵物上試裝的兩張圖。

[十二張高清 PNG ZIP](BuiO-12-fit-then-imagegen.zip) · [縮圖總覽](overview.png) · [試裝檢查記錄](fit-checks.json) · [ImageGen 提示詞](imagegen-prompts.md)

## 建模三視圖

| 分類 | ImageGen 正、左、背面 | Blender 幾何母版 |
| --- | --- | --- |
| 頭部 | [海岸探險帽](plates/01-head-coast-cap.png) | [同一個試裝簡模的三角度](fit-plates/01-head-coast-cap.png) |
| 頭部 | [月牙葉冠](plates/02-head-moon-tiara.png) | [同一個試裝簡模的三角度](fit-plates/02-head-moon-tiara.png) |
| 臉部 | [海玻璃無鏡腳眼鏡](plates/03-face-templeless.png) | [已試裝版本](../universal-fit-v1/README.md) |
| 臉部 | [月影半面罩](plates/04-face-moon-mask.png) | [同一個試裝簡模的三角度](fit-plates/04-face-moon-mask.png) |
| 頸部 | [海岸領巾](plates/05-neck-coast-bandana.png) | [同一個試裝簡模的三角度](fit-plates/05-neck-coast-bandana.png) |
| 頸部 | [月光吊墜項圈](plates/06-neck-moon-collar.png) | [同一個試裝簡模的三角度](fit-plates/06-neck-moon-collar.png) |
| 衣服 | [海岸雙扣護胸](plates/07-chest-coast-double-button.png) | [已試裝版本](../universal-fit-v1/README.md) |
| 衣服 | [星光短背心](plates/08-chest-moon-vest.png) | [同一個試裝簡模的三角度](fit-plates/08-chest-moon-vest.png) |
| 背部 | [海岸雙側鞍袋](plates/09-back-coast-saddlebags.png) | [同一個試裝簡模的三角度](fit-plates/09-back-coast-saddlebags.png) |
| 背部 | [月光短翼背飾](plates/10-back-moon-wings.png) | [同一個試裝簡模的三角度](fit-plates/10-back-moon-wings.png) |
| 環繞特效 | [海玻璃貝殼粒子](plates/11-aura-coast-shell.png) | [同一個試裝簡模的三角度](fit-plates/11-aura-coast-shell.png) |
| 環繞特效 | [月灣星晶粒子](plates/12-aura-moon-star.png) | [同一個試裝簡模的三角度](fit-plates/12-aura-moon-star.png) |

三視圖在美術覆核後交付。每款的 ImageGen 圖以一個代表體型試裝後的 Blender 原型出圖。其他體型的掛點、接觸件與寬深比例應以個別 Blender 檔為準。Tripo 重建出來的網格要按實際模型再次回裝。

## 九款實際模型試裝

| 寵物 | 實際上身四角度 | Blender 試裝檔 |
| --- | --- | --- |
| 陽光金毛犬 | [上身圖](try-on/sunny-golden.png) | [原型](models/sunny-golden-fit.blend) |
| 雲耳幼犬 | [上身圖](try-on/blue-puppy.png) | [原型](models/blue-puppy-fit.blend) |
| 金毛幼犬 | [上身圖](try-on/golden-pup.png) | [原型](models/golden-pup-fit.blend) |
| 星斑幼貓 | [上身圖](try-on/star-cat.png) | [原型](models/star-cat-fit.blend) |
| 月芽兔 | [上身圖](try-on/rabbit.png) | [原型](models/rabbit-fit.blend) |
| 雷角小羊 | [上身圖](try-on/goat.png) | [原型](models/goat-fit.blend) |
| 布丁小豬 | [上身圖](try-on/pig.png) | [原型](models/pig-fit.blend) |
| 葉尾幼狐 | [上身圖](try-on/kitten.png) | [原型](models/kitten-fit.blend) |
| 苔背小龜 | [上身圖](try-on/turtle.png) | [原型](models/turtle-fit.blend) |

每個 Blender 檔含十款原型，以各自的掛點裝在原版寵物骨架上。Outliner 可逐款顯示。每組包括綁定姿勢，以及待機、步行、海岸步行、奔跑各 12 個姿勢。十款 × 九種 × 49 取樣，共 4,410 組。重新開啟已掛載的 Blender 檔、播放並抽樣驗證，未見飾物與寵物表面交疊。

環繞零件的安全半徑由九款寵物在取樣姿勢的最大外廓計算，並用包住粒子整個外形的球界驗證完整水平圓軌道。PNG 顯示代表位置。遊戲內粒子的轉向、流暢度及縮小後的可辨識度要在接上特效後測試。

## 美審修正

- 面罩補回連續眉片，葉冠調高讓出額紋，並加強雲耳幼犬上方的月牙對比。
- 背心補回肩背布面。布丁小豬用較後的低身背片，月芽兔的肩片從垂耳下沿胸背相接。
- 布丁小豬鞍座落回背線。雲耳幼犬、金毛幼犬及月芽兔的翼根後移，避免被耳或蓬毛蓋掉。
- ImageGen 葉冠側視比 Blender 約深一成，建模側深以 Blender 為準。月影面罩的內墊按簡模做成低矮可換接觸件。

