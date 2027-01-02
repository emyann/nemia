/**
 * A share of a track as CSS writes it.
 * @param thousandths The share, in whole thousandths.
 */
export const percent = (thousandths: number) => `${thousandths / 10}%`;
