// Pestaña 3: sueldo, otros ingresos, gastos fijos, cuenta final y ajustes.
import {
  formatMoney, formatAmountInput, monthly, netSalary, monthIncome, monthFixed, leftAfterFixed, monthBudget, parseAmount,
  receivedFor, currencySymbol, CURRENCIES, periodName, periodRangeText, validStartDay, changeStartDay,
} from '../calc.js';
import { newId } from '../store.js';
import { esc, icons, openSheet, openConfirm, textField, amountField, readAmount } from '../ui.js';

let settingsOpen = false;
let focusPayNext = false;
let focusStartDayNext = false;

/** La próxima vez que se dibuje la pestaña, pone el cursor en el pago del mes. */
export function focusPay() {
  focusPayNext = true;
}

/** La próxima vez que se dibuje la pestaña, pone el cursor en el día en que empieza el mes. */
export function focusStartDay() {
  focusStartDayNext = true;
}

const freqText = (i) => (i.freq === 'weekly' ? `${formatMoney(i.amount)}/sem · ≈ ${formatMoney(monthly(i))}/mes` : `${formatMoney(i.amount)}/mes`);

export function render(root, ctx) {
  const s = ctx.state;
  const net = netSalary(s.salaryLines);
  const received = receivedFor(s);
  const startDay = validStartDay(s.startDay);
  const mName = periodName(s.month, startDay);

  const itemRow = (kind, i) => `
    <li class="row-item ${i.active ? '' : 'inactive'}">
      <button type="button" class="row-main row-tap" data-edit="${kind}:${esc(i.id)}" aria-label="Editar ${esc(i.name)}">
        <span class="row-name">${esc(i.name)}</span>
        <span class="row-sub">${esc(freqText(i))}${i.note ? ' · ' + esc(i.note) : ''}</span>
      </button>
      <label class="switch"><input type="checkbox" role="switch" data-toggle="${kind}:${esc(i.id)}" ${i.active ? 'checked' : ''} aria-label="Contar ${esc(i.name)}"><span class="switch-ui" aria-hidden="true"></span><span class="switch-text">Contar</span></label>
    </li>`;

  root.innerHTML = `
    <section class="card pay-card" aria-labelledby="pay-title">
      <h2 id="pay-title">Pago de ${esc(mName)}</h2>
      <label class="field" for="received"><span>${startDay === 1 ? '¿Cuánto te llegó este mes?' : '¿Cuánto te llegó para este periodo?'}</span>
        <span class="money-input"><input id="received" type="text" inputmode="decimal" autocomplete="off" value="${esc(received == null ? '' : formatAmountInput(received))}" placeholder="${esc(formatAmountInput(net))}" aria-describedby="received-note"><span aria-hidden="true">${esc(currencySymbol())}</span></span>
      </label>
      <p id="received-note" class="muted small" role="status"></p>
      <label class="field" for="start-day"><span>Tu mes empieza el día</span>
        <select id="start-day" aria-describedby="start-day-note">${Array.from({ length: 28 }, (_, i) => i + 1).map((d) => `
          <option value="${d}" ${d === startDay ? 'selected' : ''}>${d}${d === 1 ? ' (mes calendario)' : ''}</option>`).join('')}</select>
      </label>
      <p id="start-day-note" class="muted small">${startDay === 1
        ? 'Si tu sueldo llega antes de fin de mes, elige el día en que suele llegar. Así no tendrás que reiniciar el mes antes de tiempo.'
        : `Periodo abierto: ${esc(periodRangeText(s.month, startDay))}. Se reinicia después del ${startDay - 1} de cada mes.`}</p>
    </section>

    <section class="card" aria-labelledby="sal-title">
      <div class="card-head"><h2 id="sal-title">Sueldo habitual</h2><button type="button" class="link" data-add="salary">${icons.plus}Agregar</button></div>
      <p class="muted small">Las líneas de tu fiche de paie: remuneración (+), cotizaciones e impuesto (−). Se usa cuando no anotas el pago del mes. Toca el lápiz para modificar una línea o la papelera para eliminarla.</p>
      ${s.salaryLines.length ? `<ul class="rows">${s.salaryLines.map((l) => `
        <li class="row-item">
          <button type="button" class="row-main row-tap" data-edit="salary:${esc(l.id)}" aria-label="Editar ${esc(l.name)}">
            <span class="row-name">${esc(l.name)}</span>
            <span class="row-sub"><span class="row-amount ${l.sign === -1 ? 'neg' : ''}">${l.sign === -1 ? '−' : '+'} ${formatMoney(l.amount)}</span>${l.note ? ' · ' + esc(l.note) : ''}</span>
          </button>
          <span class="row-actions">
            <button type="button" class="icon-btn" data-edit="salary:${esc(l.id)}" aria-label="Modificar ${esc(l.name)}">${icons.pencil}</button>
            <button type="button" class="icon-btn danger" data-del="salary:${esc(l.id)}" aria-label="Eliminar ${esc(l.name)}">${icons.trash}</button>
          </span>
        </li>`).join('')}</ul>` : '<p class="muted">Agrega las líneas de tu sueldo.</p>'}
      <p class="total-row"><span>Sueldo neto pagado</span><strong>${formatMoney(net)}</strong></p>
    </section>

    <section class="card" aria-labelledby="inc-title">
      <div class="card-head"><h2 id="inc-title">Otros ingresos</h2><button type="button" class="link" data-add="incomes">${icons.plus}Agregar</button></div>
      ${s.incomes.length ? `<ul class="rows">${s.incomes.map((i) => itemRow('incomes', i)).join('')}</ul>` : '<p class="muted small">Por ejemplo, un reembolso de transporte.</p>'}
    </section>

    <section class="card" aria-labelledby="fix-title">
      <div class="card-head"><h2 id="fix-title">Gastos fijos</h2><button type="button" class="link" data-add="fixed">${icons.plus}Agregar</button></div>
      <p class="note">Las comidas y compras del día a día no van aquí: regístralas en Disponible.</p>
      ${s.fixed.length ? `<ul class="rows">${s.fixed.map((i) => itemRow('fixed', i)).join('')}</ul>` : '<p class="muted">Agrega tu arriendo, transporte, teléfono…</p>'}
      <p class="total-row"><span>Total fijos al mes</span><strong>${formatMoney(monthFixed(s))}</strong></p>
    </section>

    <section class="card receipt" aria-labelledby="acc-title">
      <h2 id="acc-title">Cuenta final</h2>
      <dl>
        <div><dt>Ingresos del mes</dt><dd id="income-out">${formatMoney(monthIncome(s))}</dd></div>
        <div><dt>− Gastos fijos</dt><dd>${formatMoney(monthFixed(s))}</dd></div>
        <div class="sum"><dt>= Te queda para el mes</dt><dd id="left-out">${formatMoney(leftAfterFixed(s))}</dd></div>
        <div class="saving"><dt><label for="savings">− Quiero ahorrar</label></dt>
          <dd><span class="money-input compact"><input id="savings" type="text" inputmode="decimal" autocomplete="off" value="${esc(formatAmountInput(s.savingsGoal))}" aria-describedby="savings-warn"><span aria-hidden="true">${esc(currencySymbol())}</span></span></dd></div>
        <div class="sum big"><dt>= Presupuesto del mes</dt><dd id="budget-out">${formatMoney(monthBudget(s))}</dd></div>
      </dl>
      <p id="savings-warn" class="warn-text" role="status"></p>
      <button type="button" class="link" data-act="go-disponible">Ver en Disponible →</button>
    </section>

    <details class="card settings" ${settingsOpen ? 'open' : ''}>
      <summary><h2>Ajustes</h2></summary>
      <h3>Categorías</h3>
      <ul class="rows">${s.categories.map((c) => `
        <li class="row-item">
          <span class="row-main"><span class="row-name">${esc(c.name)}</span></span>
          ${c.name === 'Otros' ? '<span class="muted small">Fija</span>' : `
          <button type="button" class="link" data-rename="${esc(c.id)}" aria-label="Renombrar ${esc(c.name)}">Renombrar</button>
          <button type="button" class="icon-btn danger" data-delcat="${esc(c.id)}" aria-label="Eliminar ${esc(c.name)}">${icons.trash}</button>`}
        </li>`).join('')}</ul>
      <button type="button" class="btn secondary block" data-act="add-cat">${icons.plus}<span>Agregar categoría</span></button>
      <h3 id="cur-title">Moneda</h3>
      <fieldset class="seg currency" aria-labelledby="cur-title">
        ${Object.entries(CURRENCIES).map(([code, c]) => `
          <label><input type="radio" name="currency" value="${code}" ${(s.currency || 'EUR') === code ? 'checked' : ''}><span>${esc(c.label)} (${esc(c.symbol)})</span></label>`).join('')}
      </fieldset>
      <p class="muted small">Solo cambia el símbolo que se muestra; los montos no se convierten.</p>
      <h3>Respaldo</h3>
      <p class="muted small">Tus datos viven solo en este teléfono. Exporta un respaldo de vez en cuando.</p>
      <div class="btn-row">
        <button type="button" class="btn secondary" data-act="export">Exportar respaldo</button>
        <button type="button" class="btn secondary" data-act="import">Importar respaldo</button>
      </div>
      <h3>Borrar todo</h3>
      <button type="button" class="btn danger-outline block" data-act="wipe">Borrar todos los datos</button>
    </details>`;

  // Ahorro y pago del mes: se recalculan al instante mientras escribo.
  const savings = root.querySelector('#savings');
  const warn = root.querySelector('#savings-warn');
  const refreshTotals = () => {
    root.querySelector('#income-out').textContent = formatMoney(monthIncome(ctx.state));
    root.querySelector('#left-out').textContent = formatMoney(leftAfterFixed(ctx.state));
    root.querySelector('#budget-out').textContent = formatMoney(monthBudget(ctx.state));
    showWarn();
  };
  const receivedInput = root.querySelector('#received');
  const receivedNote = root.querySelector('#received-note');
  const showReceivedNote = () => {
    const r = receivedFor(ctx.state);
    const n = netSalary(ctx.state.salaryLines);
    if (r == null) {
      receivedNote.textContent = ctx.state.salaryLines.length
        ? `Si lo dejas vacío, uso tu sueldo habitual (${formatMoney(n)}).`
        : 'Escribe lo que recibiste o agrega tu sueldo habitual más abajo.';
    } else if (ctx.state.salaryLines.length && r !== n) {
      const d = r - n;
      receivedNote.textContent = `${formatMoney(Math.abs(d))} ${d < 0 ? 'menos' : 'más'} que tu sueldo habitual.`;
    } else {
      receivedNote.textContent = '';
    }
  };
  showReceivedNote();
  if (focusPayNext) {
    focusPayNext = false;
    receivedInput.focus();
  }
  receivedInput.addEventListener('input', () => {
    const txt = receivedInput.value.trim();
    const v = txt === '' ? null : parseAmount(txt);
    receivedInput.setAttribute('aria-invalid', txt !== '' && v == null ? 'true' : 'false');
    if (txt !== '' && v == null) return;
    const month = ctx.state.month;
    ctx.quietUpdate((st) => {
      st.received = { ...(st.received || {}) };
      if (v == null) delete st.received[month];
      else st.received[month] = v;
    });
    refreshTotals();
    showReceivedNote();
  });
  const startSel = root.querySelector('#start-day');
  if (focusStartDayNext) {
    focusStartDayNext = false;
    startSel.focus();
  }
  startSel.addEventListener('change', () => {
    const day = Number(startSel.value);
    ctx.update((st) => Object.assign(st, changeStartDay(st, day, ctx.today())), {
      message: day === 1 ? 'Tu mes va del 1 al último día' : `Tu mes empieza el día ${day}`,
    });
  });
  receivedInput.addEventListener('change', () => {
    const r = receivedFor(ctx.state);
    receivedInput.value = r == null ? '' : formatAmountInput(r);
    receivedInput.removeAttribute('aria-invalid');
  });

  const showWarn = () => {
    const left = leftAfterFixed(ctx.state);
    warn.textContent = ctx.state.savingsGoal > left
      ? `Quieres ahorrar más de lo que te queda: te faltan ${formatMoney(ctx.state.savingsGoal - left)}.`
      : '';
    root.querySelector('#budget-out').classList.toggle('bad', monthBudget(ctx.state) < 0);
  };
  showWarn();
  savings.addEventListener('input', () => {
    const v = savings.value.trim() === '' ? 0 : parseAmount(savings.value);
    savings.setAttribute('aria-invalid', v == null ? 'true' : 'false');
    if (v == null) return;
    ctx.quietUpdate((st) => { st.savingsGoal = v; });
    root.querySelector('#budget-out').textContent = formatMoney(monthBudget(ctx.state));
    showWarn();
  });
  savings.addEventListener('change', () => { savings.value = formatAmountInput(ctx.state.savingsGoal); savings.removeAttribute('aria-invalid'); });

  root.querySelectorAll('[data-add]').forEach((b) => b.addEventListener('click', () => editItem(ctx, b.dataset.add, null)));
  root.querySelectorAll('[data-edit]').forEach((b) => b.addEventListener('click', () => {
    const [kind, id] = b.dataset.edit.split(':');
    editItem(ctx, kind, id);
  }));
  root.querySelectorAll('[data-del]').forEach((b) => b.addEventListener('click', () => {
    const [kind, id] = b.dataset.del.split(':');
    confirmDelete(ctx, kind, id);
  }));
  root.querySelectorAll('[data-toggle]').forEach((b) => b.addEventListener('change', () => {
    const [kind, id] = b.dataset.toggle.split(':');
    ctx.update((st) => { st[kind].find((x) => x.id === id).active = b.checked; });
  }));

  const settings = root.querySelector('.settings');
  settings.addEventListener('toggle', () => { settingsOpen = settings.open; });
  root.querySelector('[data-act=go-disponible]').addEventListener('click', () => ctx.navigate('disponible'));
  root.querySelectorAll('input[name=currency]').forEach((r) => r.addEventListener('change', () => {
    if (!r.checked) return;
    const label = CURRENCIES[r.value].label;
    ctx.update((st) => { st.currency = r.value; }, { message: `Moneda: ${label}` });
  }));
  root.querySelector('[data-act=export]').addEventListener('click', () => ctx.exportBackup());
  root.querySelector('[data-act=import]').addEventListener('click', () => ctx.openImport());
  root.querySelector('[data-act=add-cat]').addEventListener('click', () => editCategory(ctx, null));
  root.querySelectorAll('[data-rename]').forEach((b) => b.addEventListener('click', () => editCategory(ctx, b.dataset.rename)));
  root.querySelectorAll('[data-delcat]').forEach((b) => b.addEventListener('click', () => deleteCategory(ctx, b.dataset.delcat)));
  root.querySelector('[data-act=wipe]').addEventListener('click', () => openConfirm({
    title: '¿Borrar todos los datos?',
    text: 'Se borrarán del teléfono tu sueldo, gastos fijos, compras, historial y categorías. No se puede deshacer.',
    buttons: [
      { label: 'Exportar respaldo antes', kind: 'secondary', keepOpen: true, onClick: () => ctx.exportBackup() },
      { label: 'Cancelar', kind: 'secondary' },
      { label: 'Borrar todo', kind: 'danger', onClick: () => ctx.resetAll() },
    ],
  }));
}

