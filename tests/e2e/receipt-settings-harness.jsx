import React from 'react';
import {createRoot} from 'react-dom/client';
import PaymentConfirmationScreen from '../../src/components/PaymentConfirmationScreen';
import {PosCurrencyContext} from '../../src/hooks/usePosMoney';
import '../../src/index.css';

const order={id:'receipt-order',orderNumber:'QA-1',items:[],payments:[],total:10,subtotal:10,tax:0,serviceCharge:0,discount:0,paymentStatus:'PAID',createdAt:'2026-12-03T00:00:00Z'};
createRoot(document.getElementById('root')).render(
  <PosCurrencyContext.Provider value={{currencyCode:'MYR',currencySymbol:'RM',decimalPlaces:2}}>
    <PaymentConfirmationScreen confirmation={{order,paymentMethod:'CASH',receivedAmount:10,changeAmount:0}} onDone={() => {}} />
  </PosCurrencyContext.Provider>
);
