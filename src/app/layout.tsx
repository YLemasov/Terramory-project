import type { Metadata, Viewport } from "next";
import { Fraunces, Golos_Text, Instrument_Sans, Literata } from "next/font/google";
import { LOCALE_INFO } from "@/i18n/config";
import { I18nProvider } from "@/i18n/client";
import { HistoryTracker } from "@/components/layout/HistoryTracker";
import { getDictionary } from "@/i18n/messages";
import { getLocale, getT } from "@/i18n/server";
import { APP_NAME } from "@/lib/constants";
import { siteUrl } from "@/lib/site";
import "./globals.css";

const display = Fraunces({
  variable: "--font-display-serif",
  subsets: ["latin", "latin-ext"],
  axes: ["SOFT", "opsz"],
});

const ui = Instrument_Sans({
  variable: "--font-ui",
  subsets: ["latin", "latin-ext"],
});

// Fraunces and Instrument Sans have no Cyrillic letters. These two fill in
// only the Cyrillic range (unicode-range), so Russian text keeps a matching look.
const displayCyrillic = Literata({
  variable: "--font-display-cyrillic",
  subsets: ["cyrillic"],
  preload: false,
});

const uiCyrillic = Golos_Text({
  variable: "--font-ui-cyrillic",
  subsets: ["cyrillic"],
  preload: false,
});

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return {
    metadataBase: new URL(siteUrl()),
    title: { default: t("common.siteTitle"), template: `%s · ${APP_NAME}` },
    description: t("common.siteDescription"),
    applicationName: APP_NAME,
    openGraph: {
      type: "website",
      siteName: APP_NAME,
      title: t("common.siteTitle"),
      description: t("common.siteDescription"),
      url: "/",
      locale: t.intl.replace("-", "_"),
    },
    twitter: { card: "summary_large_image" },
  };
}

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f3efe7" },
    { media: "(prefers-color-scheme: dark)", color: "#111214" },
  ],
};

// Applies the saved theme before first paint to avoid a flash.
const themeScript = `(()=>{try{var t=localStorage.getItem('theme');var d=t==='dark'||((!t||t==='system')&&matchMedia('(prefers-color-scheme: dark)').matches);document.documentElement.classList.toggle('dark',d)}catch(e){}})()`;

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const locale = await getLocale();
  return (
    <html
      lang={locale}
      data-intl={LOCALE_INFO[locale].intl}
      className={`${display.variable} ${ui.variable} ${displayCyrillic.variable} ${uiCyrillic.variable} h-full antialiased`}
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body className="min-h-full">
        <I18nProvider locale={locale} dictionary={getDictionary(locale)}>
          {children}
          <HistoryTracker />
        </I18nProvider>
      </body>
    </html>
  );
}
