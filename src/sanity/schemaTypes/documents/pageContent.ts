import {defineField, defineType} from 'sanity'

export const pageContent = defineType({
  name: 'pageContent',
  title: 'Page content',
  type: 'document',
  fields: [
    defineField({
      name: 'pageKey',
      title: 'Page',
      type: 'string',
      options: {
        list: [
          {title: 'Home', value: 'home'},
          {title: 'Studio / About', value: 'about'},
          {title: 'Services', value: 'services'},
          {title: 'Contact', value: 'contact'},
        ],
        layout: 'radio',
      },
      validation: (rule) => rule.required(),
    }),
    defineField({
      name: 'eyebrow',
      title: 'Eyebrow',
      type: 'internationalizedArrayString',
    }),
    defineField({
      name: 'title',
      title: 'Title',
      type: 'internationalizedArrayString',
      validation: (rule) => rule.required(),
    }),
    defineField({
      name: 'intro',
      title: 'Intro',
      type: 'internationalizedArrayText',
    }),
    defineField({
      name: 'body',
      title: 'Body',
      type: 'internationalizedArrayText',
    }),
    defineField({
      name: 'heroImage',
      title: 'Hero image',
      type: 'galleryImage',
    }),
    defineField({
      name: 'seo',
      title: 'SEO',
      type: 'seo',
    }),
  ],
  preview: {
    select: {
      pageKey: 'pageKey',
      title: 'title.0.value',
    },
    prepare: ({pageKey, title}) => ({
      title: title || pageKey || 'Page content',
      subtitle: pageKey,
    }),
  },
})
