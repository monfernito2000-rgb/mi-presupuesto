// Estado, guardado en localStorage, migraciones e importar/exportar.
import { todayStr, monthOf, CURRENCIES, validStartDay, periodOf } from './calc.js';

export const STORAGE_KEY = 'mi-presupuesto:v1';
export const CURRENT_VERSION = 5;

export const DEFAULT_CATEGORIES = [
  'Supermercado', 'Comedor', 'Cafés y snacks', 'Salidas y ocio', 'Hogar y limpieza',
  'Ropa', 'Salud y farmacia', 'Transporte', 'Otros',
];

const slug = (s) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

export function newId() {
  if (globalThis.crypto?.randomUUID) return crypto.randomUUID();
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
}

export function defaultCategories() {
  return DEFAULT_CATEGORIES.map((name) => ({ id: 'cat-' + slug(name), name }));
}

export function emptyState(today = todayStr()) {
  return {
    version: CURRENT_VERSION,
    month: monthOf(today),
    startDay: 1,
    savingsGoal: 0,
    currency: 'EUR',
    salaryLines: [],
    received: {},
    incomes: [],
    fixed: [],
    categories: defaultCategories(),
    purchases: [],
    quickAdds: [],
    history: [],
    surplus: 0,
  };
}

// Una función por versión: migrations[n] convierte datos de la versión n a la n + 1.
const migrations = {
  // v2: pago recibido por mes ({ "2026-11": 190000 }), para sueldos irregulares.
  1: (d) => ({ ...d, version: 2, received: {} }),
  // v3: moneda para mostrar los montos ("EUR", "CLP" o "USD"). Solo cambia el símbolo.
  2: (d) => ({ ...d, version: 3, currency: 'EUR' }),
  // v4: día en que empieza el periodo (1–28). 1 = mes calendario, como antes.
  3: (d) => ({ ...d, version: 4, startDay: 1 }),
  // v5: excedente acumulado (lo que sobró o faltó en las semanas de los periodos cerrados). Empieza en 0.
  4: (d) => ({ ...d, version: 5, surplus: 0 }),
};

export function migrate(data) {
  let d = { ...data };
  if (!d.version) d.version = 1;
  if (d.version > CURRENT_VERSION) throw new Error('El respaldo es de una versión más nueva de la app.');
  while (d.version < CURRENT_VERSION) {
    const step = migrations[d.version];
    if (!step) throw new Error(`No hay migración desde la versión ${d.version}.`);
    d = step(d);
  }
  return d;
}

const isInt = (n) => Number.isInteger(n);
const isDate = (s) => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s);
const isMonth = (s) => typeof s === 'string' && /^\d{4}-\d{2}$/.test(s);

