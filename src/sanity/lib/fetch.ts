import {client} from './client'
import {hasSanityConfig} from './env'

type SanityFetchArgs = {
  query: string
  params?: Record<string, unknown>
  revalidate?: number
}

export async function sanityFetch<T>({
  query,
  params = {},
  revalidate = 60,
}: SanityFetchArgs): Promise<T | null> {
  if (!hasSanityConfig) {
    return null
  }

  try {
    return await client.fetch<T>(query, params, {
      next: {revalidate},
    })
  } catch (error) {
    console.error('Sanity fetch failed', error)
    return null
  }
}
