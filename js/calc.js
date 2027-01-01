// Funciones puras: montos, fechas, periodos, semanas, presupuesto y cierre del periodo.
// Todos los montos son enteros en centavos.

const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio',
  'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const MONTHS_SHORT = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const WEEKDAYS = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'];

export const NBSP = '\u00A0';

// ---------- Moneda (solo cambia el símbolo; no hay conversión) ----------

export const CURRENCIES = {
  EUR: { label: 'Euro', symbol: '€', before: false },
  CLP: { label: 'Peso chileno', symbol: '$', before: true },
  USD: { label: 'Dólar', symbol: 'US$', before: true },
};
let currentCurrency = 'EUR';

/** Elige la moneda con la que se muestran los montos. Códigos desconocidos vuelven a euro. */
export function setCurrency(code) {
  currentCurrency = CURRENCIES[code] ? code : 'EUR';
}

export function currencySymbol(code = currentCurrency) {
  return (CURRENCIES[code] || CURRENCIES.EUR).symbol;
}

// ---------- Montos ----------

/** Convierte un texto ("6,30", "6.30", "1 234,56", "1.234,56") a centavos. Devuelve null si no es válido. */
export function parseAmount(input) {
  let s = String(input ?? '').replace(/US\$|[\s\u00A0\u202F€$]/gi, '');
  if (s.startsWith('+')) s = s.slice(1);
  if (!s || !/^[\d.,]+$/.test(s)) return null;
  const last = Math.max(s.lastIndexOf(','), s.lastIndexOf('.'));
  let intPart = s;
  let frac = '';
  if (last !== -1) {
    const after = s.slice(last + 1);
    const before = s.slice(0, last);
    if (after.length <= 2) {
      intPart = before;
      frac = after;
    } else if (after.length === 3 && before !== '') {
      // "1.234" o "1,234": separador de miles
      intPart = s;
    } else {
      return null;
    }
  }
  intPart = intPart.replace(/[.,]/g, '');
  if (intPart === '') intPart = '0';
  if (!/^\d{1,9}$/.test(intPart) || !/^\d{0,2}$/.test(frac)) return null;
  return Number(intPart) * 100 + Number(frac.padEnd(2, '0'));
}

function groupThousands(n) {
  return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, NBSP);
}

/** 123456 -> "1 234,56 €" (o "$ 1 234,56", "US$ 1 234,56" según la moneda) */
export function formatMoney(cents, { symbol = true, currency = currentCurrency } = {}) {
  const neg = cents < 0;
  const abs = Math.abs(Math.round(cents));
  const txt = groupThousands(Math.floor(abs / 100)) + ',' + String(abs % 100).padStart(2, '0');
  const sign = neg ? '−' : '';
  if (!symbol) return sign + txt;
  const c = CURRENCIES[currency] || CURRENCIES.EUR;
  return c.before ? sign + c.symbol + NBSP + txt : sign + txt + NBSP + c.symbol;
}

/** Para rellenar un campo de texto: 12345 -> "123,45" */
export function formatAmountInput(cents) {
  if (cents == null) return '';
  return formatMoney(cents, { symbol: false }).replace(/ /g, '');
}

/** Monto mensual de un ítem: semanal × 52 / 12, redondeado al centavo. */
export function monthly(item) {
  return item.freq === 'weekly' ? Math.round((item.amount * 52) / 12) : item.amount;
}

// ---------- Presupuesto ----------

export function netSalary(lines = []) {
  return lines.reduce((sum, l) => sum + (l.sign === -1 ? -1 : 1) * l.amount, 0);
}

const sumActiveMonthly = (items = []) => items.filter((i) => i.active !== false).reduce((s, i) => s + monthly(i), 0);

/** Pago anotado para el mes, o null si no se anotó. */
export function receivedFor(state, month = state.month) {
  const r = state.received?.[month];
  return Number.isInteger(r) ? r : null;
}

/** Sueldo del mes: lo que anoté que recibí ese mes o, si no lo anoté, el sueldo neto habitual. */
export function salaryForMonth(state, month = state.month) {
  return receivedFor(state, month) ?? netSalary(state.salaryLines);
}

export function monthIncome(state) {
  return salaryForMonth(state) + sumActiveMonthly(state.incomes);
}

