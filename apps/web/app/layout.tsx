import type { Metadata } from 'next';
import './globals.css';
import './refinement.css';
import './interface-polish.css';
import { WinterProvider } from '../components/WinterControl';

export const metadata: Metadata = {
  title: 'Uzbekgram — Muloqotning yangi dunyosi',
  description: 'Uzbekgram: real-time, private messaging.',
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="uz" suppressHydrationWarning><head><script dangerouslySetInnerHTML={{ __html: `(function(){try{var t=localStorage.getItem('uzbekgram-theme');document.documentElement.dataset.theme=t==='dark'?'dark':'light'}catch(e){document.documentElement.dataset.theme='light'}})()` }} /></head><body><WinterProvider>{children}</WinterProvider></body></html>;
}
