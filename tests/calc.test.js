import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  monthly, netSalary, monthIncome, monthFixed, leftAfterFixed, monthBudget, weekOfDay, weekRange,
  closeMonth, parseAmount, formatMoney, monthSummary, todayStr, updateQuickAdds, visibleQuickAdds,
  daysInMonth, weekTotals, salaryForMonth, receivedFor, setCurrency, currencySymbol,
  periodStart, periodEnd, periodOf, periodLabel, periodName, periodShort, periodLength, weekOfDate, weekLabel,
  changeStartDay, validStartDay, recordLabel, weekSummary, weekPlan, periodSurplus, totalSurplus, nextSurplus,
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
  assert.equal(st.version, 5);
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

// ---------- Periodo con día de inicio (sueldo que llega antes de fin de mes) ----------

test('periodo con día de inicio 25: del 25 nov al 24 dic', () => {
  assert.equal(periodStart('2026-11', 25), '2026-11-25');
  assert.equal(periodEnd('2026-11', 25), '2026-12-24');
  assert.equal(periodLength('2026-11', 25), 30);
  assert.equal(periodLabel('2026-11', 25), 'Noviembre – Diciembre 2026');
  assert.equal(periodLabel('2026-12', 25), 'Diciembre 2026 – Enero 2027');
  assert.equal(periodName('2026-11', 25), 'noviembre–diciembre');
  assert.equal(periodShort('2026-11', 25), 'Nov–dic');
  // Con día 1 es el mes calendario, como siempre.
  assert.equal(periodEnd('2026-12', 1), '2026-12-31');
  assert.equal(periodLabel('2026-12', 1), 'Diciembre 2026');
  assert.equal(periodName('2026-12'), 'diciembre');
});

test('a qué periodo pertenece una fecha', () => {
  assert.equal(periodOf('2026-12-01', 25), '2026-11');
  assert.equal(periodOf('2026-12-24', 25), '2026-11');
  assert.equal(periodOf('2026-12-25', 25), '2026-12');
  assert.equal(periodOf('2027-01-10', 25), '2026-12');
  assert.equal(periodOf('2026-12-31', 1), '2026-12');
});

test('día de inicio inválido vuelve a 1', () => {
  assert.equal(validStartDay(25), 25);
  assert.equal(validStartDay(29), 1);
  assert.equal(validStartDay(0), 1);
  assert.equal(validStartDay('25'), 1);
  assert.equal(validStartDay(undefined), 1);
});

test('semanas del periodo cuentan desde el día de inicio', () => {
  assert.equal(weekOfDate('2026-11-25', '2026-11', 25), 1);
  assert.equal(weekOfDate('2026-12-01', '2026-11', 25), 1);
  assert.equal(weekOfDate('2026-12-02', '2026-11', 25), 2);
  assert.equal(weekOfDate('2026-12-23', '2026-11', 25), 5);
  assert.equal(weekOfDate('2026-11-10', '2026-11', 25), 1); // antes del periodo: semana 1
  assert.equal(weekLabel('2026-11', 1, 25), 'Semana 1 · 25 nov – 1 dic');
  assert.equal(weekLabel('2026-11', 2, 25), 'Semana 2 · 2–8 dic');
  assert.equal(weekLabel('2026-11', 5, 25), 'Semana 5 · 23–24 dic');
  assert.equal(weekLabel('2026-12', 1), 'Semana 1 · 1–7 dic');
  assert.equal(weekLabel('2027-02', 5), 'Semana 5'); // febrero de 28 días
});

test('el 1 de diciembre no pide reiniciar si el periodo empieza el 25', () => {
  const s = { ...sample(), month: '2026-11', startDay: 25 };
  s.purchases = [
    { id: 'a', name: 'Súper', amount: 3000, categoryId: 'c1', date: '2026-11-26' },
    { id: 'b', name: 'Café', amount: 1000, categoryId: 'c2', date: '2026-12-01' },
    { id: 'c', name: 'Otro mes', amount: 500, categoryId: 'c1', date: '2026-12-26' },
  ];
  const sum = monthSummary(s, '2026-12-01');
  assert.equal(sum.ended, false);
  assert.equal(sum.spent, 4000); // la compra del 26 dic es del periodo siguiente
  assert.equal(sum.daysInMonth, 30);
  assert.equal(sum.perDay, Math.round((sum.budget - 4000) / 24)); // quedan 24 días contando hoy (1–24 dic)
  assert.equal(monthSummary(s, '2026-12-25').ended, true);
  assert.deepEqual(weekTotals(s.purchases, '2026-11', 25), [4000, 0, 0, 0, 0]);
});

