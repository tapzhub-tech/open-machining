import type { Metadata } from 'next';
import { Toaster } from 'sonner';
import { Navbar } from '@/components/navbar';
import { TmProvider } from './_components/tm-provider';
import { TendersNav } from './_components/tenders-nav';

export const metadata: Metadata = {
  title: 'Tenders | Open Machining',
  description:
    'Indian government, PSU, defence and private tenders as structured data — searchable, filterable and matched to manufacturing capability.',
  manifest: '/tenders/manifest.webmanifest',
  appleWebApp: { capable: true, title: 'OM Tenders', statusBarStyle: 'default' },
};

export default function TendersLayout({ children }: { children: React.ReactNode }) {
  return (
    <TmProvider>
      <Navbar />
      <div className="min-h-screen bg-slate-50 pt-14 md:pt-16">
        <TendersNav />
        {children}
      </div>
      <Toaster richColors position="top-right" />
    </TmProvider>
  );
}
