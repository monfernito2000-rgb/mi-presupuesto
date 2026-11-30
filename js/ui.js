// Piezas de interfaz compartidas: escape de HTML, íconos, avisos, hojas y confirmaciones.
import { parseAmount, formatAmountInput, currencySymbol } from './calc.js';

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

const svg = (path, size = 24) => `<svg viewBox="0 0 24 24" width="${size}" height="${size}" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${path}</svg>`;

export const icons = {
  wallet: svg('<path d="M3 7a2 2 0 0 1 2-2h12v4"/><path d="M3 7v11a2 2 0 0 0 2 2h14a1 1 0 0 0 1-1v-9a1 1 0 0 0-1-1H5a2 2 0 0 1-2-2z"/><circle cx="16" cy="14" r="1.3" fill="currentColor" stroke="none"/>'),
  list: svg('<path d="M9 6h11M9 12h11M9 18h11"/><circle cx="4.5" cy="6" r="1" fill="currentColor"/><circle cx="4.5" cy="12" r="1" fill="currentColor"/><circle cx="4.5" cy="18" r="1" fill="currentColor"/>'),
  sliders: svg('<path d="M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6"/>'),
  trash: svg('<path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6M10 11v6M14 11v6"/>', 20),
  close: svg('<path d="M6 6l12 12M18 6L6 18"/>', 18),
  chevron: svg('<path d="M9 6l6 6-6 6"/>', 18),
  plus: svg('<path d="M12 5v14M5 12h14"/>', 18),
  pencil: svg('<path d="M4 20h4L19 9l-4-4L4 16v4z"/><path d="M13.5 6.5l4 4"/>', 20),
};

// ---------- Aviso con "Deshacer" ----------

let toastTimer = null;
export function toast(message, onUndo, ms = 5000) {
  const el = document.getElementById('toast');
  clearTimeout(toastTimer);
  el.innerHTML = `<span>${esc(message)}</span>${onUndo ? '<button type="button" class="toast-btn">Deshacer</button>' : ''}`;
  el.hidden = false;
  el.classList.add('show');
  const hide = () => {
    el.classList.remove('show');
    el.hidden = true;
  };
  if (onUndo) {
    el.querySelector('button').addEventListener('click', () => {
      hide();
      onUndo();
    });
  }
  toastTimer = setTimeout(hide, ms);
}

// ---------- Hoja inferior y confirmación ----------

let lastFocus = null;

function openLayer(html, { onClose } = {}) {
  closeLayer();
  lastFocus = document.activeElement;
  const root = document.getElementById('layer');
  root.innerHTML = `<div class="backdrop" data-close></div>${html}`;
  root.hidden = false;
  document.body.classList.add('locked');
  const panel = root.querySelector('.sheet, .dialog');
  const close = () => {
    closeLayer();
    onClose?.();
  };
  root.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', close));
  root.onkeydown = (e) => {
    if (e.key === 'Escape') close();
  };
  requestAnimationFrame(() => (panel.querySelector('[autofocus]') || panel.querySelector('input, select, textarea, button'))?.focus());
  return { root: panel, close };
}

export function closeLayer() {
  const root = document.getElementById('layer');
  if (root.hidden) return;
  root.hidden = true;
  root.innerHTML = '';
  document.body.classList.remove('locked');
  lastFocus?.focus?.();
}

/**
 * Hoja con formulario. `body` es HTML de los campos. `onSubmit(form)` devuelve un texto de error o nada.
 * `extra` permite agregar botones (por ejemplo Eliminar) con data-action.
 */
export function openSheet({ title, body, submitLabel = 'Guardar', onSubmit, actions = {}, extraButtons = '' }) {
  const { root, close } = openLayer(`
    <form class="sheet" role="dialog" aria-modal="true" aria-labelledby="sheet-title" novalidate>
      <div class="sheet-head">
        <h2 id="sheet-title">${esc(title)}</h2>
        <button type="button" class="icon-btn" data-close aria-label="Cerrar">${icons.close}</button>
      </div>
      <div class="sheet-body">${body}</div>
      <p class="form-error" role="alert" hidden></p>
      <div class="sheet-actions">
        ${extraButtons}
        <button type="submit" class="btn primary">${esc(submitLabel)}</button>
      </div>
    </form>`);
  const errEl = root.querySelector('.form-error');
  root.addEventListener('submit', (e) => {
    e.preventDefault();
    const err = onSubmit(root);
    if (err) {
      errEl.textContent = err;
      errEl.hidden = false;
    } else close();
  });
  root.querySelectorAll('[data-action]').forEach((b) =>
    b.addEventListener('click', () => {
      const keepOpen = actions[b.dataset.action]?.(root);
      if (!keepOpen) close();
    }),
  );
  return { root, close };
}

/** Confirmación dentro de la app. buttons: [{ label, kind: 'primary'|'danger'|'secondary', onClick, keepOpen }] */
export function openConfirm({ title, text, buttons, extra = '' }) {
  const { root, close } = openLayer(`
    <div class="dialog" role="alertdialog" aria-modal="true" aria-labelledby="dlg-title" aria-describedby="dlg-text">
      <h2 id="dlg-title">${esc(title)}</h2>
      <p id="dlg-text">${esc(text)}</p>
      ${extra}
      <p class="form-error" role="alert" hidden></p>
      <div class="dialog-actions">
        ${buttons.map((b, i) => `<button type="button" class="btn ${b.kind || 'secondary'}" data-i="${i}">${esc(b.label)}</button>`).join('')}
      </div>
    </div>`);
  root.querySelectorAll('[data-i]').forEach((el) =>
    el.addEventListener('click', () => {
      const b = buttons[Number(el.dataset.i)];
      const result = b.onClick?.(root);
      if (typeof result === 'string') {
        const errEl = root.querySelector('.form-error');
        errEl.textContent = result;
        errEl.hidden = false;
        return;
      }
      if (!b.keepOpen) close();
    }),
  );
  return { root, close };
}

// ---------- Campos ----------

export function amountField({ name = 'amount', label = 'Monto', value = null, required = true, id }) {
  const fid = id || 'f-' + name + '-' + Math.random().toString(36).slice(2, 7);
  return `<label class="field" for="${fid}"><span>${esc(label)}</span>
    <span class="money-input"><input id="${fid}" name="${name}" type="text" inputmode="decimal" autocomplete="off" ${required ? 'required' : ''} value="${esc(formatAmountInput(value))}" placeholder="0,00"><span aria-hidden="true">${esc(currencySymbol())}</span></span></label>`;
}

export function textField({ name, label, value = '', maxlength = 60, required = true, list, autofocus = false, placeholder = '' }) {
  const fid = 'f-' + name + '-' + Math.random().toString(36).slice(2, 7);
  return `<label class="field" for="${fid}"><span>${esc(label)}</span>
    <input id="${fid}" name="${name}" type="text" maxlength="${maxlength}" ${required ? 'required' : ''} ${list ? `list="${list}"` : ''} ${autofocus ? 'autofocus' : ''} value="${esc(value)}" placeholder="${esc(placeholder)}" autocomplete="off"></label>`;
}

export function readAmount(form, name = 'amount', { allowZero = false } = {}) {
  const v = parseAmount(form.elements[name].value);
  if (v == null) return { error: 'Escribe un monto válido, por ejemplo 6,30.' };
  if (!allowZero && v <= 0) return { error: 'El monto tiene que ser mayor que 0.' };
  return { value: v };
}

// ---------- Archivos ----------

export function downloadText(filename, text) {
  const blob = new Blob([text], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
