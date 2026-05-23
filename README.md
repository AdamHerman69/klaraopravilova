# Klara Opravilova

Portfolio and brand site for interior design, furniture design, and future glass work.

## Stack

- Next.js App Router
- TypeScript
- Sanity CMS embedded at `/studio`

## Local development

Copy the Sanity env template:

```bash
cp .env.local.example .env.local
```

Fill in:

```bash
NEXT_PUBLIC_SANITY_PROJECT_ID=your_project_id
NEXT_PUBLIC_SANITY_DATASET=production
```

Start the app:

```bash
npm run dev
```

Open:

- Site: http://localhost:3000
- Studio: http://localhost:3000/studio

## Sanity

The Studio shell is configured, but the content schema is intentionally empty. Localization is already prepared for Czech (`cs`) and English (`en`) with:

- document-level translations for future major content types
- field-level translations for future shared labels and small text fields

More setup notes live in [docs/sanity-setup.md](docs/sanity-setup.md).
