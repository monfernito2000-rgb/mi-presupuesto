import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  monthly, netSalary, monthIncome, monthFixed, leftAfterFixed, monthBudget, weekOfDay, weekRange,
  closeMonth, parseAmount, formatMoney, monthSummary, todayStr, updateQuickAdds, visibleQuickAdds,
  daysInMonth, weekTotals, salaryForMonth, receivedFor, setCurrency, currencySymbol,
} from '../js/calc.js';
import { normalize } from '../js/store.js';

const S = ' ';

// Estado de ejemplo con montos inventados (el repo es público: los datos reales viven en datos-iniciales.json).
function sample({ navigo = false } = {}) {
  return {
    version: 1,
    month: '2026-12',
    savingsGoal: 60000,
    salaryLines: [
      { id: 's1', name: 'Remuneración', amount: 200000, sign: 1 },
      { id: 's2', name: 'Complemento', amount: 30000, sign: 1 },
      { id: 's3', name: 'Cotizaciones', amount: 40000, sign: -1 },
      { id: 's4', name: 'Impuesto', amount: 8000, sign: -1 },
    ],
    incomes: [{ id: 'i1', name: 'Reembolso', amount: 5000, freq: 'monthly', active: navigo }],
    fixed: [
      { id: 'f1', name: 'Arriendo', amount: 50000, freq: 'monthly', active: true },
      { id: 'f2', name: 'Lavandería', amount: 1000, freq: 'weekly', active: true },
      { id: 'f3', name: 'Transporte', amount: 8000, freq: 'monthly', active: true },
      { id: 'f4', name: 'Celular', amount: 0, freq: 'monthly', active: true },
    ],
    categories: [{ id: 'c1', name: 'Supermercado' }, { id: 'c2', name: 'Comedor' }, { id: 'c9', name: 'Otros' }],
    purchases: [],
    quickAdds: [],
    history: [],
  };
}

test('semanal a mensual: 13,50 €/semana = 58,50 €/mes', () => {
  assert.equal(monthly({ amount: 1350, freq: 'weekly' }), 5850);
  assert.equal(monthly({ amount: 1000, freq: 'weekly' }), 4333); // 43,333… redondea al centavo
  assert.equal(monthly({ amount: 60000, freq: 'monthly' }), 60000);
});

test('sueldo neto', () => {
  assert.equal(netSalary(sample().salaryLines), 182000);
  assert.equal(netSalary([]), 0);
});

test('presupuesto con ítems activos e inactivos', () => {
  const s = sample();
  s.fixed.push({ id: 'f5', name: 'Gimnasio', amount: 3000, freq: 'monthly', active: false });
  assert.equal(monthFixed(s), 62333);
  assert.equal(monthIncome(s), 182000);
  assert.equal(monthBudget(s), 182000 - 62333 - 60000);
  s.fixed[4].active = true;
  assert.equal(monthFixed(s), 65333);
  s.incomes[0].active = true;
  assert.equal(monthIncome(s), 187000);
});

test('semana del mes para los días 1, 7, 8, 28, 29 y 31', () => {
  assert.equal(weekOfDay(1), 1);
  assert.equal(weekOfDay(7), 1);
  assert.equal(weekOfDay(8), 2);
  assert.equal(weekOfDay(28), 4);
  assert.equal(weekOfDay(29), 5);
  assert.equal(weekOfDay(31), 5);
  assert.deepEqual(weekRange('2026-12', 5), [29, 31]);
  assert.deepEqual(weekRange('2027-02', 5), [29, 28]); // febrero de 28 días: semana 5 vacía
});

