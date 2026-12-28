# BuiO 四足寵物共用飾物

這版選了兩款九種體型都通過的設計。海玻璃眼鏡以左右鏡圈、短鼻橋、藏於內側的鼻墊和共用貝殼徽章組裝。海岸雙扣護胸以同一個 U 形外觀、沙邊、雙銅扣為識別，每個體型有獨立胸片弧度。

## 可交 Tripo 的 ImageGen 三視圖

- [無鏡腳海玻璃眼鏡 · 星斑幼貓造型母版](tripo/sea-glass-templeless.png)
- [海岸雙扣護胸 · 陽光金毛犬造型母版](tripo/coast-double-button-chest.png)

兩張均為 ImageGen 生成並經獨立美術覆核的 2172 × 724 PNG，每張包含正面、左側面及背面。要用 Tripo 的各視角輸入口，可從同一張圖等比例裁切三面。護胸背視寬比正視約多 4%，重建時以 Blender 原型的實際寬度及薄弧面作基準。這兩張母版用來重建造型，其他寵物的鼻橋、鏡圈位置與布片弧度以對應 Blender 試裝稿為準。

## 九款寵物的試裝

| 寵物 | 無鏡腳眼鏡 | 雙扣護胸 |
| --- | --- | --- |
| 陽光金毛犬 | 長吻，鏡圈縮短收圓，鼻橋高於吻部。 [上身圖](try-on/sunny-golden-goggles.png) · [Blender](models/sunny-golden-goggles.blend) | 較高的 U 形胸片。 [上身圖](try-on/sunny-golden-chest.png) · [Blender](models/sunny-golden-chest.blend) |
| 雲耳幼犬 | 無鏡腳，兩側完全避開蓬耳。 [上身圖](try-on/blue-puppy-goggles.png) · [Blender](models/blue-puppy-goggles.blend) | 胸片保留正面布色。 [上身圖](try-on/blue-puppy-chest.png) · [Blender](models/blue-puppy-chest.blend) |
| 金毛幼犬 | 圓鏡圈對位，外側不蓋耳毛。 [上身圖](try-on/golden-pup-goggles.png) · [Blender](models/golden-pup-goggles.blend) | 輪廓從胸前毛層外可見。 [上身圖](try-on/golden-pup-chest.png) · [Blender](models/golden-pup-chest.blend) |
| 星斑幼貓 | 淺鏡圈保留額星和瞳孔。 [上身圖](try-on/star-cat-goggles.png) · [Blender](models/star-cat-goggles.blend) | 短版圓弧胸片。 [上身圖](try-on/star-cat-chest.png) · [Blender](models/star-cat-chest.blend) |
| 葉尾幼狐 | 左右分開定位，保留長耳與鬍鬚輪廓。 [上身圖](try-on/kitten-goggles.png) · [Blender](models/kitten-goggles.blend) | 胸面隨骨架偏心作貼合。 [上身圖](try-on/kitten-chest.png) · [Blender](models/kitten-chest.blend) |
| 月芽兔 | 無繞耳零件，保留垂耳與額月。 [上身圖](try-on/rabbit-goggles.png) · [Blender](models/rabbit-goggles.blend) | 短護胸露在下巴和前腿之間。 [上身圖](try-on/rabbit-chest.png) · [Blender](models/rabbit-chest.blend) |
| 雷角小羊 | 縮短鼻橋，飾件留在角根以下。 [上身圖](try-on/goat-goggles.png) · [Blender](models/goat-goggles.blend) | 輪廓比鬃毛窄，雙扣露在胸前。 [上身圖](try-on/goat-chest.png) · [Blender](models/goat-chest.blend) |
| 布丁小豬 | 放寬左右鏡位，保留豬鼻。 [上身圖](try-on/pig-goggles.png) · [Blender](models/pig-goggles.blend) | 較寬胸片，側邊隨胸廓彎。 [上身圖](try-on/pig-chest.png) · [Blender](models/pig-chest.blend) |
| 苔背小龜 | 兩枚獨立橢圓鏡圈，後方沒有束帶。 [上身圖](try-on/turtle-goggles.png) · [Blender](models/turtle-goggles.blend) | 護胸只貼上胸，頸與殼留空。 [上身圖](try-on/turtle-chest.png) · [Blender](models/turtle-chest.blend) |

每款在九個模型逐一驗證。每組含綁定姿勢及待機、步行、海岸步行、奔跑各 12 組取樣。兩款合共 882 組取樣，均未見飾物與寵物網格表面交疊。獨立美術評審另以正面、斜前、側面及背面評審上身造型，並退回過不合格的造型及三視圖。

