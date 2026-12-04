export type InviteShareResult = "opened" | "cancelled" | "unavailable" | "failed";
export type InviteCopyResult = "copied" | "unavailable" | "failed";

export type InviteRoom = {
  nombre: string;
  codigo: string;
  inviteUrl: string;
};

export type WebShareNavigator = {
  share?: (data: { title?: string; text?: string; url?: string }) => Promise<void>;
  clipboard?: { writeText?: (text: string) => Promise<void> };
};

export type InviteActionLock = {
  current: boolean;
};

type NativeShareContent = {
  title?: string;
  message: string;
  url?: string;
};

type NativeShareResult = {
  action: string;
};

export function buildInviteText(room: InviteRoom): string {
  return `Únete a la sala "${room.nombre}" con el código ${room.codigo}.`;
}

export async function runInviteAction<T>(
  lock: InviteActionLock,
  action: () => Promise<T>
): Promise<T | undefined> {
  if (lock.current) return undefined;

  lock.current = true;
  try {
    return await action();
  } finally {
    lock.current = false;
  }
}

function isShareCancellation(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "name" in error &&
    error.name === "AbortError"
  );
}

export async function shareRoomInvite({
  platform,
  room,
  webNavigator,
  nativeShare,
  dismissedAction = "dismissedAction",
}: {
  platform: string;
  room: InviteRoom;
  webNavigator?: WebShareNavigator;
  nativeShare?: (content: NativeShareContent) => Promise<NativeShareResult>;
  dismissedAction?: string;
}): Promise<InviteShareResult> {
  const text = buildInviteText(room);

  if (platform === "web") {
    if (typeof webNavigator?.share !== "function") return "unavailable";

    try {
      await webNavigator.share({ title: room.nombre, text, url: room.inviteUrl });
      return "opened";
    } catch (error) {
      return isShareCancellation(error) ? "cancelled" : "failed";
    }
  }

  if (!nativeShare) return "unavailable";

  const content =
    platform === "ios"
      ? { title: room.nombre, message: text, url: room.inviteUrl }
      : { title: room.nombre, message: `${text} ${room.inviteUrl}` };

  try {
    const result = await nativeShare(content);
    return result.action === dismissedAction ? "cancelled" : "opened";
  } catch {
    return "failed";
  }
}

export async function copyRoomInvite(
  inviteUrl: string,
  webNavigator?: WebShareNavigator
): Promise<InviteCopyResult> {
  if (typeof webNavigator?.clipboard?.writeText !== "function") return "unavailable";

  try {
    await webNavigator.clipboard.writeText(inviteUrl);
    return "copied";
  } catch {
    return "failed";
  }
}
