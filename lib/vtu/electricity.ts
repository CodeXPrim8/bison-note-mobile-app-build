export type ElectricityMeterType = 'prepaid' | 'postpaid'

export type ElectricityDiscoId =
  | 'ikeja-electric'
  | 'eko-electric'
  | 'abuja-electric'
  | 'kano-electric'
  | 'portharcourt-electric'
  | 'jos-electric'
  | 'kaduna-electric'
  | 'enugu-electric'
  | 'ibadan-electric'
  | 'benin-electric'
  | 'aba-electric'
  | 'yola-electric'

export type ElectricityDisco = {
  id: ElectricityDiscoId
  name: string
  short: string
}

export const ELECTRICITY_DISCOS: ElectricityDisco[] = [
  { id: 'ikeja-electric', name: 'Ikeja Electric (IKEDC)', short: 'IKEDC' },
  { id: 'eko-electric', name: 'Eko Electric (EKEDC)', short: 'EKEDC' },
  { id: 'abuja-electric', name: 'Abuja Electric (AEDC)', short: 'AEDC' },
  { id: 'kano-electric', name: 'Kano Electric (KEDCO)', short: 'KEDCO' },
  { id: 'portharcourt-electric', name: 'Port Harcourt (PHED)', short: 'PHED' },
  { id: 'jos-electric', name: 'Jos Electric (JED)', short: 'JED' },
  { id: 'kaduna-electric', name: 'Kaduna Electric (KAEDCO)', short: 'KAEDCO' },
  { id: 'enugu-electric', name: 'Enugu Electric (EEDC)', short: 'EEDC' },
  { id: 'ibadan-electric', name: 'Ibadan Electric (IBEDC)', short: 'IBEDC' },
  { id: 'benin-electric', name: 'Benin Electric (BEDC)', short: 'BEDC' },
  { id: 'aba-electric', name: 'Aba Electric (ABEDC)', short: 'ABEDC' },
  { id: 'yola-electric', name: 'Yola Electric (YEDC)', short: 'YEDC' },
]

export function findElectricityDisco(id: string): ElectricityDisco | null {
  return ELECTRICITY_DISCOS.find((d) => d.id === id) ?? null
}

/** Sandbox meter numbers from VTpass docs. */
export const ELECTRICITY_SANDBOX_METERS = {
  prepaid: '1111111111111',
  postpaid: '1010101010101',
} as const
