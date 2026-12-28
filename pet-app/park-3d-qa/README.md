# 寵物樂園 3D 角色素材

## 四足寵物骨架

九款四足寵物共用 `quadruped` v2 骨架。`Body` 是根骨，每條腿依序連接上腿、腳腕或跗關節、腳掌。左右以寵物自身方向為準。GLB 的 `+Y` 朝上，`+Z` 朝前。腿骨的局部 `+Y` 指向下一關節，局部 `+X` 朝寵物右側。龜的耳、尾節點保留同名層級，方便工具以同一份骨架讀取。

穿衣工具可讀取 `quadruped-rig-manifest.json` 的 `socketsBlender`，或從 GLB `extras.quadrupedRig` 取得 `socketsThree`。`HatSocket` 和 `FaceSocket` 跟隨 `Head`。`NeckSocket`、`ChestSocket` 和 `BackSocket` 跟隨 `Body`。`NeckSocket` 位於項圈的頸部截面中心，其餘掛點設於相應的模型表面。掛點在綁定姿勢一律朝上、朝前，且沒有蒙皮權重。

`Walk` 對應房間，`CoastWalk` 和 `Run` 各自標記一個循環的移動距離。海岸小鎮以這個距離、模型比例和播放速度同步場景移動。各品種共用關節和動畫名稱，步幅、承重時間、抬腳高度及跑姿按體型設定。

`Run` 沿用原有的雙後腳蹬地、四腳騰空、雙前腳落地節奏。各款的抬身和伸腳幅度配合自己的腿長。

從 BuiO 根目錄用 Blender 產出待驗收 GLB，再用遊戲的 GLTFLoader 檢查骨架、蒙皮和步姿。

```powershell
blender --background --python-exit-code 1 --python scripts/rig-quadruped-pets.py -- --output <staging>
node scripts/test-quadruped-rigs.mjs <staging> <staging>/quadruped-rig-manifest.json
```

## 角色素材

- `references` 的正、右、背視圖裁自金毛幼犬第一階段精靈圖的三張站立畫格。
- `references/golden-pup-hd` 的四張高清視圖用於新版 Tripo 金毛。匯入的 GLB 有 28,899 個三角面，附有 4K 底色、法線及粗糙度／金屬度貼圖。
- `golden-pup.glb` 提供 Blender 骨架和步行動畫。在 `pet-app` 執行 `blender --background --factory-startup --python park-3d-qa/build-golden-pup.py` 可重建。
- 遊戲版 `tripo-golden-pup-rig.glb` 在 Blender 配上本機骨架、待機與步行動畫和帽子掛點，保留 Tripo 模型比例及貼圖。使用 `blender --background --factory-startup --python park-3d-qa/rig-tripo-pup.py -- <Tripo GLB> <輸出 GLB> --preserve-shape --stride-length .54` 可重建。
- 星星貓 `tripo-star-cat-rig.glb` 使用已清除多餘尾巴的 GLB，重建時使用 `--preserve-shape --stride-length .44`。
- 小豬 `tripo-pig-rig.glb` 與魔法山羊 `tripo-goat-rig.glb` 使用四足骨架，配合 `--preserve-shape` 重建。小豬使用 `--stride-length .36 --pig-head`，魔法山羊使用 `--stride-length .44`。
- 烏龜、綠色小貓、兔子及藍色小狗使用 `rig-tripo-pup.py`，配合 `--preserve-shape`。分別加上 `--stride-length .23 --species turtle`、`--stride-length .36 --species kitten`、`--stride-length .27 --species rabbit` 及 `--stride-length .39`。
- 海豹、綠色熊貓、藍色生物、倉鼠及企鵝使用 `rig-small-pets.py`，例如 `blender --background --factory-startup --python park-3d-qa/rig-small-pets.py -- panda <Tripo GLB> <輸出 GLB>`。角色參數為 `seal`、`panda`、`blue`、`hamster` 或 `penguin`。

## 地圖 NPC

熊園長、郵差兔、鹿園丁、松鼠、水獺商人和環保員的綁骨 GLB 放在 `npc-models`。模型有 `Idle` 和 `Walk` 兩段動畫，步速按原模型比例與步幅同步。

試走版底色與法線為 1024，粗糙度／金屬度為 512。4K 原檔存於 `art-sources/3D model - map/npc_done`。可在 `pet-app` 執行 `blender --background --factory-startup --python park-3d-qa/rig-npcs.py -- <NPC ID> <靜態 GLB> <輸出 GLB>` 重建骨架和動畫。
