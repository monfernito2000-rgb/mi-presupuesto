# App "Mi presupuesto": especificación

Pedí construir una pequeña app para mi celular Android que me ayude a controlar lo que gasto cada mes. Lee el documento completo antes de empezar. Si algo te bloquea de verdad, pregúntame; si no, toma la decisión más razonable y cuéntamela en el resumen final.

## 1. Qué es

- App personal, de un solo usuario, en español.
- Tres pestañas:
  1. **Disponible**: cuánto me queda para gastar este mes y un formulario para registrar compras.
  2. **Compras**: las compras del mes, con opción de eliminarlas o corregirlas, la comparación semana a semana con meses anteriores y el botón para reiniciar el mes.
  3. **Sueldo y fijos**: desglose de mi sueldo, mis gastos fijos recurrentes y cuánto quiero ahorrar. De ahí sale el presupuesto del mes que usa la pestaña 1.
- Las comidas (comedor de la universidad, CROUS, supermercado, cafés) **no** son gastos fijos: se registran como compras en la pestaña 1.
- Los datos viven solo en el teléfono: sin servidor, sin cuentas, sin sincronización.

## 2. Plataforma y restricciones

- **PWA** instalable en Android desde Chrome ("Instalar app") que funcione sin conexión.
- HTML, CSS y JavaScript con módulos ES. Sin framework, sin paso de build, sin dependencias de npm en producción y sin nada cargado desde un CDN: todo se sirve desde el mismo sitio para que funcione offline.
- Datos en `localStorage`, en una sola clave versionada (`mi-presupuesto:v1`), con una función de migración por versión. Llama a `navigator.storage.persist()` al iniciar.
- Hosting en **GitHub Pages**. Usa rutas relativas (`./`) en todo (HTML, manifest, service worker), porque el sitio vivirá en `https://<usuario>.github.io/<repo>/`.
- Nada de analítica ni llamadas a terceros.

Estructura sugerida:

```
index.html
styles.css
js/app.js          # arranque, navegación entre pestañas, render
js/store.js        # estado, guardado, migraciones, importar/exportar
js/calc.js         # funciones puras: montos, semanas, presupuesto, cierre de mes
js/views/*.js      # una vista por pestaña
sw.js
manifest.webmanifest
icons/             # icon-192.png, icon-512.png, icon-maskable-512.png
tests/calc.test.js # se corre con: node --test
```

## 3. Reglas de dinero y fechas

- Guarda todos los montos como **enteros en centavos**. Nunca sumes decimales en coma flotante.
- Muestra los montos con formato europeo: `1 234,56 €` (coma decimal, espacio como separador de miles).
- Los campos de monto usan `type="text"` con `inputmode="decimal"` y aceptan coma o punto (`6,30` y `6.30`). No uses `type="number"`: en algunos teclados de Android rechaza la coma.
- Un monto **semanal** se convierte a mensual como `semanal × 52 / 12`, redondeado al centavo (13,50 €/semana = 58,50 €/mes).
- Las fechas van en la **hora local** del teléfono, con formato `YYYY-MM-DD`. No uses `toISOString()` para obtener la fecha de hoy: devuelve la fecha en UTC y falla cerca de medianoche.
- Las semanas del mes se definen por día del mes, para poder compararlas entre meses:
  - Semana 1 = días 1–7
  - Semana 2 = días 8–14
  - Semana 3 = días 15–21
  - Semana 4 = días 22–28
  - Semana 5 = día 29 al último día del mes
- **Periodo** (agregado después): mi sueldo del mes N llega a fines del mes N − 1, así que el "mes" de la app puede empezar otro día. `startDay` (1–28) es el día en que empieza; con 1 es el mes calendario. Con 25, el periodo `"2026-11"` va del 25 nov al 24 dic y se llama "Noviembre – Diciembre 2026". Las semanas cuentan 7 días desde el día de inicio (Semana 1 = 25 nov – 1 dic) y la semana 5 va del día 29 del periodo al final. Se cambia en "Sueldo y fijos", debajo del pago. Cambiarlo pasa al periodo que contiene hoy (con su pago anotado), salvo que el periodo abierto ya haya terminado o que ese periodo ya esté en el historial.

## 4. Modelo de datos

