/** The answer, or a refusal once it has been waited for long enough. */
export function within<T>(seconds: number, answer: T | PromiseLike<T>, late: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    // A thread held up for long finds its timers and its answers both waiting: the answers have one more turn.
    const timer = setTimeout(() => setTimeout(() => reject(new Error(late)), 0), seconds * 1000);
    Promise.resolve(answer).then(resolve, reject).then(() => clearTimeout(timer));
  });
}