export function monthFixed(state) {
  return sumActiveMonthly(state.fixed);
}

export function leftAfterFixed(state) {
  return monthIncome(state) - monthFixed(state);
}

export function monthBudget(state) {
  return leftAfterFixed(state) - (state.savingsGoal || 0);
}

// ---------- Fechas (siempre hora local) ----------

const pad = (n) => String(n).padStart(2, '0');

/** Fecha local "YYYY-MM-DD" (no usar toISOString, que es UTC). */
export function todayStr(d = new Date()) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export const monthOf = (dateStr) => dateStr.slice(0, 7);
export const dayOf = (dateStr) => Number(dateStr.slice(8, 10));

export function daysInMonth(month) {
  const [y, m] = month.split('-').map(Number);
  return new Date(y, m, 0).getDate();
}

export function nextMonth(month) {
  const [y, m] = month.split('-').map(Number);
  return m === 12 ? `${y + 1}-01` : `${y}-${pad(m + 1)}`;
}

export function prevMonth(month) {
  const [y, m] = month.split('-').map(Number);
  return m === 1 ? `${y - 1}-12` : `${y}-${pad(m - 1)}`;
}

export const firstDay = (month) => `${month}-01`;
export const lastDay = (month) => `${month}-${pad(daysInMonth(month))}`;

/** "2026-12" -> "Diciembre 2026" */
export function monthLabel(month) {
  const [y, m] = month.split('-').map(Number);
  const name = MONTHS[m - 1];
  return name[0].toUpperCase() + name.slice(1) + ' ' + y;
}

/** "2026-12" -> "diciembre" */
export function monthName(month) {
  return MONTHS[Number(month.slice(5, 7)) - 1];
}

/** "2026-12-03" -> "mié 3" */
export function dayLabel(dateStr) {
  const [y, m, d] = dateStr.split('-').map(Number);
  return `${WEEKDAYS[new Date(y, m - 1, d).getDay()]} ${d}`;
}

export function daysBetween(a, b) {
  const [y1, m1, d1] = a.split('-').map(Number);
  const [y2, m2, d2] = b.split('-').map(Number);
  return Math.round((Date.UTC(y2, m2 - 1, d2) - Date.UTC(y1, m1 - 1, d1)) / 86400000);
}

// ---------- Periodo (mes de presupuesto) ----------
// El periodo abierto se guarda como "YYYY-MM" (el mes en que empieza) más el día de inicio (1–28).
// Con día 1 es el mes calendario. Con día 25, "2026-11" va del 25 nov al 24 dic ("Noviembre – Diciembre").

/** Día de inicio válido: entero entre 1 y 28; cualquier otra cosa vuelve a 1. */
export function validStartDay(day) {
  return Number.isInteger(day) && day >= 1 && day <= 28 ? day : 1;
}

export const periodStart = (month, startDay = 1) => `${month}-${pad(validStartDay(startDay))}`;

export function periodEnd(month, startDay = 1) {
  const d = validStartDay(startDay);
  return d === 1 ? lastDay(month) : `${nextMonth(month)}-${pad(d - 1)}`;
}

export const periodLength = (month, startDay = 1) => daysBetween(periodStart(month, startDay), periodEnd(month, startDay)) + 1;

/** Periodo al que pertenece una fecha. */
export function periodOf(dateStr, startDay = 1) {
  return dayOf(dateStr) >= validStartDay(startDay) ? monthOf(dateStr) : prevMonth(monthOf(dateStr));
}

const capitalize = (t) => t[0].toUpperCase() + t.slice(1);

/** "Diciembre 2026", o con día de inicio 25: "Noviembre – Diciembre 2026" (y "Diciembre 2026 – Enero 2027"). */
export function periodLabel(month, startDay = 1) {
  if (validStartDay(startDay) === 1) return monthLabel(month);
  const next = nextMonth(month);
  if (next.slice(0, 4) !== month.slice(0, 4)) return `${monthLabel(month)} – ${monthLabel(next)}`;
  return `${capitalize(monthName(month))} – ${monthLabel(next)}`;
}

/** Para frases: "diciembre" o "noviembre–diciembre". */
export function periodName(month, startDay = 1) {
  return validStartDay(startDay) === 1 ? monthName(month) : `${monthName(month)}–${monthName(nextMonth(month))}`;
}