海岸短雨披保留[陽光金毛犬](try-on/sunny-golden-raincoat.png)與[苔背小龜](try-on/turtle-raincoat.png)兩個版型，分別有[犬版 Blender](models/sunny-golden-raincoat.blend)及[龜版 Blender](models/turtle-raincoat.blend)。其餘體型改以雙扣護胸作通用款。

其餘十款列於[模組化著裝規格](design.md)，已完成概念美審。可由原有五個插槽，加上新寵物各部位的實際尺寸與活動範圍，推導適配件。逐件試裝及美審通過後才進 ImageGen。 [配件及驗證資料](fit-profiles.json)

## ImageGen 最終提示詞

使用內建 ImageGen。眼鏡使用已試裝及使用者指定的無鏡腳造型作輸入，護胸使用陽光金毛犬短護胸試裝同一份簡模的正、左側和背面作輸入。

### 無鏡腳海玻璃眼鏡

> Image-edit the attached THREE-VIEW Blender orthographic plate. Keep placement, centerlines, silhouettes, visible aperture sizes, and projection widths of ALL THREE panels exactly as photographed. This is a close product paintover, tracing the supplied 3D model. Do not reinterpret the shape. In particular the supplied center profile is a large clear kite-like rounded wedge with its lower half protruding backwards (to the right). Its contact points must remain across the full width exactly the same as the reference; preserve it as a large core subject of the illustration, with a center profile width roughly one third of the total front view width. The middle profile must NOT become a skinny upright leaf or narrow crescent. Make the visible lower rear flare rounded and generous like the input's lower edge. Front and back remain exact direct views with two wide, shallow optical rims. Render again in one wide high-resolution triptych PNG.
>
> Design is classic light TEMPLELESS pince-nez sea-glass eyeglasses, for a cozy stylized pet videogame. Restyle the existing rims as beautiful enamel in deep warm aquamarine with a soft rim highlight, sparing thin cream-sand contour lining and tiny muted gold metal accents. The shell on the nose bridge is a single small brass scallop. Lens centers are transparent, barely tinted aquamarine. Replace the two existing nose-pad appearances with two small thin conformed oval pads attached flush onto the interior of the bridge, pale warm silicone, almost hidden in frontal view. Maintain exactly these same three clearly labeled FRONT, LEFT SIDE, BACK. No arms, bands, straps, ornament pendants, other parts, props or additional angles. Solid warm-white backdrop and clean matte product illustration. It should look upscale and soft, while keeping the supplied mechanical silhouette in every panel, especially the large fat center profile.

### 海岸雙扣護胸

> Use case: precise-object-edit. Edit the attached Blender modeling plate into a single beautiful native high-resolution ImageGen turnaround of the exact same wearable, a small modular Coastal Double-button Chest Panel for a quadruped pet game. Trace the THREE supplied product silhouettes, placement and exact same scale. The Blender sheet is the absolute authority for SHAPE, not the unrefined materials. Do not enlarge clothing coverage. One sheet with FRONT at left, exact LEFT SIDE in center, BACK at right; same three matching heights. Keep the center curved side silhouette approximately 40% to 44% the width of the front: use the broad crescent / bent fabric depth in the supplied middle panel. One row, large clear gutters, slightly warm white background. Labels only FRONT, LEFT SIDE, BACK, no measurement annotation.
>
> This is one wearable sea-glass-teal chest textile panel, made of shaped soft waterproof canvas with understated fine weave, beautifully finished warm ivory-sand thin piping and two modest brushed brass snaps aligned vertically on the front center. Both snaps sit flush to the textile at their attachment points. A rounded U-shaped lower edge and two higher outer top corners connected by a shallow dipping neckline. Preserve the side profile curvature and real front-to-back depth of the convex shaped cloth, thin soft fabric construction and upholstered edge. Do not add back straps, neck hoops, collars, hardware on the rear, skirt, chaps, leg holes, logo, mannequin, animals, or human clothing. The back shows the same cloth panel's smoothly concave reverse, a simple slightly darker fabric lining and thin matching edge. Keep a couple of small forward shaping seams and soft shallow fabric tension folds for a polished stylized premium cozy game prop. Smooth away Blender spikes and surface noise without moving the perimeter. The reference will be used to reconstruct the same single product in Tripo. Crisp, elegant, softly lit native high detail. No cast shadows on background.

