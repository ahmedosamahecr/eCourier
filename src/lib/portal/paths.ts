/** Routes of the courier portal under a vendor's page. Safe to import from client components. */
export const portalPaths = {
  home: (slug: string) => `/v/${slug}/portal`,
  login: (slug: string) => `/v/${slug}/portal/login`,
  changePassword: (slug: string) => `/v/${slug}/portal/change-password`,
  earnings: (slug: string) => `/v/${slug}/portal/earnings`,
  payslip: (slug: string, id: string) => `/v/${slug}/portal/earnings/${encodeURIComponent(id)}`,
  services: (slug: string) => `/v/${slug}/portal/services`,
  account: (slug: string) => `/v/${slug}/portal/account`,
};
