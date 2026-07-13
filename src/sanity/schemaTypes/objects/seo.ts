import {defineField, defineType} from 'sanity'

export const seo = defineType({
  name: 'seo',
  title: 'SEO',
  type: 'object',
  fields: [
    defineField({
      name: 'title',
      title: 'SEO title',
      type: 'internationalizedArrayString',
    }),
    defineField({
      name: 'description',
      title: 'SEO description',
      type: 'internationalizedArrayText',
    }),
  ],
})
