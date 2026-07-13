import {defineMigration, set} from 'sanity/migrate'

export default defineMigration({
  title: 'Migrate seeded images to galleryImage',
  documentTypes: ['pageContent', 'workItem'],
  migrate: {
    object(node) {
      if (node._type !== 'image') {
        return undefined
      }

      return set({...node, _type: 'galleryImage'})
    },
  },
})
