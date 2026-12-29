import { getObjectId } from './objectId';

/**
 * Results are keyed by the identity of the object arguments. Every store
 * reload produces new arrays and therefore a new key, so an unbounded cache
 * would keep every past transaction and price list alive for the whole
 * session. Only the most recent results are kept.
 */
const MAX_ENTRIES = 6;

export function memoizeFunctionWithObjectArg<T extends (arg: any) => any>(
  func: T,
): T {
  const cache = new Map<string, ReturnType<T>>();

  const getKey = (params: Parameters<T>[0]) => {
    let id = '';

    for (const val of Object.values(params)) {
      if (val === undefined || val === null) {
        id += 'null-';
      } else if (typeof val === 'object') {
        id += `${getObjectId(val as any)}-`;
      } else {
        id += `${val}-`;
      }
    }

    return id;
  };

  return ((params: Parameters<T>[0]) => {
    const key = getKey(params);

    if (cache.has(key)) {
      const cached = cache.get(key) as ReturnType<T>;
      cache.delete(key);
      cache.set(key, cached);
      return cached;
    }

    const result = func(params);
    cache.set(key, result);

    if (cache.size > MAX_ENTRIES) {
      cache.delete(cache.keys().next().value as string);
    }

    return result;
  }) as T;
}
