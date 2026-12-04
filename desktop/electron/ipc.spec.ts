import { describe, expect, it } from 'vitest';
import { assertTrustedSender } from './ipc';

function createEvent(options: {
  senderIsWindow?: boolean;
  senderFrame?: {
    frameTreeNodeId: number;
    url: string;
    isDestroyed?: () => boolean;
  } | null;
  mainFrame?: {
    frameTreeNodeId: number;
    isDestroyed?: () => boolean;
  };
}) {
  const mainFrame = options.mainFrame ?? { frameTreeNodeId: 1, isDestroyed: () => false };
  const sender = {
    mainFrame,
  };
  return {
    sender,
    senderFrame: options.senderFrame === undefined
      ? { frameTreeNodeId: 1, url: 'file:///C:/app/dist/index.html#/login', isDestroyed: () => false }
      : options.senderFrame,
  } as never;
}

function createWindow(webContents: unknown) {
  return { webContents } as never;
}

const trustedLocation = {
  devServerUrl: null,
  productionIndexPath: 'C:\\app\\dist\\index.html',
};

describe('assertTrustedSender', () => {
  it('acepta el frame principal legítimo aunque sea otro wrapper', () => {
    const event = createEvent({
      senderFrame: { frameTreeNodeId: 7, url: 'file:///C:/app/dist/index.html#/login', isDestroyed: () => false },
      mainFrame: { frameTreeNodeId: 7, isDestroyed: () => false },
    });
    const window = createWindow(event.sender);

    expect(() => assertTrustedSender(event, window, trustedLocation)).not.toThrow();
  });

  it('acepta la ruta de directorio usada por el router hash en file://', () => {
    const event = createEvent({
      senderFrame: { frameTreeNodeId: 1, url: 'file:///C:/app/dist/#/login', isDestroyed: () => false },
      mainFrame: { frameTreeNodeId: 1, isDestroyed: () => false },
    });
    const window = createWindow(event.sender);

    expect(() => assertTrustedSender(event, window, trustedLocation)).not.toThrow();
  });

  it('rechaza un webContents distinto al de la ventana principal', () => {
    const event = createEvent({});
    const window = createWindow({});

    expect(() => assertTrustedSender(event, window, trustedLocation)).toThrow(/Origen no autorizado/);
  });

  it('rechaza un senderFrame nulo', () => {
    const event = createEvent({ senderFrame: null });
    const window = createWindow(event.sender);

    expect(() => assertTrustedSender(event, window, trustedLocation)).toThrow(/Origen no autorizado/);
  });

  it('rechaza un frame hijo o con identidad distinta', () => {
    const event = createEvent({
      senderFrame: { frameTreeNodeId: 2, url: 'file:///C:/app/dist/index.html#/login', isDestroyed: () => false },
      mainFrame: { frameTreeNodeId: 1, isDestroyed: () => false },
    });
    const window = createWindow(event.sender);

    expect(() => assertTrustedSender(event, window, trustedLocation)).toThrow(/Origen no autorizado/);
  });

  it('rechaza una URL no confiable aunque el frame sea el principal', () => {
    const event = createEvent({
      senderFrame: { frameTreeNodeId: 1, url: 'file:///C:/app/dist/other.html', isDestroyed: () => false },
      mainFrame: { frameTreeNodeId: 1, isDestroyed: () => false },
    });
    const window = createWindow(event.sender);

    expect(() => assertTrustedSender(event, window, trustedLocation)).toThrow(/Origen no autorizado/);
  });
});
