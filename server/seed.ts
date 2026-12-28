/** Refresh every source and save it as the committed offline copy. */
import { allCells } from './data.ts'

await Promise.all(allCells.map(async (cell) => {
  const started = performance.now()
  await cell.load()
  if (await cell.refresh()) await cell.saveSeed()
  const s = cell.status()
  console.log(`${s.error ? 'FAIL' : 'ok  '} ${s.id.padEnd(13)} ${String(s.rows).padStart(6)} rows  ${Math.round(performance.now() - started)} ms  ${s.error ?? ''}`)
}))
