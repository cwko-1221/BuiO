# BuiO 四足飾物三視圖

[12 張完整高清三視圖](BuiO-12-ImageGen-three-views.zip) · [Tripo Multi-view 裁切](BuiO-12-Tripo-multiview.zip) · [縮圖總覽](overview.png)

造型以原設計為基準，由 ImageGen 表現布料、皮革、金屬、絎縫和琺瑯。Blender 試裝用來確定開口、貼合輪廓及固定位置。每款一張圖包含正面、左側、背面。Multi-view ZIP 從同一張圖按相同像素比例裁出三個視角。

| 編號 | 圖片 | 試裝參照 |
| --- | --- | --- |
| 01 | [海岸探險帽](plates/01-head-coast-cap.png) | [Blender 三視參照](fit-plates/01-head-coast-cap.png) |
| 02 | [月牙葉冠](plates/02-head-moon-tiara.png) | [Blender 三視參照](fit-plates/02-head-moon-tiara.png) |
| 03 | [海玻璃無鏡腳眼鏡](plates/03-face-templeless.png) | [九款已試裝版型](../universal-fit-v1/README.md) |
| 04 | [月影半面罩](plates/04-face-moon-mask.png) | [Blender 三視參照](fit-plates/04-face-moon-mask.png) |
| 05 | [海岸領巾](plates/05-neck-coast-bandana.png) | [Blender 三視參照](fit-plates/05-neck-coast-bandana.png) |
| 06 | [月光吊墜項圈](plates/06-neck-moon-collar.png) | [Blender 三視參照](fit-plates/06-neck-moon-collar.png) |
| 07 | [海岸雙扣護胸](plates/07-chest-coast-double-button.png) | [九款已試裝版型](../universal-fit-v1/README.md) |
| 08 | [星光短背心](plates/08-chest-moon-vest.png) | [Blender 三視參照](fit-plates/08-chest-moon-vest.png) |
| 09 | [海岸雙側鞍袋](plates/09-back-coast-saddlebags.png) | [Blender 三視參照](fit-plates/09-back-coast-saddlebags.png) |
| 10 | [月光短翼背飾](plates/10-back-moon-wings.png) | [Blender 三視參照](fit-plates/10-back-moon-wings.png) |
| 11 | [海玻璃貝殼粒子](plates/11-aura-coast-shell.png) | [Blender 三視參照](fit-plates/11-aura-coast-shell.png) |
| 12 | [月灣星晶粒子](plates/12-aura-moon-star.png) | [Blender 三視參照](fit-plates/12-aura-moon-star.png) |

## Blender 實際試裝

帽冠、背心衣身、鞍袋和短翼底座已重新在九款遊戲寵物上試裝。每件原型用綁定姿勢、待機、步行、海岸步行及奔跑取樣。十件原型及九款寵物合計 4,410 組，重新開啟 Blender 檔回放測試均未見網格表面相交。眼鏡和雙扣護胸另有 [882 組試裝取樣](../universal-fit-v1/README.md)。

- [探險帽上身](try-on/01-pig.png)
- 海岸領巾 [布丁小豬上身](try-on/05-pig.png) · [金毛幼犬上身](try-on/05-golden-pup.png)。三視圖按布丁小豬的較平順側形修訂。
- 星光背心 [陽光金毛犬](try-on/08-sunny-golden.png) · [金毛幼犬](try-on/08-golden-pup.png) · [月芽兔](try-on/08-rabbit.png)
- [鞍袋上身](try-on/09-turtle.png) · [短翼上身](try-on/10-turtle.png)
- [陽光金毛犬 Blender](models/sunny-golden-fit.blend) · [雲耳幼犬](models/blue-puppy-fit.blend) · [金毛幼犬](models/golden-pup-fit.blend) · [星斑幼貓](models/star-cat-fit.blend) · [月芽兔](models/rabbit-fit.blend) · [雷角小羊](models/goat-fit.blend) · [布丁小豬](models/pig-fit.blend) · [葉尾幼狐](models/kitten-fit.blend) · [苔背小龜](models/turtle-fit.blend)
- [原型取樣記錄](fit-checks.json) · [美術審查](art-review.md) · [圖片來源與像素記錄](plates.json)

## Tripo Smart Mesh

在 Smart Mesh 的 **Multi-view** 欄位上傳同一款的 `front.png`、`left.png`、`back.png`。已裁切的三張共用原圖比例。完成後匯出 GLB，在 Blender 按各寵物的接觸位置及版型重新試裝。[Tripo 官方 Multi-view 指引](https://www.tripo3d.ai/product-doc/studio/model-generation/multi-view-to-3d)

`check-tripo-fit.py` 可在 Blender 4.5 檢查 01–10 的 GLB。它先按各寵物的試裝原型尺寸對位，然後以九個骨架的動作檢查碰撞。匯入後以 Blender 的 +Z 作上，−Y 作正面，方向有偏差可以用 `--yaw` 校正。眼位、飾物鬆緊和衣料觀感仍看上身畫面。`--save-blends` 會把 GLB 材質、UV 和貼圖一併保存到各寵物的上身預覽。

11、12 是環繞粒子。工具按匯出網格的包圍半徑計算各寵物的軌道，把配置中的尺寸、中心及半徑設定為報告中的 `dimensionsBlender`、`center` 及 `radiusToUse`。如要檢查固定半徑，使用 `--orbit-radius`。

```powershell
& 'C:/Program Files/Blender Foundation/Blender 4.5/blender.exe' -b --python-exit-code 1 -P check-tripo-fit.py -- --design 01 --glb 'explorer-cap.glb' --report 'cap-fit.json' --save-blends 'cap-fits'
```

本批已驗證 Blender 原型，Tripo 匯出的正式網格要再經上述試裝。尺寸、接觸輪廓和掛點按寵物調整。

