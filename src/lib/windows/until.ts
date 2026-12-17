/** Smoke test only: waits for something to become true. */
export async function until(condition: () => boolean | undefined, failure: string): Promise<void> {
  for (let attempt = 0; attempt < 100; attempt++) {
    if (condition()) return;
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new Error(`window self-check: ${failure}`);
}
