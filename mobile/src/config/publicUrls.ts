const rawWebBaseUrl =
  typeof process !== "undefined" ? process.env.EXPO_PUBLIC_WEB_URL : undefined;

export const WEB_BASE_URL = (
  rawWebBaseUrl?.trim() || "https://dj-requests-web.pages.dev"
).replace(/\/+$/, "");

export const PRIVACY_URL = `${WEB_BASE_URL}/privacy`;
export const DELETE_ACCOUNT_URL = `${WEB_BASE_URL}/delete-account`;
