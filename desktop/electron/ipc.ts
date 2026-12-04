import { ipcMain, shell, type BrowserWindow, type IpcMainInvokeEvent } from 'electron';
import type { AdminApiClient } from './api-client';
import { channels } from './channels';
import type { AppConfig } from './config';
import { AdminApiError, toAdminErrorDto } from './errors';
import { parseAllowedExternalUrl } from './external-links';
import type { IpcResult, TrustedRendererLocation } from './types';
import {
  isTrustedRendererUrl,
  parseDjId,
  parseListDjsQuery,
  parseLoginInput,
} from './validation';

interface IpcRegistrationOptions {
  api: AdminApiClient;
  config: AppConfig;
  productionIndexPath: string;
  getMainWindow: () => BrowserWindow | null;
}

export function registerIpcHandlers(options: IpcRegistrationOptions): void {
  const trustedLocation: TrustedRendererLocation = {
    devServerUrl: options.config.devServerUrl,
    productionIndexPath: options.productionIndexPath,
  };

  handle(options, trustedLocation, channels.sessionGet, () => options.api.getSession());
  handle(options, trustedLocation, channels.login, (payload) =>
    options.api.login(parseLoginInput(payload)),
  );
  handle(options, trustedLocation, channels.logout, () => {
    options.api.logout();
    return null;
  });
  handle(options, trustedLocation, channels.djsList, (payload) =>
    options.api.listDjs(parseListDjsQuery(payload)),
  );
  handle(options, trustedLocation, channels.djGet, (payload) =>
    options.api.getDj(parseDjId(payload)),
  );
  handle(options, trustedLocation, channels.externalOpen, async (payload) => {
    const url = parseAllowedExternalUrl(payload);
    await shell.openExternal(url);
    return null;
  });
}

function handle(
  options: IpcRegistrationOptions,
  trustedLocation: TrustedRendererLocation,
  channel: string,
  action: (payload: unknown) => unknown | Promise<unknown>,
): void {
  ipcMain.handle(channel, async (event, payload): Promise<IpcResult<unknown>> => {
    try {
      assertTrustedSender(event, options.getMainWindow(), trustedLocation);
      const value = await action(payload);
      return { ok: true, value };
    } catch (error) {
      if (error instanceof AdminApiError && error.diagnostic) {
        console.error('DJR_IPC_ERROR', error.diagnostic);
      }
      return { ok: false, error: toAdminErrorDto(error) };
    }
  });
}

export function assertTrustedSender(
  event: IpcMainInvokeEvent,
  mainWindow: BrowserWindow | null,
  trustedLocation: TrustedRendererLocation,
): void {
  if (mainWindow === null || event.sender !== mainWindow.webContents) {
    throw new AdminApiError('forbidden', 'Origen no autorizado.');
  }

  const frame = event.senderFrame;
  if (frame === null || frame.isDestroyed()) {
    throw new AdminApiError('forbidden', 'Origen no autorizado.');
  }

  const mainFrame = event.sender.mainFrame;
  if (mainFrame.isDestroyed() || frame.frameTreeNodeId !== mainFrame.frameTreeNodeId) {
    throw new AdminApiError('forbidden', 'Origen no autorizado.');
  }

  if (!isTrustedRendererUrl(frame.url, trustedLocation)) {
    throw new AdminApiError('forbidden', 'Origen no autorizado.');
  }
}
