import { normalizeDeliveryPaymentCode } from '../../../lib/deliveryPaymentTypes';

export const deliveryPaymentRowStyle = (paymentType: string) => {
  switch (normalizeDeliveryPaymentCode(paymentType)) {
    case 'CASH': return 'bg-emerald-50/60 hover:bg-emerald-50';
    case 'CARD': return 'bg-sky-50/60 hover:bg-sky-50';
    default: return '';
  }
};
