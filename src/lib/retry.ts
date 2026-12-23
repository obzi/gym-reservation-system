interface Response {
  error: unknown
  status: number
}

/** Spojení selhalo nebo má server výpadek – na rozdíl od odmítnutí má smysl to zkusit znovu. */
export const isOutage = ({ error, status }: Response) => error !== null && (status === 0 || status >= 500)

/** Při výpadku dotaz zopakuje. Volat jen pro čtení, zápis by se mohl provést dvakrát. */
export async function withRetry<T extends Response>(query: () => PromiseLike<T>, delays = [500, 1500]): Promise<T> {
  let response = await query()
  for (const delay of delays) {
    if (!isOutage(response)) break
    await new Promise((resolve) => setTimeout(resolve, delay))
    response = await query()
  }
  return response
}
