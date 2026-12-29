/** How the numbers of decoded events show: the user picks a base per decoder. */

export type NumberFormat = 'hex' | 'dec' | 'oct' | 'bin' | 'ascii'

export const NUMBER_FORMATS: readonly NumberFormat[] = ['hex', 'dec', 'oct', 'bin', 'ascii']

/** What the user picks: a base, which shows the numbers as emitted, or the decoder's own display
 * hints, for a decoder that has some. */
export type NumberChoice = NumberFormat | 'hint'

/** What there is to pick from for a decoder, the default first. */
export function numberChoices(hinted: boolean): readonly NumberChoice[] {
  return hinted ? ['hint', ...NUMBER_FORMATS] : NUMBER_FORMATS
}

/** Digits of `value` in `base`, padded to whole bytes' worth: 2 hex digits, 8 bits. */
function padded(value: number, base: 2 | 16): string {
  const digits = value.toString(base).toUpperCase()
  const perByte = base === 16 ? 2 : 8
  return digits.padStart(Math.ceil(digits.length / perByte) * perByte, '0')
}

/** A number in `format`; integers only convert, anything else shows as it is. */
export function formatNumber(value: number, format: NumberFormat): string {
  if (!Number.isInteger(value)) return String(value)
  const sign = value < 0 ? '-' : ''
  const magnitude = Math.abs(value)
  switch (format) {
    case 'hex':
      return sign + padded(magnitude, 16)
    case 'bin':
      return sign + padded(magnitude, 2)
    case 'oct':
      return sign + magnitude.toString(8)
    case 'dec':
      return String(value)
    case 'ascii':
      if (value >= 0x21 && value <= 0x7e) return String.fromCharCode(value)
      return `[${padded(magnitude, 16)}]`
  }
}

/** The number two's complement of `bits` bits holds as the unsigned `value`; one that has more
 * bits than that is not such a number, and stays as it is. */
export function fromTwosComplement(value: number, bits: number): number {
  const range = 2 ** bits
  return value >= range / 2 && value < range ? value - range : value
}

/** A whole number with its last `decimals` digits after the point, by moving digits rather than
 * by dividing, so that nothing is rounded: 23500 with 3 is 23.500. */
export function formatDecimals(value: number, decimals: number): string {
  if (!Number.isInteger(value) || decimals <= 0) return String(value)
  const digits = String(Math.abs(value)).padStart(decimals + 1, '0')
  const point = digits.length - decimals
  return `${value < 0 ? '-' : ''}${digits.slice(0, point)}.${digits.slice(point)}`
}

/** How the numbers of a decoder entry show: as it says, else by the decoder's display hints when
 * it is `hinted`, else in hex. */
export function entryFormat(
  entry: { show?: { numbers?: unknown } } | undefined,
  hinted = false,
): NumberChoice {
  const stored = entry?.show?.numbers
  const choices = numberChoices(hinted)
  return choices.find((choice) => choice === stored) ?? choices[0]!
}
