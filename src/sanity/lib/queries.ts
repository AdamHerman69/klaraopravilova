import {groq} from 'next-sanity'

const localized = (field: string) =>
  `coalesce(${field}[language == $language || _key == $language][0].value, ${field}[language == "cs" || _key == "cs"][0].value, ${field}[0].value)`

export const siteSettingsQuery = groq`
  *[_type == "siteSettings"][0] {
    "title": ${localized('title')},
    "description": ${localized('description')},
    email,
    instagramUrl,
    linkedinUrl
  }
`

export const pageByKeyQuery = groq`
  *[_type == "pageContent" && pageKey == $pageKey][0] {
    pageKey,
    "eyebrow": ${localized('eyebrow')},
    "title": ${localized('title')},
    "intro": ${localized('intro')},
    "body": ${localized('body')},
    heroImage {
      ...,
      "alt": ${localized('alt')},
      "caption": ${localized('caption')}
    }
  }
`

const workItemProjection = groq`
  _id,
  "title": ${localized('title')},
  "slug": slug.current,
  workType,
  "categories": categories[]->{
    "title": ${localized('title')},
    "slug": slug.current
  },
  year,
  "location": ${localized('location')},
  "shortDescription": ${localized('shortDescription')},
  "body": ${localized('body')},
  "role": ${localized('role')},
  materials,
  dimensions,
  status,
  heroImage {
    ...,
    "alt": ${localized('alt')},
    "caption": ${localized('caption')}
  },
  "gallery": gallery[] {
    ...,
    "alt": ${localized('alt')},
    "caption": ${localized('caption')}
  },
  credits
`

export const featuredWorkQuery = groq`
  *[_type == "workItem" && isPublic != false && isFeatured == true]
    | order(sortOrder asc, year desc) [0...6] {
      ${workItemProjection}
    }
`

export const workItemsQuery = groq`
  *[_type == "workItem" && isPublic != false]
    | order(sortOrder asc, year desc) {
      ${workItemProjection}
    }
`

export const workItemBySlugQuery = groq`
  *[_type == "workItem" && slug.current == $slug && isPublic != false][0] {
    ${workItemProjection}
  }
`

export const servicesQuery = groq`
  *[_type == "service"] | order(sortOrder asc) {
    _id,
    "title": ${localized('title')},
    "description": ${localized('description')},
    "forWhom": ${localized('forWhom')}
  }
`
