import type { Metadata } from 'next'
import { Montserrat, Geist_Mono } from 'next/font/google'
import { ThemeProvider } from '@/components/theme-provider'
import { I18nProvider } from '@/lib/i18n'
import { AuthProvider } from '@/components/auth-provider'
import { Toaster } from '@/components/ui/sonner'
import { ImageLightboxProvider } from '@/components/image-lightbox'
import './globals.css'

// Montserrat is the charter's typeface, in the console as in the mobile app (globals.css: --font-sans).
const _montserrat = Montserrat({ subsets: ["latin"], style: ["normal", "italic"] });
const _geistMono = Geist_Mono({ subsets: ["latin"] });

export const metadata: Metadata = {
  title: 'Waka Fine Admin — Road Risk & Collision Prevention Platform',
  description: 'Admin console for the Waka Fine road hazard detection and collision prevention platform',
  generator: 'v0.app',
  icons: {
    icon: [
      {
        url: '/icon-light-32x32.png',
        media: '(prefers-color-scheme: light)',
      },
      {
        url: '/icon-dark-32x32.png',
        media: '(prefers-color-scheme: dark)',
      },
    ],
    apple: '/apple-icon.png',
  },
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className="font-sans antialiased bg-background">
        {/* The menu's folded state is applied before the first paint (components/sidebar.tsx). */}
        <script dangerouslySetInnerHTML={{ __html: "try{if(localStorage.getItem('wf.rail')==='1')document.documentElement.dataset.rail='collapsed'}catch(e){}" }} />
        <ThemeProvider
          attribute="class"
          defaultTheme="light"
          enableSystem
          disableTransitionOnChange
        >
          <I18nProvider>
            <AuthProvider>
              <ImageLightboxProvider>
                {children}
              </ImageLightboxProvider>
              <Toaster richColors position="top-right" />
            </AuthProvider>
          </I18nProvider>
        </ThemeProvider>
      </body>
    </html>
  )
}
