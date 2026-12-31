// Pestaña 2: compras del mes, comparación semana a semana, historial y reinicio del mes.
import {
  formatMoney, weekOfDate, weekLabel, weekTotals, purchasesInPeriod, periodStart, periodEnd, periodLabel,
  periodName, periodShort, periodRangeText, validStartDay, dateLong, recordName, recordLabel, recordStartDay,
  sumAmounts, totalsByCategory, categoryName, dayLabel, closeMonth, monthRecord, averageWeeks, realSavings,
  parseAmount, formatAmountInput, nextMonth, currencySymbol,
} from '../calc.js';
import { esc, icons, openSheet, openConfirm, textField } from '../ui.js';
import { sortPurchases } from './disponible.js';

export function render(root, ctx) {
  const s = ctx.state;
  const startDay = validStartDay(s.startDay);
  const start = periodStart(s.month, startDay);
  const end = periodEnd(s.month, startDay);
  const monthly = startDay === 1; // con día 1 hablo de "mes"; si no, de "periodo"
  const unit = monthly ? 'mes' : 'periodo';
  const monthPurchases = purchasesInPeriod(s.purchases, s.month, startDay);
  const later = sortPurchases(s.purchases.filter((p) => p.date > end));
  const earlier = sortPurchases(s.purchases.filter((p) => p.date < start));
  const total = sumAmounts(monthPurchases);
  const byCat = Object.entries(totalsByCategory(monthPurchases, s.categories)).sort((a, b) => b[1] - a[1]);
  const maxCat = byCat[0]?.[1] || 1;

  // Agrupa por semana, la más reciente primero.
  const groups = [5, 4, 3, 2, 1]
    .map((w) => ({ w, items: sortPurchases(monthPurchases.filter((p) => weekOfDate(p.date, s.month, startDay) === w)) }))
    .filter((g) => g.items.length);

  const row = (p) => `
    <li class="row-item purchase">
      <button type="button" class="row-main row-tap" data-edit="${esc(p.id)}" aria-label="Corregir ${esc(p.name)}">
        <span class="row-name">${esc(p.name)}</span>
        <span class="row-sub">${esc(categoryName(s.categories, p.categoryId))} · ${esc(dayLabel(p.date))}</span>
      </button>
      <span class="row-amount">${formatMoney(p.amount)}</span>
      <button type="button" class="icon-btn danger" data-del="${esc(p.id)}" aria-label="Eliminar ${esc(p.name)}">${icons.trash}</button>
    </li>`;

  const next = periodName(nextMonth(s.month), startDay);

  root.innerHTML = `
    <section class="card" aria-labelledby="sum-title">
      <p class="eyebrow">${esc(periodLabel(s.month, startDay))}${monthly ? '' : ` <span class="eyebrow-sub">${esc(periodRangeText(s.month, startDay))}</span>`}</p>
      <h2 id="sum-title" class="total-line">Gastado <strong>${formatMoney(total)}</strong></h2>
      <p class="muted small">${monthPurchases.length} ${monthPurchases.length === 1 ? 'compra' : 'compras'}</p>
      ${byCat.length ? `<ul class="hbars">${byCat.map(([name, v]) => `
        <li><span class="hbar-label">${esc(name)}</span><span class="hbar-value">${formatMoney(v)}</span>
          <span class="hbar-track"><span style="width:${(v / maxCat) * 100}%"></span></span></li>`).join('')}</ul>` : ''}
    </section>

    <section class="card" aria-labelledby="list-title">
      <h2 id="list-title">Compras del ${unit}</h2>
      ${groups.length ? groups.map((g) => `
        <div class="week-group">
          <h3 class="week-head"><span>${esc(weekLabel(s.month, g.w, startDay))}</span><span>${formatMoney(sumAmounts(g.items))}</span></h3>
          <ul class="rows">${g.items.map(row).join('')}</ul>
        </div>`).join('') : `<p class="muted">Todavía no hay compras ${monthly ? 'este mes' : 'en este periodo'}. Regístralas en Disponible.</p>`}
      ${earlier.length ? `
        <div class="week-group">
          <h3 class="week-head"><span>${monthly ? 'De meses anteriores' : `De antes del ${esc(dateLong(start))}`}</span><span>${formatMoney(sumAmounts(earlier))}</span></h3>
          <p class="muted small">Se guardarán al reiniciar el ${unit}.</p>
          <ul class="rows">${earlier.map(row).join('')}</ul>
        </div>` : ''}
    </section>

    ${later.length ? `
      <section class="card" aria-labelledby="later-title">
        <h2 id="later-title" class="week-head"><span>Ya registradas para ${esc(next)}</span><span>${formatMoney(sumAmounts(later))}</span></h2>
        <p class="muted small">Cuentan para el ${unit} siguiente cuando reinicies el ${unit}.</p>
        <ul class="rows">${later.map(row).join('')}</ul>
      </section>` : ''}

    ${comparison(s)}
    ${historyList(s)}

    <section class="card reset-card" id="reset">
      <h2>Reiniciar ${unit}</h2>
      <p class="muted small">Guarda el resumen de ${esc(periodName(s.month, startDay))} en el historial y empieza el ${unit} siguiente. Tu sueldo, gastos fijos, categorías y frecuentes no cambian.</p>
      <button type="button" class="btn secondary block" data-act="reset">Reiniciar ${unit}</button>
    </section>`;

  root.querySelectorAll('[data-del]').forEach((b) =>
    b.addEventListener('click', () => {
      const id = b.dataset.del;
      ctx.update((st) => {
        st.purchases = st.purchases.filter((p) => p.id !== id);
      }, { message: 'Compra eliminada' });
    }),
  );
  root.querySelectorAll('[data-edit]').forEach((b) => b.addEventListener('click', () => editPurchase(ctx, b.dataset.edit)));
  root.querySelector('[data-act=reset]').addEventListener('click', () => confirmReset(ctx));
}

