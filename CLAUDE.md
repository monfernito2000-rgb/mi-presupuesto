# Mi presupuesto

PWA personal (español) para controlar el gasto del mes. Sin servidor, sin framework, sin build, sin dependencias ni CDN. Especificación completa: `docs/especificacion.md`.

## Archivos

```
index.html              # esqueleto: main, barra de pestañas, aviso, capa de hojas/diálogos
styles.css              # paleta clara/oscura en variables de :root
js/app.js               # arranque, estado global (ctx.update / quietUpdate / replace), pestañas por #hash, importar, service worker
js/store.js             # localStorage, migraciones, validación de respaldos (normalize), categorías por defecto
js/calc.js              # funciones puras: montos, fechas, semanas, presupuesto, cierre de mes, frecuentes
js/ui.js                # escape HTML, íconos SVG, aviso con Deshacer, hojas, confirmaciones
js/views/disponible.js  # pestaña 1
js/views/compras.js     # pestaña 2 (lista, gráfico SVG, historial, reiniciar mes)
js/views/sueldo.js      # pestaña 3 (sueldo, ingresos, fijos, cuenta final, ajustes)
sw.js                   # caché versionada, cache-first
manifest.webmanifest
icons/                  # generados con tools/make_icons.py (Pillow)
tests/calc.test.js      # node --test
```

## Comandos

- Pruebas: `node --test` (sin dependencias). `tests/privado.test.js` usa los datos reales y solo existe en local.
- Probar en local: `python3 -m http.server 8000` y abrir http://localhost:8000 en vista de celular (360 × 800).
- Publicar: `git push` a `main`. GitHub Pages sirve la raíz de `main` en `https://<usuario>.github.io/mi-presupuesto/`.

## Reglas

- Montos siempre en **centavos enteros**. Leer con `parseAmount`, mostrar con `formatMoney` (`1 234,56 €`). Nada de sumar decimales.
- Fechas en **hora local** `YYYY-MM-DD` con `todayStr()`. Nunca `toISOString()` para la fecha de hoy.
- **Sin datos personales en el repo**: montos reales solo en `datos-iniciales.json` (gitignored). Los tests usan montos inventados.
- **Sube `CACHE_VERSION` en `sw.js` en cada cambio** publicado, y agrega a `FILES` cualquier archivo nuevo.
- **Datos guardados compatibles**: la clave de `localStorage` es `mi-presupuesto:v1`. Si cambia el formato, sube `CURRENT_VERSION` en `store.js` y agrega la migración `migrations[n]` (de n a n + 1); `normalize` debe seguir aceptando respaldos viejos.
- Rutas siempre relativas (`./`). Nada de analítica ni llamadas a terceros.
- Todo cálculo nuevo va en `calc.js` como función pura, con su prueba.
- Textos cortos en español, sin jerga técnica. Áreas táctiles de 48 px y etiquetas en todos los campos.
