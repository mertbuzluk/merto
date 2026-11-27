/*
 * Hesap Makinesi
 * - Bölüm 1: Ayrıştırıcı / hesaplayıcı (eval() YOK, saf fonksiyonlar) mert
 *
 * - Bölüm 2: Calculator durum makinesi (tuş basışlarını yönetir)
 * - Bölüm 3: Restoran hesabı (KDV, bahşiş, bölüşme) — saf fonksiyonlar
 * - Bölüm 4: Arayüz (DOM, klavye, tema, geçmiş, paneller) — sadece tarayıcıda çalışır
 * Bölüm 1–3 Node.js'te de yüklenebilir (tests.js bunları test eder).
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
  const FUNCTIONS = { sin: 'sin', cos: 'cos', tan: 'tan', sqrt: 'sqrt', '√': 'sqrt' };
  const NUMBER_RE = /^(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?/i;
  const FUNCTION_RE = /^(?:sin|cos|tan|sqrt|√)/i;

  /** "2+sin(30)²" → [{num 2}, {op +}, {fn sin}, {(}, {num 30}, {)}, {sq}] */
  function tokenize(source) {
    const s = String(source).replace(/\s+/g, '').replace(/,/g, '.');
    const tokens = [];
    let i = 0;
    while (i < s.length) {
      const ch = s[i];
      const rest = s.slice(i);
      const num = NUMBER_RE.exec(rest);
      const fn = FUNCTION_RE.exec(rest);
      if (num) {
        tokens.push({ type: 'num', value: parseFloat(num[0]) });
        i += num[0].length;
      } else if (fn) {
        tokens.push({ type: 'fn', value: FUNCTIONS[fn[0].toLowerCase()] });
        i += fn[0].length;
      } else if (ch === '%') {
        tokens.push({ type: 'pct' });
        i++;
      } else if (ch === '²') {
        tokens.push({ type: 'sq' });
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
   * Tam sayıya 1e-12'den yakın değerleri o tam sayıya çeker: sin(180°) → 0, tan(45°) → 1.
   * Diğer değerlere dokunmaz (hassasiyet kaybolmasın).
   */
  function snap(x) {
    const r = Math.round(x);
    if (Math.abs(x - r) < 1e-12) return r === 0 ? 0 : r;
    return x;
  }

  function applyFunction(name, x, angle) {
    if (name === 'sqrt') {
      if (x < 0) throw new CalcError('Negatif sayının karekökü');
      return Math.sqrt(x);
    }
    const rad = angle === 'rad' ? x : (x * Math.PI) / 180;
    if (name === 'sin') return snap(Math.sin(rad));
    if (name === 'cos') return snap(Math.cos(rad));
    if (snap(Math.cos(rad)) === 0) throw new CalcError('tan tanımsız'); // tan(90°)
    return snap(Math.tan(rad));
  }

  /**
   * Özyinelemeli iniş (recursive descent) ayrıştırıcı. Dilbilgisi:
   *   ifade   := terim  (('+' | '-') terim)*
   *   terim   := tekli  (('*' | '/') tekli)*
   *   tekli   := ('-' | '+') tekli | sonek
   *   sonek   := birincil ('%' | '²')*
   *   birincil:= sayı | '(' ifade ')' | fonksiyon argüman
   *   argüman := ('-' | '+')* birincil          (ör. √9, sin(30), √−4)
   * Böylece × ve ÷, + ve −'den önce hesaplanır (2 + 3 × 4 = 14),
   * kare ise işaretten önce uygulanır (−2² = −4).
   *
   * Yüzde, telefon hesap makineleri gibi çalışır:
   *   a + b%  →  a + a × b / 100   (200 + 10% = 220)
   *   a − b%  →  a − a × b / 100   (200 − 10% = 180)
   *   a × b%  →  a × b / 100       (200 × 10% = 20)
   *   b%      →  b / 100           (50% = 0,5)
   * Terim fonksiyonları { value, pct } döner; pct, terimin tek başına
   * bir yüzde olduğunu (ör. "10%") ve + / − ile soldaki değere göre
   * hesaplanması gerektiğini belirtir.
   *
   * options.angle: 'deg' (varsayılan) veya 'rad' — sin/cos/tan için.
   */
  function evaluate(source, options) {
    const angle = options && options.angle === 'rad' ? 'rad' : 'deg';
    const tokens = tokenize(source);
    if (tokens.length === 0) throw new CalcError('Boş ifade');
    let pos = 0;
    const peek = () => tokens[pos];
    const isOp = (t, ...ops) => t && t.type === 'op' && ops.includes(t.value);

    function parseExpression() {
      let value = parseTerm().value;
      while (isOp(peek(), '+', '-')) {
        const op = tokens[pos++].value;
        const term = parseTerm();
        const right = term.pct ? value * term.value : term.value;
        value = op === '+' ? value + right : value - right;
      }
      return value;
    }

    function parseTerm() {
      let { value, pct } = parseUnary();
      while (isOp(peek(), '*', '/')) {
        const op = tokens[pos++].value;
        const right = parseUnary().value;
        pct = false;
        if (op === '/') {
          if (right === 0) throw new CalcError('Sıfıra bölme');
          value /= right;
        } else {
          value *= right;
        }
      }
      return { value, pct };
    }

    function parseUnary() {
      if (isOp(peek(), '-', '+')) {
        const op = tokens[pos++].value;
        const r = parseUnary();
        return { value: op === '-' ? -r.value : r.value, pct: r.pct };
      }
      return parsePostfix();
    }

    function parsePostfix() {
      let value = parsePrimary();
      let pct = false;
      for (;;) {
        const t = peek();
        if (t && t.type === 'pct') {
          pos++;
          value /= 100;
          pct = true;
        } else if (t && t.type === 'sq') {
          pos++;
          value *= value;
          pct = false;
        } else {
          return { value, pct };
        }
      }
    }

    function parseArgument() {
      if (isOp(peek(), '-', '+')) {
        const op = tokens[pos++].value;
        const v = parseArgument();
        return op === '-' ? -v : v;
      }
      return parsePrimary();
    }

    function parsePrimary() {
      const t = tokens[pos++];
      if (!t) throw new CalcError('Eksik ifade');
      if (t.type === 'num') return t.value;
      if (t.type === 'fn') return applyFunction(t.value, parseArgument(), angle);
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
  const FUNCTION_OPEN = { sin: 'sin(', cos: 'cos(', tan: 'tan(', sqrt: '√(' };

  /*
   * Token türleri:
   *   num   { value: '12.5' | '-3' | '10%' }
   *   op    { value: '+' | '-' | '*' | '/', auto?: true }  (auto: örtük çarpma)
   *   open  { value: '(' | 'sin(' | 'cos(' | 'tan(' | '√(' }
   *   close { value: ')' }
   *   sq    { value: '²' }
   */
  class Calculator {
    constructor() {
      this.history = [];
      this.angleMode = 'deg';
      this.clear();
    }

    clear() {
      this.tokens = [];
      this.justEvaluated = false;
      this.error = false;
      this.lastExpression = '';
    }

    get last() {
      return this.tokens[this.tokens.length - 1];
    }

    /** Hata ekranındaysa temizle; sonuç ekranındaysa sonuçla devam et. */
    _continue() {
      if (this.error) this.clear();
      this.justEvaluated = false;
      this.lastExpression = '';
    }

    /** Son token bir değerle mi bitiyor? (sayı, ')' veya ²) */
    _endsWithValue() {
      const t = this.last;
      return !!t && (t.type === 'num' || t.type === 'close' || t.type === 'sq');
    }

    _trimDot() {
      const t = this.last;
      if (t && t.type === 'num' && t.value.endsWith('.')) t.value = t.value.slice(0, -1);
    }

    _openCount() {
      let n = 0;
      for (const t of this.tokens) {
        if (t.type === 'open') n++;
        else if (t.type === 'close') n--;
      }
      return n;
    }

    /** "2(" veya "(1+2)3" gibi durumlarda araya × koyar */
    _implicitMultiply() {
      this._trimDot();
      if (this._endsWithValue()) this.tokens.push({ type: 'op', value: '*', auto: true });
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
        this._implicitMultiply();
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
        this._implicitMultiply();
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
        delete t.auto;
        return;
      } else if (t.type === 'open') {
        if (op === '-') this.tokens.push({ type: 'num', value: '-0' }); // "(−5"
        return;
      } else {
        this._trimDot();
      }
      this.tokens.push({ type: 'op', value: op });
    }

    percent() {
      this._continue();
      const t = this.last;
      if (!t || t.type !== 'num' || t.value.endsWith('%')) return;
      this._trimDot();
      t.value += '%';
    }

    toggleSign() {
      this._continue();
      const t = this.last;
      if (t && t.type === 'num') {
        t.value = t.value.startsWith('-') ? t.value.slice(1) : '-' + t.value;
      } else if (!t || t.type === 'op' || t.type === 'open') {
        this.tokens.push({ type: 'num', value: '-0' });
      }
      // ')' veya ² sonrasında yok sayılır
    }

    openParen() {
      if (this.error || this.justEvaluated) this.clear();
      this._implicitMultiply();
      this.tokens.push({ type: 'open', value: '(' });
    }

    closeParen() {
      if (this.error || this.justEvaluated) return;
      if (this._openCount() <= 0 || !this._endsWithValue()) return;
      this._trimDot();
      this.tokens.push({ type: 'close', value: ')' });
    }

    /** sin / cos / tan / sqrt. Sonuç ekranındayken sonuca uygulanır: 16 = √ → √(16) */
    inputFunction(name) {
      const open = FUNCTION_OPEN[name];
      if (!open) return;
      if (this.error) this.clear();
      if (this.justEvaluated) {
        const value = this.tokens[0];
        this.clear();
        this.tokens = [{ type: 'open', value: open }, value, { type: 'close', value: ')' }];
        return;
      }
      this._implicitMultiply();
      this.tokens.push({ type: 'open', value: open });
    }

    /** x² — son değerin (sayı, parantez veya sonuç) karesi */
    square() {
      if (this.error) return;
      this._continue();
      if (!this._endsWithValue()) return;
      this._trimDot();
      this.tokens.push({ type: 'sq', value: '²' });
    }

    toggleAngleMode() {
      this.angleMode = this.angleMode === 'deg' ? 'rad' : 'deg';
    }

    backspace() {
      if (this.error) { this.clear(); return; }
      if (this.justEvaluated) return;  // sonuç silinmez; yeni hane yeni işleme başlar
      const t = this.last;
      if (!t) return;
      if (t.type !== 'num' || /e/i.test(t.value)) {
        this.tokens.pop();
      } else {
        t.value = t.value.slice(0, -1);
        if (t.value === '' || t.value === '-') this.tokens.pop();
      }
      // Kendiliğinden eklenen × işaretini de geri al
      const prev = this.last;
      if (prev && prev.type === 'op' && prev.auto) this.tokens.pop();
    }

    /** Sondaki operatör/açık fonksiyonu atar, açık parantezleri kapatır. */
    _completedTokens() {
      const toks = this.tokens.map((t) => Object.assign({}, t));
      while (toks.length && (toks[toks.length - 1].type === 'op' || toks[toks.length - 1].type === 'open')) {
        toks.pop();
      }
      let open = 0;
      for (const t of toks) {
        if (t.type === 'open') open++;
        else if (t.type === 'close') open--;
      }
      for (; open > 0; open--) toks.push({ type: 'close', value: ')' });
      return toks;
    }

    /** O anki ifadenin değeri (hesaplanamıyorsa null). Durumu değiştirmez. */
    currentValue() {
      if (this.error) return null;
      const toks = this._completedTokens();
      if (!toks.length) return null;
      try {
        return evaluate(toks.map((t) => t.value).join(''), { angle: this.angleMode });
      } catch (e) {
        if (e instanceof CalcError) return null;
        throw e;
      }
    }

    equals() {
      if (this.error || this.justEvaluated || this.tokens.length === 0) return;
      this.tokens = this._completedTokens();
      if (this.tokens.length === 0) { this.clear(); return; }
      const expression = this.expressionText();
      const shown = this.displayExpression();
      try {
        const result = formatNumber(evaluate(expression, { angle: this.angleMode }));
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

    /** Geçmişten (veya restoran panelinden) bir sonucu yükler. */
    loadResult(value) {
      this.clear();
      this.tokens = [{ type: 'num', value: String(value) }];
      this.justEvaluated = true;
    }

    /** Ayrıştırıcıya giden metin, ör. "2*-3+sin(30)²" */
    expressionText() {
      return this.tokens.map((t) => t.value).join('');
    }

    /** Ekranda görünen ifade, ör. "2 × (−3) + sin(30)²" */
    displayExpression() {
      return this.tokens
        .map((t, i) => {
          if (t.type === 'op') return ' ' + OP_SYMBOLS[t.value] + ' ';
          if (t.type !== 'num') return t.value;
          const s = displayNumber(t.value);
          const prev = this.tokens[i - 1];
          return prev && prev.type === 'op' && t.value.startsWith('-') ? '(' + s + ')' : s;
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
      const t = this.last;
      let current = '0';
      if (t && t.type === 'num') {
        current = t.value;                 // yazılmakta olan sayı
      } else if (t) {
        const v = this.currentValue();     // operatör, parantez, ² sonrası: ara sonuç
        if (v !== null) current = formatNumber(v);
      }
      return { expression: this.displayExpression(), result: displayNumber(current) };
    }
  }

  /* ================= 3. Restoran hesabı ================= */

  /**
   * Kullanıcı girişini sayıya çevirir. Türkçe yazımı da anlar:
   * "1.250,50" → 1250.5, "1.250" → 1250, "12,5" → 12.5, "₺300" → 300.
   * Geçersizse null döner.
   */
  function parseAmount(input) {
    let s = String(input == null ? '' : input).replace(/\s|₺|tl/gi, '');
    if (s === '') return null;
    if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
    else if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '');
    if (!/^(\d+(\.\d*)?|\.\d+)$/.test(s)) return null;
    return parseFloat(s);
  }

  /**
   * Hesabı KDV, bahşiş ve kişi sayısına göre çözümler.
   * Tüm ara hesaplar kuruş cinsinden tam sayıyla yapılır (kayan nokta hatası olmaz).
   *   vatIncluded = true  → amount KDV dahil (menü fiyatı); KDV içinden ayrılır
   *   vatIncluded = false → amount KDV hariç; KDV üstüne eklenir
   * Bahşiş KDV dahil tutar üzerinden hesaplanır.
   * Kişi başı tutar kuruşa YUKARI yuvarlanır ki toplanan para hesabı karşılasın;
   * oluşan fazlalık roundingExtra'da döner.
   */
  function splitBill(opts) {
    const { amount, vatRate = 0, vatIncluded = true, tipRate = 0, people = 1 } = opts || {};
    if (typeof amount !== 'number' || !Number.isFinite(amount) || amount < 0) throw new CalcError('Geçersiz tutar');
    if (!Number.isFinite(vatRate) || vatRate < 0) throw new CalcError('Geçersiz KDV oranı');
    if (!Number.isFinite(tipRate) || tipRate < 0) throw new CalcError('Geçersiz bahşiş oranı');
    if (!Number.isInteger(people) || people < 1) throw new CalcError('Kişi sayısı en az 1 olmalı');

    const toKurus = (x) => Math.round(x * 100 + 1e-7);
    let grossK, netK;
    if (vatIncluded) {
      grossK = toKurus(amount);
      netK = Math.round(grossK / (1 + vatRate / 100));
    } else {
      netK = toKurus(amount);
      grossK = netK + Math.round((netK * vatRate) / 100);
    }
    const vatK = grossK - netK;
    const tipK = Math.round((grossK * tipRate) / 100);
    const totalK = grossK + tipK;
    const perPersonK = Math.ceil(totalK / people);

    return {
      net: netK / 100,
      vat: vatK / 100,
      gross: grossK / 100,
      tip: tipK / 100,
      total: totalK / 100,
      people,
      perPerson: perPersonK / 100,
      roundingExtra: (perPersonK * people - totalK) / 100,
    };
  }

  const api = {
    CalcError, tokenize, evaluate, formatNumber, displayNumber, Calculator, HISTORY_LIMIT,
    parseAmount, splitBill,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.CalcCore = api;

  /* ================= 4. Arayüz ================= */

  if (typeof document === 'undefined') return;

  const HISTORY_KEY = 'calc-history';
  const THEME_KEY = 'calc-theme';
  const MODE_KEY = 'calc-mode';
  const ANGLE_KEY = 'calc-angle';

  const storage = {
    get(key) { try { return localStorage.getItem(key); } catch (e) { return null; } },
    set(key, v) { try { localStorage.setItem(key, v); } catch (e) { /* yok say */ } },
  };

  const money = new Intl.NumberFormat('tr-TR', { style: 'currency', currency: 'TRY' });

  function initUI() {
    const calc = new Calculator();
    const $ = (id) => document.getElementById(id);
    const card = $('calculator');
    const exprEl = $('expression');
    const resultEl = $('result');
    const padEl = $('pad');
    const listEl = $('history-list');
    const emptyEl = $('history-empty');
    const clearHistoryBtn = $('history-clear');
    const modeBtn = $('mode-toggle');
    const angleKey = $('angle-key');
    const angleBadge = $('angle-badge');

    const panels = {
      history: { el: $('history-panel'), toggle: $('history-toggle') },
      bill: { el: $('bill-panel'), toggle: $('bill-toggle') },
    };
    let openPanel = null;

    // ---- Kayıtlı durum ----
    try {
      const saved = JSON.parse(storage.get(HISTORY_KEY) || '[]');
      if (Array.isArray(saved)) {
        calc.history = saved
          .filter((h) => h && typeof h.expression === 'string' && typeof h.result === 'string')
          .slice(0, HISTORY_LIMIT);
      }
    } catch (e) { /* bozuk kayıt: yok say */ }
    if (storage.get(ANGLE_KEY) === 'rad') calc.angleMode = 'rad';

    // ---- Ekran ----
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

    function renderAngle() {
      const label = calc.angleMode === 'deg' ? 'DEG' : 'RAD';
      angleKey.textContent = label;
      angleBadge.textContent = label;
      angleKey.setAttribute('aria-label', 'Açı birimi: ' + (calc.angleMode === 'deg' ? 'derece' : 'radyan'));
    }

    function setScientific(on) {
      card.classList.toggle('is-scientific', on);
      modeBtn.setAttribute('aria-pressed', String(on));
      modeBtn.setAttribute('aria-label', on ? 'Normal moda geç' : 'Bilimsel moda geç');
      $('mode-title').textContent = on ? 'Bilimsel' : 'Hesap Makinesi';
      storage.set(MODE_KEY, on ? 'scientific' : 'normal');
    }

    // ---- Geçmiş ----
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
          setPanel(null);
        });
        li.appendChild(btn);
        listEl.appendChild(li);
      });
      emptyEl.hidden = calc.history.length > 0;
      clearHistoryBtn.disabled = calc.history.length === 0;
    }

    // ---- Paneller ----
    function setPanel(name) {
      const prev = openPanel;
      openPanel = name;
      Object.keys(panels).forEach((key) => {
        const p = panels[key];
        p.el.classList.toggle('open', key === name);
        p.toggle.setAttribute('aria-expanded', String(key === name));
      });
      if (name === 'history') clearHistoryBtn.focus({ preventScroll: true });
      if (name === 'bill') onBillOpen();
      if (!name && prev) panels[prev].toggle.focus({ preventScroll: true });
    }

    Object.keys(panels).forEach((key) => {
      panels[key].toggle.addEventListener('click', () => setPanel(openPanel === key ? null : key));
    });
    document.querySelectorAll('[data-close-panel]').forEach((b) => b.addEventListener('click', () => setPanel(null)));

    // ---- Tuşlar ----
    function run(action, value) {
      switch (action) {
        case 'digit': calc.inputDigit(value); break;
        case 'dot': calc.inputDot(); break;
        case 'operator': calc.inputOperator(value); break;
        case 'percent': calc.percent(); break;
        case 'sign': calc.toggleSign(); break;
        case 'backspace': calc.backspace(); break;
        case 'clear': calc.clear(); break;
        case 'open': calc.openParen(); break;
        case 'close': calc.closeParen(); break;
        case 'function': calc.inputFunction(value); break;
        case 'square': calc.square(); break;
        case 'angle':
          calc.toggleAngleMode();
          storage.set(ANGLE_KEY, calc.angleMode);
          renderAngle();
          break;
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
      const btn = padEl.querySelector(sel);
      if (!btn) return;
      btn.classList.add('pressed');
      clearTimeout(btn._pressTimer);
      btn._pressTimer = setTimeout(() => btn.classList.remove('pressed'), 120);
    }

    padEl.addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-action]');
      if (btn) run(btn.dataset.action, btn.dataset.value);
    });

    modeBtn.addEventListener('click', () => setScientific(!card.classList.contains('is-scientific')));

    // ---- Klavye ----
    document.addEventListener('keydown', (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const k = e.key;
      if (openPanel) {
        // Panel açıkken tuşlar hesap makinesine gitmez (restorandaki alana yazılabilsin)
        if (k === 'Escape') { e.preventDefault(); setPanel(null); }
        return;
      }
      if (e.target instanceof HTMLElement && e.target.matches('input, textarea, select')) return;
      let action = null;
      let value;
      if (/^[0-9]$/.test(k)) { action = 'digit'; value = k; }
      else if (k === '.' || k === ',') action = 'dot';
      else if (k === '+' || k === '-' || k === '*' || k === '/') { action = 'operator'; value = k; }
      else if (k === 'x' || k === 'X') { action = 'operator'; value = '*'; }
      else if (k === '(') action = 'open';
      else if (k === ')') action = 'close';
      else if (k === 'Enter' || k === '=') action = 'equals';
      else if (k === 'Backspace') action = 'backspace';
      else if (k === 'Escape' || k === 'Delete') action = 'clear';
      else if (k === '%') action = 'percent';
      if (!action) return;
      e.preventDefault(); // Enter'ın odaktaki tuşu ikinci kez tetiklemesini, '/'nin hızlı aramayı açmasını engeller
      run(action, value);
      flashKey(action, value);
    });

    // ---- Geçmiş temizle ----
    clearHistoryBtn.addEventListener('click', () => {
      calc.history = [];
      storage.set(HISTORY_KEY, '[]');
      renderHistory();
    });

    // ---- Tema ----
    $('theme-toggle').addEventListener('click', () => {
      const html = document.documentElement;
      const next = html.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
      html.setAttribute('data-theme', next);
      storage.set(THEME_KEY, next);
      const meta = $('theme-color'); // telefondaki durum çubuğu rengi
      if (meta) meta.setAttribute('content', next === 'dark' ? '#0e1014' : '#e9edf3');
    });

    // ---- Restoran paneli ----
    const bill = { vatRate: 10, vatIncluded: true, tipRate: 0, people: 1 };
    const amountEl = $('bill-amount');
    const vatIncludedEl = $('bill-vat-included');
    const peopleEl = $('bill-people');
    const minusBtn = $('people-minus');
    const applyBtn = $('bill-apply');
    const noteEl = $('bill-note');
    let lastBill = null;

    function renderBill() {
      const raw = amountEl.value.trim();
      const amount = parseAmount(raw);
      amountEl.classList.toggle('invalid', raw !== '' && amount === null);
      const r = splitBill(Object.assign({ amount: amount === null ? 0 : amount }, bill));
      lastBill = amount && amount > 0 ? r : null;

      $('sum-net').textContent = money.format(r.net);
      $('sum-vat-label').textContent = bill.vatRate ? 'KDV (%' + bill.vatRate + ')' : 'KDV';
      $('sum-vat').textContent = money.format(r.vat);
      $('sum-gross').textContent = money.format(r.gross);
      $('sum-tip-label').textContent = bill.tipRate ? 'Bahşiş (%' + bill.tipRate + ')' : 'Bahşiş';
      $('sum-tip').textContent = money.format(r.tip);
      $('sum-total').textContent = money.format(r.total);
      $('sum-person').textContent = money.format(r.perPerson);
      $('sum-person-label').textContent = bill.people > 1 ? 'Kişi başı (' + bill.people + ' kişi)' : 'Kişi başı';
      peopleEl.textContent = String(bill.people);
      minusBtn.disabled = bill.people <= 1;
      vatIncludedEl.disabled = bill.vatRate === 0;
      noteEl.textContent = r.roundingExtra > 0
        ? 'Kişi başı tutar kuruşa yukarı yuvarlandı; toplamda ' + money.format(r.roundingExtra) + ' fazla toplanır.'
        : '';
      applyBtn.disabled = !lastBill;
    }

    function bindSegment(id, key) {
      const group = $(id);
      group.addEventListener('click', (e) => {
        const btn = e.target.closest('button[data-value]');
        if (!btn) return;
        bill[key] = Number(btn.dataset.value);
        group.querySelectorAll('button').forEach((b) => b.setAttribute('aria-checked', String(b === btn)));
        renderBill();
      });
    }
    bindSegment('bill-vat', 'vatRate');
    bindSegment('bill-tip', 'tipRate');

    amountEl.addEventListener('input', renderBill);
    amountEl.addEventListener('keydown', (e) => { if (e.key === 'Enter') amountEl.blur(); });
    vatIncludedEl.addEventListener('change', () => { bill.vatIncluded = vatIncludedEl.checked; renderBill(); });
    minusBtn.addEventListener('click', () => { if (bill.people > 1) { bill.people--; renderBill(); } });
    $('people-plus').addEventListener('click', () => { if (bill.people < 99) { bill.people++; renderBill(); } });

    applyBtn.addEventListener('click', () => {
      if (!lastBill) return;
      calc.loadResult(formatNumber(lastBill.total));
      render(true);
      setPanel(null);
    });

    /** Panel açılınca ekrandaki sayıyı (veya ifadenin sonucunu) tutar olarak getir. */
    function onBillOpen() {
      const v = calc.currentValue();
      if (v !== null && v > 0 && v < 1e12) {
        amountEl.value = String(Math.round(v * 100) / 100).replace('.', ',');
      }
      renderBill();
      amountEl.focus({ preventScroll: true });
      amountEl.select();
    }

    // ---- Başlangıç ----
    setScientific(storage.get(MODE_KEY) === 'scientific');
    renderAngle();
    renderHistory();
    renderBill();
    render(false);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initUI);
  else initUI();

  // ---- PWA: internetsiz çalışma ----
  // Service worker yalnızca http(s) üzerinden çalışır; index.html dosyadan
  // (file://) açıldığında sessizce atlanır, uygulama yine normal çalışır.
  if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js').catch((err) => {
        console.warn('Service worker kaydedilemedi:', err);
      });
    });
  }
})(typeof window !== 'undefined' ? window : globalThis);
