# Sanity setup

This project embeds Sanity Studio at `/studio`.

## Create or connect a Sanity project

1. Create an account at https://www.sanity.io/.
2. Create a new project in Sanity Manage.
3. Use the `production` dataset unless we decide otherwise later.
4. Copy the project ID into `.env.local`.

```bash
cp .env.local.example .env.local
```

```bash
NEXT_PUBLIC_SANITY_PROJECT_ID=your_project_id
NEXT_PUBLIC_SANITY_DATASET=production
```

## Local development

```bash
npm run dev
```

Then open:

- Site: http://localhost:3000
- Studio: http://localhost:3000/studio

## Notes

- The schema is intentionally empty for now.
- Localization is configured with Czech (`cs`) as the default language and English (`en`) as the second language.
- Large content types should use document-level translations by adding their schema type names to `translatedDocumentTypes` in `src/sanity/lib/languages.ts`. The plugin is enabled only after at least one type is listed there.
- Shared labels and small text fields can use field-level translations through the generated `internationalizedArrayString` and `internationalizedArrayText` field types.
- If Studio runs on a deployed domain later, add that domain to Sanity CORS settings.
