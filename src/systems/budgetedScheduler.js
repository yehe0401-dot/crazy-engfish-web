// BATCH_02: PROCEDURAL_WORLD_RUNTIME_V1 — Bounded, Deduplicated, Priority BudgetedTaskQueue.
// Prevents frame spikes during chunk streaming & prefetching; supports cancellation & error reporting.

export class BudgetedTaskQueue {
  constructor(options = {}) {
    this.maxQueueSize = options.maxQueueSize ?? 256;
    this.maxTasksPerFrame = options.maxTasksPerFrame ?? 16;
    this.onError = typeof options.onError === "function" ? options.onError : null;
    this._tasks = [];
    this._byId = new Map();
    this._dirtySort = false;
    this.executedTotal = 0;
    this.cancelledTotal = 0;
    this.droppedTotal = 0;
    this.errorCount = 0;
    this.lastRunMs = 0;
  }

  get pendingCount() {
    return this._tasks.length;
  }

  /**
   * Enqueues a small incremental task. Deduplicates by `task.id` (keeps higher priority).
   * Priority: higher number runs earlier (e.g., collision/terrain = 100, visuals = 20).
   */
  push(task) {
    if (!task || typeof task.run !== "function") {
      throw new Error("INVALID_SCHEDULER_TASK");
    }
    const id = task.id ?? null;
    const priority = Number.isFinite(task.priority) ? task.priority : 0;
    const tag = task.tag ?? null;

    if (id !== null && this._byId.has(id)) {
      const existing = this._byId.get(id);
      if (priority > existing.priority) {
        existing.priority = priority;
        this._dirtySort = true;
      }
      return false;
    }

    if (this._tasks.length >= this.maxQueueSize) {
      // Evict lowest-priority task if incoming task has higher priority; otherwise drop
      this._ensureSorted();
      const lowest = this._tasks[this._tasks.length - 1];
      if (!lowest || priority <= lowest.priority) {
        this.droppedTotal += 1;
        return false;
      }
      this._tasks.pop();
      if (lowest.id !== null) this._byId.delete(lowest.id);
      this.droppedTotal += 1;
    }

    const wrapped = { id, priority, tag, run: task.run, cancelled: false };
    this._tasks.push(wrapped);
    if (id !== null) this._byId.set(id, wrapped);
    this._dirtySort = true;
    return true;
  }

  cancel(id) {
    const entry = this._byId.get(id);
    if (!entry) return false;
    entry.cancelled = true;
    this._byId.delete(id);
    this.cancelledTotal += 1;
    return true;
  }

  cancelByTag(tag) {
    let count = 0;
    for (let i = this._tasks.length - 1; i >= 0; i--) {
      const t = this._tasks[i];
      if (t.tag === tag) {
        t.cancelled = true;
        if (t.id !== null) this._byId.delete(t.id);
        this._tasks.splice(i, 1);
        count += 1;
        this.cancelledTotal += 1;
      }
    }
    return count;
  }

  clear() {
    this._tasks.length = 0;
    this._byId.clear();
    this._dirtySort = false;
  }

  _ensureSorted() {
    if (!this._dirtySort) return;
    // Highest priority first
    this._tasks.sort((a, b) => b.priority - a.priority);
    this._dirtySort = false;
  }

  /**
   * Executes highest-priority tasks within `budgetMs` and `maxTasksPerFrame`.
   */
  runFrame(nowFn = () => (typeof performance !== "undefined" ? performance.now() : Date.now()), budgetMs = 2) {
    const start = nowFn();
    let executed = 0;
    this._ensureSorted();

    while (this._tasks.length > 0 && executed < this.maxTasksPerFrame) {
      if (executed > 0 && nowFn() - start >= budgetMs) break;
      const task = this._tasks.shift();
      if (!task || task.cancelled) continue;
      if (task.id !== null) this._byId.delete(task.id);
      try {
        task.run();
      } catch (err) {
        this.errorCount += 1;
        if (this.onError) this.onError(err, task);
      }
      executed += 1;
      this.executedTotal += 1;
    }

    this.lastRunMs = +(nowFn() - start).toFixed(3);
    return executed;
  }
}
