/** How an entrance may be used, from the member role. */
export type EntranceUse = 'entry' | 'exit' | 'both'

export function entranceUse(role: string | undefined): EntranceUse {
  if (role?.endsWith('entry_only')) return 'entry'
  if (role?.endsWith('exit_only')) return 'exit'
  return 'both'
}
