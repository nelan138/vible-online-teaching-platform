// Each Pinia instance owns its own stores. Only the newest request may replace a cache.
const pending = new WeakMap<object, symbol>();

export function beginLoad(store: object) {
   const request = Symbol();
   pending.set(store, request);
   return () => pending.get(store) === request;
}
