// Arranque, estado global, navegación entre pestañas y render.
import { todayStr, periodLabel, setCurrency } from './calc.js';
import * as store from './store.js';
import { toast, openConfirm, closeLayer, downloadText, esc, icons } from './ui.js';
import * as disponible from './views/disponible.js';
import * as compras from './views/compras.js';
import * as sueldo from './views/sueldo.js';

const VIEWS = { disponible, compras, sueldo };
const TABS = [
  { id: 'disponible', label: 'Disponible', icon: icons.wallet },
  { id: 'compras', label: 'Compras', icon: icons.list },
  { id: 'sueldo', label: 'Sueldo y fijos', icon: icons.sliders },
];

let state = store.load();
let undoSnapshot = null;

const main = document.getElementById('main');
const tabbar = document.getElementById('tabbar');

const currentTab = () => {
  const id = location.hash.replace('#', '').split('/')[0];
  return VIEWS[id] ? id : 'disponible';
};

export const ctx = {
  get state() {
    return state;
  },
  today: () => todayStr(),
  /** Aplica un cambio sobre una copia del estado, guarda, vuelve a dibujar y ofrece Deshacer. */
  update(mutator, { message, undo = true } = {}) {
    const before = state;
    const draft = structuredClone(state);
    mutator(draft);
    setState(draft);
    if (message) {
      undoSnapshot = undo ? before : null;
      toast(message, undo ? () => {
        if (undoSnapshot === before) setState(before);
        undoSnapshot = null;
      } : null);
    }
  },
  /** Guarda sin volver a dibujar (para campos que se recalculan mientras escribo). */
  quietUpdate(mutator) {
    const draft = structuredClone(state);
    mutator(draft);
    state = draft;
    store.save(state);
  },
  render: () => render(),
  replace(newState, { message } = {}) {
    setState(newState);
    if (message) toast(message);
  },
  navigate(tab, anchor) {
    const target = '#' + tab;
    if (location.hash !== target) location.hash = target;
    else render();
    window.scrollTo(0, 0);
    if (anchor) requestAnimationFrame(() => document.getElementById(anchor)?.scrollIntoView({ block: 'start' }));
  },
  exportBackup() {
    downloadText(store.backupFileName(todayStr()), store.backupText(state));
    toast('Respaldo descargado');
  },
  openImport,
  resetAll() {
    store.clearAll();
    state = null;
    undoSnapshot = null;
    location.hash = '';
    render();
  },
};

function setState(next) {
  state = next;
  if (!store.save(state)) toast('No se pudo guardar en el teléfono. Exporta un respaldo.');
  render();
}

// ---------- Importar respaldo (bienvenida y Ajustes) ----------

function openImport() {
  openConfirm({
    title: 'Importar respaldo',
    text: 'Elige el archivo .json del respaldo o pega su texto.',
    extra: `
      <label class="file-pick btn secondary">Elegir archivo<input type="file" accept="application/json,.json" hidden></label>
      <label class="field"><span>O pega el texto del respaldo</span>
        <textarea rows="5" spellcheck="false" placeholder='{ "version": 1, … }'></textarea></label>`,
    buttons: [
      { label: 'Cancelar', kind: 'secondary' },
      {
        label: 'Importar',
        kind: 'primary',
        keepOpen: true,
        onClick: (root) => tryImport(root.querySelector('textarea').value),
      },
    ],
  });
  const layer = document.getElementById('layer');
  layer.querySelector('input[type=file]').addEventListener('change', async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const text = await file.text();
    layer.querySelector('textarea').value = text;
    const err = tryImport(text);
    if (err) {
      const el = layer.querySelector('.form-error');
      el.textContent = err;
      el.hidden = false;
    }
  });
}

