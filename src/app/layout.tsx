import './globals.css';
import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'mandi.pk — Edge-AI Farm Digital Twin',
  description: 'Live digital twin of a commercial high-tunnel tomato farm in Punjab, Pakistan.',
  icons: {
    icon: [{ url: '/favicon.ico', type: 'image/x-icon', sizes: '64x64' }],
    shortcut: '/favicon.ico',
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
