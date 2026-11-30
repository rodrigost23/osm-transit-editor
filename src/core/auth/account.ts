// Reads the logged-in user's display name with the access token.

/** The token was refused: the user must log in again. */
export class UnauthorizedError extends Error {}

export async function fetchDisplayName(
  apiUrl: string,
  token: string,
  fetchImpl: typeof fetch = fetch,
  signal?: AbortSignal,
): Promise<string> {
  const response = await fetchImpl(new URL('/api/0.6/user/details.json', apiUrl).href, {
    headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' },
    signal,
  })
  if (response.status === 401) throw new UnauthorizedError('The access token was refused.')
  if (!response.ok) throw new Error(`Could not read the account (HTTP ${response.status}).`)
  const json = (await response.json().catch(() => null)) as { user?: { display_name?: unknown } } | null
  const name = json?.user?.display_name
  if (typeof name !== 'string') throw new Error('The account response had no display name.')
  return name
}
