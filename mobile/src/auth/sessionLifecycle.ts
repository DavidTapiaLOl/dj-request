type RealtimeStop = () => void | Promise<void>;

let sessionGeneration = 0;
const realtimeStops = new Set<RealtimeStop>();

export function getSessionGeneration(): number {
  return sessionGeneration;
}

export function invalidateSessionGeneration(): void {
  sessionGeneration += 1;
  for (const stop of realtimeStops) {
    void Promise.resolve(stop()).catch(() => undefined);
  }
}

export function registerRealtimeStop(stop: RealtimeStop): () => void {
  realtimeStops.add(stop);
  return () => realtimeStops.delete(stop);
}