```js
{
  version: 4,
  currency: "EUR",
  startDay: 1,                       // v4: día en que empieza el periodo (1–28); 1 = mes calendario                   // v3: "EUR" | "CLP" | "USD"; solo cambia el símbolo mostrado
  month: "2026-12",                  // mes (periodo) abierto, "YYYY-MM": el mes en que empieza
  received: { "2026-12": 190000 },   // v2: pago que llegó cada mes (centavos); si falta, se usa el sueldo neto
  savingsGoal: 75000,                // centavos
  salaryLines: [                     // desglose del sueldo
    { id, name, amount, sign: 1 | -1, note }
  ],
  incomes: [                         // otros ingresos
    { id, name, amount, freq: "monthly" | "weekly", active, note }
  ],
  fixed: [                           // gastos fijos recurrentes
    { id, name, amount, freq: "monthly" | "weekly", active, note }
  ],
  categories: [ { id, name } ],
  purchases: [
    { id, name, amount, categoryId, date: "YYYY-MM-DD", createdAt }
  ],
  quickAdds: [                       // "Frecuentes"; sobreviven al reinicio del mes
    { name, amount, categoryId, count, lastUsed: "YYYY-MM-DD" }
  ],
  history: [                         // un registro por mes cerrado
    { month: "2026-11", start, end,  // v4: fechas del periodo cerrado (los cierres viejos no las tienen)
      weeks: [s1, s2, s3, s4, s5],   // total gastado en cada semana
      total, count,
      byCategory: { "Supermercado": 18450 },  // por nombre, por si después borro la categoría
      budget, savingsGoal, leftAfterFixed, closedAt }
  ]
}
```

Cálculos (todos en `calc.js`, como funciones puras):

- Mensualizar un ítem: si `freq` es `"weekly"`, `round(amount × 52 / 12)`; si no, `amount`.
- **Sueldo neto** = suma de `sign × amount` de `salaryLines`.
- **Sueldo del mes** = `received[mes]` si lo anoté; si no, el sueldo neto.
- **Ingresos del mes** = sueldo del mes + ingresos activos mensualizados.
- **Fijos del mes** = gastos fijos activos mensualizados.
- **Te queda para el mes** = ingresos del mes − fijos del mes.
- **Presupuesto del mes** = te queda para el mes − `savingsGoal`.
- **Gastado** = suma de las compras con fecha dentro del periodo abierto (del día de inicio al día anterior del mes siguiente).
- **Disponible** = presupuesto del mes − gastado.
- **Presupuesto de la semana** (agregado después): el presupuesto del periodo se reparte entre las semanas según sus días (`presupuesto × días hasta el fin de la semana / días del periodo`, redondeado de forma que las semanas sumen exacto; la semana 5 tiene de 1 a 3 días). El contador grande de Disponible muestra lo que me queda esta semana, **con signo negativo** si me pasé (−12,30 €, en rojo); debajo, lo que queda del mes.
- **Excedente** (agregado después): al terminar cada semana, lo que me sobró se suma y lo que me pasé se resta; si en la semana en curso ya me pasé, ese exceso se resta en el momento. Lo que sobra en un periodo se puede usar en el siguiente y después caduca (`nextSurplus` al reiniciar): lo que traía se usa primero para cubrir lo que me pase, y lo que no usé se pierde. Si me paso más de lo que traía, la deuda (negativo) no caduca y lo que sobre después primero la paga. Se guarda en `surplus` (datos v5) y en el historial queda lo que dejó cada periodo (presupuesto − gastado).

## 5. Pestaña 1: Disponible

Esquema (los montos son un ejemplo, un 10 de diciembre con 150 € gastados):

```
┌────────────────────────────────────┐
│ DICIEMBRE 2026                     │
│ Te quedan                          │
│ 446,67 €                           │
│ ▓▓▓▓▓▓░░░░░░░░  150,00 de 596,67 € │
│ ≈ 20,30 € por día · vas 42,47 €    │
│ por debajo de tu ritmo             │
├────────────────────────────────────┤
│ Registrar compra                   │
│ [ Nombre                         ] │
│ [ Precio  € ]  [ Fecha: hoy      ] │
│ (Supermercado) (Comedor) (Cafés) … │
│ [             Agregar            ] │
│ Frecuentes: [Cena CROUS · 1,00 €]  │
├────────────────────────────────────┤
│ Últimas compras        Ver todas → │
└────────────────────────────────────┘
[ Disponible ][ Compras ][ Sueldo y fijos ]
```

