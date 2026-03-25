import { Resend } from "resend";

export type BrandSource =
  | "cleanguys"
  | "almashauto"
  | "adrunners"
  | "buybackprogram"
  | "zillions";

export const BRAND_FROM: Record<BrandSource, string> = {
  cleanguys: "info@cleanguys.ca",
  almashauto: "info@almashauto.ca",
  adrunners: "info@adrunners.ca",
  buybackprogram: "info@buybackprogram.ca",
  zillions: "info@zillions.ca",
};

export const BRAND_NAME: Record<BrandSource, string> = {
  cleanguys: "Clean Guys",
  almashauto: "Almash Auto",
  adrunners: "Ad Runners",
  buybackprogram: "BuyBack Program",
  zillions: "Zillions",
};

/** Maps each brand to its own Resend API key env var */
export const BRAND_RESEND_KEY: Record<BrandSource, string> = {
  cleanguys: "RESEND_API_KEY_CLEANGUYS",
  almashauto: "RESEND_API_KEY_ALMASHAUTO",
  adrunners: "RESEND_API_KEY_ADRUNNERS",
  buybackprogram: "RESEND_API_KEY_BUYBACKPROGRAM",
  zillions: "RESEND_API_KEY_ZILLIONS",
};

export const REPLY_TO = "info@almash.ca";

/** Brand order for cross-brand marketing rotation */
export const BRAND_ORDER: BrandSource[] = [
  "cleanguys",
  "almashauto",
  "adrunners",
  "buybackprogram",
  "zillions",
];

export function fromHeader(source: BrandSource): string {
  return `${BRAND_NAME[source]} <${BRAND_FROM[source]}>`;
}

/** Returns a Resend client configured for the given brand's API key. */
export function getResendClient(source: BrandSource): Resend {
  const envVar = BRAND_RESEND_KEY[source];
  const key = process.env[envVar];
  if (!key) throw new Error(`Missing env var: ${envVar}`);
  return new Resend(key);
}
