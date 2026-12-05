const SERVICE_PALETTE = [
  "#38BDF8", // sky
  "#10B981", // emerald
  "#F43F5E", // rose
  "#A78BFA", // violet
  "#F59E0B", // amber
  "#2DD4BF", // teal
  "#FB7185", // pink-rose
  "#60A5FA", // blue
] as const;

const KNOWN_SERVICE_COLORS: Record<string, string> = {
  "web-gateway": "#38BDF8",
  notifications: "#10B981",
  search: "#F43F5E",
  "auth-api": "#A78BFA",
  "payments-api": "#F59E0B",
  ledger: "#2DD4BF",
  "media-resize": "#60A5FA",
  reports: "#FB923C",
};

export function getServiceColor(service: string, fallbackIndex = 0): string {
  if (KNOWN_SERVICE_COLORS[service]) {
    return KNOWN_SERVICE_COLORS[service];
  }
  return SERVICE_PALETTE[fallbackIndex % SERVICE_PALETTE.length];
}
