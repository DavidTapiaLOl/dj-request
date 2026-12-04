import assert from "node:assert/strict";
import test from "node:test";
import {
  copyRoomInvite,
  runInviteAction,
  shareRoomInvite,
} from "../src/features/rooms/roomInviteSharing.ts";

const room = {
  nombre: "Noche Latina",
  codigo: "ABC1234567",
  inviteUrl: "http://192.168.68.111:4200/join/ABC1234567",
};

test("web comparte exactamente la misma inviteUrl que recibe el QR", async () => {
  let payload;
  const result = await shareRoomInvite({
    platform: "web",
    room,
    webNavigator: {
      share: async (data) => { payload = data; },
    },
  });

  assert.equal(result, "opened");
  assert.equal(payload.url, room.inviteUrl);
  assert.equal(payload.text.includes(room.inviteUrl), false);
});

test("web informa indisponibilidad sin intentar copiar automáticamente", async () => {
  let copies = 0;
  const result = await shareRoomInvite({
    platform: "web",
    room,
    webNavigator: {
      clipboard: { writeText: async () => { copies += 1; } },
    },
  });

  assert.equal(result, "unavailable");
  assert.equal(copies, 0);
});

test("cancelar Web Share es neutral", async () => {
  const result = await shareRoomInvite({
    platform: "web",
    room,
    webNavigator: {
      share: async () => { throw new DOMException("Cancelado", "AbortError"); },
    },
  });

  assert.equal(result, "cancelled");
});

test("Android incluye la URL completa dentro del mensaje", async () => {
  let content;
  const result = await shareRoomInvite({
    platform: "android",
    room,
    nativeShare: async (value) => {
      content = value;
      return { action: "sharedAction" };
    },
  });

  assert.equal(result, "opened");
  assert.equal(content.message.includes(room.inviteUrl), true);
  assert.equal(content.url, undefined);
});

test("iOS entrega la URL separada y reconoce el cierre del diálogo", async () => {
  let content;
  const result = await shareRoomInvite({
    platform: "ios",
    room,
    nativeShare: async (value) => {
      content = value;
      return { action: "dismissedAction" };
    },
  });

  assert.equal(result, "cancelled");
  assert.equal(content.url, room.inviteUrl);
  assert.equal(content.message.includes(room.inviteUrl), false);
});

test("copiar solo confirma éxito después de escribir la URL exacta", async () => {
  let copied;
  const result = await copyRoomInvite(room.inviteUrl, {
    clipboard: { writeText: async (value) => { copied = value; } },
  });

  assert.equal(result, "copied");
  assert.equal(copied, room.inviteUrl);
  assert.equal(await copyRoomInvite(room.inviteUrl, {}), "unavailable");
});

test("bloquea una segunda acción hasta que finaliza la primera", async () => {
  const lock = { current: false };
  let release;
  let executions = 0;
  const first = runInviteAction(lock, async () => {
    executions += 1;
    await new Promise((resolve) => { release = resolve; });
    return "first";
  });
  const second = runInviteAction(lock, async () => {
    executions += 1;
    return "second";
  });

  assert.equal(await second, undefined);
  assert.equal(executions, 1);
  release();
  assert.equal(await first, "first");
  assert.equal(lock.current, false);
  assert.equal(await runInviteAction(lock, async () => "third"), "third");
});