/** Corto, para columnas: "Dic" o "Nov–dic". */
export function periodShort(month, startDay = 1) {
  const a = MONTHS_SHORT[Number(month.slice(5, 7)) - 1];
  if (validStartDay(startDay) === 1) return capitalize(a);
  return `${capitalize(a)}–${MONTHS_SHORT[Number(nextMonth(month).slice(5, 7)) - 1]}`;
}

/** "2026-11-25" -> "25 de noviembre" */
export function dateLong(dateStr) {
  return `${dayOf(dateStr)} de ${monthName(monthOf(dateStr))}`;
}

/** "25 nov – 24 dic" */
export function periodRangeText(month, startDay = 1) {
  return `${shortDate(periodStart(month, startDay))} – ${shortDate(periodEnd(month, startDay))}`;
}

const shortDate = (dateStr) => `${dayOf(dateStr)} ${MONTHS_SHORT[Number(dateStr.slice(5, 7)) - 1]}`;

export function purchasesInPeriod(purchases, month, startDay = 1) {
  const a = periodStart(month, startDay);
  const b = periodEnd(month, startDay);
  return purchases.filter((p) => p.date >= a && p.date <= b);
}

/**
 * Cambia el día de inicio. Si el periodo abierto no ha terminado, pasa al periodo que contiene hoy
 * (y lleva el pago anotado con él), salvo que ese periodo ya esté en el historial.
 */
export function changeStartDay(state, day, today) {
  const startDay = validStartDay(day);
  const oldDay = validStartDay(state.startDay);
  const out = { ...state, startDay };
  if (today > periodEnd(state.month, oldDay)) return out; // el periodo viejo ya terminó: primero hay que reiniciarlo
  const target = periodOf(today, startDay);
  if (target === state.month || state.history.some((h) => h.month === target)) return out;
  out.month = target;
  const received = { ...(state.received || {}) };
  if (Number.isInteger(received[state.month]) && !Number.isInteger(received[target])) {
    received[target] = received[state.month];
    delete received[state.month];
  }
  out.received = received;
  return out;
}

// ---------- Semanas ----------

/** Semana del mes según el día: 1–7 → 1, 8–14 → 2, 15–21 → 3, 22–28 → 4, 29+ → 5 */
export function weekOfDay(day) {
  return Math.min(5, Math.floor((day - 1) / 7) + 1);
}

/** Semana del periodo: 7 días desde el día de inicio; desde el día 29 del periodo es la semana 5. Fechas anteriores → 1. */
export function weekOfDate(dateStr, month, startDay = 1) {
  const n = daysBetween(periodStart(month, startDay), dateStr);
  return n < 0 ? 1 : weekOfDay(n + 1);
}

export function weekRange(month, week) {
  const start = (week - 1) * 7 + 1;
  const end = week === 5 ? daysInMonth(month) : week * 7;
  return [start, end];
}

function addDays(dateStr, n) {
  const [y, m, d] = dateStr.split('-').map(Number);
  return todayStr(new Date(y, m - 1, d + n));
}

/** "Semana 1 · 1–7 dic", o "Semana 1 · 25 nov – 1 dic" si la semana cruza de mes. */
export function weekLabel(month, week, startDay = 1) {
  const a = addDays(periodStart(month, startDay), (week - 1) * 7);
  const end = periodEnd(month, startDay);
  const b = week === 5 ? end : addDays(a, 6);
  if (a > end) return `Semana ${week}`;
  if (monthOf(a) === monthOf(b)) return `Semana ${week} · ${dayOf(a)}–${shortDate(b)}`;
  return `Semana ${week} · ${shortDate(a)} – ${shortDate(b)}`;
}

export function purchasesInMonth(purchases, month) {
  return purchases.filter((p) => monthOf(p.date) === month);
}

export function weekTotals(purchases, month, startDay = 1) {
  const weeks = [0, 0, 0, 0, 0];
  for (const p of purchasesInPeriod(purchases, month, startDay)) weeks[weekOfDate(p.date, month, startDay) - 1] += p.amount;
  return weeks;
}

export const sumAmounts = (list) => list.reduce((s, p) => s + p.amount, 0);

export function categoryName(categories, id) {
  return categories.find((c) => c.id === id)?.name ?? 'Otros';
}

