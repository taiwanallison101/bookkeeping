/**
 * 個人記帳應用 — 資料管理模組 (data.js)
 *
 * 僅負責支出資料的驗證、localStorage 持久化存取與統計運算，不包含任何 UI / DOM 操作。
 *
 * @typedef {Object} Expense
 * @property {string} id       - 唯一識別碼
 * @property {number} amount   - 支出金額（正數，最多小數點後兩位）
 * @property {string} category - 支出類別（預設：飲食、交通、娛樂、購物、其他）
 * @property {string} note     - 備註文字（預設空字串）
 * @property {string} date     - 支出日期（本地時區 YYYY-MM-DD 格式）
 *
 * @typedef {Object} CategoryStat
 * @property {number} total      - 該類別總金額
 * @property {number} count      - 該類別筆數
 * @property {number} percentage - 佔總支出的百分比（0–100，四捨五入至小數點後兩位）
 */
(function (globalScope) {
  'use strict';

  const STORAGE_KEY = 'expense_tracker_expenses';
  const DEFAULT_CATEGORIES = Object.freeze(['飲食', '交通', '娛樂', '購物', '其他']);
  const DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

  // ---------------------------------------------------------------------------
  // 內部工具函式
  // ---------------------------------------------------------------------------

  /**
   * 取得可用的 localStorage 實例
   * @returns {Storage}
   */
  function getStorage() {
    if (
      typeof globalScope === 'undefined' ||
      !globalScope ||
      typeof globalScope.localStorage === 'undefined' ||
      globalScope.localStorage === null
    ) {
      throw new Error('目前執行環境不支援 localStorage。');
    }
    return globalScope.localStorage;
  }

  /**
   * 產生唯一支出紀錄 ID
   * @returns {string}
   */
  function generateId() {
    if (
      typeof globalScope !== 'undefined' &&
      globalScope &&
      globalScope.crypto &&
      typeof globalScope.crypto.randomUUID === 'function'
    ) {
      return globalScope.crypto.randomUUID();
    }
    const timestamp = Date.now().toString(36);
    const randomPart = Math.random().toString(36).slice(2, 10);
    return `exp_${timestamp}_${randomPart}`;
  }

  /**
   * 取得本地時區的今日日期字串 (YYYY-MM-DD)
   * @returns {string}
   */
  function getLocalTodayString() {
    const now = new Date();
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, '0');
    const day = String(now.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }

  /**
   * 嚴格驗證 YYYY-MM-DD 格式與實際日曆日期是否合法
   * @param {string} dateStr
   * @returns {boolean}
   */
  function isValidDateString(dateStr) {
    if (typeof dateStr !== 'string') {
      return false;
    }
    const match = DATE_PATTERN.exec(dateStr);
    if (!match) {
      return false;
    }
    const year = Number(match[1]);
    const month = Number(match[2]);
    const day = Number(match[3]);

    if (month < 1 || month > 12 || day < 1 || day > 31) {
      return false;
    }

    const parsed = new Date(year, month - 1, day);
    return (
      parsed.getFullYear() === year &&
      parsed.getMonth() === month - 1 &&
      parsed.getDate() === day
    );
  }

  /**
   * 四捨五入至小數點後兩位，避免浮點數加法精度誤差
   * @param {number} value
   * @returns {number}
   */
  function roundAmount(value) {
    return Math.round((value + Number.EPSILON) * 100) / 100;
  }

  /**
   * 解析並驗證金額
   * @param {number|string} rawAmount
   * @returns {number}
   */
  function parseAmount(rawAmount) {
    if (
      rawAmount === null ||
      rawAmount === undefined ||
      typeof rawAmount === 'boolean' ||
      (typeof rawAmount === 'string' && rawAmount.trim() === '')
    ) {
      throw new TypeError('金額 (amount) 必須為有效的正數。');
    }

    const numeric = Number(rawAmount);
    if (!Number.isFinite(numeric)) {
      throw new TypeError('金額 (amount) 必須為有效的有限數值。');
    }
    if (numeric <= 0) {
      throw new RangeError('金額 (amount) 必須大於 0。');
    }

    const rounded = roundAmount(numeric);
    if (rounded <= 0) {
      throw new RangeError('金額 (amount) 四捨五入後必須大於 0。');
    }
    return rounded;
  }

  /**
   * 驗證儲存紀錄物件的結構完整性
   * @param {unknown} item
   * @returns {boolean}
   */
  function isValidStoredExpense(item) {
    if (!item || typeof item !== 'object') {
      return false;
    }
    return (
      typeof item.id === 'string' &&
      item.id.trim() !== '' &&
      typeof item.amount === 'number' &&
      Number.isFinite(item.amount) &&
      item.amount > 0 &&
      typeof item.category === 'string' &&
      item.category.trim() !== '' &&
      typeof item.note === 'string' &&
      isValidDateString(item.date)
    );
  }

  /**
   * 複製單筆支出物件（防禦性拷貝）
   * @param {Expense} item
   * @returns {Expense}
   */
  function cloneExpense(item) {
    return {
      id: item.id,
      amount: item.amount,
      category: item.category,
      note: item.note,
      date: item.date,
    };
  }

  /**
   * 從 localStorage 安全讀取支出陣列
   * @returns {Expense[]}
   */
  function readStorage() {
    const storage = getStorage();
    let raw;
    try {
      raw = storage.getItem(STORAGE_KEY);
    } catch (error) {
      return [];
    }

    if (!raw) {
      return [];
    }

    try {
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) {
        return [];
      }
      return parsed.filter(isValidStoredExpense).map(cloneExpense);
    } catch (error) {
      return [];
    }
  }

  /**
   * 將支出陣列寫入 localStorage
   * @param {Expense[]} expenses
   */
  function writeStorage(expenses) {
    const storage = getStorage();
    try {
      storage.setItem(STORAGE_KEY, JSON.stringify(expenses));
    } catch (error) {
      throw new Error(`無法將支出資料寫入 localStorage：${error && error.message ? error.message : String(error)}`);
    }
  }

  /**
   * 驗證並回傳目標年月前綴 (YYYY-MM)
   * @param {number} [year]
   * @param {number} [month]
   * @returns {string}
   */
  function resolveYearMonthPrefix(year, month) {
    const now = new Date();
    const targetYear = year === undefined || year === null ? now.getFullYear() : year;
    const targetMonth = month === undefined || month === null ? now.getMonth() + 1 : month;

    if (!Number.isInteger(targetYear) || targetYear < 1000 || targetYear > 9999) {
      throw new RangeError('年份 (year) 必須為四位數整數。');
    }
    if (!Number.isInteger(targetMonth) || targetMonth < 1 || targetMonth > 12) {
      throw new RangeError('月份 (month) 必須為 1 到 12 之間的整數。');
    }

    return `${String(targetYear).padStart(4, '0')}-${String(targetMonth).padStart(2, '0')}`;
  }

  // ---------------------------------------------------------------------------
  // 公開 API 函式
  // ---------------------------------------------------------------------------

  /**
   * 取得所有支出紀錄（依日期由新到舊排序；同日期以較晚新增者在前）
   * @returns {Expense[]}
   */
  function getExpense() {
    const expenses = readStorage();
    return expenses
      .map(cloneExpense)
      .sort(function (a, b) {
        if (a.date === b.date) {
          return 0;
        }
        return a.date > b.date ? -1 : 1;
      });
  }

  /**
   * 新增一筆支出紀錄並儲存至 localStorage
   * @param {Object} expense
   * @param {number|string} expense.amount   - 金額（必填，需大於 0）
   * @param {string} expense.category        - 類別（必填，非空字串）
   * @param {string} [expense.note='']       - 備註（選填）
   * @param {string} [expense.date]          - 日期 YYYY-MM-DD（選填，預設為本地今日）
   * @param {string} [expense.id]            - 自訂 ID（選填，預設自動產生）
   * @returns {Expense} 新建的完整支出紀錄物件複本
   */
  function addExpense(expense) {
    if (!expense || typeof expense !== 'object' || Array.isArray(expense)) {
      throw new TypeError('addExpense 需要傳入支出紀錄物件。');
    }

    const amount = parseAmount(expense.amount);

    if (typeof expense.category !== 'string' || expense.category.trim() === '') {
      throw new TypeError('類別 (category) 必須為非空字串。');
    }
    const category = expense.category.trim();

    let note = '';
    if (expense.note !== undefined && expense.note !== null) {
      if (typeof expense.note !== 'string') {
        throw new TypeError('備註 (note) 必須為字串。');
      }
      note = expense.note.trim();
    }

    let date;
    if (expense.date === undefined || expense.date === null || expense.date === '') {
      date = getLocalTodayString();
    } else if (typeof expense.date === 'string') {
      const trimmedDate = expense.date.trim();
      if (!isValidDateString(trimmedDate)) {
        throw new RangeError('日期 (date) 必須為有效的 YYYY-MM-DD 格式。');
      }
      date = trimmedDate;
    } else {
      throw new TypeError('日期 (date) 必須為 YYYY-MM-DD 字串。');
    }

    let id;
    if (expense.id !== undefined && expense.id !== null) {
      if (typeof expense.id !== 'string' || expense.id.trim() === '') {
        throw new TypeError('id 必須為非空字串。');
      }
      id = expense.id.trim();
    } else {
      id = generateId();
    }

    const expenses = readStorage();
    if (expenses.some(function (item) { return item.id === id; })) {
      throw new Error(`已存在相同的支出紀錄 ID：${id}`);
    }

    const newRecord = {
      id: id,
      amount: amount,
      category: category,
      note: note,
      date: date,
    };

    // 新紀錄置於陣列前端，使同日期紀錄於穩定排序時自然呈現「最新建立在前」
    const updated = [newRecord].concat(expenses);
    writeStorage(updated);

    return cloneExpense(newRecord);
  }

  /**
   * 依 ID 刪除指定支出紀錄
   * @param {string} id
   * @returns {boolean} 成功刪除回傳 true，找不到對應紀錄回傳 false
   */
  function deleteExpense(id) {
    if (typeof id !== 'string' || id.trim() === '') {
      return false;
    }
    const targetId = id.trim();
    const expenses = readStorage();
    const filtered = expenses.filter(function (item) {
      return item.id !== targetId;
    });

    if (filtered.length === expenses.length) {
      return false;
    }

    writeStorage(filtered);
    return true;
  }

  /**
   * 取得本月（或指定年月）總支出金額
   * @param {number} [year]  - 四位數西元年（省略時取當前本地年份）
   * @param {number} [month] - 月份 1–12（省略時取當前本地月份）
   * @returns {number}
   */
  function getMonthlyTotal(year, month) {
    const prefix = resolveYearMonthPrefix(year, month);
    const expenses = readStorage();
    let total = 0;

    for (let i = 0; i < expenses.length; i += 1) {
      if (expenses[i].date.startsWith(prefix)) {
        total += expenses[i].amount;
      }
    }

    return roundAmount(total);
  }

  /**
   * 依類別統計支出總額、筆數與比例
   * @param {Object} [options]                  - 選填篩選條件（省略時統計全部紀錄）
   * @param {boolean} [options.currentMonthOnly] - 設為 true 時僅統計當前本地月份
   * @param {number} [options.year]             - 指定年份（可單獨或搭配 month 使用）
   * @param {number} [options.month]            - 指定月份 1–12
   * @returns {Object<string, CategoryStat>}
   */
  function getExpenseByCategory(options) {
    let expenses = readStorage();

    if (options !== undefined && options !== null) {
      if (typeof options !== 'object' || Array.isArray(options)) {
        throw new TypeError('getExpenseByCategory 的 options 參數必須為物件。');
      }

      const hasYearOrMonth = options.year !== undefined || options.month !== undefined;
      if (options.currentMonthOnly === true || hasYearOrMonth) {
        const prefix = resolveYearMonthPrefix(options.year, options.month);
        expenses = expenses.filter(function (item) {
          return item.date.startsWith(prefix);
        });
      }
    }

    /** @type {Object<string, CategoryStat>} */
    const stats = {};
    for (let i = 0; i < DEFAULT_CATEGORIES.length; i += 1) {
      stats[DEFAULT_CATEGORIES[i]] = { total: 0, count: 0, percentage: 0 };
    }

    let grandTotal = 0;
    for (let i = 0; i < expenses.length; i += 1) {
      const item = expenses[i];
      if (!Object.prototype.hasOwnProperty.call(stats, item.category)) {
        stats[item.category] = { total: 0, count: 0, percentage: 0 };
      }
      stats[item.category].total = roundAmount(stats[item.category].total + item.amount);
      stats[item.category].count += 1;
      grandTotal += item.amount;
    }

    grandTotal = roundAmount(grandTotal);

    const categories = Object.keys(stats);
    for (let i = 0; i < categories.length; i += 1) {
      const cat = categories[i];
      stats[cat].percentage =
        grandTotal > 0 ? roundAmount((stats[cat].total / grandTotal) * 100) : 0;
    }

    return stats;
  }

  // ---------------------------------------------------------------------------
  // 匯出與全域掛載
  // ---------------------------------------------------------------------------

  const ExpenseData = Object.freeze({
    STORAGE_KEY: STORAGE_KEY,
    DEFAULT_CATEGORIES: DEFAULT_CATEGORIES,
    addExpense: addExpense,
    deleteExpense: deleteExpense,
    getExpense: getExpense,
    getMonthlyTotal: getMonthlyTotal,
    getExpenseByCategory: getExpenseByCategory,
  });

  if (typeof globalScope !== 'undefined' && globalScope) {
    globalScope.ExpenseData = ExpenseData;
    globalScope.addExpense = addExpense;
    globalScope.deleteExpense = deleteExpense;
    globalScope.getExpense = getExpense;
    globalScope.getMonthlyTotal = getMonthlyTotal;
    globalScope.getExpenseByCategory = getExpenseByCategory;
  }

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = ExpenseData;
  }
})(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : this);
