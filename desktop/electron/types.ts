export type DjEstado = 'activo' | 'suspendido';

export interface AdminDto {
  id: string;
  name: string;
  email: string;
}

export interface SessionDto {
  authenticated: boolean;
  admin?: AdminDto;
}

export interface DjListItemDto {
  id: string;
  email: string;
  artistName: string;
  estado: DjEstado;
  createdAt: string;
}

export interface SocialLinksDto {
  instagram: string | null;
  facebook: string | null;
  tiktok: string | null;
  youtube: string | null;
  soundcloud: string | null;
}

export interface DjDetailDto extends DjListItemDto {
  description: string | null;
  startYear: number | null;
  photoUrl: string | null;
  socialLinks: SocialLinksDto;
}

export interface DjPageDto {
  items: DjListItemDto[];
  page: number;
  pageSize: number;
  totalCount: number;
  hasMore: boolean;
}

export type AdminErrorCode =
  | 'invalidCredentials'
  | 'sessionExpired'
  | 'sessionEnded'
  | 'forbidden'
  | 'notFound'
  | 'validation'
  | 'rateLimited'
  | 'network'
  | 'server'
  | 'invalidResponse'
  | 'unexpected';

export interface AdminErrorDto {
  code: AdminErrorCode;
  message: string;
  retryAfterSeconds?: number;
  fieldErrors?: Record<string, string[]>;
}

export type IpcResult<T> = { ok: true; value: T } | { ok: false; error: AdminErrorDto };

export interface LoginInput {
  email: string;
  password: string;
}

export interface ListDjsQuery {
  page: number;
  pageSize: number;
  search?: string;
  estado?: DjEstado;
}

export interface SessionExpiredEvent {
  message: string;
}

export interface TrustedRendererLocation {
  devServerUrl: string | null;
  productionIndexPath: string;
}
