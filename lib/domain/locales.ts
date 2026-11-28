/** Country presets used by onboarding (all values remain editable). */
export const COUNTRY_PRESETS = {
  PT: { label: "Portugal", timezone: "Europe/Lisbon", currency: "EUR", locale: "pt-PT" },
  BR: { label: "Brasil", timezone: "America/Sao_Paulo", currency: "BRL", locale: "pt-BR" },
  ES: { label: "Espanha", timezone: "Europe/Madrid", currency: "EUR", locale: "es-ES" },
  FR: { label: "França", timezone: "Europe/Paris", currency: "EUR", locale: "fr-FR" },
  IE: { label: "Irlanda", timezone: "Europe/Dublin", currency: "EUR", locale: "en-IE" },
  GB: { label: "Reino Unido", timezone: "Europe/London", currency: "GBP", locale: "en-GB" },
  US: { label: "Estados Unidos", timezone: "America/New_York", currency: "USD", locale: "en-US" },
  AO: { label: "Angola", timezone: "Africa/Luanda", currency: "AOA", locale: "pt-AO" },
  MZ: { label: "Moçambique", timezone: "Africa/Maputo", currency: "MZN", locale: "pt-MZ" },
} as const;

export type CountryCode = keyof typeof COUNTRY_PRESETS;

export const CURRENCIES = ["EUR", "BRL", "USD", "GBP", "AOA", "MZN"] as const;
export const LOCALES = ["pt-PT", "pt-BR", "es-ES", "en-GB", "en-US", "fr-FR", "en-IE", "pt-AO", "pt-MZ"] as const;
