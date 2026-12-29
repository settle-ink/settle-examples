import type { FamilyAgent } from "./family-agent.js";

/**
 * Check the open polls every `everyMs` until each one is finished: closed, and its user has
 * answered. "Nothing left to check" is not enough to stop on: a closed poll is no longer open
 * while the agent is still waiting for its user's yes or no.
 */
export function watchUntilDone(agent: FamilyAgent, everyMs: number): Promise<void> {
  return new Promise((resolve, reject) => {
    const timer = setInterval(async () => {
      try {
        await agent.checkOpenPolls();
        if (!agent.finished()) return;
        clearInterval(timer);
        resolve();
      } catch (e) {
        clearInterval(timer);
        reject(e);
      }
    }, everyMs);
  });
}
