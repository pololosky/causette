import type { Metadata, Viewport } from "next";
import { Figtree } from "next/font/google";
import { Toaster } from "sonner";
import Providers from "@/components/Providers";
import { THEME_SCRIPT } from "@/lib/theme-script";
import "./globals.css";

// Police hébergée avec le site (next/font) : aucun appel à Google depuis le navigateur.
const body = Figtree({ variable: "--font-body", subsets: ["latin"] });

export const metadata: Metadata = {
  title: "Causette",
  description: "Apprends une langue en faisant la causette",
};

// viewport-fit=cover : la page occupe tout l'écran des iPhone ; les marges de sécurité
// (env(safe-area-inset-*)) évitent l'encoche et la barre d'accueil. Le zoom reste permis.
// resizes-content : le clavier du téléphone réduit la page (au lieu de la recouvrir), le champ
// de saisie du mode écrit reste donc visible au-dessus du clavier.
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  interactiveWidget: "resizes-content",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f9f6f2" },
    { media: "(prefers-color-scheme: dark)", color: "#141312" },
  ],
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    // data-theme : clair par défaut côté serveur, corrigé avant l'affichage par THEME_SCRIPT (choix enregistré
    // ou réglage du système). suppressHydrationWarning : React garde l'attribut posé par le script.
    <html lang="fr" data-theme="light" suppressHydrationWarning className={`${body.variable} h-full antialiased`}>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body className="min-h-full flex flex-col">
        <Providers>{children}</Providers>
        {/* Notifications (corrections du mode oral, erreurs) : petite carte blanche à filet fin */}
        <Toaster
          position="top-center"
          toastOptions={{
            classNames: {
              toast: "!rounded-xl !border !border-line !bg-card !font-sans !text-ink !shadow-[0_12px_32px_rgb(20_20_20/0.1)]",
              title: "!font-semibold",
              description: "!text-muted",
            },
          }}
        />
      </body>
    </html>
  );
}
