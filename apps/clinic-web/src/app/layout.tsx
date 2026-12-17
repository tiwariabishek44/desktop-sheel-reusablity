import type { Metadata } from "next";
import { ClinicSnackbarProvider } from "@/shared/ui/ClinicSnackbar";
import { runtimeConfig } from "@/shared/config/runtimeConfig";
import "./globals.css";

export const metadata: Metadata = {
  title: "Sajilo Dental — Clinic workspace",
  description: "A calm, secure workspace for everyday dental clinic care.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  // Browser privacy/accessibility extensions may add a harmless inline style
  // to <body> before React hydrates.  Keep the stable flavour marker while
  // preventing that external DOM decoration from surfacing as an app error.
  return <html lang="en"><body data-flavour={runtimeConfig.flavour} suppressHydrationWarning><ClinicSnackbarProvider>{children}</ClinicSnackbarProvider></body></html>;
}
