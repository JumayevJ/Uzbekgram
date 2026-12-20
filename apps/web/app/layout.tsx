import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'Uzbekgram — Muloqotning yangi dunyosi',
  description: 'Uzbekgram: real-time, private messaging.',
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="uz"><body>{children}</body></html>;
}
