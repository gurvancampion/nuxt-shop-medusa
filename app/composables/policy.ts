export const usePolicies = () => {
  const { params: localization } = useLocalization()

  return useStorefrontData(localizedKey('policies'), `#graphql
    query FetchPolicies($language: LanguageCode, $country: CountryCode)
    @inContext(language: $language, country: $country) {
      shop {
        privacyPolicy { id title handle }
        refundPolicy { id title handle }
        shippingPolicy { id title handle }
        termsOfService { id title handle }
      }
    }
  `, {
    variables: localization,
    transform: data => flattenPolicies(data?.shop),
    cache: 'long'
  })
}