Resumen arriba:

- El mes abierto ("Diciembre 2026").
- Número grande: "Te quedan 446,67 €". Es lo más grande de toda la app. Si es negativo: "Te pasaste por 35,20 €", en rojo.
- Barra de progreso de gastado sobre presupuesto, con el texto "150,00 de 596,67 €".
- Por día: disponible ÷ días que quedan en el mes, contando hoy.
- Ritmo: compara lo gastado con lo esperado a esta altura (presupuesto × día de hoy ÷ días del mes): "vas X € por debajo de tu ritmo" o "vas X € por encima".
- Si todavía no hay sueldo cargado o el presupuesto es 0: una tarjeta que lleva a la pestaña 3.
- Si el mes abierto ya terminó (hoy es posterior a su último día): un aviso "Noviembre terminó. Reinicia el mes en Compras.", con un botón que lleva ahí. Con día de inicio 1, el aviso ofrece además "Cambiar el día en que empieza tu mes".
- Con otro día de inicio, todo dice "periodo" en vez de "mes" y bajo el título aparecen las fechas ("25 nov – 24 dic"). Por día y ritmo usan los días del periodo.

Registrar compra (formulario siempre visible, sin tener que abrir nada):

- **Nombre**: texto obligatorio, máximo 60 caracteres, con sugerencias de nombres usados antes (`<datalist>`).
- **Precio**: obligatorio, mayor que 0.
- **Categoría**: chips; recuerda la última usada.
- **Fecha**: por defecto hoy; se puede cambiar; mínimo el primer día del mes abierto.
- Botón **Agregar**. Al tocarlo, el número grande baja en el acto, el formulario se limpia (conserva la categoría) y aparece un aviso "Compra agregada · Deshacer" durante 5 segundos.
- Si la fecha es posterior al mes abierto, la compra se guarda y cuenta para el mes siguiente (ver "Reiniciar mes").

Frecuentes:

- Hasta 6 botones con las compras que más repito (mismo nombre, precio y categoría), según `quickAdds`: ordénalas por `count` y oculta las que no uso hace más de 60 días.
- Un toque agrega esa compra con fecha de hoy, con el mismo aviso "Deshacer".
- Un enlace "Editar" permite quitar frecuentes.
- Cada compra que agrego, a mano o con un frecuente, actualiza `quickAdds`.

Debajo, las últimas 5 compras y un enlace "Ver todas" que lleva a la pestaña 2.

## 6. Pestaña 2: Compras

- **Resumen** arriba: total gastado del mes y total por categoría, en barras horizontales simples ordenadas de mayor a menor.
- **Lista agrupada por semana** ("Semana 1 · 1–7 dic", …), con la más reciente primero y el subtotal de cada semana.
  - Cada fila muestra nombre, categoría, día ("mié 3") y precio, más un botón visible para eliminar (ícono de papelera, con etiqueta accesible).
  - Eliminar quita la fila al instante y muestra "Compra eliminada · Deshacer" durante 5 segundos.
  - Tocar una fila abre una hoja para corregir nombre, precio, categoría y fecha.
- Si hay compras con fecha del mes siguiente (registradas antes de reiniciar), van aparte: "Ya registradas para enero".
- **Comparación**: un gráfico de barras agrupadas por semana (Semana 1 a 5) con este mes, el mes anterior y una marca con el promedio de los meses guardados. Cada barra muestra su monto.
  - Debajo, una tabla con las mismas cifras y la diferencia con el mes anterior (▲/▼).
  - Dibuja el gráfico con SVG propio, sin librerías, legible en modo claro y oscuro.
  - Si todavía no hay meses guardados, muestra solo este mes y el texto "Cuando reinicies el mes, aquí podrás compararlo".
- **Historial**: lista de meses guardados, por ejemplo "Noviembre 2026 · gastaste 540,20 € de 596,67 € · ahorraste 656,47 €" (ahorro real = `leftAfterFixed − total`). Cada mes se expande para ver sus semanas y categorías.
- Al final, el botón **Reiniciar mes**, en estilo secundario. Abre una confirmación dentro de la app (no uses `window.confirm`) que dice qué se guarda y qué se borra, por ejemplo: "Se guardará el gasto por semana y por categoría de noviembre (540,20 €, 48 compras) y se borrarán las compras". Botones: "Reiniciar", "Cancelar" y "Exportar respaldo antes".

