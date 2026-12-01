import { createContext, useContext } from 'react';
import { formatMoney } from '../services/money.service';

export const PosCurrencyContext = createContext(null);

export function usePosMoney(currencyCode) {
  const settings = useContext(PosCurrencyContext);
  const code = currencyCode || settings?.currencyCode || 'MYR';
  const decimalPlaces = Number(settings?.decimalPlaces ?? 2);
  return {
    currencyLabel: code === 'MYR' ? 'RM' : code,
    money: (value) => formatMoney(value, code, decimalPlaces, code === 'MYR' ? 'RM' : code),
  };
}