test('cierre de mes', () => {
  const s = sample();
  s.purchases = [
    { id: 'p1', name: 'Súper', amount: 1000, categoryId: 'c1', date: '2026-12-01' },
    { id: 'p2', name: 'CROUS', amount: 100, categoryId: 'c2', date: '2026-12-08' },
    { id: 'p3', name: 'Súper', amount: 2000, categoryId: 'c1', date: '2026-12-31' },
    { id: 'p4', name: 'Regalo', amount: 500, categoryId: 'borrada', date: '2026-12-22' },
    { id: 'p5', name: 'Enero', amount: 700, categoryId: 'c1', date: '2027-01-02' },
  ];
  s.history = [{ month: '2026-12', weeks: [1, 1, 1, 1, 1], total: 5, count: 1, byCategory: {}, budget: 0, savingsGoal: 0, leftAfterFixed: 0 }];
  const out = closeMonth(s, '2026-12-31', new Date('2027-01-01T08:00:00Z'));

  // Guarda las 5 semanas y reemplaza el mes que ya estaba
  assert.equal(out.history.length, 1);
  const h = out.history[0];
  assert.deepEqual(h.weeks, [1000, 100, 0, 500, 2000]);
  assert.equal(h.total, 3600);
  assert.equal(h.count, 4);
  assert.deepEqual(h.byCategory, { Supermercado: 3000, Comedor: 100, Otros: 500 });
  assert.equal(h.budget, 59667);
  assert.equal(h.savingsGoal, 60000);
  assert.equal(h.leftAfterFixed, 119667);

  // Borra las compras del mes y conserva las del mes siguiente
  assert.deepEqual(out.purchases.map((p) => p.id), ['p5']);
  assert.equal(out.month, '2027-01');

  // No toca lo demás
  assert.equal(out.savingsGoal, s.savingsGoal);
  assert.equal(out.fixed, s.fixed);
  assert.equal(s.purchases.length, 5, 'no modifica el estado original');
});

test('cierre de mes atrasado salta al mes de hoy', () => {
  const s = sample();
  const out = closeMonth(s, '2027-03-05');
  assert.equal(out.month, '2027-03');
  assert.equal(out.history[0].month, '2026-12');
});

test('cierre de mes conserva otros meses del historial en orden', () => {
  const s = sample();
  s.history = [{ month: '2026-11', weeks: [1, 2, 3, 4, 5], total: 15, count: 3, byCategory: {}, budget: 0, savingsGoal: 0, leftAfterFixed: 0 }];
  const out = closeMonth(s, '2026-12-31');
  assert.deepEqual(out.history.map((h) => h.month), ['2026-11', '2026-12']);
});

test('leer montos con coma o punto', () => {
  assert.equal(parseAmount('6,30'), 630);
  assert.equal(parseAmount('6.30'), 630);
  assert.equal(parseAmount('6'), 600);
  assert.equal(parseAmount('6,3'), 630);
  assert.equal(parseAmount(',5'), 50);
  assert.equal(parseAmount('1 234,56'), 123456);
  assert.equal(parseAmount('1.234,56'), 123456);
  assert.equal(parseAmount('1,234.56'), 123456);
  assert.equal(parseAmount('2.500'), 250000);
  assert.equal(parseAmount('12 €'), 1200);
  assert.equal(parseAmount(''), null);
  assert.equal(parseAmount('abc'), null);
  assert.equal(parseAmount('1,2345'), null);
  assert.equal(parseAmount('-5'), null);
});

test('formato europeo', () => {
  assert.equal(formatMoney(123456), `1${S}234,56${S}€`);
  assert.equal(formatMoney(59667), `596,67${S}€`);
  assert.equal(formatMoney(5), `0,05${S}€`);
  assert.equal(formatMoney(-3520), `−35,20${S}€`);
  assert.equal(formatMoney(123456789), `1${S}234${S}567,89${S}€`);
});

test('resumen del 10 de diciembre con 150 € gastados', () => {
  const s = sample(); // presupuesto 596,67 €
  s.purchases = [{ id: 'p', name: 'x', amount: 15000, categoryId: 'c1', date: '2026-12-05' }];
  const r = monthSummary(s, '2026-12-10');
  assert.equal(r.available, 44667);
  assert.equal(r.perDay, 2030); // 446,67 / 22 días (del 10 al 31, contando hoy) = 20,30 €
  assert.equal(r.pace, 4247); // 596,67 × 10 / 31 = 192,47 esperado; vas 42,47 € por debajo
  assert.equal(r.ended, false);
  assert.equal(monthSummary(s, '2027-01-02').ended, true);
});

test('fecha de hoy en hora local', () => {
  const d = new Date(2026, 11, 31, 23, 59); // 31 dic a las 23:59 locales
  assert.equal(todayStr(d), '2026-12-31');
  assert.equal(daysInMonth('2028-02'), 29);
});

test('frecuentes: cuenta repeticiones y oculta los viejos', () => {
  let q = [];
  q = updateQuickAdds(q, { name: 'Cena CROUS', amount: 100, categoryId: 'c2' }, '2026-12-01');
  q = updateQuickAdds(q, { name: 'cena crous ', amount: 100, categoryId: 'c2' }, '2026-12-02');
  q = updateQuickAdds(q, { name: 'Café', amount: 120, categoryId: 'c1' }, '2026-09-01');
  assert.equal(q.length, 2);
  assert.equal(q[0].count, 2);
  assert.deepEqual(visibleQuickAdds(q, '2026-12-10').map((x) => x.name), ['Cena CROUS']);
});

