# Smoke de avisos al elegir candidatos

Con Chromium nativo y Playwright disponibles (se puede usar la instalación temporal descrita
en README.md), servir la app o `docs/` bajo la ruta base y ejecutar:

```sh
PLAYWRIGHT_MODULE=/tmp/vm-tools/node_modules/playwright/index.mjs \
VM_URL=http://localhost:3005/generador-programas-vm/ \
node tests/browser/candidate-warning-smoke.mjs
```

Usa nombres ficticios, introduce el programa mediante almacenamiento del navegador y opera
los botones reales de la página. Cubre 390 y 1280 px: nota de aviso consecutivo,
aviso ajeno preexistente que no contamina otra candidatura, orden, apertura/cierre sin
persistir simulaciones, acompañante con pareja repetida y selección permitida aun con aviso.
Capturas y JSON se guardan por defecto en `/tmp/candidate-warning-smoke`.

Los tests unitarios de `candidateWarnings.test.ts` cubren también oración, edición sin cambio,
pareja anterior descartada al elegir otro conductor, notas sin repeticiones, reuniones
canceladas, cargos ocultos en visitas e inmutabilidad. Se reutiliza `runSanityChecks`;
no se cambia ninguna política de avisos.

La primera fase de una parte de dos estudiantes simula al conductor sin acompañante.
Los avisos dependientes de la pareja se calculan cuando se elige al acompañante, usando
el conductor seleccionado. No se adivina la siguiente elección.

Validado con 89 tests y 215 aserciones, ESLint, typecheck, build y generación. La verificación
de tipos utiliza `@types/node` temporal por la dependencia ausente del repositorio; no se
cambian manifiestos. No se validaron datos reales de Pablo ni producción: esta rama es para
revisión y no se despliega.

## Contraste adversarial de la PR

Después del smoke, comparar las notas de la interfaz con los avisos realmente nuevos del
programa persistido por los manejadores de selección:

```sh
bun tests/browser/check-warning-transitions.ts
```

Comprueba cuatro transiciones reales (reemplazo y acompañante, a 390 y 1280 px), comparando
la nota completa con `runSanityChecks` sobre el antes/después leído del navegador.
Las ediciones sin cambio y la oración se cubren también con regresiones de orden: cuando
hay simulación exacta no debe volver a aplicarse la antigua heurística semanal silenciosa.
Los criterios de intervalo, historial, pareja y nombre conservan su orden relativo.

La copia de simulación solo duplica la ruta editada. Una regresión con entradas profundamente
congeladas cubre todos los tipos de casilla y la fase de acompañante. No se modifica el
programa original ni se añade una caché.
