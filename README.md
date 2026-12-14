# TW Cam
[道路影像](https://waynelord0628-beep.github.io/tw-cam-live/#images) · [景觀直播](https://waynelord0628-beep.github.io/tw-cam-live/#scenes)

GitHub Pages 靜態試用版。道路及景觀影像由來源站直接提供，可能有延遲或暫時中斷。國道測站頁使用 trend.json 的分時讀值，AI 圖層為固定歷史樣本，另有[瀏覽器 AI 分析頁](https://waynelord0628-beep.github.io/tw-cam-live/vision/)。收藏保存在瀏覽器。

資料來源包括[高速公路局](https://data.gov.tw/dataset/37665)、[公路局](https://thbapp.thb.gov.tw/opendata/)、[國道 VD](https://data.gov.tw/dataset/37662)、[行政區界](https://github.com/g0v/twgeojson)。景觀透過 YouTube 播放，各景點播放器均附來源連結。

2026 年 12 月 14 日收錄 178 路景觀直播，涵蓋 21 縣市。分類依地點，綠島及小琉球列在離島。嘉義市尚未收錄。逐路以 Chrome 測試嵌入影片可播放，無法保證來源持續可用。

## 瀏覽器 AI 流量分析

從首頁開啟「AI 流量分析」。在另一分頁放大一支鏡頭，再按「分析分享分頁」並選擇該瀏覽器分頁，或選取本機影片。只分享可分析的內容。來源可能限制畫面擷取，無法取得時請使用已獲授權的影片。分析在當前裝置內執行，不將影格傳往推論主機。結束分享請按「停止」。首次推論下載模型與執行環境共約 15 MB。桌面 Chrome 測試通過，手機可能只支援影片。畫面使用原始時間或捕捉時間，直播緩衝、背景節流和轉動鏡頭都可能造成誤判。

依框底中心和短期速度關聯同一鏡頭的物件，每條軌跡第一次穿越 A 線計為一次。畫面顯示最近最多 60 秒過線人次和車次，CSV 包含本次完整事件。ID 不跨鏡頭。行人可能包括騎士，同一人或車可能因遮擋更換編號。模型不做臉部或車牌辨識。

車速需要固定視角、已知兩線間實地路程及原速影像。調整方向、A 和 B 線，填入沿車道距離，按套用。影片可重算已取樣資料，直播重新累計。速度以 3.6 × 公尺 ÷ 秒計算，同一軌跡至少間隔兩次取樣且通過耗時 0.4 至 30 秒，估值採 1 至 180 km/h，顯示有效樣本中位數。不同車道距離不一致時請勿使用。僅測過運算及功能，沒有實地車速準確率認證。

模型採用 [YOLOX Nano 0.1.1rc0](https://github.com/Megvii-BaseDetection/YOLOX/releases/tag/0.1.1rc0) 416×416 及 [ONNX Runtime Web 1.22.0](https://github.com/microsoft/onnxruntime/tree/v1.22.0)，授權文件位於 vision 目錄。預先分析的範例取自國道 3 號木柵隧道和 [OpenCV vtest](https://github.com/opencv/opencv/blob/4.x/samples/data/vtest.avi)，僅提供框座標與時間，以較大 YOLOX 模型運算。兩種模型的準確率不可互相套用。

測站資料取自[高公局 VD 每分鐘歷史檔](https://tisvcloud.freeway.gov.tw/history/motc20/VD/)。以 Python 3.11 以上執行 python detectors.py trend.json 可更新本機測站快照。前端每兩分鐘重新讀取一次檔案，資料超過 15 分鐘即標示過期。[GitHub Actions](https://github.com/waynelord0628-beep/tw-cam-live/actions/workflows/traffic.yml) 使用公開儲存庫的標準 Ubuntu 執行器，每小時第 01、11、21、31、41、51 分嘗試更新 traffic-data 分支的 trend.json。排程可能延遲。來源失敗保留最近一次成功結果，初次讀取失敗則回退至隨站發布的靜態快照。此排程不處理影像或執行 YOLO。

### 更新狀態判讀

每輪先檢查最近一筆測站時間。資料未滿 9 分鐘時略過下載。其餘情況先讀高公局歷史檔，必要時改讀即時 XML。兩種來源都無法取得有效新資料時保留舊樣本並標記 unavailable。看到 Actions 工作結束時，請核對 traffic-data 分支的 samples 最後一筆 ts 與網站上的觀測時間。排程執行完成本身無法證明有新資料。

2026-12-14 測試期間，GitHub 標準執行器連線高公局逾時，從台灣本機取得相同檔案成功。網站有顯示過期警示時請勿用作即時路況判斷。
