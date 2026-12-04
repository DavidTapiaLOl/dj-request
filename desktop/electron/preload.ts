import { contextBridge, ipcRenderer } from 'electron';
import type {
  DjDetailDto,
  DjPageDto,
  IpcResult,
  ListDjsQuery,
  LoginInput,
  SessionDto,
  SessionExpiredEvent,
} from './types';

const sessionGetChannel = 'admin:session:get';
const loginChannel = 'admin:auth:login';
const logoutChannel = 'admin:auth:logout';
const djsListChannel = 'admin:djs:list';
const djGetChannel = 'admin:djs:get';
const externalOpenChannel = 'admin:external:open';
const sessionExpiredChannel = 'admin:session:expired';

const bridge = {
  getSession(): Promise<IpcResult<SessionDto>> {
    return ipcRenderer.invoke(sessionGetChannel);
  },
  login(input: LoginInput): Promise<IpcResult<{ id: string; name: string; email: string }>> {
    return ipcRenderer.invoke(loginChannel, input);
  },
  logout(): Promise<IpcResult<null>> {
    return ipcRenderer.invoke(logoutChannel);
  },
  listDjs(query: ListDjsQuery): Promise<IpcResult<DjPageDto>> {
    return ipcRenderer.invoke(djsListChannel, query);
  },
  getDj(id: string): Promise<IpcResult<DjDetailDto>> {
    return ipcRenderer.invoke(djGetChannel, id);
  },
  openExternal(url: string): Promise<IpcResult<null>> {
    return ipcRenderer.invoke(externalOpenChannel, url);
  },
  onSessionExpired(callback: (event: SessionExpiredEvent) => void): () => void {
    if (typeof callback !== 'function') {
      throw new TypeError('Se requiere una función de devolución de llamada.');
    }

    const listener = (_event: unknown, payload: SessionExpiredEvent): void => {
      callback(payload);
    };

    ipcRenderer.on(sessionExpiredChannel, listener);
    return () => {
      ipcRenderer.removeListener(sessionExpiredChannel, listener);
    };
  },
};

contextBridge.exposeInMainWorld('djAdmin', bridge);
