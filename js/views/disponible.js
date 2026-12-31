// Pestaña 1: cuánto queda y registrar compras.
import {
  formatMoney, monthSummary, monthName, monthOf, dayLabel, categoryName,
  updateQuickAdds, visibleQuickAdds, parseAmount, formatAmountInput, receivedFor, currencySymbol,
  periodLabel, periodName, periodStart, periodRangeText, dateLong, validStartDay, weekSummary, weekLabel, totalSurplus,
} from '../calc.js';
import { newId } from '../store.js';
import { esc, icons } from '../ui.js';
import { focusPay, focusStartDay } from './sueldo.js';

// Lo que estoy escribiendo en el formulario sobrevive a un nuevo dibujado (por ejemplo al tocar Deshacer).
const draft = { name: '', amount: '', date: null };
let editingQuick = false;
let lastAnnounced = null;

export function sortPurchases(list) {
  return [...list].sort((a, b) => b.date.localeCompare(a.date) || (b.createdAt || '').localeCompare(a.createdAt || ''));
}

export function addPurchase(ctx, { name, amount, categoryId, date }) {
  const today = ctx.today();
  ctx.update((s) => {
    s.purchases.push({ id: newId(), name: name.trim(), amount, categoryId, date, createdAt: new Date().toISOString() });
    s.quickAdds = updateQuickAdds(s.quickAdds, { name, amount, categoryId }, today);
    s.lastCategoryId = categoryId;
  }, { message: 'Compra agregada' });
}