/** Total por nombre de categoría: { "Supermercado": 18450 } */
export function totalsByCategory(purchases, categories) {
  const out = {};
  for (const p of purchases) {
    const name = categoryName(categories, p.categoryId);
    out[name] = (out[name] || 0) + p.amount;
  }
  return out;
}

// ---------- Resumen del mes (pestaña Disponible) ----------

export function monthSummary(state, today) {
  const startDay = validStartDay(state.startDay);
  const budget = monthBudget(state);
  const spent = sumAmounts(purchasesInPeriod(state.purchases, state.month, startDay));
  const available = budget - spent;
  const start = periodStart(state.month, startDay);
  const len = periodLength(state.month, startDay);
  const ended = today > periodEnd(state.month, startDay);
  let perDay = null;
  let pace = null;
  if (!ended) {
    const day = today >= start ? daysBetween(start, today) + 1 : 0; // día del periodo (1 = primer día)
    const daysLeft = len - Math.max(day, 1) + 1;
    perDay = available > 0 ? Math.round(available / daysLeft) : 0;
    if (day > 0) {
      const expected = Math.round((budget * day) / len);
      pace = expected - spent; // positivo = por debajo del ritmo
    }
  }
  return { budget, spent, available, perDay, pace, ended, daysInMonth: len };
}

// ---------- Presupuesto de la semana y excedente ----------

/** Gasto por semana del periodo (compras con fecha anterior al periodo cuentan en la semana 1, como al cerrar). */
function periodWeekSpent(state) {
  const startDay = validStartDay(state.startDay);
  const end = periodEnd(state.month, startDay);
  const weeks = [0, 0, 0, 0, 0];
  for (const p of state.purchases) if (p.date <= end) weeks[weekOfDate(p.date, state.month, startDay) - 1] += p.amount;
  return weeks;
}

/**
 * Las semanas del periodo con lo que me toca gastar en cada una: el presupuesto del periodo repartido
 * según los días de cada semana (la 5 tiene de 1 a 3 días). Las semanas suman exactamente el presupuesto.
 */
export function weekPlan(month, startDay, budget) {
  const start = periodStart(month, startDay);
  const end = periodEnd(month, startDay);
  const len = periodLength(month, startDay);
  const weeks = [];
  let prev = 0;
  for (let w = 1; w <= 5; w++) {
    const from = addDays(start, (w - 1) * 7);
    if (from > end) break;
    const to = w === 5 || addDays(from, 6) > end ? end : addDays(from, 6);
    const cum = Math.round((Math.max(0, budget) * (daysBetween(start, to) + 1)) / len);
    weeks.push({ week: w, from, to, budget: cum - prev });
    prev = cum;
  }
  return weeks;
}

/**
 * La semana de hoy: lo que me toca, lo que llevo gastado y lo que me queda (negativo si me pasé).
 * Devuelve null si el periodo ya terminó.
 */
export function weekSummary(state, today) {
  const startDay = validStartDay(state.startDay);
  if (today > periodEnd(state.month, startDay)) return null;
  const plan = weekPlan(state.month, startDay, monthBudget(state));
  const w = plan.find((x) => today <= x.to) || plan[0];
  const spent = periodWeekSpent(state)[w.week - 1];
  const daysLeft = daysBetween(today < w.from ? w.from : today, w.to) + 1; // contando hoy
  return { ...w, spent, available: w.budget - spent, daysLeft };
}

/** Excedente que dejan las semanas ya terminadas del periodo abierto (lo que sobró menos lo que me pasé). */
export function periodSurplus(state, today) {
  const startDay = validStartDay(state.startDay);
  const spent = periodWeekSpent(state);
  return weekPlan(state.month, startDay, monthBudget(state))
    .filter((w) => w.to < today)
    .reduce((sum, w) => sum + w.budget - spent[w.week - 1], 0);
}

/**
 * Excedente acumulado: lo guardado de periodos cerrados más las semanas terminadas de este.
 * Si en la semana en curso ya me pasé, ese exceso se resta al tiro (lo que me sobre se suma al terminar la semana).
 * Puede ser negativo.
 */
export function totalSurplus(state, today) {
  const week = weekSummary(state, today);
  const overNow = week && week.available < 0 ? week.available : 0;
  return (Number.isInteger(state.surplus) ? state.surplus : 0) + periodSurplus(state, today) + overNow;
}

