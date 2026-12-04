import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";

const STORAGE_KEYS = {
  accessToken: "dj_access_token",
  refreshToken: "dj_refresh_token",
  accessTokenExpiresAt: "dj_access_token_expires_at",
};

// Helper: obtener clave de almacenamiento según el entorno
function getStorageKey(
  key: "accessToken" | "refreshToken" | "accessTokenExpiresAt"
): string {
  return `${STORAGE_KEYS[key]}_${Platform.OS === "web" ? "web" : "native"}`;
}

// Almacenamiento nativo (Android/iOS)
async function nativeGetItem(key: string): Promise<string | null> {
  try {
    return await SecureStore.getItemAsync(key);
  } catch (error) {
    console.error(`Error reading storage key ${key}:`, error);
    return null;
  }
}

async function nativeSetItem(key: string, value: string): Promise<void> {
  try {
    await SecureStore.setItemAsync(key, value);
  } catch (error) {
    console.error(`Error setting storage key ${key}:`, error);
    throw error;
  }
}

async function nativeRemoveItem(key: string): Promise<void> {
  try {
    await SecureStore.deleteItemAsync(key);
  } catch (error) {
    console.error(`Error removing storage key ${key}:`, error);
    throw error;
  }
}

// Almacenamiento web (sessionStorage)
function getWebStorage(): Storage {
  if (typeof window === "undefined") {
    throw new Error("Web storage accessed outside of browser environment");
  }
  return window.sessionStorage;
}

async function webGetItem(key: string): Promise<string | null> {
  try {
    const storage = getWebStorage();
    return storage.getItem(key) || null;
  } catch (error) {
    console.error(`Error reading web storage key ${key}:`, error);
    return null;
  }
}

async function webSetItem(key: string, value: string): Promise<void> {
  try {
    const storage = getWebStorage();
    storage.setItem(key, value);
  } catch (error) {
    console.error(`Error setting web storage key ${key}:`, error);
    throw error;
  }
}

async function webRemoveItem(key: string): Promise<void> {
  try {
    const storage = getWebStorage();
    storage.removeItem(key);
  } catch (error) {
    console.error(`Error removing web storage key ${key}:`, error);
    throw error;
  }
}

// --- getAccessToken / getRefreshToken ---

export async function getAccessToken(): Promise<string | null> {
  try {
    if (Platform.OS === "web") {
      // Entorno web: usar sessionStorage (no intentar SecureStore)
      return webGetItem(getStorageKey("accessToken"));
    }
    // Entorno nativo: usar SecureStore
    return nativeGetItem(STORAGE_KEYS.accessToken);
  } catch (error) {
    console.error("Error getting access token:", error);
    return null;
  }
}

export async function getRefreshToken(): Promise<string | null> {
  try {
    if (Platform.OS === "web") {
      return webGetItem(getStorageKey("refreshToken"));
    }
    return nativeGetItem(STORAGE_KEYS.refreshToken);
  } catch (error) {
    console.error("Error getting refresh token:", error);
    return null;
  }
}

export async function getAccessTokenExpiresAt(): Promise<number | null> {
  try {
    const raw = Platform.OS === "web"
      ? await webGetItem(getStorageKey("accessTokenExpiresAt"))
      : await nativeGetItem(STORAGE_KEYS.accessTokenExpiresAt);
    if (!raw) return null;
    const value = Number(raw);
    return Number.isFinite(value) ? value : null;
  } catch {
    return null;
  }
}

export async function setTokens(
  accessToken: string,
  refreshToken: string,
  expiresInSeconds?: number
): Promise<void> {
  try {
    const expiresAt = expiresInSeconds && expiresInSeconds > 0
      ? String(Date.now() + expiresInSeconds * 1000)
      : null;
    if (Platform.OS === "web") {
      // Entorno web: usar sessionStorage (temporal, por duración de pestaña)
      await webSetItem(getStorageKey("accessToken"), accessToken);
      await webSetItem(getStorageKey("refreshToken"), refreshToken);
      if (expiresAt) {
        await webSetItem(getStorageKey("accessTokenExpiresAt"), expiresAt);
      } else {
        await webRemoveItem(getStorageKey("accessTokenExpiresAt"));
      }
    } else {
      // Entorno nativo: usar SecureStore
      await nativeSetItem(STORAGE_KEYS.accessToken, accessToken);
      await nativeSetItem(STORAGE_KEYS.refreshToken, refreshToken);
      if (expiresAt) {
        await nativeSetItem(STORAGE_KEYS.accessTokenExpiresAt, expiresAt);
      } else {
        await nativeRemoveItem(STORAGE_KEYS.accessTokenExpiresAt);
      }
    }
    // NO logar tokens en consola
  } catch (error) {
    console.error("Error setting tokens:", error);
    throw error;
  }
}

export async function removeTokens(): Promise<void> {
  try {
    if (Platform.OS === "web") {
      await webRemoveItem(getStorageKey("accessToken"));
      await webRemoveItem(getStorageKey("refreshToken"));
      await webRemoveItem(getStorageKey("accessTokenExpiresAt"));
    } else {
      await nativeRemoveItem(STORAGE_KEYS.accessToken);
      await nativeRemoveItem(STORAGE_KEYS.refreshToken);
      await nativeRemoveItem(STORAGE_KEYS.accessTokenExpiresAt);
    }
  } catch (error) {
    console.error("Error removing tokens:", error);
    throw error;
  }
}