export function render(root, ctx) {
  const s = ctx.state;
  const today = ctx.today();
  const sum = monthSummary(s, today);
  const pct = sum.budget > 0 ? Math.min(100, (sum.spent / sum.budget) * 100) : sum.spent > 0 ? 100 : 0;
  const catId = s.categories.some((c) => c.id === s.lastCategoryId) ? s.lastCategoryId : s.categories[0]?.id;
  const startDay = validStartDay(s.startDay);
  const start = periodStart(s.month, startDay);
  const pName = periodName(s.month, startDay);
  const unit = startDay === 1 ? 'el mes' : 'el periodo';
  if (!draft.date || draft.date < start) draft.date = today < start ? start : today;
  const names = [...new Set([...s.quickAdds.map((q) => q.name), ...s.purchases.map((p) => p.name)])].slice(0, 200);
  const quick = visibleQuickAdds(s.quickAdds, today);
  const recent = sortPurchases(s.purchases).slice(0, 5);

  // El contador grande muestra la semana; el mes completo queda debajo, más chico.
  const wk = sum.budget > 0 ? weekSummary(s, today) : null;
  const shown = wk ? wk.available : sum.available;
  const over = shown < 0;
  const monthOver = sum.available < 0;
  const ofWeek = (wk && wk.budget > 0) ? Math.min(100, (wk.spent / wk.budget) * 100) : wk?.spent > 0 ? 100 : 0;
  const bar = wk ? ofWeek : pct;
  const label = wk ? 'Te quedan esta semana' : (over ? 'Te pasaste por' : 'Te quedan');
  // En la semana el monto lleva signo (−12,30 € si me pasé); sin semana se mantiene "Te pasaste por".
  const shownText = wk ? formatMoney(shown) : formatMoney(Math.abs(shown));
  const surplus = wk ? totalSurplus(s, today) : null;

  let paceText = '';
  if (!wk && sum.pace != null && sum.budget > 0) {
    paceText = sum.pace >= 0
      ? `vas ${formatMoney(sum.pace)} por debajo de tu ritmo`
      : `vas ${formatMoney(-sum.pace)} por encima de tu ritmo`;
  }
  let perDayText = '';
  if (wk && wk.available > 0) perDayText = wk.daysLeft > 1 ? `≈ ${formatMoney(Math.round(wk.available / wk.daysLeft))} por día hasta el ${dateLong(wk.to)}` : 'para hoy, último día de la semana';
  else if (!wk && sum.perDay != null && sum.available > 0) perDayText = `≈ ${formatMoney(sum.perDay)} por día`;
  const sub = [perDayText, paceText].filter(Boolean).join(' · ');

  root.innerHTML = `
    <section class="card hero ${over ? 'over' : ''}" aria-labelledby="hero-label">
      <p class="eyebrow">${esc(periodLabel(s.month, startDay))}${startDay === 1 ? '' : ` <span class="eyebrow-sub">${esc(periodRangeText(s.month, startDay))}</span>`}</p>
      ${sum.ended ? `
        <div class="notice warn">
          <p>${esc(capital(pName))} terminó. Reinicia ${unit} en Compras.</p>
          <button type="button" class="btn small primary" data-act="go-reset">Ir a reiniciar</button>
          ${startDay === 1 ? `<p class="small">¿Tu sueldo llega antes de fin de mes?
            <button type="button" class="link" data-act="go-start-day">Cambiar el día en que empieza tu mes</button></p>` : ''}
        </div>` : ''}
      ${wk ? `<p class="week-tag">${esc(weekLabel(s.month, wk.week, startDay))}</p>` : ''}
      <p class="hero-label" id="hero-label">${label}</p>
      <p class="hero-amount" aria-live="polite">${shownText}</p>
      <div class="progress ${over ? 'over' : ''}" role="progressbar" aria-label="${wk ? 'Gastado del presupuesto de la semana' : 'Gastado del presupuesto'}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(bar)}">
        <span style="width:${bar}%"></span>
      </div>
      ${wk ? `
        <p class="progress-text"><strong>${formatMoney(wk.spent, { symbol: false })}</strong> de ${formatMoney(wk.budget)} para esta semana</p>
        ${sub ? `<p class="muted pace">${esc(sub)}</p>` : ''}
        <p class="month-line ${monthOver ? 'bad' : ''}">${monthOver ? `En ${unit} te pasaste por` : `En ${unit} te quedan`}
          <strong>${formatMoney(Math.abs(sum.available))}</strong> de ${formatMoney(sum.budget)}</p>
        <p class="surplus-line ${surplus < 0 ? 'bad' : surplus > 0 ? 'good' : ''}"><span>Excedente acumulado</span>
          <strong>${surplus > 0 ? '+' : ''}${formatMoney(surplus)}</strong></p>
        <p class="muted small">Al terminar cada semana, lo que te sobró se suma y lo que te pasaste se resta.</p>` : `
        <p class="progress-text"><strong>${formatMoney(sum.spent, { symbol: false })}</strong> de ${formatMoney(sum.budget)}</p>
        ${sub ? `<p class="muted pace ${sum.pace != null && sum.pace < 0 ? 'bad' : ''}">${esc(sub)}</p>` : ''}`}
      ${!sum.ended && s.salaryLines.length && receivedFor(s) == null ? `
        <p class="pay-hint small">Calculado con tu sueldo habitual.
          <button type="button" class="link" data-act="go-pay">Anotar el pago de ${esc(pName)}</button></p>` : ''}
    </section>

    ${sum.budget <= 0 && !s.salaryLines.length && receivedFor(s) == null ? `
      <section class="card notice-card">
        <h2>Primero, tu sueldo</h2>
        <p>Carga tu sueldo y tus gastos fijos para saber cuánto puedes gastar este mes.</p>
        <button type="button" class="btn primary" data-act="go-sueldo">Ir a Sueldo y fijos</button>
      </section>` : sum.budget <= 0 ? `
      <section class="card notice-card">
        <h2>Tu presupuesto es 0</h2>
        <p>Revisa tu sueldo, tus gastos fijos y cuánto quieres ahorrar.</p>
        <button type="button" class="btn primary" data-act="go-sueldo">Ir a Sueldo y fijos</button>
      </section>` : ''}

    <form class="card" id="buy-form" novalidate aria-labelledby="buy-title">
      <h2 id="buy-title">Registrar compra</h2>
      <label class="field" for="buy-name"><span>Nombre</span>
        <input id="buy-name" name="name" type="text" maxlength="60" required list="buy-names" autocomplete="off" placeholder="Ej.: Supermercado Lidl" value="${esc(draft.name)}">
      </label>
      <datalist id="buy-names">${names.map((n) => `<option value="${esc(n)}"></option>`).join('')}</datalist>
      <div class="row">
        <label class="field" for="buy-amount"><span>Precio</span>
          <span class="money-input"><input id="buy-amount" name="amount" type="text" inputmode="decimal" autocomplete="off" required placeholder="0,00" value="${esc(draft.amount)}"><span aria-hidden="true">${esc(currencySymbol())}</span></span>
        </label>
        <label class="field" for="buy-date"><span>Fecha</span>
          <input id="buy-date" name="date" type="date" required min="${start}" value="${draft.date}">
        </label>
      </div>
      <fieldset class="chips" role="radiogroup">
        <legend>Categoría</legend>
        ${s.categories.map((c) => `
          <label class="chip"><input type="radio" name="cat" value="${esc(c.id)}" ${c.id === catId ? 'checked' : ''}><span>${esc(c.name)}</span></label>`).join('')}
      </fieldset>
      <p class="form-error" role="alert" hidden></p>
      <button type="submit" class="btn primary block">Agregar</button>

      ${quick.length ? `
        <div class="quick">
          <div class="quick-head">
            <h3>Frecuentes</h3>
            <button type="button" class="link" data-act="edit-quick">${editingQuick ? 'Listo' : 'Editar'}</button>
          </div>
          <div class="quick-list">
            ${quick.map((q, i) => `
              <span class="quick-item">
                <button type="button" class="quick-btn" data-quick="${i}" ${editingQuick ? 'disabled' : ''}>
                  ${esc(q.name)} · ${formatMoney(q.amount)}
                </button>
                ${editingQuick ? `<button type="button" class="icon-btn danger" data-unquick="${i}" aria-label="Quitar ${esc(q.name)} de frecuentes">${icons.close}</button>` : ''}
              </span>`).join('')}
          </div>
        </div>` : ''}
    </form>

    <section class="card" aria-labelledby="recent-title">
      <div class="card-head">
        <h2 id="recent-title">Últimas compras</h2>
        <a href="#compras" class="link">Ver todas →</a>
      </div>
      ${recent.length ? `<ul class="rows">${recent.map((p) => `
        <li class="row-item">
          <div class="row-main"><span class="row-name">${esc(p.name)}</span>
            <span class="row-sub">${esc(categoryName(s.categories, p.categoryId))} · ${esc(dayLabel(p.date))}${monthOf(p.date) !== s.month ? ' ' + esc(monthName(monthOf(p.date)).slice(0, 3)) : ''}</span></div>
          <span class="row-amount">${formatMoney(p.amount)}</span>
        </li>`).join('')}</ul>` : `<p class="muted">Todavía no registras compras ${startDay === 1 ? 'este mes' : 'en este periodo'}.</p>`}
    </section>`;

  // Anuncio para lectores de pantalla cuando cambia el monto.
  const live = `${label} ${shownText}`;
  if (lastAnnounced !== null && lastAnnounced !== live) document.getElementById('sr-live').textContent = live;
  lastAnnounced = live;

  const form = root.querySelector('#buy-form');
  const err = form.querySelector('.form-error');
  form.addEventListener('input', (e) => {
    if (e.target.name === 'name') draft.name = e.target.value;
    if (e.target.name === 'amount') draft.amount = e.target.value;
    if (e.target.name === 'date') draft.date = e.target.value;
    err.hidden = true;
  });
  // Al elegir un nombre que ya usé, propone su último precio y categoría (si el precio está vacío).
  let autofilled = false;
  form.elements.name.addEventListener('input', () => {
    const n = form.elements.name.value.trim().toLowerCase();
    if (!n) return;
    const prev = sortPurchases(s.purchases).find((p) => p.name.toLowerCase() === n) || s.quickAdds.find((q) => q.name.toLowerCase() === n);
    if (prev && (!form.elements.amount.value || autofilled)) {
      form.elements.amount.value = formatAmountInput(prev.amount);
      draft.amount = form.elements.amount.value;
      autofilled = true;
      const radio = form.querySelector(`input[name=cat][value="${CSS.escape(prev.categoryId)}"]`);
      if (radio) radio.checked = true;
    }
  });
  // Si el precio fue propuesto, al tocarlo queda seleccionado para escribir encima.
  form.elements.amount.addEventListener('focus', () => { if (autofilled) form.elements.amount.select(); });
  form.elements.amount.addEventListener('input', () => { autofilled = false; });
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const name = form.elements.name.value.trim();
    const amount = parseAmount(form.elements.amount.value);
    const date = form.elements.date.value;
    const categoryId = form.querySelector('input[name=cat]:checked')?.value || catId;
    let msg = '';
    if (!name) msg = 'Escribe el nombre de la compra.';
    else if (amount == null) msg = 'Escribe un precio válido, por ejemplo 6,30.';
    else if (amount <= 0) msg = 'El precio tiene que ser mayor que 0.';
    else if (!date) msg = 'Elige la fecha.';
    else if (date < start) msg = `La fecha no puede ser anterior al ${dateLong(start)}.`;
    if (msg) {
      err.textContent = msg;
      err.hidden = false;
      (!name ? form.elements.name : amount == null || amount <= 0 ? form.elements.amount : form.elements.date).focus();
      return;
    }
    draft.name = '';
    draft.amount = '';
    draft.date = today;
    addPurchase(ctx, { name, amount, categoryId, date });
  });

  root.querySelectorAll('[data-quick]').forEach((b) =>
    b.addEventListener('click', () => {
      const q = quick[Number(b.dataset.quick)];
      const catOk = s.categories.some((c) => c.id === q.categoryId);
      addPurchase(ctx, { name: q.name, amount: q.amount, categoryId: catOk ? q.categoryId : catId, date: today < start ? start : today });
    }),
  );
  root.querySelectorAll('[data-unquick]').forEach((b) =>
    b.addEventListener('click', () => {
      const q = quick[Number(b.dataset.unquick)];
      ctx.update((st) => {
        st.quickAdds = st.quickAdds.filter((x) => !(x.name === q.name && x.amount === q.amount && x.categoryId === q.categoryId));
      }, { message: 'Frecuente quitado' });
    }),
  );
  root.querySelector('[data-act=edit-quick]')?.addEventListener('click', () => {
    editingQuick = !editingQuick;
    ctx.render();
  });
  root.querySelector('[data-act=go-sueldo]')?.addEventListener('click', () => ctx.navigate('sueldo'));
  root.querySelector('[data-act=go-pay]')?.addEventListener('click', () => {
    focusPay();
    ctx.navigate('sueldo');
  });
  root.querySelector('[data-act=go-reset]')?.addEventListener('click', () => ctx.navigate('compras', 'reset'));
  root.querySelector('[data-act=go-start-day]')?.addEventListener('click', () => {
    focusStartDay();
    ctx.navigate('sueldo');
  });
}

const capital = (t) => t[0].toUpperCase() + t.slice(1);
