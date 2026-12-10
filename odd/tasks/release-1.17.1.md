# ODD — Release 1.17.1 (patch)

Promoción de `1.17.1`: el rollover del día siguiente en la inserción inline del
formulario de registro, más el saneamiento del pipeline de build y del updater.
Rama `release/1.17.0` (que estaba alineada con `origin/main` en `0193220`).

## Specs

- **S1.** "el bug ocurre cuando agrego las filas con la opción que implementamos
  para que las filas se agreguen en cualquier parte de los registros ya
  existentes. Si uso el boton del formulario, el que está al final, ahí si se
  calcula bien el día, entonces el bug está es en esa inserción que aparece al
  hacer hover sobre el final de la fila."
- **S2.** "podemos seguir con los otros ajustes que me habías dicho que eran
  chicos, para incluirlos tambien antes de lanzar la nueva release."
- **S3.** "Ayudame con la poda de esas ramas obsoletas y ajustando ese Release
  duplicado porfa."
- **S4.** "Si dale porfa, prepara todo para lanzar el patch."

## Tasks

| ID | Task | Spec | Commit |
| --- | --- | --- | --- |
| T1 | Rollover del día siguiente compartido por el botón y la inserción al final; la inserción entre filas conserva el día | S1 | `6ebe6e5` |
| T2 | Saneamiento del build: fuera el script `dev:electron` roto y la dependencia sin uso `@tanstack/react-virtual` | S2 | `665eea0` |
| T3 | Timers del updater limpiados en `before-quit` + test del apagado | S2 | `9066a69` |
| T4 | Poda de ramas locales mergeadas y cierre de R5 (release duplicado `v1.10.0` inexistente) | S3 | `0d531b7` |
| T5 | Preparación del patch: versión, CHANGELOG y este documento | S4 | (este commit) |

## Log

- **L1.** "Holi, que tenemos pendiente por hacer en este proyecto? Tengo un bug
  que quiero arreglar, pero quiero saber si hay mas cosas pendientes"
- **L2.** "Realmente es el calculo automatico de la fecha al agregar entradas en
  la pestaña 'Register', pues no me está calculando el día siguiente cuando ya
  se completó la jornada diaria, así ya lleve 10, 11 o mas horas registradas
  (cuando la jornada la tengo configurada en 8,5 horas) las nuevas filas siguen
  tomando el mismo día, entonces me toca manualmente cambiar el día y la hora de
  inicio"
- **L3.** S1 (arriba, verbatim).
- **L4.** S2 y S3 (arriba, verbatim).
- **L5.** S4 (arriba, verbatim).

### Evidencia de diagnóstico (L2 → S1)

- Los cuatro casos del botón del formulario pasaban en verde con datos
  coherentes, así que la lógica del rollover no era el defecto.
- Estado real del formulario leído de `worktime.sqlite` (read-only): 8 filas,
  `draftMinutes = 660` (11 h), `remainingMinutes = 510` (jornada 8,5 h) → la
  decisión daba `−150`.
- El camino del `InsertDivider` final (`handleInsertEntry(fields.length)`) nunca
  consultaba esa decisión: copiaba la fecha de la fila anterior.
- Fix: `resolveNextWorkdayPlacement()` compartido por `handleAddEntry` y por la
  inserción al final; la inserción intermedia mantiene el día que corrige.

### Verification

- `vitest run src/tests/renderer/workTimeFormAddEntryDate.test.tsx`: 7 casos en
  verde (rollover por botón, por inserción al final, límite exacto de jornada,
  sin rollover con lugar disponible, inserción intermedia en día completo).
- `vitest run src/tests/main/updater.install.test.ts`: incluye el caso que
  verifica que un `before-quit` deja cero timers armados.
- Suite completa y `type-check` en verde antes de este commit (patch sin
  cambios de comportamiento fuera de lo cubierto arriba).
- Rollout manual en `npm run dev`: la inserción al final con la jornada completa
  coloca la fila en el día siguiente a las 09:00.

### Pendiente antes de publicar

- `npm run build` después del saneamiento de dependencias (único cambio que toca
  el bundle) y, si se quiere, una pasada empaquetada.
- Push, tag `v1.17.1` y publicación: decisión del usuario.
