import type { Role } from '../_lib/types';

export type NavLink = { href: string; label: string; exact?: boolean; also?: string[] };

// The main pages: same top menu for everyone.
export const MAIN_LINKS: NavLink[] = [
  { href: '/tenders/all', label: 'All Tenders' },
  { href: '/tenders/vendors', label: 'All Suppliers' },
  { href: '/tenders/results', label: 'Past Results' },
  { href: '/tenders/analytics', label: 'Tender Market', also: ['/tenders/companies', '/tenders/organisations', '/tenders/makes'] },
];

const vendor: NavLink[] = [
  { href: '/tenders/dashboard', label: 'My matches', exact: true },
  { href: '/tenders/dashboard/pipeline', label: 'Pipeline' },
  { href: '/tenders/dashboard/profile', label: 'Capability profile' },
  { href: '/tenders/dashboard/alerts', label: 'Saved searches' },
  { href: '/tenders/dashboard/guarantees', label: 'EMD & BG' },
  { href: '/tenders/dashboard/vault', label: 'Document vault' },
  { href: '/tenders/dashboard/notifications', label: 'Notifications' },
];

const buyer = (home: string, post: string): NavLink[] => [
  { href: '/tenders/dashboard', label: home, exact: true, also: ['/tenders/dashboard/tenders'] },
  { href: '/tenders/post', label: post },
  { href: '/tenders/dashboard/profile', label: 'Profile' },
  { href: '/tenders/dashboard/alerts', label: 'Saved searches' },
  { href: '/tenders/dashboard/notifications', label: 'Notifications' },
];

// Dashboard menu: what each user type works with once signed in.
export const DASHBOARD_LINKS: Record<Role, NavLink[]> = {
  manufacturer: vendor,
  contractor: vendor,
  govt_buyer: buyer('My tenders', 'Publicise a tender'),
  private_buyer: buyer('My RFQs', 'Post an RFQ'),
  admin: [
    { href: '/tenders/dashboard', label: 'Overview', exact: true, also: ['/tenders/dashboard/tenders'] },
    { href: '/tenders/admin', label: 'Admin console' },
    { href: '/tenders/sources', label: 'Tender sources' },
    { href: '/tenders/api-docs', label: 'API' },
  ],
};

export const isActive = (path: string, l: NavLink) => {
  const under = (p: string) => path === p || path.startsWith(p + '/');
  return (l.exact ? path === l.href : under(l.href)) || !!l.also?.some(under);
};

// Pages that belong to the signed-in dashboard area (they show the dashboard menu row).
export const inDashboardArea = (path: string, role: Role | null) =>
  !!role && (path.startsWith('/tenders/dashboard') || DASHBOARD_LINKS[role].some((l) => isActive(path, l)));
