/** Rejects if the promise takes longer than `ms`. The work itself is not cancelled, only no longer waited for. */
export function withDeadline<T>(promise: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout>;
  const deadline = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error("That took too long.")), ms);
  });
  return Promise.race([promise, deadline]).finally(() => clearTimeout(timer));
}
