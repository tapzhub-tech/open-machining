// Web app manifest so /tenders can be installed on phones and desktops.
export const dynamic = 'force-static';

export function GET() {
  return new Response(
    JSON.stringify({
      name: 'Open Machining Tenders',
      short_name: 'OM Tenders',
      description: 'Indian tenders matched to manufacturing capability.',
      start_url: '/tenders/dashboard',
      scope: '/tenders',
      display: 'standalone',
      background_color: '#f8fafc',
      theme_color: '#1d4ed8',
      icons: [{ src: '/assets/logo/logo.png', sizes: 'any', type: 'image/png', purpose: 'any' }],
      shortcuts: [
        { name: 'All tenders', url: '/tenders/all' },
        { name: 'My pipeline', url: '/tenders/dashboard/pipeline' },
        { name: 'Notifications', url: '/tenders/dashboard/notifications' },
      ],
    }),
    { headers: { 'Content-Type': 'application/manifest+json' } }
  );
}
