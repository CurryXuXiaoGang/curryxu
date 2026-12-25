// 同一个 key 的任务按到达顺序逐个执行，给“先查后写”的流程用；单任务部署，进程内排队即可
export class KeyedQueue {
  // 每个 key 的最后一个在办任务
  private readonly pending = new Map<string, Promise<unknown>>()

  run<T>(key: string, task: () => Promise<T>): Promise<T> {
    const result = (this.pending.get(key) ?? Promise.resolve()).then(task)
    const settled = result.then(
      () => undefined,
      () => undefined,
    )
    this.pending.set(key, settled)
    void settled.then(() => {
      if (this.pending.get(key) === settled) this.pending.delete(key)
    })
    return result
  }
}
