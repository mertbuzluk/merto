// Çalıştırmak için: node tests.js
'use strict';
const assert = require('node:assert/strict');
const { evaluate, formatNumber, Calculator, CalcError } = require('./script.js');

let passed = 0;
let failed = 0;
function test(name, fn) {
  try {
    fn();
    passed++;
    console.log('  ✓ ' + name);
  } catch (e) {
    failed++;
    console.log('  ✗ ' + name + '\n      ' + e.message.split('\n').join('\n      '));
  }
}

const calc = (expr) => formatNumber(evaluate(expr));

/** Tuş dizisini simüle eder: "2+3*4=" , "C" = AC, "<" = ⌫, "s" = ±, "%" = yüzde */
function press(seq, c = new Calculator()) {
  for (const k of seq) {
    if (/\d/.test(k)) c.inputDigit(k);
    else if (k === '.') c.inputDot();
    else if ('+-*/'.includes(k)) c.inputOperator(k);
    else if (k === '=') c.equals();
    else if (k === '%') c.percent();
    else if (k === 's') c.toggleSign();
    else if (k === '<') c.backspace();
    else if (k === 'C') c.clear();
  }
  return c;
}

console.log('\nAyrıştırıcı (evaluate)');
test('2 + 3 × 4 = 14 (işlem önceliği)', () => assert.equal(calc('2+3*4'), '14'));
test('2 × 3 + 4 = 10', () => assert.equal(calc('2*3+4'), '10'));
test('10 − 2 − 3 = 5 (soldan sağa)', () => assert.equal(calc('10-2-3'), '5'));
test('100 ÷ 4 ÷ 5 = 5 (soldan sağa)', () => assert.equal(calc('100/4/5'), '5'));
test('8 − 6 ÷ 2 × 3 = −1', () => assert.equal(calc('8-6/2*3'), '-1'));
test('Unicode semboller: 7 ÷ 2 × 3 − 1', () => assert.equal(calc('7÷2×3−1'), '9.5'));
test('Parantez: (2 + 3) × 4 = 20', () => assert.equal(calc('(2+3)*4'), '20'));
test('Negatif sayı: 2 × −3 = −6', () => assert.equal(calc('2*-3'), '-6'));
test('Ondalık: 0,1 + 0,2 = 0,3 (kayan nokta düzeltmesi)', () => assert.equal(calc('0.1+0.2'), '0.3'));
test('Ondalık virgül girişi: 1,5 × 2 = 3', () => assert.equal(calc('1,5*2'), '3'));
test('Yüzde: 50% = 0,5', () => assert.equal(calc('50%'), '0.5'));
test('Yüzde: 200 × 10% = 20', () => assert.equal(calc('200*10%'), '20'));
test('Sıfıra bölme hata fırlatır', () => assert.throws(() => evaluate('1/0'), CalcError));
test('Dolaylı sıfıra bölme: 5 ÷ (2 − 2)', () => assert.throws(() => evaluate('5/(2-2)'), CalcError));
test('Eksik ifade: "2+" hata', () => assert.throws(() => evaluate('2+'), CalcError));
test('Boş ifade hata', () => assert.throws(() => evaluate(''), CalcError));
test('Geçersiz karakter: "2+abc" hata', () => assert.throws(() => evaluate('2+abc'), CalcError));
test('Kod çalıştırılmaz: "alert(1)" hata', () => assert.throws(() => evaluate('alert(1)'), CalcError));
test('Çok büyük sayı bilimsel gösterim', () => assert.equal(calc('99999999*99999999*99999999'), '9.9999997e+23'));

console.log('\nTuş dizileri (Calculator)');
test('2 + 3 × 4 = → 14', () => assert.equal(press('2+3*4=').display.result, '14'));
test('Üst satırda ifade görünür', () => assert.equal(press('2+3*4=').display.expression, '2 + 3 × 4 ='));
test('1 ÷ 0 = → "Hata", çökmez', () => {
  const c = press('1/0=');
  assert.equal(c.display.result, 'Hata');
  assert.equal(c.error, true);
});
test('Hatadan sonra rakam yeni işleme başlar', () => assert.equal(press('1/0=7+1=').display.result, '8'));
test('Ondalık: 1 . 5 + . 5 = → 2', () => assert.equal(press('1.5+.5=').display.result, '2'));
test('Çift nokta yok sayılır: 1..5 → 1,5', () => assert.equal(press('1..5').display.result, '1,5'));
test('±: 5 ± × 3 = → −15', () => assert.equal(press('5s*3=').display.result, '−15'));
test('± ifade içinde parantezle gösterilir', () => assert.equal(press('2*3s').display.expression, '2 × (−3)'));
test('%: 50 % → 0,5', () => assert.equal(press('50%=').display.result, '0,5'));
test('⌫: 123 ⌫ → 12', () => assert.equal(press('123<').display.result, '12'));
test('⌫ operatörü siler: 5 + ⌫ × 2 = → 10', () => assert.equal(press('5+<*2=').display.result, '10'));
test('AC her şeyi siler', () => {
  const c = press('12+3C');
  assert.equal(c.display.result, '0');
  assert.equal(c.display.expression, '');
});
test('Art arda operatör: 5 + × 2 = → 10', () => assert.equal(press('5+*2=').display.result, '10'));
test('Sondaki operatör yok sayılır: 5 + = → 5', () => assert.equal(press('5+=').display.result, '5'));
test('Sonuçla devam: 2 + 3 = + 1 = → 6', () => assert.equal(press('2+3=+1=').display.result, '6'));
test('Sonuçtan sonra rakam yeni işlem başlatır', () => assert.equal(press('2+3=9').display.result, '9'));
test('Baştaki sıfır: 007 → 7', () => assert.equal(press('007').display.result, '7'));
test('Geçmiş en fazla 10 kayıt, en yenisi başta', () => {
  const c = new Calculator();
  for (let i = 1; i <= 12; i++) press(i + '+1=', c);
  assert.equal(c.history.length, 10);
  assert.deepEqual(c.history[0], { expression: '12 + 1', result: '13' });
});
test('Hatalı işlem geçmişe eklenmez', () => assert.equal(press('1/0=').history.length, 0));

console.log('\n' + passed + ' geçti, ' + failed + ' başarısız\n');
process.exit(failed ? 1 : 0);
