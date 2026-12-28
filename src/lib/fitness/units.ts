import { roundTo } from '@/lib/utils'

export type UnitSystem = 'metric' | 'imperial'

const KG_TO_LB = 2.20462262185
const CM_TO_IN = 0.3937007874
const ML_TO_FL_OZ = 0.0338140227

export function kgToDisplay(kg: number, unit: UnitSystem): number {
  if (unit === 'imperial') return roundTo(kg * KG_TO_LB, 1)
  return roundTo(kg, 2)
}

export function displayToKg(value: number, unit: UnitSystem): number {
  if (unit === 'imperial') return roundTo(value / KG_TO_LB, 2)
  return roundTo(value, 2)
}

export function weightUnitLabel(unit: UnitSystem): string {
  return unit === 'imperial' ? 'lb' : 'kg'
}

export function formatWeight(kg: number | null | undefined, unit: UnitSystem): string {
  if (kg === null || kg === undefined || Number.isNaN(kg)) return '—'
  return `${kgToDisplay(kg, unit)} ${weightUnitLabel(unit)}`
}

export function cmToDisplay(cm: number, unit: UnitSystem): number {
  if (unit === 'imperial') return roundTo(cm * CM_TO_IN, 1)
  return roundTo(cm, 1)
}

export function displayToCm(value: number, unit: UnitSystem): number {
  if (unit === 'imperial') return roundTo(value / CM_TO_IN, 2)
  return roundTo(value, 2)
}

export function lengthUnitLabel(unit: UnitSystem): string {
  return unit === 'imperial' ? 'in' : 'cm'
}

export function mlToDisplay(ml: number, unit: UnitSystem): number {
  if (unit === 'imperial') return roundTo(ml * ML_TO_FL_OZ, 1)
  return Math.round(ml)
}

export function displayToMl(value: number, unit: UnitSystem): number {
  if (unit === 'imperial') return Math.round(value / ML_TO_FL_OZ)
  return Math.round(value)
}

export function waterUnitLabel(unit: UnitSystem): string {
  return unit === 'imperial' ? 'fl oz' : 'ml'
}

export function formatVolume(volumeKg: number, unit: UnitSystem): string {
  const val = unit === 'imperial' ? Math.round(volumeKg * KG_TO_LB) : Math.round(volumeKg)
  return `${val.toLocaleString()} ${weightUnitLabel(unit)}`
}
