import "@/app/globals.css";
import { CurrentUserProvider } from "@/components/auth/current-user";
import Footer from "@/features/navigation/footer";
import { Navbar } from "@/features/navigation/navbar";
import { NewGameFab } from "@/features/navigation/new-game-fab";
import { ScrollDirectionProvider } from "@/features/navigation/scroll-direction-provider";
import { StatusLine } from "@/components/playground/status-line";
import { SkipNavLink } from "@/features/navigation/skip-nav-link";
import { TabBar } from "@/features/navigation/tab-bar";
import { Toaster } from "@/components/ui/toast";
import { ServerNowProvider } from "@/hooks/use-now-by-minute";
import { MessageFallbackProvider } from "@/i18n/message-fallback-provider";
import { routing } from "@/i18n/routing";
import { currentSession } from "@/lib/graphql/access-token";
import { cn } from "@/lib/utils";
import type { Metadata, Viewport } from "next";
import { hasLocale, NextIntlClientProvider } from "next-intl";
import { Nunito, Quicksand } from "next/font/google";
import { notFound, unstable_rethrow } from "next/navigation";
import { ThemeProvider } from "next-themes";
import type { JSX } from "react";

const nunito = Nunito({
  subsets: ["latin"],
  variable: "--font-sans",
});

const quicksand = Quicksand({
  subsets: ["latin"],
  variable: "--font-heading",
});

export const metadata: Metadata = {
  title: "Playground",
  description: "Where friends come to play",
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#faf3e6" },
    { media: "(prefers-color-scheme: dark)", color: "#302b22" },
  ],
};

interface RootLayoutProps {
  children: React.ReactNode;
  params: Promise<{ locale: string }>;
}

export default async function RootLayout({
  children,
  params,
}: RootLayoutProps): Promise<JSX.Element> {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) {
    notFound();
  }
  let session = null;
  try {
    session = await currentSession();
  } catch (error) {
    unstable_rethrow(error);
    console.error("[locale-layout] Session fetch failed:", error instanceof Error ? error.message : String(error));
  }
  return (
    <html
      lang={locale}
      className={`${nunito.variable} ${quicksand.variable}`}
      style={{ colorScheme: "light dark" }}
      suppressHydrationWarning
    >
      <body
        className={cn(
          "flex min-h-screen flex-col antialiased",
          session?.user && "pb-16 lg:pb-0",
        )}
      >
        <NextIntlClientProvider>
          <MessageFallbackProvider>
            <ThemeProvider attribute="class" defaultTheme="system" enableSystem>
              <ScrollDirectionProvider>
                <SkipNavLink />
                <CurrentUserProvider>
                  <Navbar />
                  <TabBar signedInOnServer={!!session?.user} />
                  <main id="main-content" className="flex-1">
                    <ServerNowProvider now={new Date()}>{children}</ServerNowProvider>
                  </main>
                  <Footer />
                  <NewGameFab />
                </CurrentUserProvider>
                <Toaster />
                <StatusLine />
              </ScrollDirectionProvider>
            </ThemeProvider>
          </MessageFallbackProvider>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
