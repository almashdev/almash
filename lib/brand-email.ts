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
