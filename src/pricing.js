export const SERVICE_PRICES = {
  wash: 15000,
  wash_dry: 20000,
  wash_iron: 30000,
};

export function calculateOrderTotal(service, weight, isExpress = false) {
  const unitPrice = SERVICE_PRICES[service] || 0;
  const numericWeight = Number(weight);
  if (!(numericWeight > 0) || unitPrice === 0) return 0;

  let total = unitPrice * numericWeight;
  if (numericWeight >= 5) {
    total = total * 0.9;
  }
  if (isExpress === true) {
    total = total * 1.3;
  }
  return Math.round(total);
}