test('totales por semana del mes abierto', () => {
  const s = sample();
  s.purchases = [
    { amount: 100, date: '2026-12-07' }, { amount: 200, date: '2026-12-29' }, { amount: 999, date: '2027-01-01' },
  ];
  assert.deepEqual(weekTotals(s.purchases, '2026-12'), [100, 0, 0, 0, 200]);
});

test('importar: valida, completa el mes y mueve compras sin categoría a Otros', () => {
  const st = normalize({ version: 1, purchases: [{ name: 'x', amount: 100, date: '2026-11-03', categoryId: 'nope' }] }, '2026-11-26');
  assert.equal(st.month, '2026-11');
  assert.equal(st.categories.length, 9);
  assert.equal(st.purchases[0].categoryId, st.categories.find((c) => c.name === 'Otros').id);
  assert.throws(() => normalize([]), /formato/);
  assert.throws(() => normalize({ purchases: [{ name: 'x', amount: 1.5, date: '2026-11-03' }] }), /compras/);
  assert.throws(() => normalize({ version: 99 }), /más nueva/);
});

test('pago del mes: reemplaza al sueldo habitual solo en ese mes', () => {
  const s = sample(); // sueldo habitual 1 820,00 €, presupuesto 596,67 €
  assert.equal(salaryForMonth(s), 182000);
  s.received = { '2026-12': 150000 };
  assert.equal(receivedFor(s), 150000);
  assert.equal(salaryForMonth(s), 150000);
  assert.equal(monthIncome(s), 150000);
  assert.equal(monthBudget(s), 150000 - 62333 - 60000);
  s.incomes[0].active = true;
  assert.equal(monthIncome(s), 155000); // los otros ingresos se siguen sumando
  assert.equal(salaryForMonth(s, '2027-01'), 182000); // otro mes sin pago anotado usa el habitual
  s.received = { '2026-12': 0 };
  assert.equal(salaryForMonth(s), 0); // un pago de 0 € cuenta como anotado
});

test('cierre de mes guarda lo que quedaba con el pago anotado', () => {
  const s = sample();
  s.received = { '2026-12': 150000 };
  const out = closeMonth(s, '2026-12-31');
  assert.equal(out.history[0].leftAfterFixed, 150000 - 62333);
  assert.equal(out.history[0].budget, 150000 - 62333 - 60000);
  assert.equal(salaryForMonth(out), 182000); // enero vuelve al habitual hasta que anote el pago
});

test('migración de datos v1 a v2 y validación del pago', () => {
  const v1 = { version: 1, month: '2026-11', salaryLines: [{ name: 'x', amount: 100, sign: 1 }] };
  const st = normalize(v1, '2026-11-26');
  assert.equal(st.version, 3);
  assert.equal(st.currency, 'EUR');
  assert.deepEqual(st.received, {});
  assert.deepEqual(normalize({ version: 2, received: { '2026-11': 1234 } }).received, { '2026-11': 1234 });
  assert.throws(() => normalize({ version: 2, received: { '2026-11': 12.5 } }), /pago/);
  assert.throws(() => normalize({ version: 2, received: { noviembre: 100 } }), /pago/);
});

test('moneda: solo cambia el símbolo, no el monto', () => {
  assert.equal(formatMoney(123456, { currency: 'EUR' }), `1${S}234,56${S}€`);
  assert.equal(formatMoney(123456, { currency: 'CLP' }), `$${S}1${S}234,56`);
  assert.equal(formatMoney(123456, { currency: 'USD' }), `US$${S}1${S}234,56`);
  assert.equal(formatMoney(-3520, { currency: 'CLP' }), `−$${S}35,20`);
  assert.equal(formatMoney(500, { currency: 'USD', symbol: false }), '5,00');
  setCurrency('CLP');
  assert.equal(formatMoney(100), `$${S}1,00`);
  assert.equal(currencySymbol(), '$');
  setCurrency('XXX'); // desconocida: vuelve a euro
  assert.equal(currencySymbol(), '€');
  setCurrency('EUR');
  assert.equal(parseAmount('$ 1.500'), 150000);
  assert.equal(parseAmount('US$ 12,50'), 1250);
});

test('moneda en los datos: v2 migra a euro y se valida', () => {
  assert.equal(normalize({ version: 2, received: {} }).currency, 'EUR');
  assert.equal(normalize({ version: 3, currency: 'CLP' }).currency, 'CLP');
  assert.equal(normalize({ version: 3, currency: 'ARS' }).currency, 'EUR');
});
