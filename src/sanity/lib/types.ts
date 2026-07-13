import type {Image} from 'sanity'

export type LocalizedImage = Image & {
  alt?: string
  caption?: string
}

export type Locale = 'cs' | 'en'

export type SiteSettings = {
  title?: string
  description?: string
  email?: string
  instagramUrl?: string
  linkedinUrl?: string
}

export type PageContent = {
  pageKey?: string
  eyebrow?: string
  title?: string
  intro?: string
  body?: string
  heroImage?: LocalizedImage
}

export type WorkCategory = {
  title?: string
  slug?: string
}

export type WorkItem = {
  _id: string
  title?: string
  slug?: string
  workType?: string
  categories?: WorkCategory[]
  year?: number
  location?: string
  shortDescription?: string
  body?: string
  role?: string
  materials?: string[]
  dimensions?: string
  status?: string
  heroImage?: LocalizedImage
  gallery?: LocalizedImage[]
  credits?: {role?: string; name?: string}[]
}

export type Service = {
  _id: string
  title?: string
  description?: string
  forWhom?: string
}
