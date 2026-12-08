import assert from "node:assert/strict";
import test from "node:test";
import { buildProfilePhotoUploadForPlatform } from "../src/features/profile/profilePhotoPayload.ts";

function asset(overrides) {
  return {
    uri: "file:///cache/imagen.jpg",
    width: 100,
    height: 100,
    fileName: null,
    mimeType: null,
    fileSize: 10,
    ...overrides,
  };
}

test("en nativo usa un File real con bytes, no el objeto { uri } de RN", async () => {
  const sentinel = { bytes: async () => new Uint8Array([1, 2, 3]) };
  let receivedUri = null;

  const upload = await buildProfilePhotoUploadForPlatform(asset(), {
    platform: "native",
    createFile: (uri) => {
      receivedUri = uri;
      return sentinel;
    },
  });

  assert.equal(receivedUri, "file:///cache/imagen.jpg");
  assert.equal(upload.file, sentinel);
  assert.equal(upload.name, "perfil.jpg");
  assert.equal(upload.type, "image/jpeg");
  assert.equal("bytes" in upload.file, true);
});

test("en nativo respeta el nombre y tipo que entrega el selector", async () => {
  const upload = await buildProfilePhotoUploadForPlatform(
    asset({ uri: "file:///cache/foto.png", fileName: "foto.png", mimeType: "image/png" }),
    { platform: "native", createFile: () => ({ bytes: async () => new Uint8Array() }) }
  );

  assert.equal(upload.name, "foto.png");
  assert.equal(upload.type, "image/png");
});

test("en web usa el File del selector sin envolverlo", async () => {
  const webFile = new File([new Uint8Array([1])], "elegida.png", {
    type: "image/png",
  });

  const upload = await buildProfilePhotoUploadForPlatform(
    asset({
      uri: "blob:seleccionada",
      fileName: "ignorado.jpg",
      mimeType: "image/jpeg",
      file: webFile,
    }),
    {
      platform: "web",
      createFile: () => {
        throw new Error("no debe crear un File en web");
      },
    }
  );

  assert.equal(upload.file, webFile);
  assert.equal(upload.name, "elegida.png");
  assert.equal(upload.type, "image/png");
});

test("en web convierte data URLs en un Blob con nombre y tipo", async () => {
  const upload = await buildProfilePhotoUploadForPlatform(
    asset({ uri: "data:image/png;base64,iVBORw0KGgo=" }),
    {
      platform: "web",
      createFile: () => {
        throw new Error("no debe crear un File en web");
      },
    }
  );

  assert.ok(upload.file);
  assert.equal(upload.name, "perfil.png");
  assert.equal(upload.type, "image/png");
  assert.equal(upload.file.type, "image/png");
});

test("en web devuelve null si la data URL no es válida", async () => {
  const upload = await buildProfilePhotoUploadForPlatform(
    asset({ uri: "data:image/png,%" }),
    {
      platform: "web",
      createFile: () => {
        throw new Error("no debe crear un File en web");
      },
    }
  );

  assert.equal(upload, null);
});