Qué hace **Reiniciar mes**:

1. Toma las compras con fecha hasta el último día del mes (periodo) abierto.
2. Calcula el total de cada semana (5 valores), el total, la cantidad de compras y el total por categoría. Lo guarda en `history` junto con `budget`, `savingsGoal` y `leftAfterFixed` de ese momento. Si ese mes ya estaba en el historial, lo reemplaza.
3. Borra esas compras. Las que tienen fecha posterior se quedan y pasan al mes nuevo.
4. El mes abierto pasa al siguiente o, si hoy es de un periodo más adelante, al periodo de hoy.
5. No toca sueldo, ingresos, gastos fijos, meta de ahorro, categorías ni frecuentes.

## 7. Pestaña 3: Sueldo y fijos

Secciones en este orden. Todo es editable:

0. **Pago del mes** (agregado después): "¿Cuánto te llegó este mes?". Mis pagos son irregulares: lo que escribo reemplaza al sueldo neto solo en el mes abierto y se recalcula todo al instante. Vacío = sueldo habitual. En Disponible, si no lo anoté, aparece "Calculado con tu sueldo habitual · Anotar el pago de …".

- Tocar una fila permite editar su nombre, monto y frecuencia.
- "+ Agregar" crea una fila nueva.
- En el sueldo, cada línea tiene un lápiz (modificar) y una papelera (eliminar) a la vista.
- Eliminar una fila pide confirmación y después muestra el aviso con "Deshacer".
- Un interruptor "Contar" activa o desactiva un ítem sin borrarlo.

1. **Sueldo** (desglose de la fiche de paie): líneas con signo (+ remuneración, − cotizaciones, − impuesto) y, al final, el "Sueldo neto pagado" calculado.
2. **Otros ingresos**, por ejemplo el reembolso del Navigo.
3. **Gastos fijos**, cada uno con su frecuencia. Los semanales muestran "13,50 €/sem · ≈ 58,50 €/mes". Al final, el total mensual de fijos.
   - Nota visible: "Las comidas y compras del día a día no van aquí: regístralas en Disponible."
4. **Cuenta final**, con estilo de boleta:

   ```
   Ingresos del mes               1 820,00 €
   − Gastos fijos                   623,33 €
   = Te queda para el mes         1 196,67 €
   − Quiero ahorrar            [    600,00 ] €
   = Presupuesto del mes            596,67 €   → pestaña Disponible
   ```

   - "Quiero ahorrar" se edita ahí mismo y el presupuesto se recalcula al instante en toda la app.
   - Si el ahorro supera lo que queda, avisa en rojo.
5. **Ajustes**, plegado al final:
   - Categorías: agregar, renombrar y eliminar. Si elimino una que tiene compras, esas compras pasan a "Otros".
   - Moneda (agregado después): Euro (`1 234,56 €`), Peso chileno (`$ 1 234,56`) o Dólar (`US$ 1 234,56`). Solo cambia el símbolo; no hay conversión ni tasas de cambio.
   - Exportar respaldo: descarga `presupuesto-respaldo-AAAA-MM-DD.json` con todo el estado.
   - Importar respaldo: elegir un archivo **o pegar el texto JSON**. Valida el formato y pide confirmación antes de reemplazar lo actual.
   - Borrar todo, con confirmación.

## 8. Primer uso

- La app arranca vacía. La primera vez muestra una bienvenida con dos opciones: **Importar respaldo** (archivo o texto pegado) o **Empezar desde cero** (crea las categorías por defecto y abre "Sueldo y fijos").
- Los datos personales nunca van en el repo: viven en `datos-iniciales.json` (en `.gitignore`), que se importa en el celular.
- Si el archivo importado no trae `month`, la app usa el mes actual.
- Categorías por defecto: Supermercado, Comedor, Cafés y snacks, Salidas y ocio, Hogar y limpieza, Ropa, Salud y farmacia, Transporte, Otros.

_(La versión original de esta sección tenía mis montos reales y no se publica.)_

