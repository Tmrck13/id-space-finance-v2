// Path: src/lib/pi-products.ts
export const PI_NETWORK_ENV = "mainnet" as const;
export const PI_RECEIVER_WALLET =
  "GDNZEHMRZCCU5XES2AJJKBHI34GJSMRZB3X7SCC5ZZNJ36X5KP45YRJP";

// Batas promo Pioneer 5 Pi: 14 Maret 2027 (Pi Day)
export const PIONEER_PROMO_UNTIL_ISO = "2027-03-14T23:59:59Z";

export type PiProductKind =
  | "idpoints"
  | "membership_explorer"
  | "membership_pioneer"
  | "membership_builder"
  | "membership_visionary"
  | "membership_legend";

export interface PiMembershipSku {
  id: string;
  tier: "explorer" | "pioneer" | "builder" | "visionary" | "legend";
  name: string;
  regularAmountPi: number;
  activeAmountPi: number;
  promoActive: boolean;
  promoUntil?: string;
  comingSoon?: boolean;
  durationDays: number;
  bonusDepositIdpoints: number;
  kind: PiProductKind;
  network: typeof PI_NETWORK_ENV;
  receiverWallet: string;
  metadata: Record<string, unknown>;
}

export function isPioneerPromoActive(now = new Date()): boolean {
  return now.getTime() <= new Date(PIONEER_PROMO_UNTIL_ISO).getTime();
}

export function buildMembershipCatalog(now = new Date()): Record<string, PiMembershipSku> {
  const pioneerPromo = isPioneerPromoActive(now);
  const pioneerPrice = pioneerPromo ? 5 : 9;

  return {
    explorer_free: {
      id: "explorer_free",
      tier: "explorer",
      name: "Explorer Pass",
      regularAmountPi: 0,
      activeAmountPi: 0,
      promoActive: false,
      durationDays: 0,
      bonusDepositIdpoints: 0,
      kind: "membership_explorer",
      network: PI_NETWORK_ENV,
      receiverWallet: PI_RECEIVER_WALLET,
      metadata: { tier: "explorer", bucket: "reward", network: PI_NETWORK_ENV },
    },
    pioneer_6m: {
      id: "pioneer_6m",
      tier: "pioneer",
      name: "Pioneer Membership (6 Months)",
      regularAmountPi: 9,
      activeAmountPi: pioneerPrice,
      promoActive: pioneerPromo,
      promoUntil: PIONEER_PROMO_UNTIL_ISO,
      durationDays: 180,
      bonusDepositIdpoints: pioneerPromo ? 450 : 900,
      kind: "membership_pioneer",
      network: PI_NETWORK_ENV,
      receiverWallet: PI_RECEIVER_WALLET,
      metadata: {
        tier: "pioneer",
        regularAmountPi: 9,
        promoApplied: pioneerPromo,
        promoLabel: pioneerPromo ? "Pi Day Promo" : null,
        promoUntil: PIONEER_PROMO_UNTIL_ISO,
        bucket: "deposit",
        receiverWallet: PI_RECEIVER_WALLET,
        network: PI_NETWORK_ENV,
      },
    },
    builder_6m: {
      id: "builder_6m",
      tier: "builder",
      name: "Builder Membership (6 Months)",
      regularAmountPi: 15,
      activeAmountPi: 15,
      promoActive: false,
      durationDays: 180,
      bonusDepositIdpoints: 2250,
      kind: "membership_builder",
      network: PI_NETWORK_ENV,
      receiverWallet: PI_RECEIVER_WALLET,
      metadata: {
        tier: "builder",
        bucket: "deposit",
        receiverWallet: PI_RECEIVER_WALLET,
        network: PI_NETWORK_ENV,
      },
    },
    visionary_12m: {
      id: "visionary_12m",
      tier: "visionary",
      name: "Visionary Membership (12 Months)",
      regularAmountPi: 50,
      activeAmountPi: 50,
      promoActive: false,
      comingSoon: true,
      durationDays: 365,
      bonusDepositIdpoints: 12500,
      kind: "membership_visionary",
      network: PI_NETWORK_ENV,
      receiverWallet: PI_RECEIVER_WALLET,
      metadata: {
        tier: "visionary",
        comingSoon: true,
        bucket: "deposit",
        network: PI_NETWORK_ENV,
      },
    },
    legend_12m: {
      id: "legend_12m",
      tier: "legend",
      name: "Legend Membership (12 Months)",
      regularAmountPi: 100,
      activeAmountPi: 100,
      promoActive: false,
      comingSoon: true,
      durationDays: 365,
      bonusDepositIdpoints: 50000,
      kind: "membership_legend",
      network: PI_NETWORK_ENV,
      receiverWallet: PI_RECEIVER_WALLET,
      metadata: {
        tier: "legend",
        comingSoon: true,
        bucket: "deposit",
        network: PI_NETWORK_ENV,
      },
    },
  };
}

/** Compatibility contract for existing purchase callers; independent of membership SKUs. */
export interface PiProduct {
  id: string;
  name: string;
  description: string;
  amount: number;
  memo: string;
  kind: PiProductKind;
  reward: { idpoints?: number; durationDays?: number };
  metadata: Record<string, unknown>;
}

export const PI_PRODUCTS = {
  idpoints_starter: {
    id: "idpoints_starter",
    name: "IDPoints Starter Pack",
    description: "Kickstart your journey with 100 IDPoints.",
    amount: 0.01,
    memo: "Purchase IDPoints Starter Pack",
    kind: "idpoints",
    reward: { idpoints: 100 },
    metadata: { type: "idpoints", amount: 100 },
  },
} satisfies Record<string, PiProduct>;

export function getProduct(id: string): PiProduct | undefined {
  return id === "idpoints_starter" ? PI_PRODUCTS.idpoints_starter : undefined;
}
