// Налоги в отчётах о продажах: ставка и база (бэкенд — utils/tax.js).
//   sale       — со всей выручки (УСН «доходы», самозанятый, ИП);
//   commission — только с комиссии галереи (агентская схема);
//   profit     — с дохода после расходов (УСН «доходы минус расходы»).
export const TAX_BASE_OPTIONS = [
  { value: 'sale', label: 'со всей выручки', hint: 'УСН «доходы», самозанятый, ИП — налог с полной суммы продажи' },
  { value: 'commission', label: 'с комиссии галереи', hint: 'агентская схема — налог только с вознаграждения галереи' },
  { value: 'profit', label: 'с дохода после расходов', hint: 'УСН «доходы минус расходы» — с дохода за вычетом расходов отчёта' },
]

export const taxBaseLabel = (base) =>
  (TAX_BASE_OPTIONS.find(o => o.value === base) || TAX_BASE_OPTIONS[0]).label

export const taxTitle = (pct, base) =>
  `${String(pct).replace('.', ',')}% ${taxBaseLabel(base)}`
