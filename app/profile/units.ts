const round1 = (n: number) => Math.round(n * 10) / 10;

export const cmToFtIn = (cm: number) => {
  const totalIn = cm / 2.54;
  let ft = Math.floor(totalIn / 12);
  let inch = round1(totalIn - ft * 12);
  if (inch >= 12) {
    ft += 1;
    inch = 0;
  }
  return { ft, inch };
};
export const ftInToCm = (ft: number, inch: number) => round1((ft * 12 + inch) * 2.54);
export const kgToLbs = (kg: number) => round1(kg * 2.2046226218);
export const lbsToKg = (lbs: number) => round1(lbs / 2.2046226218);
