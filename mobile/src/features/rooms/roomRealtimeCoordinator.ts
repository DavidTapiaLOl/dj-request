export type RequestChangeKind = "created" | "stateChanged" | "highlightChanged";

export type RequestChangedEvent = {
  roomId: string;
  requestId: string;
  version: number;
  kind: RequestChangeKind;
};

export type RealtimeStatus =
  | "disconnected"
  | "connecting"
  | "connected"
  | "reconnecting";

export type RealtimeConnection = {
  start: () => Promise<void>;
  stop: () => Promise<void>;
  invoke: (methodName: string, ...args: unknown[]) => Promise<unknown>;
  on: (methodName: string, handler: (payload: unknown) => void) => void;
  onreconnecting: (handler: () => void) => void;
  onreconnected: (handler: () => void) => void;
  onclose: (handler: () => void) => void;
};

type TimerHandle = ReturnType<typeof setTimeout>;

export type RoomRealtimeCoordinatorOptions = {
  roomId: string;
  connection: RealtimeConnection;
  isSessionCurrent: () => boolean;
  refreshRequests: () => Promise<void>;
  refreshGenreInsights: () => Promise<void>;
  onStatusChange: (status: RealtimeStatus) => void;
  onCreatedRequests: (count: number) => void;
  refreshAccessToken?: () => Promise<string>;
  isDefinitiveRejection?: (error: unknown) => boolean;
  seenCreatedIds?: Set<string>;
  batchDelayMs?: number;
  initialRetryDelaysMs?: readonly number[];
};

function collectStatusCodes(error: unknown, depth = 0): number[] {
  if (!error || typeof error !== "object" || depth > 4) return [];
  const codes: number[] = [];
  const record = error as {
    statusCode?: unknown;
    status?: unknown;
    innerErrors?: unknown;
    message?: unknown;
  };
  if (typeof record.statusCode === "number") codes.push(record.statusCode);
  if (typeof record.status === "number") codes.push(record.status);
  if (typeof record.message === "string") {
    const matches = record.message.matchAll(/Status code '(\d{3})'/g);
    for (const match of matches) {
      codes.push(Number(match[1]));
    }
  }
  if (Array.isArray(record.innerErrors)) {
    for (const inner of record.innerErrors) {
      codes.push(...collectStatusCodes(inner, depth + 1));
    }
  }
  return codes;
}

export function isUnauthorizedRealtimeError(error: unknown): boolean {
  return collectStatusCodes(error).includes(401);
}

export function isForbiddenRealtimeError(error: unknown): boolean {
  return collectStatusCodes(error).includes(403);
}

export function isDefinitiveRealtimeRejection(error: unknown): boolean {
  const codes = collectStatusCodes(error);
  return codes.includes(401) || codes.includes(403);
}

export function isRequestChangedEvent(
  value: unknown,
  roomId: string
): value is RequestChangedEvent {
  if (!value || typeof value !== "object") return false;
  const event = value as Partial<RequestChangedEvent>;
  return (
    event.roomId === roomId &&
    typeof event.requestId === "string" &&
    event.requestId.length > 0 &&
    typeof event.version === "number" &&
    Number.isInteger(event.version) &&
    event.version > 0 &&
    (event.kind === "created" ||
      event.kind === "stateChanged" ||
      event.kind === "highlightChanged")
  );
}

export class RoomRealtimeCoordinator {
  private readonly options: RoomRealtimeCoordinatorOptions;
  private readonly seenCreatedIds: Set<string>;
  private active = false;
  private connected = false;
  private retryAttempt = 0;
  private retryTimer: TimerHandle | null = null;
  private batchTimer: TimerHandle | null = null;
  private refreshInFlight: Promise<void> | null = null;
  private pendingRequests = false;
  private pendingGenreInsights = false;
  private readonly pendingCreated = new Set<string>();

  constructor(options: RoomRealtimeCoordinatorOptions) {
    this.options = options;
    this.seenCreatedIds = options.seenCreatedIds ?? new Set<string>();
    const { connection } = options;

    connection.on("RequestChanged", (payload) => this.handleRequestChanged(payload));
    connection.onreconnecting(() => {
      if (!this.canRun()) return;
      this.connected = false;
      this.options.onStatusChange("reconnecting");
    });
    connection.onreconnected(() => {
      if (!this.canRun()) {
        void connection.stop().catch(() => undefined);
        return;
      }
      void this.subscribeAndReconcile();
    });
    connection.onclose(() => {
      this.connected = false;
      if (!this.canRun()) return;
      this.options.onStatusChange("disconnected");
      this.scheduleInitialStart();
    });
  }

  start(): void {
    if (this.active) return;
    this.active = true;
    this.retryAttempt = 0;
    void this.tryStart();
  }

  retry(): void {
    if (this.connected || !this.options.isSessionCurrent()) return;
    this.active = true;
    this.retryAttempt = 0;
    if (this.retryTimer) clearTimeout(this.retryTimer);
    this.retryTimer = null;
    void this.tryStart();
  }

  async stop(): Promise<void> {
    if (!this.active && !this.connected) return;
    this.active = false;
    this.connected = false;
    this.clearTimers();
    this.pendingRequests = false;
    this.pendingGenreInsights = false;
    this.pendingCreated.clear();
    this.options.onStatusChange("disconnected");

    try {
      await this.options.connection.invoke("UnsubscribeRoom");
    } catch {
      // La conexión puede haberse cerrado antes de poder desuscribirse.
    }
    await this.options.connection.stop().catch(() => undefined);
  }

