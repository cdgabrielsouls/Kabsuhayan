export function getOfferTypes(product) {
  if (Array.isArray(product.availableFor) && product.availableFor.length) return product.availableFor;
  if (product.type === "both") return ["buy", "rent"];
  return [product.type === "rent" ? "rent" : "buy"];
}

export function getOfferPrice(product, offerType) {
  if (offerType === "rent") return Number(product.rentalPricePerDay ?? (product.type === "rent" ? product.price : 0));
  return Number(product.salePrice ?? product.price ?? 0);
}

export function getListingStock(product) {
  return Math.max(0, Number(product.stock ?? 1));
}