// ---------- Frecuentes ----------

const sameQuick = (q, p) =>
  q.name.trim().toLowerCase() === p.name.trim().toLowerCase() && q.amount === p.amount && q.categoryId === p.categoryId;

export function updateQuickAdds(quickAdds, purchase, today) {
  const list = quickAdds.map((q) => ({ ...q }));
  const found = list.find((q) => sameQuick(q, purchase));
  if (found) {
    found.count += 1;
    found.lastUsed = today;
  } else {
    list.push({ name: purchase.name.trim(), amount: purchase.amount, categoryId: purchase.categoryId, count: 1, lastUsed: today });
  }
  return list;
}

export function visibleQuickAdds(quickAdds, today, max = 6) {
  return quickAdds
    .filter((q) => !q.lastUsed || daysBetween(q.lastUsed, today) <= 60)
    .sort((a, b) => b.count - a.count || (b.lastUsed || '').localeCompare(a.lastUsed || ''))
    .slice(0, max);
}

// ---------- Reiniciar mes ----------

/** Lo que se guardaría al cerrar el periodo abierto. */
export function monthRecord(state, now = new Date()) {
  const startDay = validStartDay(state.startDay);
  const start = periodStart(state.month, startDay);
  const end = periodEnd(state.month, startDay);
  const closed = state.purchases.filter((p) => p.date <= end);
  const weeks = [0, 0, 0, 0, 0];
  // Fechas anteriores al periodo (raro) cuentan en la semana 1.
  for (const p of closed) weeks[weekOfDate(p.date, state.month, startDay) - 1] += p.amount;
  return {
    month: state.month,
    start,
    end,
    weeks,
    total: sumAmounts(closed),
    count: closed.length,
    byCategory: totalsByCategory(closed, state.categories),
    budget: monthBudget(state),
    savingsGoal: state.savingsGoal || 0,
    leftAfterFixed: leftAfterFixed(state),
    surplus: monthBudget(state) - sumAmounts(closed), // las semanas suman el presupuesto
    closedAt: now.toISOString(),
  };
}

/** Cierra el periodo: guarda el resumen, borra sus compras y abre el siguiente (o el de hoy). */
export function closeMonth(state, today, now = new Date()) {
  const startDay = validStartDay(state.startDay);
  const record = monthRecord(state, now);
  const history = state.history.filter((h) => h.month !== state.month);
  history.push(record);
  history.sort((a, b) => a.month.localeCompare(b.month));
  const next = nextMonth(state.month);
  const todayPeriod = periodOf(today, startDay);
  return {
    ...state,
    month: todayPeriod > next ? todayPeriod : next,
    purchases: state.purchases.filter((p) => p.date > record.end),
    history,
    surplus: nextSurplus(state.surplus, record.surplus),
  };
}

/**
 * Excedente que pasa al periodo siguiente al cerrar uno. Lo que sobra en un periodo dura solo el siguiente:
 * - Si lo que traía era positivo, se usa primero para cubrir lo que me pasé; lo que no usé caduca.
 *   Pasa solo lo que sobró en este periodo (o la deuda, si me pasé más de lo que traía).
 * - Si traía deuda (negativo), no caduca: lo que sobre en este periodo primero la paga.
 */
export function nextSurplus(carried, periodSurplus) {
  const c = Number.isInteger(carried) ? carried : 0;
  if (c < 0) return c + periodSurplus;
  return periodSurplus >= 0 ? periodSurplus : Math.min(0, c + periodSurplus);
}

/** Día de inicio con que se cerró un periodo guardado (los cierres viejos no lo tienen: mes calendario). */
export const recordStartDay = (record) => (record.start ? dayOf(record.start) : 1);

/** "noviembre" o "noviembre–diciembre" */
export const recordName = (record) => periodName(record.month, recordStartDay(record));

export const recordLabel = (record) => periodLabel(record.month, recordStartDay(record));

/** Promedio por semana de los meses guardados. */
export function averageWeeks(history) {
  if (!history.length) return null;
  return [0, 1, 2, 3, 4].map((i) => Math.round(history.reduce((s, h) => s + (h.weeks[i] || 0), 0) / history.length));
}

/** Ahorro real de un mes cerrado. */
export const realSavings = (record) => record.leftAfterFixed - record.total;
