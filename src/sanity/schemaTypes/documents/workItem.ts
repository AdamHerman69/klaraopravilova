import {defineField, defineType} from 'sanity'

const workTypeOptions = [
  {title: 'Interior', value: 'interior'},
  {title: 'Furniture', value: 'furniture'},
  {title: 'Glass', value: 'glass'},
  {title: 'Object', value: 'object'},
  {title: 'Research / Concept', value: 'research'},
]

export const workItem = defineType({
  name: 'workItem',
  title: 'Work item',
  type: 'document',
  fields: [
    defineField({
      name: 'title',
      title: 'Title',
      type: 'internationalizedArrayString',
      validation: (rule) => rule.required(),
    }),
    defineField({
      name: 'slug',
      title: 'Slug',
      type: 'slug',
      options: {
        source: 'title.0.value',
      },
      validation: (rule) => rule.required(),
    }),
    defineField({
      name: 'workType',
      title: 'Work type',
      type: 'string',
      options: {
        list: workTypeOptions,
        layout: 'radio',
      },
      validation: (rule) => rule.required(),
    }),
    defineField({
      name: 'categories',
      title: 'Categories',
      type: 'array',
      of: [{type: 'reference', to: [{type: 'workCategory'}]}],
    }),
    defineField({
      name: 'year',
      title: 'Year',
      type: 'number',
    }),
    defineField({
      name: 'location',
      title: 'Location',
      type: 'internationalizedArrayString',
      hidden: ({document}) => document?.workType !== 'interior',
    }),
    defineField({
      name: 'shortDescription',
      title: 'Short description',
      type: 'internationalizedArrayText',
    }),
    defineField({
      name: 'body',
      title: 'Longer text / case study',
      type: 'internationalizedArrayText',
    }),
    defineField({
      name: 'role',
      title: 'Role / scope',
      type: 'internationalizedArrayText',
    }),
    defineField({
      name: 'materials',
      title: 'Materials',
      type: 'array',
      of: [{type: 'string'}],
      hidden: ({document}) => document?.workType === 'interior',
    }),
    defineField({
      name: 'dimensions',
      title: 'Dimensions',
      type: 'string',
      hidden: ({document}) => document?.workType === 'interior',
    }),
    defineField({
      name: 'status',
      title: 'Status',
      type: 'string',
      options: {
        list: [
          {title: 'Concept', value: 'concept'},
          {title: 'Available', value: 'available'},
          {title: 'Sold', value: 'sold'},
          {title: 'On request', value: 'on-request'},
          {title: 'Portfolio only', value: 'portfolio-only'},
        ],
      },
      hidden: ({document}) => document?.workType === 'interior',
    }),
    defineField({
      name: 'heroImage',
      title: 'Hero image',
      type: 'galleryImage',
    }),
    defineField({
      name: 'gallery',
      title: 'Gallery',
      type: 'array',
      of: [{type: 'galleryImage'}],
    }),
    defineField({
      name: 'credits',
      title: 'Credits',
      type: 'array',
      of: [
        {
          type: 'object',
          fields: [
            defineField({name: 'role', title: 'Role', type: 'string'}),
            defineField({name: 'name', title: 'Name', type: 'string'}),
          ],
        },
      ],
    }),
    defineField({
      name: 'isFeatured',
      title: 'Featured on homepage',
      type: 'boolean',
      initialValue: false,
    }),
    defineField({
      name: 'isPublic',
      title: 'Public on website',
      type: 'boolean',
      initialValue: true,
    }),
    defineField({
      name: 'sortOrder',
      title: 'Sort order',
      type: 'number',
      initialValue: 0,
    }),
    defineField({
      name: 'seo',
      title: 'SEO',
      type: 'seo',
    }),
  ],
  preview: {
    select: {
      title: 'title.0.value',
      subtitle: 'workType',
      media: 'heroImage',
    },
  },
})