const LABELS = {
  salary: { add: 'Nueva línea de sueldo', edit: 'Editar línea de sueldo', deleted: 'Línea eliminada' },
  incomes: { add: 'Nuevo ingreso', edit: 'Editar ingreso', deleted: 'Ingreso eliminado' },
  fixed: { add: 'Nuevo gasto fijo', edit: 'Editar gasto fijo', deleted: 'Gasto fijo eliminado' },
};

function editItem(ctx, kind, id) {
  const key = keyOf(kind);
  const item = id ? ctx.state[key].find((x) => x.id === id) : null;
  const isSalary = kind === 'salary';
  const body = `
    ${textField({ name: 'name', label: 'Nombre', value: item?.name || '', autofocus: !item })}
    ${isSalary ? `
      <fieldset class="seg"><legend>Tipo</legend>
        <label><input type="radio" name="sign" value="1" ${item?.sign !== -1 ? 'checked' : ''}><span>+ Suma</span></label>
        <label><input type="radio" name="sign" value="-1" ${item?.sign === -1 ? 'checked' : ''}><span>− Resta</span></label>
      </fieldset>` : ''}
    ${amountField({ label: 'Monto', value: item ? item.amount : null })}
    ${isSalary ? '' : `
      <fieldset class="seg"><legend>Frecuencia</legend>
        <label><input type="radio" name="freq" value="monthly" ${item?.freq !== 'weekly' ? 'checked' : ''}><span>Mensual</span></label>
        <label><input type="radio" name="freq" value="weekly" ${item?.freq === 'weekly' ? 'checked' : ''}><span>Semanal</span></label>
      </fieldset>`}
    ${textField({ name: 'note', label: 'Nota (opcional)', value: item?.note || '', required: false, maxlength: 120 })}`;
  openSheet({
    title: item ? LABELS[kind].edit : LABELS[kind].add,
    body,
    submitLabel: item ? 'Guardar' : 'Agregar',
    extraButtons: item ? `<button type="button" class="btn danger-outline" data-action="delete">${icons.trash}<span>Eliminar</span></button>` : '',
    actions: {
      delete: () => { confirmDelete(ctx, kind, id); return true; },
    },
    onSubmit: (f) => {
      const name = f.elements.name.value.trim();
      if (!name) return 'Escribe un nombre.';
      const a = readAmount(f, 'amount', { allowZero: true });
      if (a.error) return a.error;
      const data = { name, amount: a.value, note: f.elements.note.value.trim() };
      if (isSalary) data.sign = f.elements.sign.value === '-1' ? -1 : 1;
      else data.freq = f.elements.freq.value === 'weekly' ? 'weekly' : 'monthly';
      ctx.update((st) => {
        if (item) Object.assign(st[key].find((x) => x.id === id), data);
        else st[key].push({ id: newId(), ...data, ...(isSalary ? {} : { active: true }) });
      });
    },
  });
}

