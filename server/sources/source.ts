/** One upstream dataset. `fetch` returns slim rows; everything downstream is pure. */
export interface Source<T> {
  id: string
  label: string
  /** Human-visible home of the data, for the "where this comes from" panel. */
  url: string
  ttlMinutes: number
  fetch(): Promise<T[]>
}
export const defineSource = <T>(s: Source<T>): Source<T> => s
