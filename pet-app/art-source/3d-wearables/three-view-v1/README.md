# BuiO 四足寵物飾物三視圖

每款一張原尺寸 PNG，從左到右依序為正面、左側面、背面。左側面以動物的頭朝左、尾朝右為準。每張圖的三個角度一併生成，並逐款以原有正面圖比對。

[下載整套 PNG](three-view-png.zip)

| 分類 | 飾物 | 原生解析度 | 參考掛點 |
| --- | --- | --- | --- |
| 頭部 | [海岸探險帽](01-head-coast-cap.png) | 2172 × 724 | `HatSocket` |
| 頭部 | [月牙葉冠](02-head-moon-tiara.png) | 2172 × 724 | `HatSocket` |
| 臉部 | [海玻璃護目鏡](03-face-coast-goggles.png) | 2172 × 724 | `FaceSocket` |
| 臉部 | [月影半面罩](04-face-moon-mask.png) | 2172 × 724 | `FaceSocket` |
| 頸部 | [海岸領巾](05-neck-coast-bandana.png) | 1774 × 887 | `NeckSocket` |
| 頸部 | [月光吊墜項圈](06-neck-moon-collar.png) | 2172 × 724 | `NeckSocket` |
| 衣服 | [海岸開腹雨衣](07-chest-coast-raincoat.png) | 1774 × 887 | `ChestSocket` |
| 衣服 | [星光開腹短背心](08-chest-moon-vest.png) | 2172 × 724 | `ChestSocket` |
| 背部 | [海岸雙側鞍袋](09-back-coast-saddlebags.png) | 1774 × 887 | `BackSocket` |
| 背部 | [月光短翼背飾](10-back-moon-wings.png) | 2172 × 724 | `BackSocket` |
| 環繞特效 | [海玻璃貝殼粒子](11-aura-coast-shell.png) | 1774 × 887 | 獨立模型 |
| 環繞特效 | [月灣星晶粒子](12-aura-moon-star.png) | 1774 × 887 | 獨立模型 |

## 陽光金毛犬試裝基準

已核對陽光金毛犬 GLB 的五個掛點。`HatSocket`、`FaceSocket` 跟隨頭部，`NeckSocket`、`BackSocket`、`ChestSocket` 跟隨軀幹。GLB 的 `+Y` 朝上、`+Z` 朝前。 [陽光金毛犬 GLB](../../../src/coast/assets/sunny-golden.glb) · [骨架資料](../../../park-3d-qa/quadruped-rig-manifest.json)

- 帽、冠和面罩按耳根、眼位及吻部定形。硬件可按掛點放置，綁帶要沿頭部或頸部的截面建模。
- 衣服以 `ChestSocket` 定位，按肩寬和前腿擺動範圍定開孔，並留空腹部及後腿。雨衣背面下方見到的是前腿孔的後側。兩款衣服都只有一對前腿開口。
- 橫跨肩背的底座按背部實際弧度調整，鞍袋底緣留出四腿步幅。殼背等體型需要自己的底座形狀。
- 生成圖用來定款式、輪廓和開口方向。尺寸與穿插需用 3D 網格按站姿、`Walk`、`CoastWalk` 和 `Run` 實測。共用掛點名稱方便對位，各品種仍須按自己的網格調整。

## ImageGen 提示詞

以內建 ImageGen 生成，每款輸入同名[正面設計](../front-reference-v1/README.md)，使用共同提示加款式提示。領巾和短翼用完整三視圖作輸入，再生成一張修正版。

### 共同提示

> Use case: stylized-concept.
> Create ONE complete high-resolution, wide landscape accessory turnaround image. Produce three views of the exact SAME existing quadruped accessory as a unified sheet in one render. The attached image is the approved design reference for the object, colors and materials. Preserve the front design, including silhouette, number of parts, motifs, trim, seams and relative positions. Reconstruct the unseen construction consistently from that reference, then project a single coherent 3D shape in all three views.
>
> Output ONE image, with exactly three full renders next to each other in this order: FRONT at left (camera faces the design head-on), LEFT SIDE profile at center (90 degrees, nose/front points toward the left edge), and BACK at right (180 degrees, actual reverse with front-only details hidden). Horizontal orthographic camera at the same height and no roll, perspective, or three-quarter turn. Set an identical modeling scale across views: the height and baseline line up and the rear silhouette matches the corresponding front outside dimensions. A true profile may be much narrower; never stretch it to fill its column. Align all three on one shared baseline with generous gutters. All three must fit and remain fully intact within their own thirds.
>
> Use the highest native resolution and widest suitable landscape canvas available. Maximize usable object size with crisp silhouette, positive/negative space, readable material edges and seams, very clean high-detail modeling-reference finish. Use a flat warm off-white #F2F1EB background for the whole image. A single small uppercase label above each respective column is the only text, spelled exactly “FRONT”, “LEFT SIDE”, “BACK”. No legend, extra angles, scale claims, grid, dimensions, watermark, pedestal, scene, cast shadow, pet, dummy, mannequins or duplicate objects within a view. Copy the reference palette and coherent soft studio lighting.

### 款式提示

**海岸探險帽**

> Teal canvas explorer cap with short sand visor, brass compass at front center only and two ear-root notches. SIDE shows visor projecting left and one ear notch. REAR shows teal crown seam and ear clearance. The front visor and compass are occluded in the rear.

**月牙葉冠**

