import type { Metadata } from 'next';
import '@/app/globals.css';
import { Navbar } from '@/components/Navbar';

export const metadata: Metadata = {
  title: 'Lost & Found Detective | AI-Powered Campus Recovery',
  description:
    'Agentic Lost & Found platform powered by Google Gemini for multimodal attribute extraction, spatial-temporal matching, ownership verification, and recovery notifications.',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="flex min-h-screen flex-col bg-slate-50 text-slate-900">
        <a href="#main-content" className="skip-link">
          Skip to main content
        </a>
        <Navbar />
        <main id="main-content" className="mx-auto w-full max-w-7xl flex-1 px-4 py-8 sm:px-6">
          {children}
        </main>
        <footer className="border-t border-slate-200 bg-white py-5 text-center text-xs text-slate-600">
          <div className="mx-auto max-w-7xl px-4 sm:px-6">
            Lost &amp; Found Detective • Next.js App Router + Google Gemini (@google/genai) + Cloud Run Ready
          </div>
        </footer>
      </body>
    </html>
  );
}
