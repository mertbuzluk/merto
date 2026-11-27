// Çalıştırmak için: node tests.js
'use strict';
const assert = require('node:assert/strict');
const { evaluate, formatNumber, Calculator, CalcError, splitBill, parseAmount } = require('./script.js');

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

const calc = (expr, angle) => formatNumber(evaluate(expr, { angle }));

/**
 * Tuş dizisini simüle eder: "2+3*4=" , "C" = AC, "<" = ⌫, "s" = ±, "%" = yüzde,
 * "(" ")" parantez, "²" kare. Fonksiyonlar için dizi kullanın: ['sin', '3', '0', '=']
 */
function press(seq, c = new Calculator()) {
  for (const k of seq) {
    if (['sin', 'cos', 'tan', 'sqrt'].includes(k)) c.inputFunction(k);
    else if (k === '(') c.openParen();
    else if (k === ')') c.closeParen();
    else if (k === '²') c.square();
    else if (/^\d$/.test(k)) c.inputDigit(k);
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
test('Yüzde: 200 − 10% = 180 (telefon tarzı)', () => assert.equal(calc('200-10%'), '180'));
test('Yüzde: 200 + 10% = 220 (telefon tarzı)', () => assert.equal(calc('200+10%'), '220'));
test('Yüzde: 200 ÷ 10% = 2000', () => assert.equal(calc('200/10%'), '2000'));
test('Yüzde öncelikle: 50 + 100 × 10% = 60 (× önce)', () => assert.equal(calc('50+100*10%'), '60'));
test('Yüzde soldaki toplama göre: 100 + 50 − 10% = 135', () => assert.equal(calc('100+50-10%'), '135'));
test('Yüzde terimin soluna göre: 2 × 50 + 10% = 110', () => assert.equal(calc('2*50+10%'), '110'));
test('Negatif yüzde: 200 + −10% = 180', () => assert.equal(calc('200+-10%'), '180'));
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
test('Tuşlarla: 200 − 10 % = → 180', () => assert.equal(press('200-10%=').display.result, '180'));
test('Tuşlarla: 200 + 10 % = → 220', () => assert.equal(press('200+10%=').display.result, '220'));
test('Tuşlarla: 200 × 10 % = → 20', () => assert.equal(press('200*10%=').display.result, '20'));
test('Tuşlarla: 200 − 10 ± % = → 220', () => assert.equal(press('200-10s%=').display.result, '220'));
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

console.log('\nBilimsel mod — ayrıştırıcı');
test('√16 = 4', () => assert.equal(calc('√16'), '4'));
test('√(9 + 16) = 5', () => assert.equal(calc('√(9+16)'), '5'));
test('√2 × √2 = 2 (kayan nokta düzeltmesi)', () => assert.equal(calc('√2*√2'), '2'));
test('x²: 3² + 4² = 25', () => assert.equal(calc('3²+4²'), '25'));
test('x² önceliği: 2 × 3² = 18', () => assert.equal(calc('2*3²'), '18'));
test('x² işaretten önce: −2² = −4', () => assert.equal(calc('-2²'), '-4'));
test('Parantezin karesi: (−2)² = 4', () => assert.equal(calc('(-2)²'), '4'));
test('İç içe parantez: ((1 + 2) × (3 + 4))² = 441', () => assert.equal(calc('((1+2)*(3+4))²'), '441'));
test('sin(30°) = 0,5', () => assert.equal(calc('sin(30)'), '0.5'));
test('cos(60°) = 0,5', () => assert.equal(calc('cos(60)'), '0.5'));
test('tan(45°) = 1', () => assert.equal(calc('tan(45)'), '1'));
test('sin(180°) = 0 (−1,2e−16 değil)', () => assert.equal(calc('sin(180)'), '0'));
test('cos(90°) = 0', () => assert.equal(calc('cos(90)'), '0'));
test('sin(−30°) = −0,5', () => assert.equal(calc('sin(-30)'), '-0.5'));
test('sin²(30°) + cos²(30°) = 1', () => assert.equal(calc('sin(30)²+cos(30)²'), '1'));
test('Radyan: cos(0) = 1, sin(1) = 0,841470984808', () => {
  assert.equal(calc('cos(0)', 'rad'), '1');
  assert.equal(calc('sin(1)', 'rad'), '0.841470984808');
});
test('tan(90°) tanımsız → hata', () => assert.throws(() => evaluate('tan(90)'), CalcError));
test('√(−4) → hata', () => assert.throws(() => evaluate('√(-4)'), CalcError));
test('Kapanmamış parantez ayrıştırıcıda hata', () => assert.throws(() => evaluate('(2+3'), CalcError));
test('Bilinmeyen fonksiyon hata: log(10)', () => assert.throws(() => evaluate('log(10)'), CalcError));

console.log('\nBilimsel mod — tuş dizileri');
test('2 ( 3 + 1 ) = → 8 (örtük çarpma)', () => {
  const c = press('2(3+1)=');
  assert.equal(c.display.result, '8');
  assert.equal(c.display.expression, '2 × (3 + 1) =');
});
test('√ 1 6 = → 4 (parantez otomatik kapanır)', () => {
  const c = press(['sqrt', '1', '6', '=']);
  assert.equal(c.display.result, '4');
  assert.equal(c.display.expression, '√(16) =');
});
test('sin 3 0 ) x² = → 0,25', () => assert.equal(press(['sin', '3', '0', ')', '²', '=']).display.result, '0,25'));
test('Sonuca fonksiyon: 9 + 7 = √ = → 4', () => assert.equal(press(['9', '+', '7', '=', 'sqrt', '=']).display.result, '4'));
test('Sonucun karesi: 4 + 1 = x² = → 25', () => assert.equal(press('4+1=²=').display.result, '25'));
test('Açılmamış ")" yok sayılır', () => assert.equal(press('5)').expressionText(), '5'));
test('⌫ "sin(" tokenini tümüyle siler, örtük ×\'i de', () => {
  const c = press(['2', 'sin', '<']);
  assert.equal(c.expressionText(), '2');
});
test('"(" sonrası − negatif sayı başlatır: ( − 3 ) × 2 = → −6', () => assert.equal(press('(-3)*2=').display.result, '−6'));
test('Radyan modu: cos 0 = → 1, sin 3 0 = → −0,988031624093', () => {
  const c = new Calculator();
  c.toggleAngleMode();
  assert.equal(c.angleMode, 'rad');
  assert.equal(press(['cos', '0', '='], c).display.result, '1');
  assert.equal(press(['C', 'sin', '3', '0', '='], c).display.result, '−0,988031624093');
});
test('tan 9 0 = → "Hata", çökmez', () => assert.equal(press(['tan', '9', '0', '=']).display.result, 'Hata'));
test('Ara sonuç gösterilir: (2+3)² → alt satır 25', () => assert.equal(press('(2+3)²').display.result, '25'));

console.log('\nRestoran — KDV, bahşiş, bölüşme');
test('1000 ₺ KDV %10 dahil → 909,09 + 90,91 KDV', () => {
  const r = splitBill({ amount: 1000, vatRate: 10, vatIncluded: true });
  assert.equal(r.net, 909.09);
  assert.equal(r.vat, 90.91);
  assert.equal(r.gross, 1000);
});
test('1000 ₺ KDV %20 dahil → 833,33 + 166,67 KDV', () => {
  const r = splitBill({ amount: 1000, vatRate: 20, vatIncluded: true });
  assert.equal(r.net, 833.33);
  assert.equal(r.vat, 166.67);
});
test('1000 ₺ KDV %20 hariç → 200 KDV, 1200 toplam', () => {
  const r = splitBill({ amount: 1000, vatRate: 20, vatIncluded: false });
  assert.equal(r.vat, 200);
  assert.equal(r.gross, 1200);
  assert.equal(r.total, 1200);
});
test('850 ₺ KDV %10 hariç → 935', () => assert.equal(splitBill({ amount: 850, vatRate: 10, vatIncluded: false }).gross, 935));
test('KDV yok → net = toplam', () => {
  const r = splitBill({ amount: 500, vatRate: 0 });
  assert.equal(r.net, 500);
  assert.equal(r.vat, 0);
});
test('Bahşiş: 1200 ₺ + %10 → 120 bahşiş, 1320 toplam', () => {
  const r = splitBill({ amount: 1200, vatRate: 10, tipRate: 10 });
  assert.equal(r.tip, 120);
  assert.equal(r.total, 1320);
});
test('Bölüşme: 1320 ₺ / 4 kişi → 330', () => {
  const r = splitBill({ amount: 1200, vatRate: 10, tipRate: 10, people: 4 });
  assert.equal(r.perPerson, 330);
  assert.equal(r.roundingExtra, 0);
});
test('Bölüşme yukarı yuvarlar: 100 ₺ / 3 → 33,34 (fazla 0,02)', () => {
  const r = splitBill({ amount: 100, people: 3 });
  assert.equal(r.perPerson, 33.34);
  assert.equal(r.roundingExtra, 0.02);
});
test('Tam senaryo: 200 ₺, %10 KDV dahil, %15 bahşiş, 3 kişi', () => {
  const r = splitBill({ amount: 200, vatRate: 10, tipRate: 15, people: 3 });
  assert.deepEqual(r, {
    net: 181.82, vat: 18.18, gross: 200, tip: 30, total: 230,
    people: 3, perPerson: 76.67, roundingExtra: 0.01,
  });
});
test('Kuruşlu tutar: 0,1 + 0,2 sorunu yok (19,99 × %10 hariç → 21,99)', () => {
  assert.equal(splitBill({ amount: 19.99, vatRate: 10, vatIncluded: false }).gross, 21.99);
});
test('Geçersiz girişler hata fırlatır', () => {
  assert.throws(() => splitBill({ amount: -5 }), CalcError);
  assert.throws(() => splitBill({ amount: 100, people: 0 }), CalcError);
  assert.throws(() => splitBill({ amount: 100, people: 1.5 }), CalcError);
  assert.throws(() => splitBill({ amount: 100, tipRate: -1 }), CalcError);
  assert.throws(() => splitBill({ amount: NaN }), CalcError);
});
test('Tutar girişi: Türkçe yazım', () => {
  assert.equal(parseAmount('1.250,50'), 1250.5);
  assert.equal(parseAmount('1.250'), 1250);
  assert.equal(parseAmount('12,5'), 12.5);
  assert.equal(parseAmount('1250.5'), 1250.5);
  assert.equal(parseAmount('₺ 300'), 300);
  assert.equal(parseAmount('300 TL'), 300);
});
test('Tutar girişi: geçersizler null', () => {
  assert.equal(parseAmount(''), null);
  assert.equal(parseAmount('abc'), null);
  assert.equal(parseAmount('-50'), null);
  assert.equal(parseAmount('1,2,3'), null);
});

console.log('\n' + passed + ' geçti, ' + failed + ' başarısız\n');
process.exit(failed ? 1 : 0);
