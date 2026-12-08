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

Validado con 84 tests y 193 aserciones, ESLint, typecheck, build y generación. La verificación
de tipos utiliza `@types/node` temporal por la dependencia ausente del repositorio; no se
cambian manifiestos. No se validaron datos reales de Pablo ni producción: esta rama es para
revisión y no se despliega.
