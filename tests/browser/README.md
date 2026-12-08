# Comprobación de la interfaz móvil

`fixture.mjs` usa exclusivamente nombres y programas ficticios. Incluye tres semanas,
parejas, nombres y títulos largos, asignaciones vacías, varios grupos de avisos y
24 registros para forzar el scroll del historial. No importa datos de servicios externos.

El smoke se ejecuta aparte de `bun test`; no cambia dependencias ni el lockfile.
Requiere Node, Playwright y un Chromium compatible. Puede usar una instalación temporal:

```sh
mkdir -p /tmp/vm-browser-tools
cd /tmp/vm-browser-tools
bun add playwright
```

Con la app ejecutándose en otra terminal (`bun run dev`), desde el repositorio:

```sh
PLAYWRIGHT_MODULE=/tmp/vm-browser-tools/node_modules/playwright/index.mjs \
CHROMIUM_PATH=/usr/bin/chromium \
node tests/browser/mobile-smoke.mjs
```

`VM_URL` permite apuntar a una generación estática, siempre incluyendo
`/generador-programas-vm/`. `VM_BASELINE_URL` permite comparar la geometría y el
texto impreso con una copia de `master` servida en otro puerto. `VM_ARTIFACTS`
cambia el destino de capturas, PDF y `results.json` (por defecto `/tmp/vm-mobile-results`).

Cubre 320, 360 y 390 px; teclado y tacto; botones de asignación; navegación a pendientes;
pestañas y grupo vacío; conductor, acompañante y vuelta atrás; historial sin seleccionar,
scroll, cierre, Escape, foco y conservación de pestaña; revisiones plegadas/desplegadas,
enlaces y resaltado; cero avisos; el campo libre durante una visita; escritorio e impresión.
La salida detecta también errores JavaScript del navegador. La comparación de PDF rasterizado
se hizo por separado con PyMuPDF: las cuatro páginas coincidieron píxel a píxel con `master`.

## Resultado de esta PR

Validado también contra `docs/` generado, no solo contra el servidor de desarrollo.

| Viewport | Ancho de tabla | Inicio de tabla, plegado | Inicio, desplegado |
| --- | --- | --- | --- |
| 320 px | 300 px | 460 px | 5508 px |
| 360 px | 324 px | 456 px | 5265 px |
| 390 px | 351 px | 414 px | 4703 px |

Las coordenadas dependen del fixture; no representan los 10 avisos de la demo anterior.
El caso sin avisos conserva un ancho de documento de 320, 360 y 390 px respectivamente.

## Defecto adicional observado, fuera de esta PR

`AssignmentWarningIndicator.vue` posiciona los avisos por fila en un tooltip absoluto,
centrado en el icono, sin limitar su posición a los bordes del viewport. Con este fixture,
los tooltips pueden sobresalir incluso estando ocultos: el documento mide 395, 419 y
432 px para viewports de 320, 360 y 390 px, aunque la tabla principal sí cabe. Las capturas
`row-warning-*.png`, `table-*.png` y `results.json` sirven de evidencia. El smoke confirma
que tocar el aviso sigue mostrando su contenido.

No se cambió ese control. Para otra PR, las opciones son calcular una posición fija
limitada al viewport, o ajustar el anclaje del tooltip al espacio disponible, conservando
sus avisos y su interacción. No basta ocultar el overflow del documento porque recortaría
el contenido.

## Herramientas y validaciones

Se usó el Chromium nativo de la nube. Pasaron los 74 tests existentes, ESLint, comprobación
de tipos, build y generación. La instalación congelada no incluye `@types/node`: el
`typecheck` inicial falla en `nuxt.config.ts:7` al resolver `process`. Se proporcionó
`@types/node` temporalmente en `node_modules` para ejecutar el control; no se modificaron
`package.json`, `bun.lock` ni la configuración de tipos. `rsync`, ausente en la imagen,
se ejecutó desde un paquete Debian extraído en `/tmp`, sin modificar el sistema.

## Historial en vista propia

En móvil, «Ver semana» reemplaza la lista dentro del mismo selector, sin abrir
un segundo diálogo. «Volver a candidatos» y Escape restauran el grupo, la fase,
el desplazamiento de la lista y el foco en el botón de origen. «Cerrar selector»
cierra todo sin modificar la asignación. En escritorio se conserva el hover.

El smoke cubre también 430 px y pantallas de 320×568, 390×640 y 640×360,
con nombres y títulos largos, incluidos textos sin espacios. Comprueba que
el selector no tenga desbordamiento horizontal, que la lista conserve espacio
para desplazarse y que cerrar/volver estén dentro del panel y del viewport.
Las capturas `selector-*.png`, `history-*.png` y `history-*-long.png` permiten
inspeccionar estas vistas. Estas comprobaciones no corrigen el defecto de los
avisos por fila documentado arriba.

### Corrección del recorte en navegador móvil

Las pruebas anteriores solo usaban un viewport estrecho y tacto. Ahora los casos
menores de 640 px usan también `isMobile: true`. Esto reproduce el recorte:
con 425 px visibles y avisos desbordados, `innerWidth` era 539 px y el panel
anclado con `inset: 0` medía 515 px, aunque cabía en la emulación de escritorio.
El smoke actualizado fallaba en la comprobación de ancho antes de la corrección.

El selector móvil ahora ocupa la pantalla completa. Su capa usa `100dvw` y
`100dvh`, con acciones inferiores en columnas y bloqueo temporal del scroll del
fondo. El historial conserva su propia vista dentro del selector. Se comprueban
el tamaño frente al viewport visual, los límites y recepción de pulsaciones de
cerrar, volver, cancelar y quitar asignación; se añade el ancho de 425 px.
`results.json` registra los anchos del panel y los viewports visual y de layout.
Los casos de texto extremo entran por teclado porque el desbordamiento previo
de los avisos afecta también a la página de fondo; los casos habituales entran
por tacto. El bloqueo del fondo se restaura al cerrar el selector.

## Recorrido móvil de los flujos del README

`mobile-flows.mjs` recorre con `isMobile: true` los flujos principales a 320,
360, 390, 425 y 430 px: avisos, historial por cargo con/sin registros, revisiones,
semanas canceladas y visitas, participantes (añadir, renombrar, ocultar/activar,
aptitudes e intervalos), descarga/inspección/cancelación/restauración de respaldos,
importación, guardado y recarga del borrador, impresión y borrado. Añade casos
vacíos, errores de importación/formulario y migración de datos anteriores a 320 px.
Comprueba el ancho completo del documento y que campos y controles quepan también
dentro de su sección. Los nombres sin espacios y las parejas prueban el resumen
final con títulos arriba y nombres debajo. Los avisos ya no ensanchan la página
ocultos: en móvil abren un detalle de pantalla completa, al igual que el historial
por cargo; los hovers de escritorio se conservan.

```sh
PLAYWRIGHT_MODULE=/tmp/vm-browser-tools/node_modules/playwright/index.mjs \
CHROMIUM_PATH=/usr/bin/chromium \
VM_URL=http://localhost:3100/generador-programas-vm/ \
node tests/browser/mobile-flows.mjs
```

Se usan únicamente datos ficticios en contextos aislados. La carga intercepta
las respuestas del proxy con HTML de estructura WOL y un error simulado: comprueba
el flujo de interfaz, parser y guardado, sin verificar disponibilidad ni contenido
actual de WOL. La impresión comprueba la llamada a `window.print` y genera PDF en
Chromium; no automatiza el diálogo de impresión del sistema. `VM_ARTIFACTS` permite
conservar capturas, respaldos y `results.json` fuera del repositorio.
