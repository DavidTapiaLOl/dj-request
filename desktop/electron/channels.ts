export const channels = {
  sessionGet: 'admin:session:get',
  login: 'admin:auth:login',
  logout: 'admin:auth:logout',
  djsList: 'admin:djs:list',
  djGet: 'admin:djs:get',
  externalOpen: 'admin:external:open',
  sessionExpired: 'admin:session:expired',
} as const;
