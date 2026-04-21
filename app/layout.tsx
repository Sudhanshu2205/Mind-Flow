import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'MindFlow — Live Meeting Copilot',
  description:
    'AI-powered real-time meeting assistant: live transcript, instant suggestions, and a chat panel for deeper answers.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
