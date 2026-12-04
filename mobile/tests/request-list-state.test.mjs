import assert from "node:assert/strict";
import test from "node:test";
import {
  isCurrentRequest,
  mergeRequestPage,
  normalizeRequestSearch,
  requestCriteriaKey,
  scheduleDebouncedSearch,
} from "../src/features/rooms/requestListState.ts";

function request(id, estado = "pendiente") {
  return {
    id,
    nombre: id,
    artista: null,
    generoId: null,
    generoNombre: null,
    enlace: null,
    estado,
    version: 1,
    isHighlighted: false,
    createdAt: "2026-12-02T00:00:00Z",
    updatedAt: "2026-12-02T00:00:00Z",
  };
}

function page(items, pageNumber, totalCount, hasMore) {
  return {
    items,
    page: pageNumber,
    pageSize: 20,
    totalCount,
    hasMore,
  };
}

test("debounce publica solo el último texto normalizado", async () => {
  const values = [];
  const cancelFirst = scheduleDebouncedSearch(" primera ", (value) => values.push(value), 20);
  cancelFirst();
  scheduleDebouncedSearch("  segunda  ", (value) => values.push(value), 20);

  await new Promise((resolve) => setTimeout(resolve, 50));

  assert.deepEqual(values, ["segunda"]);
});

test("búsqueda vacía se normaliza como ausencia de criterio", () => {
  assert.equal(normalizeRequestSearch("   "), "");
  assert.equal(normalizeRequestSearch("  canción  "), "canción");
});

test("cambiar búsqueda, filtro o sala produce una consulta distinta", () => {
  const base = requestCriteriaKey({
    roomId: "room-a",
    search: "",
    status: "all",
    highlightedOnly: false,
  });
  const searched = requestCriteriaKey({
    roomId: "room-a",
    search: "mix",
    status: "all",
    highlightedOnly: false,
  });
  const filtered = requestCriteriaKey({
    roomId: "room-a",
    search: "",
    status: "aceptada",
    highlightedOnly: false,
  });
  const otherRoom = requestCriteriaKey({
    roomId: "room-b",
    search: "",
    status: "all",
    highlightedOnly: false,
  });

  assert.notEqual(base, searched);
  assert.notEqual(base, filtered);
  assert.notEqual(base, otherRoom);
});

test("solo destacadas es un criterio independiente y combinable", () => {
  const base = requestCriteriaKey({
    roomId: "room-a",
    search: "",
    status: "all",
    highlightedOnly: false,
  });
  const onlyHighlighted = requestCriteriaKey({
    roomId: "room-a",
    search: "",
    status: "all",
    highlightedOnly: true,
  });
  const highlightedAccepted = requestCriteriaKey({
    roomId: "room-a",
    search: "",
    status: "aceptada",
    highlightedOnly: true,
  });

  assert.notEqual(base, onlyHighlighted);
  assert.notEqual(onlyHighlighted, highlightedAccepted);
});

test("cargar más conserva criterios y elimina IDs duplicados", () => {
  const first = page([request("a"), request("b")], 1, 3, true);
  const second = page([request("b", "aceptada"), request("c")], 2, 3, false);

  const initial = mergeRequestPage([], first, false);
  const merged = mergeRequestPage(initial, second, true);

  assert.deepEqual(merged.map((item) => item.id), ["a", "b", "c"]);
  assert.equal(merged[1].estado, "aceptada");
});

test("una página nueva reemplaza páginas del criterio anterior", () => {
  const current = [request("old-a"), request("old-b")];
  const replacement = mergeRequestPage(
    current,
    page([request("new-a")], 1, 1, false),
    false
  );

  assert.deepEqual(replacement.map((item) => item.id), ["new-a"]);
});

test("descarta respuestas fuera de orden y de otra sala o criterio", () => {
  const activeKey = requestCriteriaKey({
    roomId: "room-b",
    search: "actual",
    status: "pendiente",
    highlightedOnly: false,
  });
  const staleKey = requestCriteriaKey({
    roomId: "room-a",
    search: "anterior",
    status: "all",
    highlightedOnly: false,
  });

  assert.equal(isCurrentRequest(activeKey, staleKey, 4, 3), false);
  assert.equal(isCurrentRequest(activeKey, activeKey, 4, 3), false);
  assert.equal(isCurrentRequest(activeKey, activeKey, 4, 4), true);
});

test("cambiar de estado genera un criterio nuevo para reconsultar la primera página", () => {
  const accepted = requestCriteriaKey({
    roomId: "room-a",
    search: "",
    status: "aceptada",
    highlightedOnly: false,
  });
  const played = requestCriteriaKey({
    roomId: "room-a",
    search: "",
    status: "reproducida",
    highlightedOnly: false,
  });

  assert.notEqual(accepted, played);
});
