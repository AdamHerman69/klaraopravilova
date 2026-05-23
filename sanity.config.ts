'use client'

import {defineConfig} from 'sanity'
import {structureTool} from 'sanity/structure'
import {documentInternationalization} from '@sanity/document-internationalization'
import {internationalizedArray} from 'sanity-plugin-internationalized-array'

import {schemaTypes} from './src/sanity/schemaTypes'
import {
  defaultLanguageId,
  localizedFieldTypes,
  supportedLanguages,
  translatedDocumentTypes,
} from './src/sanity/lib/languages'

const projectId = process.env.NEXT_PUBLIC_SANITY_PROJECT_ID || 'placeholder'
const dataset = process.env.NEXT_PUBLIC_SANITY_DATASET || 'production'
const documentTranslationPlugins =
  translatedDocumentTypes.length > 0
    ? [
        documentInternationalization({
          supportedLanguages,
          schemaTypes: translatedDocumentTypes,
          languageField: 'language',
        }),
      ]
    : []

export default defineConfig({
  name: 'klara_opravilova',
  title: 'Klara Opravilova',
  basePath: '/studio',
  projectId,
  dataset,
  plugins: [
    structureTool(),
    ...documentTranslationPlugins,
    internationalizedArray({
      languages: supportedLanguages,
      defaultLanguages: [defaultLanguageId],
      fieldTypes: localizedFieldTypes,
      buttonLocations: ['field', 'document'],
      languageDisplay: 'titleAndCode',
    }),
  ],
  schema: {
    types: schemaTypes,
  },
})
