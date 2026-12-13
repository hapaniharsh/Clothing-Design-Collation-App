function inr(fractionDigits: number) {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: fractionDigits,
    maximumFractionDigits: fractionDigits,
  });
}

const wholeRupees = inr(0);
const rupeesAndPaise = inr(2);
const localDate = new Intl.DateTimeFormat('en-IN', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: 'Asia/Kolkata',
});

export function money(value: number, cents = false) {
  return (cents ? rupeesAndPaise : wholeRupees).format(value);
}

export function date(value: string) {
  return localDate.format(new Date(value));
}
