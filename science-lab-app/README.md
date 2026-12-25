# 奇趣科學島

登入 BuiO 後由 `/science-lab` 進入。這是面向小一至小六學生的完整 3D 模擬實驗模組，內容按《List of Suggested Teaching Aids and Equipment for Primary Science》的教具編號及學習內容代碼建立；該 PDF 是教具與學習內容的對照表，並非完整課程文件。

## 學生體驗

- 9 個探究，涵蓋生命與健康、物質、環境、能量及力與運動。新增「可逆及不可逆變化」的六材料自由探究，沿用奇趣科學島的風格、帳號進度、科學筆記及設定。
- 所有實驗的器材名稱改用清晰的 HTML 文字，桌面 16px、手機 14px，跟隨器材及視角、避開控制介面，並保留原有 3D 拖拉操作；呼吸系統的六張器官字卡同樣使用清晰文字。
- 每個探究包括預測、安全提示、器材操作、逐步觀察、科學解釋、模型限制和 PDF 內容代碼。
- 支援拖動、連接、倒入、攪拌、敲擊、點按及連續數值調校；Rapier 剛體碰撞、浮力、摩擦、彈簧張力與電磁力會直接影響結果，所有步驟亦有鍵盤／按鈕等效操作。
- 3D 卡通器材由本地 Blender 資產包與程序幾何組成，動畫與 WebAudio 音效亦隨模組提供，不依賴外部圖片、字型或聲音服務。
- 存於伺服器的帳戶進度（換裝置可續做）、能力星章、科學筆記、低畫質、減少動態及高對比設定。
- 原有八個探究在 WebGL 不可用時自動切換至簡化生成場景；新材料探究需要支援 WebGL 的瀏覽器，啟動失敗時會顯示說明。

## 進度儲存及老師檢視

- 進度先寫入裝置，再同步到伺服器：完成實驗及離開頁面時立即傳送，操作期間約每 15 秒一次。斷線時保留在裝置，連線後自動補傳；舊版只存在裝置上的進度，會在學生下次用該裝置開啟時自動上載。
- 合併時完成記錄及最佳星數只增不減，未完成的步驟以最後操作的裝置為準。「科學筆記」頂部會顯示是否已存到帳戶。聲音、畫質等設定仍按裝置儲存。
- 老師在實驗地圖頂欄按「學生進度」（`/science-lab/teacher`），可按班別查看每名學生各實驗的星數、進行中的步驟及日期。
- API 為 `/api/science-lab/progress` 及限老師的 `/api/science-lab/teacher/summary`。正式環境首次使用時自動執行 `db/migrations/20261225_science_lab_progress.sql`。
- 新增或移除實驗時，須同步更新 `server/repository.cjs` 的 `EXPERIMENT_IDS`；測試會檢查兩者一致。

## 建立與驗證

```bash
npm run build:science-lab
npm run check:science-lab
npm run check:science-lab-live
npm run check:science-progress
npm run check:science-lab-physics
node scripts/test-science-labels-live.mjs
node scripts/test-material-changes-platform.mjs
node --test tests/material-changes.test.mjs
```

正式 HTML 由平台登入保護；只有帶雜湊名稱的建立資源可由 `/science-lab/assets` 讀取。`/science-lab/preview` 只在開發環境啟用。
