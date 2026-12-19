/**
 * ============================================================================
 * 個人記帳本 — 純 UI 視圖層 (ExpenseUI)
 * ============================================================================
 * 職責：
 *   1. DOM 渲染（本月總支出卡片、SVG 支出比例表、支出紀錄清單、空狀態、Toast）
 *   2. 表單 UI 驗證與輸入狀態管理
 *   3. 刪除確認對話框互動
 *   4. 透過回呼 (callbacks) 將使用者意圖傳遞給外部資料層
 *
 * 注意：此模組不包含任何資料持久化（localStorage / IndexedDB / API）邏輯。
 * 後續資料管理 Agent 僅需呼叫 `ExpenseUI.init(handlers)` 與 `ExpenseUI.render(state)`。
 *
 * @typedef {'飲食' | '交通' | '娛樂' | '購物' | '其他'} ExpenseCategory
 *
 * @typedef {Object} ExpenseRecord
 * @property {string} id                 - 唯一識別碼
 * @property {number} amount             - 支出金額（正數）
 * @property {ExpenseCategory} category  - 支出類別
 * @property {string} note               - 備註文字（可為空字串）
 * @property {string} date               - 本地日期字串 'YYYY-MM-DD'
 */
(function initExpenseUIModule(global) {
  'use strict';

  const CATEGORIES = Object.freeze(['飲食', '交通', '娛樂', '購物', '其他']);

  const CATEGORY_META = Object.freeze({
    飲食: {
      color: '#f97316',
      cssColor: 'var(--cat-food)',
      cssBg: 'var(--cat-food-bg)',
      svg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 2v7c0 1.1.9 2 2 2h4a2 2 0 0 0 2-2V2"/><path d="M7 2v20"/><path d="M21 15V2v0a5 5 0 0 0-5 5v6c0 1.1.9 2 2 2h3Zm0 0v7"/></svg>',
    },
    交通: {
      color: '#3b82f6',
      cssColor: 'var(--cat-transport)',
      cssBg: 'var(--cat-transport-bg)',
      svg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M19 17h2c.6 0 1-.4 1-1v-3c0-.9-.7-1.7-1.5-1.9C18.7 10.6 16 10 16 10s-1.3-1.4-2.2-2.3c-.5-.4-1.1-.7-1.8-.7H5c-.6 0-1.1.4-1.4.9l-1.4 2.9A3.7 3.7 0 0 0 2 12v4c0 .6.4 1 1 1h2"/><circle cx="7" cy="17" r="2"/><path d="M9 17h6"/><circle cx="17" cy="17" r="2"/></svg>',
    },
    娛樂: {
      color: '#8b5cf6',
      cssColor: 'var(--cat-entertainment)',
      cssBg: 'var(--cat-entertainment-bg)',
      svg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 9a3 3 0 0 1 0 6v2a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-2a3 3 0 0 1 0-6V7a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2Z"/><path d="M13 5v2"/><path d="M13 17v2"/><path d="M13 11v2"/></svg>',
    },
    購物: {
      color: '#ec4899',
      cssColor: 'var(--cat-shopping)',
      cssBg: 'var(--cat-shopping-bg)',
      svg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z"/><path d="M3 6h18"/><path d="M16 10a4 4 0 0 1-8 0"/></svg>',
    },
    其他: {
      color: '#64748b',
      cssColor: 'var(--cat-other)',
      cssBg: 'var(--cat-other-bg)',
      svg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12.586 2.586A2 2 0 0 0 11.172 2H4a2 2 0 0 0-2 2v7.172a2 2 0 0 0 .586 1.414l8.704 8.704a2.426 2.426 0 0 0 3.42 0l6.58-6.58a2.426 2.426 0 0 0 0-3.42z"/><circle cx="7.5" cy="7.5" r=".5" fill="currentColor"/></svg>',
    },
  });

  const DONUT_RADIUS = 66;
  const DONUT_CIRCUMFERENCE = 2 * Math.PI * DONUT_RADIUS;
  const SVG_NS = 'http://www.w3.org/2000/svg';

  const currencyFormatter = new Intl.NumberFormat('zh-TW', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  });

  /** 內部 DOM 參照與 UI 暫存狀態（非持久化資料） */
  let dom = null;
  let callbacks = {
    onAddExpense: null,
    onDeleteExpense: null,
    onFilterChange: null,
  };
  let lastRenderState = {
    expenses: [],
    currentMonth: '',
    activeCategory: '全部',
  };
  let pendingDeleteId = null;
  let speechRecognition = null;
  let isVoiceListening = false;
  let hasFinalVoiceResult = false;
  let voiceErrorOccurred = false;
  let isLocalSpeechAvailable = false;

  const CATEGORY_KEYWORDS = Object.freeze([
    {
      category: '飲食',
      pattern: /(飲食|早餐|午餐|晚餐|宵夜|便當|餐盒|火鍋|拉麵|壽司|披薩|炸雞|漢堡|咖啡|拿鐵|飲料|奶茶|手搖|茶飲|蛋糕|麵包|點心|水果|零食|外送|餐廳|聚餐|吃飯|吃麵|吃東西|超商|食物)/i,
    },
    {
      category: '交通',
      pattern: /(交通|捷運|公車|高鐵|台鐵|火車|計程車|uber|加油|油錢|停車|月票|悠遊卡|一卡通|機票|車資|客運|過路費|搭車|坐車|騎車|車票|youbike|腳踏車)/i,
    },
    {
      category: '娛樂',
      pattern: /(娛樂|電影|ktv|唱歌|遊戲|展覽|演唱會|旅遊|門票|訂閱|netflix|spotify|桌遊|健身|運動|酒吧|球賽|漫畫|小說|音樂|爆米花)/i,
    },
    {
      category: '購物',
      pattern: /(購物|衣服|外套|鞋子|褲子|包包|網購|蝦皮|momo|化妝品|保養品|3c|耳機|手機|禮物|家電|百貨|賣場|超市|買了|購買|採買)/i,
    },
    {
      category: '其他',
      pattern: /(其他|水電|房租|電話費|網路費|醫療|看醫生|掛號|買藥|文具|日用品|生活用品|剪頭髮|理髮|捐款|保險|稅金|維修|運費)/i,
    },
  ]);

  /* ------------------------------------------------------------------------
   * 日期與格式化工具
   * ------------------------------------------------------------------------ */
  function formatLocalISO(dateObj) {
    const year = dateObj.getFullYear();
    const month = String(dateObj.getMonth() + 1).padStart(2, '0');
    const day = String(dateObj.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }

  function getTodayISO() {
    return formatLocalISO(new Date());
  }

  function getOffsetDateISO(daysDelta) {
    const d = new Date();
    d.setDate(d.getDate() + daysDelta);
    return formatLocalISO(d);
  }

  function getCurrentMonthKey() {
    return getTodayISO().slice(0, 7);
  }

  function formatMonthLabel(monthKey) {
    const parts = String(monthKey || getCurrentMonthKey()).split('-');
    if (parts.length !== 2) return monthKey;
    return `${parts[0]} 年 ${Number(parts[1])} 月`;
  }

  function formatCurrency(amount) {
    const safeNumber = Number.isFinite(amount) ? amount : 0;
    return `NT$ ${currencyFormatter.format(safeNumber)}`;
  }

  function formatDisplayDate(isoDate) {
    if (!isoDate || !/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) {
      return isoDate || '未指定日期';
    }
    const [year, month, day] = isoDate.split('-').map(Number);
    const today = getTodayISO();
    if (isoDate === today) {
      return `今天 (${month}/${day})`;
    }
    return `${year}/${String(month).padStart(2, '0')}/${String(day).padStart(2, '0')}`;
  }

  function formatPercent(value) {
    if (value <= 0) return '0%';
    if (value > 0 && value < 0.1) return '<0.1%';
    const rounded = Math.round(value * 10) / 10;
    return Number.isInteger(rounded) ? `${rounded}%` : `${rounded.toFixed(1)}%`;
  }

  /* ------------------------------------------------------------------------
   * DOM 查詢與初始化
   * ------------------------------------------------------------------------ */
  function queryDom() {
    return {
      currentMonthLabel: document.getElementById('current-month-label'),
      monthlyTotal: document.getElementById('monthly-total'),
      monthlyCount: document.getElementById('monthly-count'),
      topCategory: document.getElementById('top-category'),
      donutSegments: document.getElementById('donut-segments'),
      donutTotal: document.getElementById('donut-total'),
      breakdownList: document.getElementById('breakdown-list'),
      breakdownTemplate: document.getElementById('breakdown-item-template'),
      expenseForm: document.getElementById('expense-form'),
      amountInput: document.getElementById('expense-amount'),
      amountWrapper: document.getElementById('amount-input-wrapper'),
      amountError: document.getElementById('amount-error'),
      dateInput: document.getElementById('expense-date'),
      dateError: document.getElementById('date-error'),
      noteInput: document.getElementById('expense-note'),
      noteCharCount: document.getElementById('note-char-count'),
      voiceBtn: document.getElementById('voice-input-btn'),
      voiceBtnLabel: document.getElementById('voice-btn-label'),
      voicePanel: document.getElementById('voice-panel'),
      voiceStatusText: document.getElementById('voice-status-text'),
      voiceTranscript: document.getElementById('voice-transcript'),
      voiceParsedChips: document.getElementById('voice-parsed-chips'),
      voiceTip: document.getElementById('voice-tip'),
      voiceDismissBtn: document.getElementById('voice-dismiss-btn'),
      voiceFallback: document.getElementById('voice-fallback'),
      voiceFallbackInput: document.getElementById('voice-fallback-input'),
      voiceParseBtn: document.getElementById('voice-parse-btn'),
      voiceSampleList: document.getElementById('voice-sample-list'),
      voiceRetryBtn: document.getElementById('voice-retry-btn'),
      filterBar: document.getElementById('category-filter-bar'),
      recordsCountPill: document.getElementById('records-count-pill'),
      expenseList: document.getElementById('expense-list'),
      expenseTemplate: document.getElementById('expense-item-template'),
      emptyState: document.getElementById('empty-state'),
      emptyTitle: document.getElementById('empty-title'),
      emptyDesc: document.getElementById('empty-desc'),
      deleteDialog: document.getElementById('delete-dialog'),
      deleteDialogPreview: document.getElementById('delete-dialog-preview'),
      dialogCancelBtn: document.getElementById('dialog-cancel-btn'),
      dialogConfirmBtn: document.getElementById('dialog-confirm-btn'),
      toastRegion: document.getElementById('toast-region'),
    };
  }

  function setFieldError(errorEl, controlEl, message) {
    if (!errorEl || !controlEl) return;
    if (message) {
      errorEl.textContent = message;
      errorEl.classList.add('is-visible');
      controlEl.classList.add('is-invalid');
    } else {
      errorEl.textContent = '';
      errorEl.classList.remove('is-visible');
      controlEl.classList.remove('is-invalid');
    }
  }

  function updateNoteCounter() {
    if (!dom.noteInput || !dom.noteCharCount) return;
    dom.noteCharCount.textContent = `${dom.noteInput.value.length}/60`;
  }

  function validateForm() {
    let isValid = true;
    const rawAmount = dom.amountInput.value.trim();
    const parsedAmount = Number(rawAmount);

    if (!rawAmount || !Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setFieldError(dom.amountError, dom.amountWrapper, '請輸入大於 0 的金額');
      isValid = false;
    } else if (parsedAmount > 999999999) {
      setFieldError(dom.amountError, dom.amountWrapper, '金額超出可輸入上限');
      isValid = false;
    } else {
      setFieldError(dom.amountError, dom.amountWrapper, '');
    }

    const dateValue = dom.dateInput.value.trim();
    if (!dateValue) {
      setFieldError(dom.dateError, dom.dateInput, '請選擇支出日期');
      isValid = false;
    } else {
      setFieldError(dom.dateError, dom.dateInput, '');
    }

    const checkedCategory = dom.expenseForm.querySelector('input[name="category"]:checked');
    const category = checkedCategory && CATEGORIES.includes(checkedCategory.value)
      ? checkedCategory.value
      : '飲食';

    if (!isValid) {
      if (dom.amountWrapper.classList.contains('is-invalid')) {
        dom.amountInput.focus();
      } else {
        dom.dateInput.focus();
      }
      return null;
    }

    return {
      amount: Math.round(parsedAmount * 100) / 100,
      category,
      note: dom.noteInput.value.trim(),
      date: dateValue,
    };
  }

  /* ------------------------------------------------------------------------
   * 語音記帳：中文語句解析與 Web Speech API 控制
   * ------------------------------------------------------------------------ */
  function parseChineseNumber(raw) {
    if (!raw) return null;
    const digitMap = {
      零: 0, 〇: 0, 一: 1, 二: 2, 兩: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9,
    };
    const unitMap = { 十: 10, 百: 100, 千: 1000, 萬: 10000 };

    let total = 0;
    let section = 0;
    let currentDigit = 0;
    let lastUnit = 0;
    let sawZero = false;
    let hasDigit = false;

    for (const ch of raw) {
      if (ch in digitMap) {
        const val = digitMap[ch];
        if (val === 0) {
          sawZero = true;
        } else {
          currentDigit = val;
          hasDigit = true;
        }
      } else if (ch in unitMap) {
        const unit = unitMap[ch];
        if (unit === 10000) {
          section = (section + (currentDigit || (section === 0 && !hasDigit ? 1 : 0))) * 10000;
          total += section;
          section = 0;
          currentDigit = 0;
          lastUnit = 10000;
          sawZero = false;
          hasDigit = true;
        } else {
          const factor = currentDigit || (unit === 10 && section === 0 && !sawZero ? 1 : 0);
          section += factor * unit;
          currentDigit = 0;
          lastUnit = unit;
          sawZero = false;
          hasDigit = true;
        }
      }
    }

    // 處理台灣口語省略末位單位（如「兩百五」= 250、「一千二」= 1200）
    if (currentDigit > 0) {
      if (!sawZero && lastUnit >= 100) {
        section += currentDigit * (lastUnit / 10);
      } else {
        section += currentDigit;
      }
    }

    const result = total + section;
    return hasDigit && result > 0 ? result : null;
  }

  /**
   * 將自然語言語音文字解析為記帳欄位
   * @param {string} transcript
   * @returns {{ amount: number|null, category: ExpenseCategory|null, date: string|null, note: string, raw: string }}
   */
  function parseVoiceTranscript(transcript) {
    const raw = String(transcript || '').trim();
    if (!raw) {
      return { amount: null, category: null, date: null, note: '', raw: '' };
    }

    let working = raw;
    let date = null;

    // 1. 解析日期關鍵字
    const fullDateMatch = working.match(/(?:(\d{4})\s*年\s*)?(\d{1,2})\s*[月/]\s*(\d{1,2})\s*[日號]?/);
    if (fullDateMatch) {
      const now = new Date();
      const year = fullDateMatch[1] ? Number(fullDateMatch[1]) : now.getFullYear();
      const month = Number(fullDateMatch[2]);
      const day = Number(fullDateMatch[3]);
      if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
        date = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
        working = working.replace(fullDateMatch[0], ' ');
      }
    } else if (/大前天/.test(working)) {
      date = getOffsetDateISO(-3);
      working = working.replace(/大前天/g, ' ');
    } else if (/前天/.test(working)) {
      date = getOffsetDateISO(-2);
      working = working.replace(/前天/g, ' ');
    } else if (/昨[天日]/.test(working)) {
      date = getOffsetDateISO(-1);
      working = working.replace(/昨[天日]/g, ' ');
    } else if (/今[天日]/.test(working)) {
      date = getTodayISO();
      working = working.replace(/今[天日]/g, ' ');
    }

    // 2. 解析金額（優先匹配阿拉伯數字，其次中文數字）
    let amount = null;
    const arabicMatch = working.match(
      /(?:NT\$|\$|新台幣|台幣)?\s*(\d{1,3}(?:,\d{3})+|\d+(?:\.\d{1,2})?)\s*(?:塊錢|塊|元|圓|台幣|新台幣)?/i
    );
    if (arabicMatch) {
      const parsed = Number(arabicMatch[1].replace(/,/g, ''));
      if (Number.isFinite(parsed) && parsed > 0 && parsed <= 999999999) {
        amount = Math.round(parsed * 100) / 100;
        working = working.replace(arabicMatch[0], ' ');
      }
    } else {
      const chineseMatch = working.match(
        /([零〇一二兩三四五六七八九十百千萬]+)\s*(?:塊錢|塊|元|圓)/
      ) || working.match(
        /(?:花了|花費|消費了|消費|付了|支出了|支出)\s*([零〇一二兩三四五六七八九十百千萬]+)/
      ) || working.match(
        /([零〇一二兩三四五六七八九]*[十百千萬][零〇一二兩三四五六七八九十百千萬]*)\s*$/
      );
      if (chineseMatch) {
        const parsed = parseChineseNumber(chineseMatch[1]);
        if (parsed !== null && parsed <= 999999999) {
          amount = parsed;
          working = working.replace(chineseMatch[0], ' ');
        }
      }
    }

    // 3. 推斷支出類別（先看明確類別名，再比對生活關鍵字）
    let category = null;
    for (const cat of CATEGORIES) {
      if (raw.includes(cat)) {
        category = cat;
        break;
      }
    }
    if (!category) {
      for (const rule of CATEGORY_KEYWORDS) {
        if (rule.pattern.test(raw)) {
          category = rule.category;
          break;
        }
      }
    }

    // 4. 清理剩餘文字作為備註
    let note = working
      .replace(/(?:花了|花費|消費了|消費|支出了|支出|付了|付錢|共計|總共|金額|大約|大概|一筆)/g, ' ')
      .replace(/[，,。！!？?：:、；;]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();

    // 若備註開頭只是重複類別名稱且後面還有更具體的項目，移除開頭重複詞
    if (category && note.startsWith(`${category} `) && note.length > category.length + 1) {
      note = note.slice(category.length).trim();
    }

    note = note.slice(0, 60);

    return { amount, category, date, note, raw };
  }

  function flashFilledControl(el) {
    if (!el) return;
    el.classList.remove('is-voice-filled');
    // 觸發重排讓重複填入也能重播高亮動畫
    void el.offsetWidth;
    el.classList.add('is-voice-filled');
  }

  function setVoicePanelState({
    mode,
    status,
    transcript = '',
    isInterim = false,
    chips = [],
    tip = '',
    showFallback = false,
  }) {
    if (!dom || !dom.voicePanel) return;

    dom.voicePanel.hidden = false;
    dom.voicePanel.classList.remove('is-listening', 'is-success', 'is-error', 'is-fallback');
    if (mode === 'listening') dom.voicePanel.classList.add('is-listening');
    if (mode === 'success') dom.voicePanel.classList.add('is-success');
    if (mode === 'error') dom.voicePanel.classList.add('is-error');
    if (mode === 'fallback') dom.voicePanel.classList.add('is-fallback');

    dom.voiceStatusText.textContent = status;
    dom.voiceTranscript.textContent = transcript;
    dom.voiceTranscript.classList.toggle('is-interim', isInterim);
    dom.voiceTip.textContent = tip;

    dom.voiceParsedChips.replaceChildren();
    if (chips.length > 0) {
      chips.forEach(({ label, value }) => {
        const chip = document.createElement('span');
        chip.className = 'voice-chip';

        const labelEl = document.createElement('span');
        labelEl.className = 'voice-chip-label';
        labelEl.textContent = label;

        const valueEl = document.createElement('span');
        valueEl.textContent = value;

        chip.append(labelEl, valueEl);
        dom.voiceParsedChips.appendChild(chip);
      });
      dom.voiceParsedChips.hidden = false;
    } else {
      dom.voiceParsedChips.hidden = true;
    }

    if (dom.voiceFallback) {
      dom.voiceFallback.hidden = !showFallback;
      if (showFallback && dom.voiceFallbackInput) {
        dom.voiceFallbackInput.focus();
      }
    }
  }

  function setVoiceButtonListening(listening) {
    isVoiceListening = listening;
    if (!dom || !dom.voiceBtn) return;
    dom.voiceBtn.classList.toggle('is-listening', listening);
    dom.voiceBtn.setAttribute('aria-pressed', String(listening));
    dom.voiceBtnLabel.textContent = listening ? '停止收音' : '語音記帳';
  }

  function hideVoicePanel() {
    if (isVoiceListening && speechRecognition) {
      speechRecognition.abort();
    }
    if (dom && dom.voicePanel) {
      dom.voicePanel.hidden = true;
    }
  }

  /**
   * 將語音文字解析並自動預填至新增支出表單
   * @param {string} transcript
   */
  function applyVoiceTranscript(transcript) {
    if (!dom) dom = queryDom();
    const parsed = parseVoiceTranscript(transcript);
    const chips = [];

    if (parsed.amount !== null) {
      dom.amountInput.value = String(parsed.amount);
      setFieldError(dom.amountError, dom.amountWrapper, '');
      flashFilledControl(dom.amountWrapper);
      chips.push({ label: '金額', value: formatCurrency(parsed.amount) });
    }

    if (parsed.category) {
      const radio = dom.expenseForm.querySelector(`input[name="category"][value="${parsed.category}"]`);
      if (radio) {
        radio.checked = true;
        flashFilledControl(radio.nextElementSibling);
      }
      chips.push({ label: '類別', value: parsed.category });
    }

    if (parsed.date) {
      dom.dateInput.value = parsed.date;
      setFieldError(dom.dateError, dom.dateInput, '');
      flashFilledControl(dom.dateInput);
      chips.push({ label: '日期', value: formatDisplayDate(parsed.date) });
    }

    if (parsed.note) {
      dom.noteInput.value = parsed.note;
      updateNoteCounter();
      flashFilledControl(dom.noteInput);
      chips.push({ label: '備註', value: parsed.note });
    }

    if (chips.length > 0) {
      const missingAmountTip = parsed.amount === null
        ? '未偵測到金額，請補填金額後再送出。'
        : '請確認下方表單內容，沒問題即可點擊「新增支出」。';
      setVoicePanelState({
        mode: 'success',
        status: '語音辨識完成，已預填表單',
        transcript: `「${parsed.raw}」`,
        chips,
        tip: missingAmountTip,
      });
    } else {
      setVoicePanelState({
        mode: 'error',
        status: '無法解析出記帳欄位',
        transcript: parsed.raw ? `「${parsed.raw}」` : '',
        tip: '請試著包含金額與項目，例如：「午餐便當 120 元」或「搭捷運 35 塊」。',
      });
    }

    return parsed;
  }

  function mapSpeechError(errorCode) {
    switch (errorCode) {
      case 'not-allowed':
      case 'service-not-allowed':
        return '無法存取麥克風，請在瀏覽器網址列允許麥克風權限後再試一次。';
      case 'audio-capture':
        return '找不到可用的麥克風裝置，請確認收音設備已連接。';
      case 'no-speech':
        return '沒有偵測到語音輸入，請靠近麥克風再試一次。';
      case 'network':
        return '目前瀏覽器無法連線至雲端語音服務（內建瀏覽器或部分 Chromium 核心未內建雲端語音金鑰）。您可直接於下方使用系統聽寫（macOS 按 🎤 或連按兩下 Fn），或改以 Chrome／Safari 開啟。';
      default:
        return '語音辨識發生錯誤，可改用下方系統聽寫／語句輸入或重新嘗試。';
    }
  }

  function showDictationFallback(status, tip) {
    setVoiceButtonListening(false);
    setVoicePanelState({
      mode: 'fallback',
      status,
      tip,
      showFallback: true,
    });
  }

  function cleanupRecognitionInstance() {
    if (!speechRecognition) return;
    speechRecognition.onstart = null;
    speechRecognition.onresult = null;
    speechRecognition.onerror = null;
    speechRecognition.onend = null;
    speechRecognition = null;
  }

  function startSpeechSession(SpeechRecognitionCtor, { preferLocal = false, allowLocalRetry = true } = {}) {
    cleanupRecognitionInstance();

    const recognition = new SpeechRecognitionCtor();
    recognition.lang = 'zh-TW';
    recognition.interimResults = true;
    recognition.continuous = false;
    recognition.maxAlternatives = 1;

    const supportsProcessLocally = 'processLocally' in recognition;
    if (preferLocal && supportsProcessLocally) {
      recognition.processLocally = true;
    }

    speechRecognition = recognition;
    hasFinalVoiceResult = false;
    voiceErrorOccurred = false;

    recognition.onstart = () => {
      if (speechRecognition !== recognition) return;
      setVoiceButtonListening(true);
      setVoicePanelState({
        mode: 'listening',
        status: preferLocal ? '正在離線聆聽中…' : '正在聆聽中…',
        transcript: '',
        tip: '請說出消費內容，例如：「午餐便當 120 元」或「昨天搭捷運 45 塊」',
      });
    };

    recognition.onresult = (event) => {
      if (speechRecognition !== recognition) return;
      let interimText = '';
      let finalText = '';

      for (let i = event.resultIndex; i < event.results.length; i += 1) {
        const piece = event.results[i][0] ? event.results[i][0].transcript : '';
        if (event.results[i].isFinal) {
          finalText += piece;
        } else {
          interimText += piece;
        }
      }

      if (finalText.trim()) {
        hasFinalVoiceResult = true;
        applyVoiceTranscript(finalText.trim());
      } else if (interimText.trim()) {
        setVoicePanelState({
          mode: 'listening',
          status: '正在辨識語音…',
          transcript: `「${interimText.trim()}」`,
          isInterim: true,
          tip: '說完後會自動填入表單',
        });
      }
    };

    recognition.onerror = (event) => {
      if (speechRecognition !== recognition) return;
      voiceErrorOccurred = true;

      if (event.error === 'aborted') {
        setVoiceButtonListening(false);
        return;
      }

      // 若雲端辨識出現 network 錯誤且瀏覽器支援本機離線辨識，先自動改試一次離線模式
      if (event.error === 'network' && !preferLocal && allowLocalRetry && supportsProcessLocally) {
        try {
          recognition.abort();
        } catch (_ignored) {
          // ignore
        }
        startSpeechSession(SpeechRecognitionCtor, { preferLocal: true, allowLocalRetry: false });
        return;
      }

      // 雲端語音不可用或語言包缺失時，平滑切換至系統聽寫／語句快速解析模式
      if (event.error === 'network' || event.error === 'language-not-supported' || event.error === 'service-not-allowed') {
        showDictationFallback('已切換至系統聽寫／快速語句模式', mapSpeechError('network'));
        return;
      }

      setVoiceButtonListening(false);
      setVoicePanelState({
        mode: 'error',
        status: '語音輸入未完成',
        tip: mapSpeechError(event.error),
        showFallback: true,
      });
    };

    recognition.onend = () => {
      if (speechRecognition !== recognition) return;
      setVoiceButtonListening(false);
      cleanupRecognitionInstance();
      if (!hasFinalVoiceResult && !voiceErrorOccurred && dom && !dom.voicePanel.hidden) {
        setVoicePanelState({
          mode: 'error',
          status: '已停止收音',
          tip: '未收到完整語音內容，點擊「語音記帳」再試一次，或使用下方系統聽寫輸入。',
          showFallback: true,
        });
      }
    };

    try {
      recognition.start();
    } catch (_err) {
      cleanupRecognitionInstance();
      showDictationFallback(
        '無法啟動麥克風辨識',
        '請稍候再試，或直接使用下方系統聽寫（macOS 按 🎤／連按兩下 Fn）輸入。'
      );
    }
  }

  function toggleVoiceRecognition() {
    if (isVoiceListening && speechRecognition) {
      speechRecognition.stop();
      return;
    }

    const SpeechRecognitionCtor = global.SpeechRecognition || global.webkitSpeechRecognition;
    if (!SpeechRecognitionCtor) {
      showDictationFallback(
        '此瀏覽器不支援原生語音辨識',
        '您可以直接於下方輸入框使用系統聽寫（macOS 按 🎤 或連按兩下 Fn），或改以 Chrome／Safari 開啟。'
      );
      return;
    }

    if (global.isSecureContext === false) {
      showDictationFallback(
        '目前連線環境不支援直接存取麥克風',
        '請透過 localhost 或 HTTPS 開啟頁面，或直接使用下方系統聽寫／語句輸入。'
      );
      return;
    }

    startSpeechSession(SpeechRecognitionCtor, {
      preferLocal: isLocalSpeechAvailable,
      allowLocalRetry: !isLocalSpeechAvailable,
    });
  }

  function handleFallbackParse() {
    if (!dom || !dom.voiceFallbackInput) return;
    const text = dom.voiceFallbackInput.value.trim();
    if (!text) {
      dom.voiceFallbackInput.focus();
      return;
    }
    const parsed = applyVoiceTranscript(text);
    if (parsed.amount !== null || parsed.category || parsed.note) {
      dom.voiceFallbackInput.value = '';
    }
  }

  /* ------------------------------------------------------------------------
   * 刪除確認對話框互動
   * ------------------------------------------------------------------------ */
  function openDeleteDialog(expense) {
    pendingDeleteId = expense.id;
    dom.deleteDialogPreview.replaceChildren();

    const labelSpan = document.createElement('span');
    labelSpan.className = 'dialog-preview-label';
    labelSpan.textContent = `${expense.category} · ${expense.note || expense.category}`;

    const amountSpan = document.createElement('span');
    amountSpan.className = 'dialog-preview-amount';
    amountSpan.textContent = formatCurrency(expense.amount);

    dom.deleteDialogPreview.append(labelSpan, amountSpan);

    if (typeof dom.deleteDialog.showModal === 'function') {
      dom.deleteDialog.showModal();
    } else {
      // 舊瀏覽器降級方案
      if (window.confirm(`確定要刪除「${expense.note || expense.category}（${formatCurrency(expense.amount)}）」嗎？`)) {
        confirmPendingDelete();
      } else {
        pendingDeleteId = null;
      }
    }
  }

  function closeDeleteDialog() {
    pendingDeleteId = null;
    if (dom.deleteDialog.open) {
      dom.deleteDialog.close();
    }
  }

  function confirmPendingDelete() {
    if (!pendingDeleteId) return;
    const idToDelete = pendingDeleteId;
    closeDeleteDialog();
    if (typeof callbacks.onDeleteExpense === 'function') {
      callbacks.onDeleteExpense(idToDelete);
    }
  }

  /* ------------------------------------------------------------------------
   * 畫面渲染邏輯
   * ------------------------------------------------------------------------ */
  function computeMonthlyStats(expenses, monthKey) {
    const monthlyExpenses = expenses.filter(
      (item) => typeof item.date === 'string' && item.date.startsWith(monthKey)
    );

    const totalsByCategory = {};
    const countsByCategory = {};
    CATEGORIES.forEach((cat) => {
      totalsByCategory[cat] = 0;
      countsByCategory[cat] = 0;
    });

    let totalAmount = 0;
    monthlyExpenses.forEach((item) => {
      const cat = CATEGORIES.includes(item.category) ? item.category : '其他';
      const amt = Number(item.amount) || 0;
      totalsByCategory[cat] += amt;
      countsByCategory[cat] += 1;
      totalAmount += amt;
    });

    const breakdown = CATEGORIES.map((cat) => {
      const amount = Math.round(totalsByCategory[cat] * 100) / 100;
      const percentage = totalAmount > 0 ? (amount / totalAmount) * 100 : 0;
      return {
        category: cat,
        amount,
        count: countsByCategory[cat],
        percentage,
      };
    });

    // 找出最高消費類別
    let topCategory = null;
    breakdown.forEach((entry) => {
      if (entry.amount > 0 && (!topCategory || entry.amount > topCategory.amount)) {
        topCategory = entry;
      }
    });

    return {
      totalAmount: Math.round(totalAmount * 100) / 100,
      count: monthlyExpenses.length,
      topCategory,
      breakdown,
    };
  }

  function renderSummary(stats, monthKey) {
    dom.currentMonthLabel.textContent = formatMonthLabel(monthKey);
    dom.monthlyTotal.textContent = formatCurrency(stats.totalAmount);
    dom.monthlyCount.textContent = `${stats.count} 筆`;
    dom.topCategory.textContent = stats.topCategory
      ? `${stats.topCategory.category} (${formatPercent(stats.topCategory.percentage)})`
      : '尚無資料';
  }

  function renderDonutAndBreakdown(stats) {
    dom.donutTotal.textContent = formatCurrency(stats.totalAmount);

    // 1. 渲染 SVG 甜甜圈區段
    const activeSegments = stats.breakdown
      .filter((entry) => entry.amount > 0)
      .sort((a, b) => b.amount - a.amount);

    const svgFragment = document.createDocumentFragment();
    let offsetAccumulator = 0;
    const gap = activeSegments.length > 1 ? 2.5 : 0;

    activeSegments.forEach((entry) => {
      const meta = CATEGORY_META[entry.category] || CATEGORY_META['其他'];
      const rawLength = (entry.amount / stats.totalAmount) * DONUT_CIRCUMFERENCE;
      const visibleLength = Math.max(rawLength - gap, 1);

      const circle = document.createElementNS(SVG_NS, 'circle');
      circle.setAttribute('class', 'donut-segment');
      circle.setAttribute('cx', '90');
      circle.setAttribute('cy', '90');
      circle.setAttribute('r', String(DONUT_RADIUS));
      circle.setAttribute('stroke', meta.color);
      circle.setAttribute(
        'stroke-dasharray',
        `${visibleLength.toFixed(2)} ${(DONUT_CIRCUMFERENCE - visibleLength).toFixed(2)}`
      );
      circle.setAttribute('stroke-dashoffset', (-offsetAccumulator).toFixed(2));
      circle.setAttribute('aria-label', `${entry.category} ${formatPercent(entry.percentage)}`);

      svgFragment.appendChild(circle);
      offsetAccumulator += rawLength;
    });

    dom.donutSegments.replaceChildren(svgFragment);

    // 2. 渲染各類別比例明細清單（有支出者依金額降冪排前，無支出者依預設順序排後）
    const orderedBreakdown = [...stats.breakdown].sort((a, b) => {
      if (b.amount !== a.amount) return b.amount - a.amount;
      return CATEGORIES.indexOf(a.category) - CATEGORIES.indexOf(b.category);
    });

    const listFragment = document.createDocumentFragment();
    orderedBreakdown.forEach((entry) => {
      const meta = CATEGORY_META[entry.category] || CATEGORY_META['其他'];
      const node = dom.breakdownTemplate.content.cloneNode(true);
      const itemEl = node.querySelector('.breakdown-item');

      itemEl.style.setProperty('--cat-color', meta.cssColor);
      node.querySelector('.breakdown-name').textContent = entry.category;
      node.querySelector('.breakdown-count').textContent = `${entry.count} 筆`;
      node.querySelector('.breakdown-amount').textContent = formatCurrency(entry.amount);
      node.querySelector('.breakdown-percent').textContent = formatPercent(entry.percentage);
      node.querySelector('.progress-fill').style.width = `${Math.min(entry.percentage, 100).toFixed(2)}%`;

      listFragment.appendChild(node);
    });

    dom.breakdownList.replaceChildren(listFragment);
  }

  function renderFilterPills(activeCategory) {
    const buttons = dom.filterBar.querySelectorAll('.filter-pill');
    buttons.forEach((btn) => {
      const isActive = btn.dataset.category === activeCategory;
      btn.classList.toggle('is-active', isActive);
      btn.setAttribute('aria-pressed', String(isActive));
    });
  }

  function renderExpenseList(expenses, monthKey, activeCategory) {
    const filtered = activeCategory === '全部'
      ? expenses
      : expenses.filter((item) => item.category === activeCategory);

    // 依日期新到舊排序（同日保留傳入順序）
    const sorted = filtered
      .map((item, idx) => ({ item, idx }))
      .sort((a, b) => {
        const dateCmp = String(b.item.date || '').localeCompare(String(a.item.date || ''));
        return dateCmp !== 0 ? dateCmp : a.idx - b.idx;
      })
      .map((entry) => entry.item);

    dom.recordsCountPill.textContent = `${sorted.length} 筆`;

    if (sorted.length === 0) {
      dom.expenseList.replaceChildren();
      dom.emptyState.hidden = false;
      if (expenses.length === 0) {
        dom.emptyTitle.textContent = '目前還沒有支出紀錄';
        dom.emptyDesc.textContent = '從左側表單新增第一筆消費，立即開始追蹤你的支出比例。';
      } else {
        dom.emptyTitle.textContent = `「${activeCategory}」類別尚無紀錄`;
        dom.emptyDesc.textContent = '切換其他類別或新增一筆該類別的支出紀錄。';
      }
      return;
    }

    dom.emptyState.hidden = true;
    const fragment = document.createDocumentFragment();

    sorted.forEach((expense) => {
      const meta = CATEGORY_META[expense.category] || CATEGORY_META['其他'];
      const node = dom.expenseTemplate.content.cloneNode(true);
      const li = node.querySelector('.expense-item');

      li.dataset.id = expense.id;
      li.style.setProperty('--cat-color', meta.cssColor);
      li.style.setProperty('--cat-bg', meta.cssBg);

      // 圖示使用內建靜態常數 SVG
      node.querySelector('.expense-icon').innerHTML = meta.svg;
      node.querySelector('.expense-note').textContent = expense.note || expense.category;

      const monthTag = node.querySelector('.expense-month-tag');
      const isCurrentMonth = typeof expense.date === 'string' && expense.date.startsWith(monthKey);
      monthTag.hidden = isCurrentMonth;

      node.querySelector('.expense-category-tag').textContent = expense.category;
      const timeEl = node.querySelector('.expense-date');
      timeEl.dateTime = expense.date || '';
      timeEl.textContent = formatDisplayDate(expense.date);

      node.querySelector('.expense-amount').textContent = formatCurrency(expense.amount);

      const deleteBtn = node.querySelector('.btn-icon-delete');
      deleteBtn.dataset.deleteId = expense.id;
      deleteBtn.setAttribute(
        'aria-label',
        `刪除 ${expense.category} ${expense.note || ''} ${formatCurrency(expense.amount)}`
      );

      fragment.appendChild(node);
    });

    dom.expenseList.replaceChildren(fragment);
  }

  /* ------------------------------------------------------------------------
   * 公開 API
   * ------------------------------------------------------------------------ */

  /**
   * 初始化 UI 事件監聽並綁定資料層回呼
   * @param {Object} handlers
   * @param {(input: {amount: number, category: ExpenseCategory, note: string, date: string}) => void} [handlers.onAddExpense]
   * @param {(id: string) => void} [handlers.onDeleteExpense]
   * @param {(category: string) => void} [handlers.onFilterChange]
   */
  function init(handlers = {}) {
    dom = queryDom();
    callbacks = {
      onAddExpense: handlers.onAddExpense || null,
      onDeleteExpense: handlers.onDeleteExpense || null,
      onFilterChange: handlers.onFilterChange || null,
    };

    // 預設填入今日日期
    if (dom.dateInput && !dom.dateInput.value) {
      dom.dateInput.value = getTodayISO();
    }
    updateNoteCounter();

    // 表單送出事件
    dom.expenseForm.addEventListener('submit', (event) => {
      event.preventDefault();
      const payload = validateForm();
      if (!payload) return;

      if (typeof callbacks.onAddExpense === 'function') {
        callbacks.onAddExpense(payload);
      }
    });

    // 即時清除錯誤提示與更新備註字數
    dom.amountInput.addEventListener('input', () => {
      setFieldError(dom.amountError, dom.amountWrapper, '');
    });

    dom.dateInput.addEventListener('change', () => {
      setFieldError(dom.dateError, dom.dateInput, '');
    });

    dom.noteInput.addEventListener('input', updateNoteCounter);

    // 語音記帳按鈕與狀態列關閉
    if (dom.voiceBtn) {
      dom.voiceBtn.addEventListener('click', toggleVoiceRecognition);
    }
    if (dom.voiceDismissBtn) {
      dom.voiceDismissBtn.addEventListener('click', hideVoicePanel);
    }
    if (dom.voiceParseBtn) {
      dom.voiceParseBtn.addEventListener('click', handleFallbackParse);
    }
    if (dom.voiceFallbackInput) {
      dom.voiceFallbackInput.addEventListener('keydown', (event) => {
        if (event.key === 'Enter') {
          event.preventDefault();
          handleFallbackParse();
        }
      });
    }
    if (dom.voiceSampleList) {
      dom.voiceSampleList.addEventListener('click', (event) => {
        const sampleBtn = event.target.closest('[data-sample]');
        if (!sampleBtn) return;
        applyVoiceTranscript(sampleBtn.dataset.sample);
      });
    }
    if (dom.voiceRetryBtn) {
      dom.voiceRetryBtn.addEventListener('click', toggleVoiceRecognition);
    }

    // 背景預檢瀏覽器是否支援 zh-TW 本機離線語音模型，避免點擊時破壞使用者手勢同步呼叫
    const SpeechRecognitionCtor = global.SpeechRecognition || global.webkitSpeechRecognition;
    if (SpeechRecognitionCtor && typeof SpeechRecognitionCtor.available === 'function') {
      SpeechRecognitionCtor.available({ langs: ['zh-TW'], processLocally: true })
        .then((status) => {
          isLocalSpeechAvailable = status === 'available';
        })
        .catch(() => {
          isLocalSpeechAvailable = false;
        });
    }

    // 類別篩選標籤點擊
    dom.filterBar.addEventListener('click', (event) => {
      const btn = event.target.closest('.filter-pill');
      if (!btn) return;
      const nextCategory = btn.dataset.category || '全部';

      if (typeof callbacks.onFilterChange === 'function') {
        callbacks.onFilterChange(nextCategory);
      } else {
        // 若資料層未接管篩選狀態，由 UI 層自行切換目前畫面篩選
        render({
          ...lastRenderState,
          activeCategory: nextCategory,
        });
      }
    });

    // 刪除按鈕事件委派
    dom.expenseList.addEventListener('click', (event) => {
      const deleteBtn = event.target.closest('[data-delete-id]');
      if (!deleteBtn) return;
      const id = deleteBtn.dataset.deleteId;
      const target = lastRenderState.expenses.find((item) => item.id === id);
      if (target) {
        openDeleteDialog(target);
      }
    });

    // 刪除確認對話框控制
    dom.dialogCancelBtn.addEventListener('click', closeDeleteDialog);
    dom.dialogConfirmBtn.addEventListener('click', confirmPendingDelete);
    dom.deleteDialog.addEventListener('click', (event) => {
      // 點擊背景遮罩時關閉對話框
      if (event.target === dom.deleteDialog) {
        closeDeleteDialog();
      }
    });
    dom.deleteDialog.addEventListener('cancel', () => {
      pendingDeleteId = null;
    });
  }

  /**
   * 依據外部傳入的資料狀態重繪整個介面
   * @param {Object} state
   * @param {ExpenseRecord[]} state.expenses
   * @param {string} [state.currentMonth]     - 格式 'YYYY-MM'，預設為系統當月
   * @param {string} [state.activeCategory]   - 目前篩選類別，預設為 '全部'
   */
  function render(state = {}) {
    if (!dom) {
      dom = queryDom();
    }

    const expenses = Array.isArray(state.expenses) ? state.expenses : [];
    const currentMonth = state.currentMonth || getCurrentMonthKey();
    const activeCategory = state.activeCategory || lastRenderState.activeCategory || '全部';

    lastRenderState = {
      expenses,
      currentMonth,
      activeCategory,
    };

    const stats = computeMonthlyStats(expenses, currentMonth);
    renderSummary(stats, currentMonth);
    renderDonutAndBreakdown(stats);
    renderFilterPills(activeCategory);
    renderExpenseList(expenses, currentMonth, activeCategory);
  }

  /** 重置新增支出表單（送出成功後由資料層呼叫） */
  function resetForm() {
    if (!dom) return;
    dom.amountInput.value = '';
    dom.noteInput.value = '';
    dom.dateInput.value = getTodayISO();
    setFieldError(dom.amountError, dom.amountWrapper, '');
    setFieldError(dom.dateError, dom.dateInput, '');
    updateNoteCounter();
    if (dom.voicePanel && !isVoiceListening) {
      dom.voicePanel.hidden = true;
    }
  }

  /** 顯示短暫操作回饋提示 */
  function showToast(message, variant = 'success') {
    if (!dom || !dom.toastRegion) return;

    const toast = document.createElement('div');
    toast.className = `toast${variant === 'danger' ? ' is-danger' : ''}`;

    const dot = document.createElement('span');
    dot.className = 'toast-dot';
    dot.setAttribute('aria-hidden', 'true');

    const text = document.createElement('span');
    text.textContent = message;

    toast.append(dot, text);
    dom.toastRegion.appendChild(toast);

    window.setTimeout(() => {
      toast.classList.add('is-leaving');
      toast.addEventListener('animationend', () => toast.remove(), { once: true });
      // 若使用者啟用 prefers-reduced-motion，animationend 可能不會觸發
      window.setTimeout(() => {
        if (toast.isConnected) toast.remove();
      }, 240);
    }, 2600);
  }

  global.ExpenseUI = Object.freeze({
    CATEGORIES,
    CATEGORY_META,
    init,
    render,
    resetForm,
    showToast,
    parseVoiceTranscript,
    applyVoiceTranscript,
    getTodayISO,
    getCurrentMonthKey,
  });
})(window);