  private canRun(): boolean {
    return this.active && this.options.isSessionCurrent();
  }

  private rejectDefinitively(): void {
    this.active = false;
    this.connected = false;
    this.clearTimers();
    this.pendingRequests = false;
    this.pendingGenreInsights = false;
    this.pendingCreated.clear();
    this.options.onStatusChange("disconnected");
    void this.options.connection.stop().catch(() => undefined);
  }

  private async tryStart(hasRefreshedToken = false): Promise<void> {
    if (!this.canRun()) return;
    this.options.onStatusChange("connecting");
    try {
      await this.options.connection.start();
      if (!this.canRun()) {
        await this.options.connection.stop().catch(() => undefined);
        return;
      }
      this.retryAttempt = 0;
      await this.subscribeAndReconcile();
    } catch (error) {
      this.connected = false;
      if (!this.canRun()) return;

      if (isForbiddenRealtimeError(error)) {
        this.rejectDefinitively();
        return;
      }

      if (
        !hasRefreshedToken &&
        isUnauthorizedRealtimeError(error) &&
        this.options.refreshAccessToken
      ) {
        try {
          await this.options.refreshAccessToken();
          if (this.canRun()) {
            await this.tryStart(true);
          }
          return;
        } catch (refreshError) {
          const isDefinitive = this.options.isDefinitiveRejection
            ? this.options.isDefinitiveRejection(refreshError)
            : isDefinitiveRealtimeRejection(refreshError);
          if (isDefinitive) {
            this.rejectDefinitively();
            return;
          }
        }
      } else if (isUnauthorizedRealtimeError(error)) {
        this.rejectDefinitively();
        return;
      }

      if (!this.canRun()) return;
      this.options.onStatusChange("disconnected");
      this.scheduleInitialStart();
    }
  }

  private scheduleInitialStart(): void {
    if (!this.canRun() || this.retryTimer) return;
    const delays = this.options.initialRetryDelaysMs ?? [1000, 2000, 5000, 10000];
    const delay = delays[Math.min(this.retryAttempt, delays.length - 1)] ?? 10000;
    this.retryAttempt += 1;
    this.retryTimer = setTimeout(() => {
      this.retryTimer = null;
      void this.tryStart();
    }, delay);
  }

  private async subscribeAndReconcile(): Promise<void> {
    if (!this.canRun()) return;
    try {
      const subscribed = await this.options.connection.invoke(
        "SubscribeRoom",
        this.options.roomId
      );
      if (subscribed !== true) {
        this.rejectDefinitively();
        return;
      }
      if (!this.canRun()) return;
      this.connected = true;
      this.options.onStatusChange("connected");
      this.queueRefresh(true, true, true);
    } catch {
      if (!this.canRun()) return;
      this.connected = false;
      this.options.onStatusChange("disconnected");
      await this.options.connection.stop().catch(() => undefined);
      this.scheduleInitialStart();
    }
  }

  private handleRequestChanged(payload: unknown): void {
    if (!this.canRun() || !isRequestChangedEvent(payload, this.options.roomId)) return;
    this.pendingRequests = true;
    if (payload.kind === "created") {
      this.pendingGenreInsights = true;
      if (!this.seenCreatedIds.has(payload.requestId)) {
        this.seenCreatedIds.add(payload.requestId);
        this.pendingCreated.add(payload.requestId);
      }
    }
    if (this.batchTimer) return;
    this.batchTimer = setTimeout(() => {
      this.batchTimer = null;
      this.flushBatch();
    }, this.options.batchDelayMs ?? 300);
  }

  private flushBatch(): void {
    if (!this.canRun()) return;
    const createdCount = this.pendingCreated.size;
    this.pendingCreated.clear();
    if (createdCount > 0) this.options.onCreatedRequests(createdCount);
    this.queueRefresh(this.pendingRequests, this.pendingGenreInsights, false);
  }

  private queueRefresh(
    requests: boolean,
    genreInsights: boolean,
    immediate: boolean
  ): void {
    this.pendingRequests ||= requests;
    this.pendingGenreInsights ||= genreInsights;
    if (this.refreshInFlight) return;
    if (!immediate && !this.pendingRequests && !this.pendingGenreInsights) return;
    void this.runRefresh();
  }

  private async runRefresh(): Promise<void> {
    if (!this.canRun() || this.refreshInFlight) return;
    const refreshRequests = this.pendingRequests;
    const refreshGenreInsights = this.pendingGenreInsights;
    this.pendingRequests = false;
    this.pendingGenreInsights = false;

    const work = Promise.all([
      refreshRequests ? this.options.refreshRequests() : Promise.resolve(),
      refreshGenreInsights
        ? this.options.refreshGenreInsights()
        : Promise.resolve(),
    ]).then(() => undefined, () => undefined);
    this.refreshInFlight = work;
    await work;
    if (this.refreshInFlight === work) this.refreshInFlight = null;

    if (this.canRun() && (this.pendingRequests || this.pendingGenreInsights)) {
      await this.runRefresh();
    }
  }

  private clearTimers(): void {
    if (this.retryTimer) clearTimeout(this.retryTimer);
    if (this.batchTimer) clearTimeout(this.batchTimer);
    this.retryTimer = null;
    this.batchTimer = null;
  }
}
