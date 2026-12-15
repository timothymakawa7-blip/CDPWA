export const countiesByRegion = {
  Nairobi: ['Nairobi'],
  Central: ['Kiambu', 'Kirinyaga', "Murang’a", 'Nyandarua', 'Nyeri'],
  Coast: ['Kilifi', 'Kwale', 'Lamu', 'Mombasa', 'Taita-Taveta', 'Tana River'],
  Eastern: ['Embu', 'Isiolo', 'Kitui', 'Machakos', 'Makueni', 'Marsabit', 'Meru', 'Tharaka-Nithi'],
  'North Eastern': ['Garissa', 'Mandera', 'Wajir'],
  Nyanza: ['Homa Bay', 'Kisii', 'Kisumu', 'Migori', 'Nyamira', 'Siaya'],
  'Rift Valley': ['Baringo', 'Bomet', 'Elgeyo-Marakwet', 'Kajiado', 'Kericho', 'Laikipia', 'Nakuru', 'Nandi', 'Narok', 'Samburu', 'Trans Nzoia', 'Turkana', 'Uasin Gishu', 'West Pokot'],
  Western: ['Bungoma', 'Busia', 'Kakamega', 'Vihiga'],
} as const

export const regions = Object.keys(countiesByRegion) as (keyof typeof countiesByRegion)[]
export const counties = regions.flatMap(region => [...countiesByRegion[region]])
export const regionOf = (county: string) => regions.find(region => countiesByRegion[region].some(value => value === county)) || ''
export const cancerTypes = ['Not sure', 'Breast', 'Cervical', 'Colorectal', 'Prostate', 'Lung', 'Blood / lymphoma', 'Other'] as const
export const sexOptions = ['Female', 'Male', 'Intersex', 'Prefer not to say'] as const
export const credentialFields = ['name', 'registration', 'qualifications', 'specialty', 'hospital', 'county'] as const
export const specialties = ['Medical oncology', 'Radiation oncology', 'Surgical oncology', 'Paediatric oncology', 'Haematology'] as const
export const methods = ['online', 'physical'] as const
export const methodLabels = { online: 'Online consultation', physical: 'Hospital visit', both: 'Online and hospital' }
export const maxDocumentBytes = 8 * 1024 * 1024
export const maxRegistrationDocumentBytes = 2 * maxDocumentBytes
export const maxRegistrationDocuments = 20
export const documentTypes = ['application/pdf', 'image/jpeg', 'image/png']
export const demoPrescribingLabel = 'Fictional demonstration record — not a valid medical prescription.'