test('reiniciar un periodo del 25 al 24', () => {
  const s = { ...sample(), month: '2026-11', startDay: 25 };
  s.purchases = [
    { id: 'a', name: 'Súper', amount: 3000, categoryId: 'c1', date: '2026-11-26' },
    { id: 'b', name: 'Café', amount: 1000, categoryId: 'c2', date: '2026-12-24' },
    { id: 'c', name: 'Siguiente', amount: 500, categoryId: 'c1', date: '2026-12-25' },
  ];
  const out = closeMonth(s, '2026-12-26', new Date('2026-12-26T10:00:00'));
  assert.equal(out.month, '2026-12');
  assert.deepEqual(out.purchases.map((p) => p.id), ['c']);
  const rec = out.history[0];
  assert.equal(rec.start, '2026-11-25');
  assert.equal(rec.end, '2026-12-24');
  assert.equal(rec.total, 4000);
  assert.deepEqual(rec.weeks, [3000, 0, 0, 0, 1000]);
  assert.equal(recordLabel(rec), 'Noviembre – Diciembre 2026');
  assert.equal(recordLabel({ month: '2026-10' }), 'Octubre 2026'); // cierres viejos: mes calendario
  // Cierre atrasado: salta al periodo de hoy.
  assert.equal(closeMonth(s, '2027-02-03').month, '2027-01');
});

test('cambiar el día de inicio', () => {
  // Caso real: mes de noviembre abierto, ya es 1 de diciembre y el sueldo llegó el 25 de noviembre.
  const s = { ...sample(), month: '2026-11', startDay: 1, received: { '2026-11': 190000 } };
  const a = changeStartDay(s, 25, '2026-12-01');
  assert.equal(a.startDay, 25);
  assert.equal(a.month, '2026-11');
  assert.equal(monthSummary(a, '2026-12-01').ended, false);
  assert.equal(a.received['2026-11'], 190000);

  // Mes de diciembre en curso: pasa al periodo que contiene hoy y se lleva el pago anotado.
  const b = changeStartDay({ ...s, month: '2026-12', received: { '2026-12': 180000 } }, 25, '2026-12-10');
  assert.equal(b.month, '2026-11');
  assert.deepEqual(b.received, { '2026-11': 180000 });

  // Si ese periodo ya está en el historial, no lo pisa.
  const c = changeStartDay({ ...s, month: '2026-12', history: [{ month: '2026-11', weeks: [0, 0, 0, 0, 0] }] }, 25, '2026-12-10');
  assert.equal(c.month, '2026-12');

  // Volver a 1.
  const d = changeStartDay(b, 1, '2026-12-10');
  assert.equal(d.month, '2026-12');
  assert.deepEqual(d.received, { '2026-12': 180000 });
  assert.equal(changeStartDay(s, 40, '2026-12-01').startDay, 1);
});

test('migración a v4: día de inicio 1 y respaldos viejos siguen sirviendo', () => {
  const v3 = normalize({ version: 3, month: '2026-11', currency: 'EUR', history: [{ month: '2026-10', weeks: [1, 2, 3, 4, 5] }] });
  assert.equal(v3.version, 5);
  assert.equal(v3.startDay, 1);
  assert.equal(v3.history[0].start, undefined);
  const v4 = normalize({ version: 4, month: '2026-11', startDay: 25, history: [{ month: '2026-10', start: '2026-10-25', end: '2026-11-24', weeks: [] }] });
  assert.equal(v4.startDay, 25);
  assert.equal(v4.history[0].start, '2026-10-25');
  assert.equal(normalize({ version: 4, startDay: 31 }).startDay, 1);
  assert.equal(normalize({ version: 4, startDay: 25 }, '2026-12-01').month, '2026-11'); // sin mes: el periodo de hoy
});

