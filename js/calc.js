// Funciones puras: montos, fechas, semanas, presupuesto y cierre de mes.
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

// ---------- Semanas ----------

/** Semana del mes según el día: 1–7 → 1, 8–14 → 2, 15–21 → 3, 22–28 → 4, 29+ → 5 */
export function weekOfDay(day) {
  return Math.min(5, Math.floor((day - 1) / 7) + 1);
}

export function weekRange(month, week) {
  const start = (week - 1) * 7 + 1;
  const end = week === 5 ? daysInMonth(month) : week * 7;
  return [start, end];
}

/** "Semana 1 · 1–7 dic" */
export function weekLabel(month, week) {
  const [s, e] = weekRange(month, week);
  const short = MONTHS_SHORT[Number(month.slice(5, 7)) - 1];
  return s > e ? `Semana ${week}` : `Semana ${week} · ${s}–${e} ${short}`;
}

export function purchasesInMonth(purchases, month) {
  return purchases.filter((p) => monthOf(p.date) === month);
}

export function weekTotals(purchases, month) {
  const weeks = [0, 0, 0, 0, 0];
  for (const p of purchasesInMonth(purchases, month)) weeks[weekOfDay(dayOf(p.date)) - 1] += p.amount;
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
  const budget = monthBudget(state);
  const spent = sumAmounts(purchasesInMonth(state.purchases, state.month));
  const available = budget - spent;
  const dim = daysInMonth(state.month);
  const todayMonth = monthOf(today);
  const ended = todayMonth > state.month;
  let perDay = null;
  let pace = null;
  if (!ended) {
    const day = todayMonth === state.month ? dayOf(today) : 0;
    const daysLeft = dim - Math.max(day, 1) + 1;
    perDay = available > 0 ? Math.round(available / daysLeft) : 0;
    if (day > 0) {
      const expected = Math.round((budget * day) / dim);
      pace = expected - spent; // positivo = por debajo del ritmo
    }
  }
  return { budget, spent, available, perDay, pace, ended, daysInMonth: dim };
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

/** Lo que se guardaría al cerrar el mes abierto. */
export function monthRecord(state, now = new Date()) {
  const closed = state.purchases.filter((p) => monthOf(p.date) <= state.month);
  const weeks = [0, 0, 0, 0, 0];
  for (const p of closed) {
    if (monthOf(p.date) === state.month) weeks[weekOfDay(dayOf(p.date)) - 1] += p.amount;
    else weeks[0] += p.amount; // fechas anteriores al mes (raro): cuentan en la semana 1
  }
  return {
    month: state.month,
    weeks,
    total: sumAmounts(closed),
    count: closed.length,
    byCategory: totalsByCategory(closed, state.categories),
    budget: monthBudget(state),
    savingsGoal: state.savingsGoal || 0,
    leftAfterFixed: leftAfterFixed(state),
    closedAt: now.toISOString(),
  };
}

/** Cierra el mes: guarda el resumen, borra sus compras y abre el mes siguiente (o el de hoy). */
export function closeMonth(state, today, now = new Date()) {
  const record = monthRecord(state, now);
  const history = state.history.filter((h) => h.month !== state.month);
  history.push(record);
  history.sort((a, b) => a.month.localeCompare(b.month));
  const next = nextMonth(state.month);
  const todayMonth = monthOf(today);
  return {
    ...state,
    month: todayMonth > next ? todayMonth : next,
    purchases: state.purchases.filter((p) => monthOf(p.date) > state.month),
    history,
  };
}

/** Promedio por semana de los meses guardados. */
export function averageWeeks(history) {
  if (!history.length) return null;
  return [0, 1, 2, 3, 4].map((i) => Math.round(history.reduce((s, h) => s + (h.weeks[i] || 0), 0) / history.length));
}

/** Ahorro real de un mes cerrado. */
export const realSavings = (record) => record.leftAfterFixed - record.total;
