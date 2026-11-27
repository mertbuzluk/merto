/*
 * Hesap Makinesi
 * - Bölüm 1: Ayrıştırıcı / hesaplayıcı (eval() YOK, saf fonksiyonlar) mert
 * 
 * - Bölüm 2: Calculator durum makinesi (tuş basışlarını yönetir)
 * - Bölüm 3: Arayüz (DOM, klavye, tema, geçmiş) — sadece tarayıcıda çalışır
 * Bölüm 1 ve 2 Node.js'te de yüklenebilir (tests.js bunları test eder).
 */
(function (root) {
  'use strict';

  /* ================= 1. Ayrıştırıcı ================= */

  class CalcError extends Error {
    constructor(message) {
      super(message);
      this.name = 'CalcError';
    }
  }

  const OPERATORS = { '+': '+', '-': '-', '−': '-', '*': '*', '×': '*', '/': '/', '÷': '/' };
  const NUMBER_RE = /^(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?/i;

  /** "2+3×4" → [{num 2}, {op +}, {num 3}, {op *}, {num 4}] */
  function tokenize(source) {
    const s = String(source).replace(/\s+/g, '').replace(/,/g, '.');
    const tokens = [];
    let i = 0;
    while (i < s.length) {
      const ch = s[i];
      const m = NUMBER_RE.exec(s.slice(i));
      if (m) {
        tokens.push({ type: 'num', value: parseFloat(m[0]) });
        i += m[0].length;
      } else if (ch === '%') {
        tokens.push({ type: 'pct' });
        i++;
      } else if (OPERATORS[ch]) {
        tokens.push({ type: 'op', value: OPERATORS[ch] });
        i++;
      } else if (ch === '(' || ch === ')') {
        tokens.push({ type: ch });
        i++;
      } else {
        throw new CalcError('Geçersiz karakter: ' + ch);
      }
    }
    return tokens;
  }

  /**
   * Özyinelemeli iniş (recursive descent) ayrıştırıcı. Dilbilgisi:
   *   ifade   := terim  (('+' | '-') terim)*
   *   terim   := tekli  (('*' | '/') tekli)*
   *   tekli   := ('-' | '+') tekli | sonek
   *   sonek   := birincil '%'*
   *   birincil:= sayı | '(' ifade ')'
   * Böylece × ve ÷, + ve −'den önce hesaplanır (2 + 3 × 4 = 14).
   */
  function evaluate(source) {
    const tokens = tokenize(source);
    if (tokens.length === 0) throw new CalcError('Boş ifade');
    let pos = 0;
    const peek = () => tokens[pos];
    const isOp = (t, ...ops) => t && t.type === 'op' && ops.includes(t.value);

    function parseExpression() {
      let value = parseTerm();
      while (isOp(peek(), '+', '-')) {
        const op = tokens[pos++].value;
        const right = parseTerm();
        value = op === '+' ? value + right : value - right;
      }
      return value;
    }

    function parseTerm() {
      let value = parseUnary();
      while (isOp(peek(), '*', '/')) {
        const op = tokens[pos++].value;
        const right = parseUnary();
        if (op === '/') {
          if (right === 0) throw new CalcError('Sıfıra bölme');
          value /= right;
        } else {
          value *= right;
        }
      }
      return value;
    }

    function parseUnary() {
      if (isOp(peek(), '-', '+')) {
        const op = tokens[pos++].value;
        const v = parseUnary();
        return op === '-' ? -v : v;
      }
      return parsePostfix();
    }

    function parsePostfix() {
      let value = parsePrimary();
      while (peek() && peek().type === 'pct') {
        pos++;
        value /= 100;
      }
      return value;
    }

    function parsePrimary() {
      const t = tokens[pos++];
      if (!t) throw new CalcError('Eksik ifade');
      if (t.type === 'num') return t.value;
      if (t.type === '(') {
        const v = parseExpression();
        if (!peek() || peek().type !== ')') throw new CalcError('Kapanmamış parantez');
        pos++;
        return v;
      }
      throw new CalcError('Beklenmeyen simge');
    }

    const result = parseExpression();
    if (pos < tokens.length) throw new CalcError('Beklenmeyen simge');
    if (!Number.isFinite(result)) throw new CalcError('Taşma');
    return result;
  }

  /** Kayan nokta gürültüsünü temizler: 0.1 + 0.2 → "0.3" */
  function formatNumber(n) {
    if (!Number.isFinite(n)) throw new CalcError('Taşma');
    let v = parseFloat(n.toPrecision(12));
    if (Object.is(v, -0)) v = 0;
    const abs = Math.abs(v);
    if (abs !== 0 && (abs >= 1e16 || abs < 1e-10)) {
      return v.toExponential(8).replace(/\.?0+e/, 'e');
    }
    return String(v);
  }

  /** Dahili sayı metnini ekrana uygun hale getirir: "-3.5" → "−3,5" */
  function displayNumber(str) {
    return String(str).replace(/-/g, '−').replace(/\./g, ',');
  }

  /* ================= 2. Durum makinesi ================= */

  const MAX_DIGITS = 15;
  const HISTORY_LIMIT = 10;
  const OP_SYMBOLS = { '+': '+', '-': '−', '*': '×', '/': '÷' };

  class Calculator {
    constructor() {
      this.history = [];
      this.clear();
    }

    clear() {
      this.tokens = [];          // [{type:'num', value:'12.5'} | {type:'op', value:'+'}]
      this.justEvaluated = false;
      this.error = false;
      this.lastExpression = '';
    }

    get last() {
      return this.tokens[this.tokens.length - 1];
    }

    /** Hata ekranındaysa temizle; sonuç ekranındaysa sonucla devam et. */
    _continue() {
      if (this.error) this.clear();
      this.justEvaluated = false;
      this.lastExpression = '';
    }

    inputDigit(d) {
      if (this.error || this.justEvaluated) this.clear();
      const t = this.last;
      if (t && t.type === 'num') {
        if (/[%e]/i.test(t.value)) return;
        if (t.value.replace(/\D/g, '').length >= MAX_DIGITS) return;
        if (t.value === '0') t.value = d;
        else if (t.value === '-0') t.value = '-' + d;
        else t.value += d;
      } else {
        this.tokens.push({ type: 'num', value: d });
      }
    }

    inputDot() {
      if (this.error || this.justEvaluated) this.clear();
      const t = this.last;
      if (t && t.type === 'num') {
        if (/[.%e]/i.test(t.value)) return;
        t.value += '.';
      } else {
        this.tokens.push({ type: 'num', value: '0.' });
      }
    }

    inputOperator(op) {
      if (!OP_SYMBOLS[op]) return;
      this._continue();
      const t = this.last;
      if (!t) {
        this.tokens.push({ type: 'num', value: '0' });
      } else if (t.type === 'op') {
        t.value = op;            // art arda operatör: sonuncusu geçerli
        return;
      } else if (t.value.endsWith('.')) {
        t.value = t.value.slice(0, -1);
      }
      this.tokens.push({ type: 'op', value: op });
    }

    percent() {
      this._continue();
      const t = this.last;
      if (!t || t.type !== 'num' || t.value.endsWith('%')) return;
      if (t.value.endsWith('.')) t.value = t.value.slice(0, -1);
      t.value += '%';
    }

    toggleSign() {
      this._continue();
      const t = this.last;
      if (t && t.type === 'num') {
        t.value = t.value.startsWith('-') ? t.value.slice(1) : '-' + t.value;
      } else {
        this.tokens.push({ type: 'num', value: '-0' });
      }
    }

    backspace() {
      if (this.error) { this.clear(); return; }
      if (this.justEvaluated) return;  // sonuç silinmez; yeni hane yeni işleme başlar
      const t = this.last;
      if (!t) return;
      if (t.type === 'op' || /e/i.test(t.value)) {
        this.tokens.pop();
        return;
      }
      t.value = t.value.slice(0, -1);
      if (t.value === '' || t.value === '-') this.tokens.pop();
    }

    equals() {
      if (this.error || this.justEvaluated || this.tokens.length === 0) return;
      if (this.last.type === 'op') this.tokens.pop();
      const expression = this.expressionText();
      const shown = this.displayExpression();
      try {
        const result = formatNumber(evaluate(expression));
        if (this.tokens.length > 1) {
          this.history.unshift({ expression: shown, result });
          if (this.history.length > HISTORY_LIMIT) this.history.length = HISTORY_LIMIT;
        }
        this.tokens = [{ type: 'num', value: result }];
        this.lastExpression = shown;
        this.justEvaluated = true;
      } catch (e) {
        if (!(e instanceof CalcError)) throw e;
        this.tokens = [];
        this.error = true;
        this.lastExpression = shown;
      }
    }

    /** Geçmişten bir sonucu geri yükler. */
    loadResult(value) {
      this.clear();
      this.tokens = [{ type: 'num', value: String(value) }];
      this.justEvaluated = true;
    }

    /** Ayrıştırıcıya giden metin, ör. "2*-3+50%" */
    expressionText() {
      return this.tokens.map((t) => t.value).join('');
    }

    /** Ekranda görünen ifade, ör. "2 × (−3) + 50%" */
    displayExpression() {
      return this.tokens
        .map((t, i) => {
          if (t.type === 'op') return ' ' + OP_SYMBOLS[t.value] + ' ';
          const s = displayNumber(t.value);
          return i > 0 && t.value.startsWith('-') ? '(' + s + ')' : s;
        })
        .join('');
    }

    /** Ekranın iki satırı: üstte ifade, altta büyük sonuç/giriş */
    get display() {
      if (this.error) {
        return { expression: this.lastExpression + ' =', result: 'Hata' };
      }
      if (this.justEvaluated) {
        return {
          expression: this.lastExpression ? this.lastExpression + ' =' : '',
          result: displayNumber(this.tokens[0].value),
        };
      }
      let current = '0';
      for (let i = this.tokens.length - 1; i >= 0; i--) {
        if (this.tokens[i].type === 'num') { current = this.tokens[i].value; break; }
      }
      return { expression: this.displayExpression(), result: displayNumber(current) };
    }
  }

  const api = { CalcError, tokenize, evaluate, formatNumber, displayNumber, Calculator, HISTORY_LIMIT };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.CalcCore = api;

  /* ================= 3. Arayüz ================= */

  if (typeof document === 'undefined') return;

  const HISTORY_KEY = 'calc-history';
  const THEME_KEY = 'calc-theme';

  const storage = {
    get(key) { try { return localStorage.getItem(key); } catch (e) { return null; } },
    set(key, v) { try { localStorage.setItem(key, v); } catch (e) { /* yok say */ } },
  };

  function initUI() {
    const calc = new Calculator();
    const $ = (id) => document.getElementById(id);
    const exprEl = $('expression');
    const resultEl = $('result');
    const keysEl = $('keys');
    const panel = $('history-panel');
    const listEl = $('history-list');
    const emptyEl = $('history-empty');
    const clearHistoryBtn = $('history-clear');
    const historyToggle = $('history-toggle');

    // Kayıtlı geçmişi yükle
    try {
      const saved = JSON.parse(storage.get(HISTORY_KEY) || '[]');
      if (Array.isArray(saved)) {
        calc.history = saved
          .filter((h) => h && typeof h.expression === 'string' && typeof h.result === 'string')
          .slice(0, HISTORY_LIMIT);
      }
    } catch (e) { /* bozuk kayıt: yok say */ }

    function render(animate) {
      const d = calc.display;
      exprEl.textContent = d.expression || ' ';
      exprEl.scrollLeft = 0;
      resultEl.textContent = d.result;
      resultEl.classList.toggle('is-error', calc.error);
      const len = d.result.length;
      resultEl.style.setProperty('--fit', len > 9 ? Math.max(0.42, 9 / len).toFixed(3) : '1');
      if (animate) {
        resultEl.classList.remove('pop');
        void resultEl.offsetWidth; // animasyonu yeniden başlat
        resultEl.classList.add('pop');
      }
    }

    function renderHistory() {
      listEl.textContent = '';
      calc.history.forEach((h) => {
        const li = document.createElement('li');
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'history-item';
        const ex = document.createElement('span');
        ex.className = 'history-expr';
        ex.textContent = h.expression + ' =';
        const res = document.createElement('span');
        res.className = 'history-res';
        res.textContent = displayNumber(h.result);
        btn.append(ex, res);
        btn.addEventListener('click', () => {
          calc.loadResult(h.result);
          render(true);
          setHistoryOpen(false);
        });
        li.appendChild(btn);
        listEl.appendChild(li);
      });
      emptyEl.hidden = calc.history.length > 0;
      clearHistoryBtn.disabled = calc.history.length === 0;
    }

    function setHistoryOpen(open) {
      panel.classList.toggle('open', open);
      historyToggle.setAttribute('aria-expanded', String(open));
      if (open) clearHistoryBtn.focus({ preventScroll: true });
    }
    const historyOpen = () => panel.classList.contains('open');

    function run(action, value) {
      switch (action) {
        case 'digit': calc.inputDigit(value); break;
        case 'dot': calc.inputDot(); break;
        case 'operator': calc.inputOperator(value); break;
        case 'percent': calc.percent(); break;
        case 'sign': calc.toggleSign(); break;
        case 'backspace': calc.backspace(); break;
        case 'clear': calc.clear(); break;
        case 'equals': {
          const before = calc.history.length ? calc.history[0] : null;
          calc.equals();
          if (calc.history[0] !== before) {
            storage.set(HISTORY_KEY, JSON.stringify(calc.history));
            renderHistory();
          }
          render(true);
          return;
        }
        default: return;
      }
      render(false);
    }

    function flashKey(action, value) {
      const sel = '[data-action="' + action + '"]' + (value ? '[data-value="' + value + '"]' : '');
      const btn = keysEl.querySelector(sel);
      if (!btn) return;
      btn.classList.add('pressed');
      clearTimeout(btn._pressTimer);
      btn._pressTimer = setTimeout(() => btn.classList.remove('pressed'), 120);
    }

    // Fare / dokunma
    keysEl.addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-action]');
      if (btn) run(btn.dataset.action, btn.dataset.value);
    });

    // Klavye
    document.addEventListener('keydown', (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const k = e.key;
      let action = null;
      let value;
      if (/^[0-9]$/.test(k)) { action = 'digit'; value = k; }
      else if (k === '.' || k === ',') action = 'dot';
      else if (k === '+' || k === '-' || k === '*' || k === '/') { action = 'operator'; value = k; }
      else if (k === 'x' || k === 'X') { action = 'operator'; value = '*'; }
      else if (k === 'Enter' || k === '=') action = 'equals';
      else if (k === 'Backspace') action = 'backspace';
      else if (k === 'Escape' || k === 'Delete') {
        if (k === 'Escape' && historyOpen()) { e.preventDefault(); setHistoryOpen(false); return; }
        action = 'clear';
      }
      else if (k === '%') action = 'percent';
      if (!action) return;
      e.preventDefault(); // Enter'ın odaktaki tuşu ikinci kez tetiklemesini, '/'nin hızlı aramayı açmasını engeller
      run(action, value);
      flashKey(action, value);
    });

    // Geçmiş paneli
    historyToggle.addEventListener('click', () => setHistoryOpen(!historyOpen()));
    $('history-close').addEventListener('click', () => { setHistoryOpen(false); historyToggle.focus(); });
    clearHistoryBtn.addEventListener('click', () => {
      calc.history = [];
      storage.set(HISTORY_KEY, '[]');
      renderHistory();
    });

    // Tema
    $('theme-toggle').addEventListener('click', () => {
      const html = document.documentElement;
      const next = html.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
      html.setAttribute('data-theme', next);
      storage.set(THEME_KEY, next);
    });

    renderHistory();
    render(false);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initUI);
  else initUI();
})(typeof window !== 'undefined' ? window : globalThis);
