# 個人記帳本（Expense Tracker Frontend UI）

使用純 HTML、CSS、JavaScript 打造的現代化卡片式個人記帳應用前端介面，支援響應式佈局與繁體中文語音記帳。

## 功能特色

- **本月總支出摘要**：即時顯示本月總支出、支出筆數與最高消費類別。
- **新增支出紀錄**：支援金額、五大類別（飲食、交通、娛樂、購物、其他）、日期與備註，含即時表單驗證。
- **語音記帳與智慧解析**：整合 Web Speech API（`zh-TW`）與繁體中文口語解析器（支援阿拉伯數字與中文數字、類別推斷與相對日期），於受限瀏覽器自動切換系統聽寫／語句快速解析模式。
- **支出比例表**：純 SVG 甜甜圈圖搭配各類別占比進度條與金額明細。
- **支出紀錄清單**：支援依類別篩選與原生 `<dialog>` 刪除確認對話框。
- **響應式設計**：自動適應桌機、平板與手機螢幕。

## 專案結構

```text
expense-tracker/
├── index.html       # 語意化 HTML5 卡片版面結構
├── styles.css       # 現代化卡片式設計系統與響應式樣式
├── ui.js            # 純 UI 視圖層 (window.ExpenseUI) 與語音解析器
├── mock-adapter.js  # 暫時性記憶體預覽層（供後續資料管理模組替換）
├── .gitignore       # Git 忽略規則
├── .nojekyll        # 停用 GitHub Pages Jekyll 處理以加速靜態部署
└── README.md
```

## 資料層串接介面

本專案將 UI 渲染與資料儲存解耦。若要接入 `localStorage`、IndexedDB 或後端 API，僅需新建資料管理腳本並替換 `index.html` 中的 `mock-adapter.js`：

```javascript
window.ExpenseUI.init({
  onAddExpense({ amount, category, note, date }) { /* 儲存後呼叫 render() 與 resetForm() */ },
  onDeleteExpense(id) { /* 刪除後呼叫 render() */ },
  onFilterChange(category) { /* 選填：篩選後呼叫 render() */ },
});

window.ExpenseUI.render({
  expenses: [], // [{ id, amount, category, note, date }]
  currentMonth: window.ExpenseUI.getCurrentMonthKey(),
  activeCategory: '全部',
});
```

## 部署到 GitHub Pages

1. 在 GitHub 建立一個新的 Repository（例如 `expense-tracker`）。
2. 在本資料夾內執行以下指令上傳：
   ```bash
   git init
   git add .
   git commit -m "Initial commit: personal expense tracker UI"
   git branch -M main
   git remote add origin https://github.com/<你的帳號>/expense-tracker.git
   git push -u origin main
   ```
3. 前往該 Repository 的 **Settings → Pages**：
   - **Source** 選擇 `Deploy from a branch`
   - **Branch** 選擇 `main` 與 `/ (root)`，點擊 **Save**。
4. 等待約 1–2 分鐘即可透過 `https://<你的帳號>.github.io/expense-tracker/` 開啟網站（HTTPS 環境下亦完整支援 Chrome／Safari 麥克風語音記帳）。
