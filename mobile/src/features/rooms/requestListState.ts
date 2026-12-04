import type {
  SolicitudPageResponse,
  SolicitudResponse,
  SolicitudState,
} from "@/api/dto";

export type RequestStatusFilter = "all" | SolicitudState;

export type RequestCriteria = {
  roomId: string;
  search: string;
  status: RequestStatusFilter;
  highlightedOnly: boolean;
};

export function normalizeRequestSearch(value: string): string {
  return value.trim();
}

export function requestCriteriaKey(criteria: RequestCriteria): string {
  return `${criteria.roomId}\u0000${criteria.search}\u0000${criteria.status}\u0000${criteria.highlightedOnly ? "1" : "0"}`;
}

export function mergeRequestPage(
  current: SolicitudResponse[],
  page: SolicitudPageResponse,
  append: boolean
): SolicitudResponse[] {
  if (!append) return page.items;

  const merged = new Map(current.map((item) => [item.id, item]));
  for (const item of page.items) merged.set(item.id, item);
  return Array.from(merged.values());
}

export function isCurrentRequest(
  activeKey: string,
  requestKey: string,
  activeSequence: number,
  requestSequence: number
): boolean {
  return activeKey === requestKey && activeSequence === requestSequence;
}

export function scheduleDebouncedSearch(
  value: string,
  callback: (normalized: string) => void,
  delay = 300
): () => void {
  const timeout = setTimeout(() => callback(normalizeRequestSearch(value)), delay);
  return () => clearTimeout(timeout);
}
