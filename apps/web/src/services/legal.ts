export type LegalPage = "privacy" | "terms";
export const LEGAL_CONTACT_URL = "mailto:aidanboissonneault@gmail.com";
export const LEGAL_CONTACT_LABEL = "aidanboissonneault@gmail.com";
export const LEGAL_UPDATED = "December 12, 2026";

export function getLegalPage(pathname: string): LegalPage | null {
  const path = pathname.replace(/\/$/, "");
  return path === "/privacy" ? "privacy" : path === "/terms" ? "terms" : null;
}
