import {migrateToLanguageField} from 'sanity-plugin-internationalized-array/migrations'

const documentTypes = [
  'siteSettings',
  'pageContent',
  'service',
  'workCategory',
  'workItem',
]

export default migrateToLanguageField(documentTypes)