test('plan de semanas: reparte el presupuesto por días y suma exacto', () => {
  const plan = weekPlan('2026-12', 1, 59667); // 31 días
  assert.deepEqual(plan.map((w) => w.budget), [13473, 13473, 13474, 13473, 5774]);
  assert.equal(plan.reduce((a, w) => a + w.budget, 0), 59667);
  assert.deepEqual([plan[4].from, plan[4].to], ['2026-12-29', '2026-12-31']);
  assert.equal(weekPlan('2027-02', 1, 28000).length, 4); // febrero de 28 días: sin semana 5
  assert.deepEqual(weekPlan('2026-12', 1, -500).map((w) => w.budget), [0, 0, 0, 0, 0]);
});

test('semana: lo que queda puede ser negativo y el excedente suma y resta', () => {
  const s = sample(); // presupuesto 596,67 €
  let w = weekSummary(s, '2026-12-03');
  assert.deepEqual([w.week, w.from, w.to, w.budget, w.daysLeft], [1, '2026-12-01', '2026-12-07', 13473, 5]);
  assert.equal(periodSurplus(s, '2026-12-03'), 0); // ninguna semana terminó
  s.purchases = [
    { id: 'a', name: 'x', amount: 15000, categoryId: 'c1', date: '2026-12-05' },
    { id: 'b', name: 'y', amount: 2000, categoryId: 'c1', date: '2026-12-09' },
  ];
  w = weekSummary(s, '2026-12-06');
  assert.equal(w.available, -1527); // me pasé 15,27 € en la semana 1
  w = weekSummary(s, '2026-12-10');
  assert.deepEqual([w.week, w.budget, w.spent, w.available], [2, 13473, 2000, 11473]); // la semana 2 no baja
  assert.equal(periodSurplus(s, '2026-12-10'), -1527);
  assert.equal(periodSurplus(s, '2026-12-30'), 53893 - 17000); // semanas 1 a 4 terminadas
  s.surplus = 5000; // de periodos anteriores
  assert.equal(totalSurplus(s, '2026-12-10'), 3473);
  assert.equal(totalSurplus(s, '2026-12-06'), 5000 - 1527); // me pasé en la semana en curso: se resta al tiro
  s.purchases.push({ id: 'c', name: 'z', amount: 20000, categoryId: 'c1', date: '2026-12-10' });
  assert.equal(totalSurplus(s, '2026-12-10'), 3473 - (22000 - 13473));
  assert.equal(weekSummary(s, '2027-01-02'), null);
});

test('al cerrar el periodo, el excedente se guarda y pasa al siguiente', () => {
  const s = { ...sample(), surplus: 1000 };
  s.purchases = [{ id: 'a', name: 'x', amount: 37000, categoryId: 'c1', date: '2026-12-05' }];
  const out = closeMonth(s, '2027-01-02', new Date(2027, 0, 2));
  assert.equal(out.history.at(-1).surplus, 59667 - 37000);
  assert.equal(out.surplus, 22667); // los 10 € del periodo anterior caducan
  assert.equal(totalSurplus(out, '2027-01-02'), 22667);
  assert.equal(normalize({ ...out, version: 5 }).surplus, 22667);
  assert.equal(normalize({ version: 4, month: '2026-11' }).surplus, 0); // datos viejos empiezan en 0
});

test('semana con periodo que empieza el 25', () => {
  const s = { ...sample(), month: '2026-11', startDay: 25 }; // 25 nov – 24 dic, 30 días
  const w = weekSummary(s, '2026-12-21');
  assert.deepEqual([w.week, w.from, w.to, w.budget], [4, '2026-12-16', '2026-12-22', 13922]);
  const last = weekSummary(s, '2026-12-24');
  assert.deepEqual([last.week, last.from, last.to, last.daysLeft], [5, '2026-12-23', '2026-12-24', 1]);
  assert.equal(weekSummary(s, '2026-11-20').week, 1); // antes del periodo: semana 1
});

test('el excedente dura solo un periodo; la deuda no caduca', () => {
  assert.equal(nextSurplus(10000, 3000), 3000); // lo que traía caduca, pasa lo nuevo
  assert.equal(nextSurplus(10000, -8000), 0); // me pasé 80: lo cubre lo que traía, el resto caduca
  assert.equal(nextSurplus(10000, -15000), -5000); // me pasé más de lo que traía: queda deuda
  assert.equal(nextSurplus(-5000, 8000), 3000); // la deuda se paga primero
  assert.equal(nextSurplus(-5000, -1000), -6000);
  assert.equal(nextSurplus(undefined, 2500), 2500);
});