function editPurchase(ctx, id) {
  const s = ctx.state;
  const p = s.purchases.find((x) => x.id === id);
  if (!p) return;
  const start = periodStart(s.month, s.startDay);
  const min = p.date < start ? p.date : start;
  openSheet({
    title: 'Corregir compra',
    body: `
      ${textField({ name: 'name', label: 'Nombre', value: p.name })}
      <div class="row">
        <label class="field"><span>Precio</span><span class="money-input"><input name="amount" type="text" inputmode="decimal" autocomplete="off" required value="${esc(formatAmountInput(p.amount))}"><span aria-hidden="true">${esc(currencySymbol())}</span></span></label>
        <label class="field"><span>Fecha</span><input name="date" type="date" required min="${min}" value="${p.date}"></label>
      </div>
      <label class="field"><span>Categoría</span><select name="cat">${s.categories.map((c) => `<option value="${esc(c.id)}" ${c.id === p.categoryId ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select></label>`,
    extraButtons: `<button type="button" class="btn danger-outline" data-action="delete">${icons.trash}<span>Eliminar</span></button>`,
    actions: {
      delete: () => ctx.update((st) => { st.purchases = st.purchases.filter((x) => x.id !== id); }, { message: 'Compra eliminada' }),
    },
    onSubmit: (f) => {
      const name = f.elements.name.value.trim();
      const amount = parseAmount(f.elements.amount.value);
      const date = f.elements.date.value;
      if (!name) return 'Escribe el nombre de la compra.';
      if (amount == null) return 'Escribe un precio válido, por ejemplo 6,30.';
      if (amount <= 0) return 'El precio tiene que ser mayor que 0.';
      if (!date) return 'Elige la fecha.';
      if (date < min) return `La fecha no puede ser anterior al ${dateLong(min)}.`;
      ctx.update((st) => {
        Object.assign(st.purchases.find((x) => x.id === id), { name, amount, date, categoryId: f.elements.cat.value });
      }, { message: 'Compra corregida' });
    },
  });
}

function confirmReset(ctx) {
  const s = ctx.state;
  const rec = monthRecord(s);
  const keep = s.purchases.length - rec.count;
  const name = periodName(s.month, s.startDay);
  const unit = validStartDay(s.startDay) === 1 ? 'mes' : 'periodo';
  const inHistory = s.history.some((h) => h.month === s.month);
  let text = `Se guardará el gasto por semana y por categoría de ${name} (${formatMoney(rec.total)}, ${rec.count} ${rec.count === 1 ? 'compra' : 'compras'}) y se borrarán las compras.`;
  if (keep) text += ` Las ${keep} ${keep === 1 ? 'compra' : 'compras'} con fecha posterior se quedan para el ${unit} nuevo.`;
  if (inHistory) text += ` ${capital(name)} ya estaba en el historial: se reemplazará.`;
  text += ' Sueldo, gastos fijos, ahorro, categorías y frecuentes no cambian.';
  openConfirm({
    title: `¿Reiniciar ${name}?`,
    text,
    buttons: [
      { label: 'Exportar respaldo antes', kind: 'secondary', keepOpen: true, onClick: () => ctx.exportBackup() },
      { label: 'Cancelar', kind: 'secondary' },
      {
        label: 'Reiniciar',
        kind: 'primary',
        onClick: () => {
          const out = closeMonth(ctx.state, ctx.today());
          ctx.update((st) => Object.assign(st, out), { message: `${capital(name)} guardado en el historial` });
          ctx.navigate('disponible');
        },
      },
    ],
  });
}

const capital = (t) => t[0].toUpperCase() + t.slice(1);

// ---------- Comparación semana a semana ----------

function comparison(s) {
  const startDay = validStartDay(s.startDay);
  const current = weekTotals(s.purchases, s.month, startDay);
  const past = s.history.filter((h) => h.month < s.month);
  const prev = past[past.length - 1] || null;
  const avg = averageWeeks(past.length ? past : []);
  const prevLabel = prev ? capital(recordName(prev)) : '';
  const prevShort = prev ? periodShort(prev.month, recordStartDay(prev)) : '';
  const unit = startDay === 1 ? 'mes' : 'periodo';
  const max = Math.max(1, ...current, ...(prev ? prev.weeks : []), ...(avg || []));

  // Barras horizontales agrupadas: se leen mejor que verticales en 360 px.
  const W = 320, left = 30, right = 78, barH = 13, gap = 3, rowH = prev ? 44 : 28;
  const area = W - left - right;
  const x = (v) => left + (v / max) * area;
  const rows = current.map((v, i) => {
    const y = i * rowH + 4;
    const bars = [
      `<rect class="bar-cur" x="${left}" y="${y}" width="${Math.max(v ? 2 : 0, x(v) - left)}" height="${barH}" rx="3"/>
       <text class="bar-val" x="${x(v) + 4}" y="${y + barH - 3}">${formatMoney(v)}</text>`,
    ];
    if (prev) {
      const pv = prev.weeks[i] || 0;
      const y2 = y + barH + gap;
      bars.push(`<rect class="bar-prev" x="${left}" y="${y2}" width="${Math.max(pv ? 2 : 0, x(pv) - left)}" height="${barH}" rx="3"/>
        <text class="bar-val muted-fill" x="${x(pv) + 4}" y="${y2 + barH - 3}">${formatMoney(pv)}</text>`);
    }
    if (avg) {
      const ax = x(avg[i]);
      bars.push(`<line class="avg-mark" x1="${ax}" x2="${ax}" y1="${y - 3}" y2="${y + (prev ? barH * 2 + gap : barH) + 3}"/>`);
    }
    return `<text class="bar-label" x="0" y="${y + (prev ? barH + 2 : barH - 3)}">S${i + 1}</text>${bars.join('')}`;
  });
  const H = rowH * 5 + 4;
  const desc = current.map((v, i) => `Semana ${i + 1}: ${formatMoney(v)}${prev ? `, ${prevLabel} ${formatMoney(prev.weeks[i] || 0)}` : ''}${avg ? `, promedio ${formatMoney(avg[i])}` : ''}`).join('. ');

  const diffCell = (i) => {
    if (!prev) return '';
    const d = current[i] - (prev.weeks[i] || 0);
    if (d === 0) return '<td class="num">=</td>';
    return `<td class="num ${d > 0 ? 'bad' : 'good'}">${d > 0 ? '▲' : '▼'} ${formatMoney(Math.abs(d), { symbol: false })}</td>`;
  };

  return `
    <section class="card" aria-labelledby="cmp-title">
      <h2 id="cmp-title">Semana a semana</h2>
      <ul class="legend">
        <li><span class="swatch cur"></span>${esc(capital(periodName(s.month, startDay)))}</li>
        ${prev ? `<li><span class="swatch prev"></span>${esc(prevLabel)}</li>` : ''}
        ${avg ? `<li><span class="swatch avg"></span>Promedio (${past.length} ${past.length === 1 ? unit : unit + 'es'})</li>` : ''}
      </ul>
      <svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(desc)}">${rows.join('')}</svg>
      ${!past.length ? `<p class="muted small">Cuando reinicies el ${unit}, aquí podrás compararlo.</p>` : ''}
      <div class="table-wrap">
        <table class="cmp">
          <thead><tr><th scope="col">Semana</th><th scope="col" class="num">${esc(periodShort(s.month, startDay))}</th>
            ${prev ? `<th scope="col" class="num">${esc(prevShort)}</th><th scope="col" class="num">Dif.</th>` : ''}
            ${avg ? '<th scope="col" class="num">Prom.</th>' : ''}</tr></thead>
          <tbody>${current.map((v, i) => `<tr><th scope="row">S${i + 1}</th><td class="num">${formatMoney(v, { symbol: false })}</td>
            ${prev ? `<td class="num">${formatMoney(prev.weeks[i] || 0, { symbol: false })}</td>${diffCell(i)}` : ''}
            ${avg ? `<td class="num">${formatMoney(avg[i], { symbol: false })}</td>` : ''}</tr>`).join('')}</tbody>
          <tfoot><tr><th scope="row">Total</th><td class="num">${formatMoney(sumAmounts(current.map((amount) => ({ amount }))), { symbol: false })}</td>
            ${prev ? `<td class="num">${formatMoney(prev.total, { symbol: false })}</td><td></td>` : ''}
            ${avg ? `<td class="num">${formatMoney(avg.reduce((a, b) => a + b, 0), { symbol: false })}</td>` : ''}</tr></tfoot>
        </table>
      </div>
      <p class="muted small">Montos en ${esc(currencySymbol())}. ▲ gastaste más que la misma semana de ${prev ? esc(prevLabel.toLowerCase()) : `el ${unit} anterior`}, ▼ gastaste menos.</p>
    </section>`;
}

// ---------- Historial ----------

function historyList(s) {
  if (!s.history.length) return '';
  const items = [...s.history].reverse();
  return `
    <section class="card" aria-labelledby="hist-title">
      <h2 id="hist-title">Historial</h2>
      <ul class="history">${items.map((h) => {
        const saved = realSavings(h);
        const cats = Object.entries(h.byCategory).sort((a, b) => b[1] - a[1]);
        return `<li><details>
          <summary><span class="hist-month">${esc(recordLabel(h))}</span>
            <span class="hist-sub">gastaste ${formatMoney(h.total)} de ${formatMoney(h.budget)} · ${saved >= 0 ? `ahorraste ${formatMoney(saved)}` : `te faltaron ${formatMoney(-saved)}`}</span></summary>
          <div class="hist-body">
            <h4>Por semana</h4>
            <ul class="mini">${h.weeks.map((v, i) => `<li><span>${esc(weekLabel(h.month, i + 1, recordStartDay(h)))}</span><span>${formatMoney(v)}</span></li>`).join('')}</ul>
            <h4>Por categoría</h4>
            <ul class="mini">${cats.length ? cats.map(([n, v]) => `<li><span>${esc(n)}</span><span>${formatMoney(v)}</span></li>`).join('') : '<li><span class="muted">Sin compras</span></li>'}</ul>
            <p class="muted small">${h.count} ${h.count === 1 ? 'compra' : 'compras'} · meta de ahorro ${formatMoney(h.savingsGoal)}${Number.isInteger(h.surplus) ? ` · excedente ${h.surplus > 0 ? '+' : ''}${formatMoney(h.surplus)}` : ''}</p>
          </div>
        </details></li>`;
      }).join('')}</ul>
    </section>`;
}
