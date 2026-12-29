/**
 * How decoded events show, whatever the protocol (DESIGN.md §6.3, §9): an event is its kind
 * and its fields as the contract names them; a number shows in the decoder's number format, a
 * byte array as its bytes, an enumerated value by its name.
 */
import type { CatalogDisplay } from '@/ipc/bindings/CatalogDisplay'

import {
  formatDecimals,
  formatNumber,
  fromTwosComplement,
  type NumberChoice,
  type NumberFormat,
} from './numberFormat'

/** Words the presentation needs translated. */
export interface Wording {
  /** The name of an enumerated value `value` of `field`, or the value itself. */
  enumValue: (field: string, value: string) => string
  yes: string
  no: string
  /** For a field that holds nothing (`null`). */
  none: string
  /** How the decoder says a number of `field` in an event of `kind` shows, if it does. */
  display?: (kind: string, field: string) => CatalogDisplay | undefined
}

export interface FieldText {
  name: string
  text: string
}

/** The fields of a payload other than its kind, in the contract's order. */
export function payloadFields(payload: Record<string, unknown>): [string, unknown][] {
  return Object.entries(payload).filter(([name]) => name !== 'kind')
}

const isNumbers = (value: unknown): value is number[] =>
  Array.isArray(value) && value.every((item) => typeof item === 'number')

/** Fields that count or number things rather than carry what the bus said. */
const COUNTERS = new Set(['tx', 'index', 'op', 'seq', 'frame', 'packet', 'pkt', 'xact', 'scan'])

/** Whether a field numbers the transfer an event belongs to, the same for all its events. */
export function isCounter(name: string): boolean {
  return COUNTERS.has(name)
}

/**
 * Fields that measure or count — ticks, bits, lengths, offsets, currents — and so read in
 * decimal whatever the number format, which is for what the bus carried (values, bytes,
 * addresses, identifiers).
 */
const QUANTITIES = new Set([
  ...COUNTERS,
  'offset',
  'length',
  'dlc',
  'bits',
  'ticks',
  'count',
  'slot',
  'slots',
  'leds',
  'position',
  'objects',
  'resolution',
  'revision',
  'milliamps',
  'millivolts',
  'milliwatts',
  'maximum',
  'operating',
  'sincePrevious',
  'channel',
  'endpoint',
  'clause',
])

/** Whether a field is a quantity rather than a word the bus carried. */
export function isQuantity(name: string): boolean {
  return QUANTITIES.has(name) || /(Ticks|Bits|Count|Number|Size|Millivolts|Milliamps)$/.test(name)
}

/**
 * The fields a block shows beside the kind, at most `limit` of them: bus numbers and byte
 * arrays first (both lines of a JTAG shift or SPI word), else non-counter quantities (the
 * period and active ticks of PWM), else the first string, else the first counter; nothing
 * for an event of booleans alone.
 */
export function primaryFields(payload: Record<string, unknown>, limit = 2): [string, unknown][] {
  const fields = payloadFields(payload)
  const numeric = fields.filter(([, value]) => typeof value === 'number' || isNumbers(value))
  const data = numeric.filter(([name]) => !isQuantity(name))
  if (data.length > 0) return data.slice(0, limit)
  const quantities = numeric.filter(([name]) => !COUNTERS.has(name))
  if (quantities.length > 0) return quantities.slice(0, limit)
  const fallback = fields.find(([, value]) => typeof value === 'string') ?? numeric[0]
  return fallback ? [fallback] : []
}

/** The first of [`primaryFields`], or nothing. */
export function primaryField(payload: Record<string, unknown>): [string, unknown] | null {
  return primaryFields(payload, 1)[0] ?? null
}

/** The most bits a number has exactly in JavaScript. */
const MAX_SIGNED_BITS = 53

/** The number a hint says `value` holds, in an event of `payload`: `value` itself when a width
 * the event is to give is not there, or cannot be one. */
function heldNumber(
  value: number,
  signedBits: number | string | undefined,
  payload: Record<string, unknown>,
): number {
  const bits = typeof signedBits === 'string' ? payload[signedBits] : signedBits
  if (typeof bits !== 'number' || bits < 1 || bits > MAX_SIGNED_BITS) return value
  return fromTwosComplement(value, bits)
}

/** A number as shown: as `hint` says, else a quantity in decimal and the rest in `format`. */
function numberText(
  field: string,
  value: number,
  format: NumberFormat,
  hint: CatalogDisplay | undefined,
  payload: Record<string, unknown>,
): string {
  // A hint may hold nothing that this version knows.
  if (hint === undefined || Object.keys(hint).length === 0)
    return formatNumber(value, isQuantity(field) ? 'dec' : format)
  const { base, decimals, signedBits, unit } = hint
  const held = heldNumber(value, signedBits, payload)
  const text =
    decimals === undefined ? formatNumber(held, base ?? 'dec') : formatDecimals(held, decimals)
  if (unit === undefined) return text
  return unit === '%' ? `${text}%` : `${text} ${unit}`
}

/** A field's value as shown, in an event of `kind` that carries `payload`. */
export function valueText(
  kind: string,
  field: string,
  value: unknown,
  choice: NumberChoice,
  wording: Wording,
  payload: Record<string, unknown>,
): string {
  if (value === null || value === undefined) return wording.none
  const hint = choice === 'hint' ? wording.display?.(kind, field) : undefined
  const format = choice === 'hint' ? 'hex' : choice
  if (typeof value === 'number') return numberText(field, value, format, hint, payload)
  if (typeof value === 'boolean') return value ? wording.yes : wording.no
  if (typeof value === 'string') return wording.enumValue(field, value)
  if (isNumbers(value))
    return value
      .map((item) =>
        hint ? numberText(field, item, format, hint, payload) : formatNumber(item, format),
      )
      .join(' ')
  if (Array.isArray(value))
    return value.map((item) => valueText(kind, field, item, choice, wording, payload)).join(' ')
  return JSON.stringify(value)
}

/** Every field of a payload as shown, in the contract's order. */
export function fieldTexts(
  payload: Record<string, unknown>,
  choice: NumberChoice,
  wording: Wording,
): FieldText[] {
  return payloadFields(payload).map(([name, value]) => ({
    name,
    text: valueText(String(payload.kind), name, value, choice, wording, payload),
  }))
}
