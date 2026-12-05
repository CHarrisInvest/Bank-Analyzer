/**
 * Scratch allocator for temporaries inside a tick (01_architecture.md §4.2). Hands out zeroed
 * Float64Array views from one buffer and takes them all back at once, so hot loops over
 * thousands of banks do not allocate every month. Views are valid only until the next `reset`.
 */
export interface Scratch {
  f64(length: number): Float64Array;
  reset(): void;
}

const BYTES = Float64Array.BYTES_PER_ELEMENT;

export function createScratch(initialLength = 0): Scratch {
  let capacity = initialLength;
  let buffer = new ArrayBuffer(capacity * BYTES);
  /** Elements handed out from the current buffer. */
  let used = 0;
  /** Elements handed out since the last reset, across every buffer. */
  let total = 0;

  return {
    f64(length) {
      if (!Number.isInteger(length) || length < 0) throw new RangeError(`scratch length must be a non-negative integer, got ${length}`);
      if (used + length > capacity) {
        // Views already handed out keep the old buffer alive; this one comes from a new buffer.
        capacity = Math.max(capacity * 2, length);
        buffer = new ArrayBuffer(capacity * BYTES);
        used = 0;
      }
      const view = new Float64Array(buffer, used * BYTES, length);
      view.fill(0);
      used += length;
      total += length;
      return view;
    },
    reset() {
      // Size the buffer for a whole tick, so a steady-state month allocates nothing.
      if (total > capacity) {
        capacity = total;
        buffer = new ArrayBuffer(capacity * BYTES);
      }
      used = 0;
      total = 0;
    },
  };
}