> Shallow gold double-rail tiara with central lavender crescent and two detailed green leaves on the front. SIDE shows narrow profile and ring curvature extending right. REAR shows plain backs of the ornaments and continuous rail. Do not duplicate the leaf veins or front gold relief on the rear.

**海玻璃護目鏡**

> Round sea-green lenses with muted sand guards, teal hanging strap mounts, shell centerpiece, and open arch at muzzle. SIDE shows the profile of one lens rim at the left and the strap going right around head. REAR shows the rear retention band and small strap adjuster, with lenses ahead; avoid presenting the lenses as front-facing again.

**月影半面罩**

> Rigid indigo half mask, two eye holes, arched open muzzle clearance, gold front trim, winglike temple tips and one front purple gem. SIDE shows thin contoured face shell and swept temple at right, not a broad front view. REAR sees the matte indigo concave interior of matching shape with the same two open eye holes and the same muzzle arch. The inset gem and front filigree must stay outside.

**海岸領巾**

> Plain circular tan neck band, with one triangular teal bandana held at the front by two green loops. One small wave embroidery only on outward front of the triangle. SIDE shows the loop going right, scarf drapes down its front-left as a thin profile. REAR shows the unadorned back of tan band and, below it, the plain reverse of the same teal cloth; no second textile.

**月光吊墜項圈**

> Narrow indigo band, gold front clasp and exactly one lavender crescent pendant. SIDE shows clasp on left edge and the pendant edge-on below it. REAR shows plain purple neckband and the unadorned reverse of the same light-purple front crescent with horizontally reversed hook shape; no buckle at rear.

**海岸開腹雨衣**

> Sea-green raincoat with sand binding, fold-over collar, exactly two brass snaps on chest, two true front-leg holes, raised open belly and a short dorsal hem. SIDE clearly shows one near leg hole behind the collar and how the coat follows the horizontal back to the right, ending ahead of the rear legs. REAR shows smooth hem curving up at belly center, two sides separate, no rear fasteners or rear cuffs.

**星光開腹短背心**

> Indigo and lilac short quilted vest with a single centered brass chest clasp, short upright collar and lilac piping. SIDE shows shoulder opening directly behind the collar, a short horizontal quilted back and open underside, ending ahead of rear legs. REAR shows back of collar, quilted dorsal panel, two short flaps and clean underside clearance with no clasp or bib on the back.

**海岸雙側鞍袋**

> Short tan dorsal arch and two separate teal flank pouches with a brown buckle and stitched tan keeper. SIDE clearly shows one near bag dominating, with the bag depth and its strap rising to saddle. REAR shows two plain reverse bag bodies connected by the SAME arch and a substantial empty U-shaped center under tan pad. No rear buckle copies or belly panel.

**月光短翼背飾**

> Small arched indigo saddle clip holding exactly two shallow rounded lilac wings with gold spars, identical contours and rounded lobe counts across views. SIDE shows edge thickness and sweep of the near wing with far wing mostly occluded. REAR shows both reverse wing membranes and same arched connector. No extra lobes or hardware.

**海玻璃貝殼粒子**

> Single opaque sea-glass fan shell, five softly rounded lobes, convex molded surface with shallow ridges and a rounded base. SIDE shows slim but solid shell edge following gently bowed profile. REAR preserves outline and displays plain sea-glass back with fainter ridges. No hardware, glow, layer lines, or second shell.

**月灣星晶粒子**

> One opaque lavender four-point faceted star, with one tiny gold four-point inlay on the FRONT face only. SIDE shows the shape as a slim lens with bevels, tall axis and readable thickness. REAR keeps same four-point outline and cut geometry, plain lavender center without gold.

### 整張參考圖修正提示

**海岸領巾**

> Edit the attached complete three-view design sheet. Deliver ONE complete high resolution sheet again with all three views next to each other. Keep the current FRONT and LEFT SIDE designs, labels, alignment, scale, materials and clear warm paper background faithfully. Make exactly one construction correction on the right BACK drawing: the two turquoise attachment loops attach around the far/front edge of the circular tan band only. From this rear camera, there is an uninterrupted plain TAN rear band across the nearest foreground, with no turquoise tabs wrapping around that near band. The tabs are entirely hidden behind the near tan rim. The smooth unembroidered reverse face of the single same teal triangular scarf is visible hanging below the TAN rear rim, aligned in height with the front triangle. No second scarf. Precisely labeled FRONT, LEFT SIDE, BACK, on one image. Do not change the front loop fasteners or front embroidery. Crisp full resolution.

**月光短翼背飾**

> Edit the attached complete three-view design sheet. Deliver ONE complete high resolution sheet again with all three views next to each other. Faithfully retain FRONT and BACK wing lobes, small indigo arched bracket, gold accents, scale, and proportions. The center LEFT SIDE panel must show the same shallow horizontal wing and its bracket from exact 90 degree profile. Modify only this center panel: correct a vertically drooping or rotated wing view by aligning its top and lowest contour precisely with the corresponding top and lowest contours of FRONT and BACK. It should be substantially narrower left-to-right than FRONT for the true profile. Gold spar must read as a short shallow edge on the nose-facing side. The bracket arch and wing should retain same vertical envelope rather than having a lower hanging wingtip, because this is one unchanged object rotated around a vertical axis. No visible guides. Precisely labeled FRONT, LEFT SIDE, BACK, on one image. Warm off-white unchanged. Crisp full resolution.

