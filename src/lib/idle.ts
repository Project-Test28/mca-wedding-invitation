/** Runs a task once the browser has nothing urgent to do. Returns a function that cancels it. */
export function whenIdle(task: () => void): () => void {
  if (typeof window.requestIdleCallback === 'function') {
    const id = window.requestIdleCallback(task, { timeout: 800 });
    return () => window.cancelIdleCallback(id);
  }
  const id = window.setTimeout(task, 200); // Safari
  return () => window.clearTimeout(id);
}

/** Same, but never before the current screen has been painted. */
export function afterPaint(task: () => void): () => void {
  let cancel = () => {};
  let frame = requestAnimationFrame(() => {
    frame = requestAnimationFrame(() => {
      cancel = whenIdle(task);
    });
  });
  return () => {
    cancelAnimationFrame(frame);
    cancel();
  };
}
