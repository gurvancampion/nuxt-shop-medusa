interface ShopPolicies<T> {
  privacyPolicy?: T | null
  refundPolicy?: T | null
  shippingPolicy?: T | null
  termsOfService?: T | null
}

export function flattenPolicies<T>(shop?: ShopPolicies<T> | null) {
  return [
    shop?.privacyPolicy,
    shop?.refundPolicy,
    shop?.shippingPolicy,
    shop?.termsOfService
  ].filter((policy): policy is T => !!policy)
}