function tryImport(text) {
  if (!text.trim()) return 'Elige un archivo o pega el texto del respaldo.';
  let data;
  try {
    data = store.parseBackup(text);
  } catch (e) {
    return e.message;
  }
  const summary = `${periodLabel(data.month, data.startDay)} · ${data.salaryLines.length} líneas de sueldo, ${data.fixed.length} gastos fijos, ${data.purchases.length} compras, ${data.history.length} meses guardados.`;
  const apply = () => {
    closeLayer();
    ctx.replace(data, { message: 'Respaldo importado' });
    ctx.navigate(data.salaryLines.length || Object.keys(data.received).length ? 'disponible' : 'sueldo');
  };
  if (!state) {
    apply();
    return;
  }
  openConfirm({
    title: '¿Reemplazar tus datos?',
    text: `Se borrará lo que tienes ahora y se cargará el respaldo: ${summary}`,
    buttons: [
      { label: 'Cancelar', kind: 'secondary' },
      { label: 'Exportar lo actual antes', kind: 'secondary', keepOpen: true, onClick: () => ctx.exportBackup() },
      { label: 'Reemplazar', kind: 'danger', onClick: apply },
    ],
  });
}

// ---------- Render ----------

function renderWelcome() {
  tabbar.hidden = true;
  main.innerHTML = `
    <section class="welcome">
      <div class="welcome-logo" aria-hidden="true">${icons.wallet}</div>
      <h1>Mi presupuesto</h1>
      <p>Anota lo que gastas y mira cuánto te queda para el mes. Tus datos se quedan solo en este teléfono.</p>
      <button type="button" class="btn primary block" data-act="import">Importar respaldo</button>
      <button type="button" class="btn secondary block" data-act="fresh">Empezar desde cero</button>
      <p class="muted small">Si ya tienes un archivo de respaldo o el texto copiado, elige Importar.</p>
    </section>`;
  main.querySelector('[data-act=import]').addEventListener('click', openImport);
  main.querySelector('[data-act=fresh]').addEventListener('click', () => {
    ctx.replace(store.emptyState(todayStr()));
    ctx.navigate('sueldo');
  });
}

function renderTabbar(active) {
  tabbar.hidden = false;
  tabbar.innerHTML = TABS.map((t) => `
    <a href="#${t.id}" class="tab ${t.id === active ? 'active' : ''}" ${t.id === active ? 'aria-current="page"' : ''}>
      ${t.icon}<span>${esc(t.label)}</span>
    </a>`).join('');
}

export function render() {
  if (!state) return renderWelcome();
  setCurrency(state.currency);
  const tab = currentTab();
  const y = window.scrollY;
  renderTabbar(tab);
  main.dataset.view = tab;
  VIEWS[tab].render(main, ctx);
  if (render.lastTab === tab) window.scrollTo(0, y);
  render.lastTab = tab;
}

window.addEventListener('hashchange', () => {
  window.scrollTo(0, 0);
  render();
});

// Si la app queda abierta y cambia el día, vuelve a calcular.
let lastDay = todayStr();
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && todayStr() !== lastDay) {
    lastDay = todayStr();
    render();
  }
});

// ---------- Service worker y actualizaciones ----------

function showUpdate(worker) {
  const bar = document.getElementById('update');
  bar.innerHTML = '<span>Hay una versión nueva</span><button type="button" class="toast-btn">Actualizar</button>';
  bar.hidden = false;
  bar.querySelector('button').addEventListener('click', () => worker.postMessage('skipWaiting'));
}

if ('serviceWorker' in navigator) {
  let reloading = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (reloading) return;
    reloading = true;
    location.reload();
  });
  window.addEventListener('load', async () => {
    try {
      const reg = await navigator.serviceWorker.register('./sw.js');
      if (reg.waiting && navigator.serviceWorker.controller) showUpdate(reg.waiting);
      reg.addEventListener('updatefound', () => {
        const nw = reg.installing;
        nw?.addEventListener('statechange', () => {
          if (nw.state === 'installed' && navigator.serviceWorker.controller) showUpdate(nw);
        });
      });
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') reg.update().catch(() => {});
      });
    } catch (e) {
      console.warn('Service worker no registrado', e);
    }
  });
}

navigator.storage?.persist?.().catch(() => {});

render();
