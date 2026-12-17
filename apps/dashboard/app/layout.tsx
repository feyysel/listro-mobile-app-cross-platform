import type { Metadata } from 'next';
import { LanguageProvider } from '@/lib/i18n';
import './globals.css';

export const metadata: Metadata = {
  title: 'Listro Operations',
  description: 'Premium shoe care operations dashboard',
  icons: {
    icon: '/listro-icon.png',
    shortcut: '/listro-icon.png',
    apple: '/listro-icon.png',
  },
};

const themeScript = `
(function () {
  try {
    var preference = localStorage.getItem('listro-theme') || 'system';
    var dark = preference === 'dark' || (preference === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches);
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
    document.documentElement.style.colorScheme = dark ? 'dark' : 'light';
    var language = localStorage.getItem('listro-language') || 'en';
    document.documentElement.lang = language === 'am' ? 'am' : 'en';
  } catch (error) {}
})();
`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body>
        <LanguageProvider>{children}</LanguageProvider>
      </body>
    </html>
  );
}
