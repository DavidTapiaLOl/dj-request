import assert from "node:assert/strict";
import test from "node:test";
import { RoomRealtimeCoordinator } from "../src/features/rooms/roomRealtimeCoordinator.ts";

class FakeConnection {
  handlers = new Map();
  reconnecting = () => {};
  reconnected = () => {};
  closed = () => {};
  starts = 0;
  stops = 0;
  subscribeResult = true;
  startFailures = [];

  on(name, handler) { this.handlers.set(name, handler); }
  onreconnecting(handler) { this.reconnecting = handler; }
  onreconnected(handler) { this.reconnected = handler; }
  onclose(handler) { this.closed = handler; }
  async start() {
    this.starts += 1;
    const failure = this.startFailures.shift();
    if (failure) throw failure;
  }
  async stop() { this.stops += 1; }
  async invoke(method) {
    if (method === "SubscribeRoom") return this.subscribeResult;
    return undefined;
  }
  emit(name, payload) { this.handlers.get(name)?.(payload); }
}

function event(id, kind = "created") {
  return { roomId: "room-a", requestId: id, version: 1, kind };
}

async function eventually(predicate, timeoutMs = 500) {
  const deadline = Date.now() + timeoutMs;
  while (!predicate()) {
    if (Date.now() >= deadline) throw new Error("La condición no se cumplió a tiempo");
    await new Promise((resolve) => setTimeout(resolve, 5));
  }
}

test("agrupa altas, deduplica IDs y no recalcula estadísticas por estado", async () => {
  const connection = new FakeConnection();
  let requestRefreshes = 0;
  let insightRefreshes = 0;
  const notices = [];
  const coordinator = new RoomRealtimeCoordinator({
    roomId: "room-a",
    connection,
    isSessionCurrent: () => true,
    refreshRequests: async () => { requestRefreshes += 1; },
    refreshGenreInsights: async () => { insightRefreshes += 1; },
    onStatusChange: () => {},
    onCreatedRequests: (count) => notices.push(count),
    batchDelayMs: 10,
  });

  coordinator.start();
  await eventually(() => requestRefreshes === 1 && insightRefreshes === 1);
  connection.emit("RequestChanged", event("one"));
  connection.emit("RequestChanged", event("one"));
  connection.emit("RequestChanged", event("two"));
  await eventually(() => requestRefreshes === 2 && insightRefreshes === 2);
  assert.deepEqual(notices, [2]);

  connection.emit("RequestChanged", event("one", "stateChanged"));
  await eventually(() => requestRefreshes === 3);
  assert.equal(insightRefreshes, 2);
  await coordinator.stop();
});

test("una invalidación durante recarga obliga una sincronización posterior", async () => {
  const connection = new FakeConnection();
  let releases = [];
  let refreshes = 0;
  const coordinator = new RoomRealtimeCoordinator({
    roomId: "room-a",
    connection,
    isSessionCurrent: () => true,
    refreshRequests: () => {
      refreshes += 1;
      return new Promise((resolve) => releases.push(resolve));
    },
    refreshGenreInsights: async () => {},
    onStatusChange: () => {},
    onCreatedRequests: () => {},
    batchDelayMs: 5,
  });

  coordinator.start();
  await eventually(() => refreshes === 1);
  connection.emit("RequestChanged", event("during-load", "stateChanged"));
  await new Promise((resolve) => setTimeout(resolve, 15));
  releases.shift()();
  await eventually(() => refreshes === 2);
  releases.shift()();
  await coordinator.stop();
});

test("reintenta el arranque y rechaza definitivamente una suscripción ajena", async () => {
  const connection = new FakeConnection();
  connection.startFailures.push(new Error("red"));
  const statuses = [];
  const coordinator = new RoomRealtimeCoordinator({
    roomId: "room-a",
    connection,
    isSessionCurrent: () => true,
    refreshRequests: async () => {},
    refreshGenreInsights: async () => {},
    onStatusChange: (status) => statuses.push(status),
    onCreatedRequests: () => {},
    initialRetryDelaysMs: [5],
  });

  coordinator.start();
  await eventually(() => connection.starts === 2);
  assert.ok(statuses.includes("disconnected"));
  await coordinator.stop();

  const rejectedConnection = new FakeConnection();
  rejectedConnection.subscribeResult = false;
  const rejected = new RoomRealtimeCoordinator({
    roomId: "room-a",
    connection: rejectedConnection,
    isSessionCurrent: () => true,
    refreshRequests: async () => {},
    refreshGenreInsights: async () => {},
    onStatusChange: () => {},
    onCreatedRequests: () => {},
    initialRetryDelaysMs: [5],
  });
  rejected.start();
  await eventually(() => rejectedConnection.stops === 1);
  await new Promise((resolve) => setTimeout(resolve, 20));
  assert.equal(rejectedConnection.starts, 1);
});