/** Revisa el formato y completa lo que falte. Lanza un Error con un mensaje legible si no sirve. */
export function normalize(raw, today = todayStr()) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new Error('El archivo no tiene el formato de un respaldo.');
  const d = migrate(raw);
  const arr = (k) => {
    if (d[k] == null) return [];
    if (!Array.isArray(d[k])) throw new Error(`"${k}" debería ser una lista.`);
    return d[k];
  };
  const fail = (what) => { throw new Error(`Hay un dato inválido en ${what}.`); };

  const salaryLines = arr('salaryLines').map((l) => {
    if (typeof l?.name !== 'string' || !isInt(l.amount)) fail('el sueldo');
    return { id: l.id || newId(), name: l.name, amount: l.amount, sign: l.sign === -1 ? -1 : 1, note: l.note || '' };
  });
  const item = (what) => (i) => {
    if (typeof i?.name !== 'string' || !isInt(i.amount)) fail(what);
    return { id: i.id || newId(), name: i.name, amount: i.amount, freq: i.freq === 'weekly' ? 'weekly' : 'monthly', active: i.active !== false, note: i.note || '' };
  };
  const received = {};
  if (d.received != null) {
    if (typeof d.received !== 'object' || Array.isArray(d.received)) fail('el pago del mes');
    for (const [m, v] of Object.entries(d.received)) {
      if (!isMonth(m) || !isInt(v) || v < 0) fail('el pago del mes');
      received[m] = v;
    }
  }
  const incomes = arr('incomes').map(item('otros ingresos'));
  const fixed = arr('fixed').map(item('gastos fijos'));
  let categories = arr('categories').map((c) => {
    if (typeof c?.name !== 'string') fail('las categorías');
    return { id: c.id || newId(), name: c.name };
  });
  if (!categories.length) categories = defaultCategories();
  const purchases = arr('purchases').map((p) => {
    if (typeof p?.name !== 'string' || !isInt(p.amount) || !isDate(p.date)) fail('las compras');
    return { id: p.id || newId(), name: p.name, amount: p.amount, categoryId: p.categoryId, date: p.date, createdAt: p.createdAt || new Date().toISOString() };
  });
  const quickAdds = arr('quickAdds').map((q) => {
    if (typeof q?.name !== 'string' || !isInt(q.amount)) fail('los frecuentes');
    return { name: q.name, amount: q.amount, categoryId: q.categoryId, count: isInt(q.count) ? q.count : 1, lastUsed: isDate(q.lastUsed) ? q.lastUsed : today };
  });
  const history = arr('history').map((h) => {
    if (!isMonth(h?.month) || !Array.isArray(h.weeks)) fail('el historial');
    const weeks = [0, 1, 2, 3, 4].map((i) => (isInt(h.weeks[i]) ? h.weeks[i] : 0));
    return {
      month: h.month, ...(isDate(h.start) && isDate(h.end) ? { start: h.start, end: h.end } : {}), weeks, total: isInt(h.total) ? h.total : weeks.reduce((a, b) => a + b, 0), count: isInt(h.count) ? h.count : 0,
      byCategory: h.byCategory && typeof h.byCategory === 'object' ? h.byCategory : {},
      budget: h.budget | 0, savingsGoal: h.savingsGoal | 0, leftAfterFixed: h.leftAfterFixed | 0, ...(isInt(h.surplus) ? { surplus: h.surplus } : {}), closedAt: h.closedAt || '',
    };
  });

  // Asegura que exista "Otros" (destino de las compras de categorías borradas).
  if (!categories.some((c) => c.name === 'Otros')) categories.push({ id: 'cat-otros', name: 'Otros' });
  const otros = categories.find((c) => c.name === 'Otros').id;
  const ids = new Set(categories.map((c) => c.id));
  for (const p of purchases) if (!ids.has(p.categoryId)) p.categoryId = otros;
  for (const q of quickAdds) if (!ids.has(q.categoryId)) q.categoryId = otros;

  return {
    version: CURRENT_VERSION,
    month: isMonth(d.month) ? d.month : periodOf(today, d.startDay),
    startDay: validStartDay(d.startDay),
    savingsGoal: isInt(d.savingsGoal) ? d.savingsGoal : 0,
    currency: CURRENCIES[d.currency] ? d.currency : 'EUR',
    salaryLines, received, incomes, fixed, categories, purchases, quickAdds, history,
    surplus: isInt(d.surplus) ? d.surplus : 0,
    ...(ids.has(d.lastCategoryId) ? { lastCategoryId: d.lastCategoryId } : {}),
  };
}

export function parseBackup(text) {
  let raw;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new Error('El texto no es un JSON válido. Revisa que lo copiaste completo.');
  }
  return normalize(raw);
}

// ---------- Guardado ----------

export function load() {
  let text;
  try {
    text = localStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
  if (!text) return null;
  try {
    return normalize(JSON.parse(text));
  } catch (e) {
    console.error('No se pudieron leer los datos guardados', e);
    // Guarda una copia del texto dañado para no perderlo.
    try { localStorage.setItem(STORAGE_KEY + ':danado', text); } catch {}
    return null;
  }
}

export function save(state) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    return true;
  } catch (e) {
    console.error('No se pudo guardar', e);
    return false;
  }
}

export function clearAll() {
  try { localStorage.removeItem(STORAGE_KEY); } catch {}
}

export function backupText(state) {
  return JSON.stringify(state, null, 2);
}

export function backupFileName(today = todayStr()) {
  return `presupuesto-respaldo-${today}.json`;
}
