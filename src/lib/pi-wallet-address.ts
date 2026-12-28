/** An address is user-provided contact data, never proof of wallet ownership. */
export function validPiAddress(value: unknown): value is string {
  return typeof value === "string" && /^G[A-Z2-7]{55}$/.test(value);
}

export function walletAddressCacheKey(userId: string) {
  return `idspace.mainnet.wallet-address:${userId}`;
}

export function selectPiAddress(...values: unknown[]): string {
  return values.find(validPiAddress) ?? "";
}