const keyOf = (kind) => (kind === 'salary' ? 'salaryLines' : kind);

/** Pide confirmación y elimina la fila; el aviso ofrece Deshacer. */
function confirmDelete(ctx, kind, id) {
  const key = keyOf(kind);
  const item = ctx.state[key].find((x) => x.id === id);
  if (!item) return;
  const amount = kind === 'salary' ? `${item.sign === -1 ? '−' : '+'} ${formatMoney(item.amount)}` : freqText(item);
  openConfirm({
    title: `¿Eliminar "${item.name}"?`,
    text: `${amount}. Podrás deshacerlo justo después.`,
    buttons: [
      { label: 'Cancelar', kind: 'secondary' },
      { label: 'Eliminar', kind: 'danger', onClick: () => ctx.update((st) => { st[key] = st[key].filter((x) => x.id !== id); }, { message: LABELS[kind].deleted }) },
    ],
  });
}

function editCategory(ctx, id) {
  const cat = id ? ctx.state.categories.find((c) => c.id === id) : null;
  openSheet({
    title: cat ? 'Renombrar categoría' : 'Nueva categoría',
    body: textField({ name: 'name', label: 'Nombre', value: cat?.name || '', maxlength: 30, autofocus: true }),
    submitLabel: cat ? 'Guardar' : 'Agregar',
    onSubmit: (f) => {
      const name = f.elements.name.value.trim();
      if (!name) return 'Escribe un nombre.';
      if (ctx.state.categories.some((c) => c.id !== id && c.name.toLowerCase() === name.toLowerCase())) return 'Ya existe una categoría con ese nombre.';
      if (name.toLowerCase() === 'otros') return '"Otros" ya existe.';
      ctx.update((st) => {
        if (cat) st.categories.find((c) => c.id === id).name = name;
        else st.categories.splice(st.categories.length - 1, 0, { id: newId(), name });
      });
    },
  });
}

function deleteCategory(ctx, id) {
  const s = ctx.state;
  const cat = s.categories.find((c) => c.id === id);
  const n = s.purchases.filter((p) => p.categoryId === id).length;
  const doDelete = () => ctx.update((st) => {
    const otros = st.categories.find((c) => c.name === 'Otros').id;
    st.categories = st.categories.filter((c) => c.id !== id);
    st.purchases.forEach((p) => { if (p.categoryId === id) p.categoryId = otros; });
    st.quickAdds.forEach((q) => { if (q.categoryId === id) q.categoryId = otros; });
    if (st.lastCategoryId === id) st.lastCategoryId = otros;
  }, { message: 'Categoría eliminada' });
  if (!n) return doDelete();
  openConfirm({
    title: `¿Eliminar "${cat.name}"?`,
    text: `${n} ${n === 1 ? 'compra pasa' : 'compras pasan'} a "Otros".`,
    buttons: [{ label: 'Cancelar', kind: 'secondary' }, { label: 'Eliminar', kind: 'danger', onClick: doDelete }],
  });
}
