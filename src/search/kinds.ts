import type { Kind } from "./detect";

export const KIND_LABELS: Record<Kind, string> = {
  email: "Email address",
  phone: "Phone number",
  ip: "IP address",
  domain: "Domain",
  vin: "VIN",
  hash: "Password hash",
  tiktok_link: "TikTok link",
  instagram_link: "Instagram link",
  discord_id: "Discord ID",
  username: "Username",
  name: "Person's name",
};