## 9. Diseño

- Pensada para pantallas de 360 a 412 px de ancho, sin scroll horizontal. En pantallas grandes, una columna centrada de máximo 480 px.
- Barra de pestañas abajo, al estilo Android, con ícono (SVG propio) y texto. Áreas táctiles de al menos 48 px. Respeta `env(safe-area-inset-bottom)`.
- Modo claro y oscuro según el sistema (`prefers-color-scheme`), con estos colores:

| Uso | Claro | Oscuro |
|---|---|---|
| Fondo | #EDF2F1 | #0D191A |
| Tarjetas | #FFFFFF | #142426 |
| Texto | #12292B | #E2EEED |
| Texto secundario | #536D6F | #94ADAE |
| Bordes | #D0DCDB | #253A3C |
| Acento | #0A7480 | #4CC0CB |
| Dentro del presupuesto | #2C7A4B | #62C08A |
| Pasado / borrar | #B03636 | #EC7B7B |

- Fuente del sistema (Roboto en Android). Las cifras usan `font-variant-numeric: tabular-nums`.
- Textos cortos y claros, sin jerga técnica.
- Accesible: etiquetas en todos los campos, foco visible y `aria-live` en el monto disponible.

## 10. PWA

- `manifest.webmanifest`:
  - `name` "Mi presupuesto", `short_name` "Presupuesto", `lang` "es"
  - `start_url` "./", `scope` "./", `display` "standalone"
  - `theme_color` y `background_color` acordes a la paleta
  - íconos PNG de 192 y 512 px y uno *maskable* de 512 px; genéralos con un script (por ejemplo Python + Pillow) y súbelos al repo
- `sw.js`:
  - Precarga los archivos de la app (cache-first) con un nombre de caché versionado.
  - Cuando hay una versión nueva publicada, la app muestra "Hay una versión nueva · Actualizar".
- La app funciona sin conexión después de la primera carga.

## 11. Pruebas

- Pruebas unitarias con `node --test` (sin dependencias) para `calc.js`:
  - conversión de semanal a mensual
  - sueldo neto
  - presupuesto con ítems activos e inactivos
  - semana del mes para los días 1, 7, 8, 28, 29 y 31
  - cierre de mes: guarda las 5 semanas, borra las compras del mes, conserva las fechadas en el mes siguiente y reemplaza un mes que ya estaba en el historial
  - el caso de prueba con los datos reales va en `tests/privado.test.js` (fuera del repo) y solo corre si existe `datos-iniciales.json`
- Prueba manual con un servidor local (`python3 -m http.server`), en vista de celular de 360 × 800, en modo claro y oscuro:
  - agregar, deshacer, eliminar, corregir y reiniciar el mes
  - recargar la página: los datos siguen ahí
  - modo avión: la app abre igual
  - exportar e importar un respaldo
- Si tienes Playwright o un navegador headless disponible, toma capturas de las tres pestañas a 360 × 800 y revisa el diseño.

## 12. Publicación y lo que espero de vuelta

1. Inicializa un repo git con un `.gitignore` que incluya `datos-iniciales.json`.
2. Si `gh` está autenticado, crea el repo público `mi-presupuesto`, súbelo y activa GitHub Pages (rama `main`, carpeta raíz). Si no, dame los comandos exactos.
3. Guarda esta especificación en el repo como `docs/especificacion.md`, **sin la sección 8** (mis datos).
4. Crea un `CLAUDE.md` corto para cuando te pida cambios más adelante, con:
   - la estructura de archivos
   - cómo correr las pruebas y cómo publicar
   - las reglas: montos en centavos, fechas locales, sin datos personales en el repo, subir la versión del caché en cada cambio, y mantener compatibles los datos guardados (si cambia el formato, sube `version` y escribe la migración)
5. Al terminar, dame:
   - la URL de la app
   - dónde quedó `datos-iniciales.json` y cómo pasarlo al celular (o muéstrame su contenido para pegarlo en "Importar")
   - los pasos para instalarla en Android:
     1. Abrir la URL en Chrome.
     2. Menú ⋮ → "Instalar app" (o "Agregar a la pantalla principal").
     3. Abrir la app → Importar respaldo → elegir el archivo o pegar el texto.
   - las decisiones que tomaste por tu cuenta
