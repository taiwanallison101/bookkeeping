/**
 * ============================================================================
 * 暫時性 UI 預覽資料層 (Mock Preview Adapter)
 * ============================================================================
 * 目的：
 *   僅供前端介面預覽與互動驗證使用，所有資料皆存於記憶體中（重新整理即還原），
 *   不包含任何 localStorage / IndexedDB / 後端 API 等持久化資料管理邏輯。
 *
 * 後續資料管理 Agent 接手方式：
 *   1. 建立正式的資料管理腳本（例如 data-manager.js）。
 *   2. 依照以下 `ExpenseUI.init(...)` 與 `ExpenseUI.render(...)` 介面串接真實儲存。
 *   3. 將 index.html 中的 `<script src="mock-adapter.js" defer></script>` 替換即可，
 *      無需修改 index.html 結構、styles.css 或 ui.js。
 */
(function initMockPreviewAdapter(global) {
  'use strict';

  const UI = global.ExpenseUI;
  if (!UI) return;

  /** 產生當月內的合法日期字串（避免產生未來日期） */
  function createCurrentMonthDate(daysAgo) {
    const today = new Date();
    const day = Math.max(1, today.getDate() - daysAgo);
    const year = today.getFullYear();
    const month = String(today.getMonth() + 1).padStart(2, '0');
    return `${year}-${month}-${String(day).padStart(2, '0')}`;
  }

  /** 記憶體內示範資料（涵蓋五大類別） */
  let mockExpenses = [
    {
      id: 'demo-1',
      amount: 245,
      category: '飲食',
      note: '午餐健康餐盒與冰拿鐵',
      date: createCurrentMonthDate(0),
    },
    {
      id: 'demo-2',
      amount: 1200,
      category: '交通',
      note: '通勤月票儲值',
      date: createCurrentMonthDate(1),
    },
    {
      id: 'demo-3',
      amount: 1680,
      category: '購物',
      note: '換季針織外套',
      date: createCurrentMonthDate(2),
    },
    {
      id: 'demo-4',
      amount: 640,
      category: '娛樂',
      note: '週末電影票與爆米花',
      date: createCurrentMonthDate(3),
    },
    {
      id: 'demo-5',
      amount: 390,
      category: '其他',
      note: '日用品與文具補貨',
      date: createCurrentMonthDate(4),
    },
  ];

  let activeCategory = '全部';
  let idSequence = mockExpenses.length + 1;

  function syncView() {
    UI.render({
      expenses: mockExpenses,
      currentMonth: UI.getCurrentMonthKey(),
      activeCategory,
    });
  }

  document.addEventListener('DOMContentLoaded', () => {
    UI.init({
      onAddExpense(input) {
        const newRecord = {
          id: `demo-${idSequence++}`,
          amount: input.amount,
          category: input.category,
          note: input.note,
          date: input.date,
        };

        mockExpenses = [newRecord, ...mockExpenses];

        // 若目前正在篩選其他類別，新增後自動切回「全部」讓使用者立即看見新紀錄
        if (activeCategory !== '全部' && activeCategory !== newRecord.category) {
          activeCategory = '全部';
        }

        syncView();
        UI.resetForm();

        const isCurrentMonth = newRecord.date.startsWith(UI.getCurrentMonthKey());
        UI.showToast(
          isCurrentMonth
            ? `已新增「${newRecord.category}」支出 NT$ ${newRecord.amount.toLocaleString('zh-TW')}`
            : '已新增非本月紀錄（不計入本月總支出）'
        );
      },

      onDeleteExpense(id) {
        const target = mockExpenses.find((item) => item.id === id);
        mockExpenses = mockExpenses.filter((item) => item.id !== id);
        syncView();

        if (target) {
          UI.showToast(`已刪除「${target.note || target.category}」`, 'danger');
        }
      },

      onFilterChange(category) {
        activeCategory = category;
        syncView();
      },
    });

    syncView();
  });
})(window);
