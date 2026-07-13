import {createReadStream} from 'node:fs'
import path from 'node:path'

import {getCliClient} from 'sanity/cli'

const client = getCliClient({apiVersion: '2026-05-23'})
const assetsDirectory = path.join(process.cwd(), 'scripts', 'seed-assets')

const localString = (cs: string, en: string) => [
  {_key: 'cs-translation', _type: 'internationalizedArrayStringValue', language: 'cs', value: cs},
  {_key: 'en-translation', _type: 'internationalizedArrayStringValue', language: 'en', value: en},
]

const localText = (cs: string, en: string) => [
  {_key: 'cs-translation', _type: 'internationalizedArrayTextValue', language: 'cs', value: cs},
  {_key: 'en-translation', _type: 'internationalizedArrayTextValue', language: 'en', value: en},
]

async function getOrUploadImage(filename: string) {
  const existingId = await client.fetch<string | null>(
    '*[_type == "sanity.imageAsset" && originalFilename == $filename][0]._id',
    {filename},
  )

  if (existingId) return existingId

  const asset = await client.assets.upload(
    'image',
    createReadStream(path.join(assetsDirectory, filename)),
    {filename},
  )
  return asset._id
}

function image(assetId: string, key: string, csAlt: string, enAlt: string) {
  return {
    _key: key,
    _type: 'galleryImage',
    asset: {_type: 'reference', _ref: assetId},
    alt: localString(csAlt, enAlt),
  }
}

async function seed() {
  const filenames = [
    '01-interior.png',
    '02-house.png',
    '03-bench.png',
    '04-table.png',
    '05-glass.png',
    '06-material.png',
  ]
  const assetIds = await Promise.all(filenames.map(getOrUploadImage))

  const categories = [
    ['seed-category-residential', 'residential', 'Bydlení', 'Residential'],
    ['seed-category-product', 'product', 'Produkt', 'Product'],
    ['seed-category-material', 'material', 'Materiálová studie', 'Material study'],
  ] as const

  const works = [
    {
      _id: 'seed-work-byt-na-vysinach', slug: 'byt-na-vysinach', workType: 'interior', year: 2025,
      title: ['Byt Na Výšinách', 'Na Vysinach Apartment'], location: ['Praha', 'Prague'],
      short: ['Klidný městský interiér postavený na světle, dubu a přesných barevných akcentech.', 'A calm city interior shaped by light, oak and precise colour accents.'],
      body: ['Rekonstrukce bytu hledá rovnováhu mezi otevřeností a soukromím. Původní dispozici uvolňuje souvislá obytná osa a nábytek navržený na míru, který ukládání proměňuje v součást architektury.', 'The apartment renovation balances openness and privacy. A continuous living axis and bespoke storage turn everyday function into part of the architecture.'],
      role: ['Koncept, interiér, nábytek na míru', 'Concept, interior, bespoke furniture'], category: 'seed-category-residential', image: 0,
    },
    {
      _id: 'seed-work-dum-ve-svahu', slug: 'dum-ve-svahu', workType: 'interior', year: 2024,
      title: ['Dům ve svahu', 'House on a Slope'], location: ['Střední Čechy', 'Central Bohemia'],
      short: ['Interiér rodinného domu, který rámuje krajinu a přirozené stárnutí materiálů.', 'A family home interior framing the landscape and the natural ageing of materials.'],
      body: ['Pevný rastr vestavěných prvků sjednocuje obytné místnosti a nechává vyniknout výhledům. Kámen, kartáčované dřevo a matné kovy jsou zvolené pro svou proměnu v čase.', 'A precise grid of built-in elements unifies the living spaces while leaving room for the views. Stone, brushed timber and matte metal were chosen to age naturally.'],
      role: ['Interiér, materiálový koncept', 'Interior, material concept'], category: 'seed-category-residential', image: 1,
    },
    {
      _id: 'seed-work-lavice-linie', slug: 'lavice-linie', workType: 'furniture', year: 2025,
      title: ['Lavice Linie', 'Line Bench'], materials: ['mořený dub', 'ocel'], dimensions: '1800 × 420 × 440 mm',
      short: ['Lavice redukovaná na jednu vodorovnou linku a dva nosné body.', 'A bench reduced to one horizontal line and two supporting points.'],
      body: ['Samostatný kus vznikl z potřeby univerzálního objektu pro vstupní halu, galerii i jídelní stůl. Konstrukce zůstává čitelná a materiál dostává prostor získat vlastní patinu.', 'A versatile object for an entrance hall, gallery or dining table. Its construction remains legible and the materials are allowed to build their own patina.'],
      role: ['Produktový návrh', 'Product design'], category: 'seed-category-product', image: 2, status: 'on-request',
    },
    {
      _id: 'seed-work-stolek-kruh', slug: 'stolek-kruh', workType: 'object', year: 2025,
      title: ['Stolek Kruh', 'Circle Table'], materials: ['lakovaná ocel', 'sklo'], dimensions: 'Ø 620 × 480 mm',
      short: ['Odkládací stolek založený na kontrastu plné barvy a průhledné desky.', 'A side table contrasting a solid colour with a transparent top.'],
      body: ['Jednoduchá geometrie dovoluje stolku měnit charakter podle úhlu pohledu. Prototyp slouží jako studie pro malou sérii v několika barevných variantách.', 'Simple geometry lets the table shift character with the viewing angle. The prototype is a study for a small series in several colours.'],
      role: ['Koncept, prototyp', 'Concept, prototype'], category: 'seed-category-product', image: 3, status: 'concept',
    },
    {
      _id: 'seed-work-vaza-tani', slug: 'vaza-tani', workType: 'glass', year: 2026,
      title: ['Váza Tání', 'Thaw Vase'], materials: ['ručně foukané sklo'], dimensions: 'variabilní',
      short: ['První studie skla, ve které se přesná silueta rozvolňuje působením tepla.', 'An early glass study in which a precise silhouette loosens under heat.'],
      body: ['Série zkoumá hranici mezi kontrolovanou formou a přirozeným chováním roztaveného materiálu. Každý kus si ponechává drobnou odchylku a vlastní stopu výroby.', 'The series explores the boundary between controlled form and the natural behaviour of molten material. Each piece retains a small variation and a trace of its making.'],
      role: ['Autorský objekt, materiálový výzkum', 'Collectible object, material research'], category: 'seed-category-material', image: 4, status: 'concept',
    },
    {
      _id: 'seed-work-materialovy-archiv', slug: 'materialovy-archiv', workType: 'research', year: 2026,
      title: ['Materiálový archiv 01', 'Material Archive 01'], materials: ['dřevo', 'kov', 'sklo', 'textil'], dimensions: 'otevřená série',
      short: ['Průběžná sbírka spojů, povrchů a barevných vztahů pro budoucí projekty.', 'An ongoing collection of joints, surfaces and colour relationships for future projects.'],
      body: ['Archiv zachycuje malé testy, které běžně zůstávají skryté v procesu. Vedle sebe ukazuje materiály bez hierarchie a hledá nečekané vztahy napříč měřítkem.', 'The archive records small tests that usually remain hidden in the process. Materials sit side by side without hierarchy, revealing unexpected relationships across scales.'],
      role: ['Výzkum a art direction', 'Research and art direction'], category: 'seed-category-material', image: 5, status: 'portfolio-only',
    },
  ]

  const transaction = client.transaction()

  const legacyIds = [
    'seed.site-settings',
    ...categories.map(([id]) => id.replaceAll('-', '.')),
    ...works.map((work) => work._id.replace('seed-work-', 'seed.work.')),
    ...['home', 'about', 'services', 'contact'].map((key) => `seed.page.${key}`),
    ...['interior', 'furniture', 'direction'].map((id) => `seed.service.${id}`),
  ]
  legacyIds.forEach((id) => transaction.delete(id))

  for (const [id, slug, cs, en] of categories) {
    transaction.createOrReplace({_id: id, _type: 'workCategory', title: localString(cs, en), slug: {_type: 'slug', current: slug}, sortOrder: 0})
  }

  transaction.createOrReplace({
    _id: 'seed-site-settings', _type: 'siteSettings',
    title: localString('Klára Opravilová', 'Klara Opravilova'),
    description: localText('Navrhuji interiéry, nábytek a objekty s důrazem na materiál, proporci a každodenní život.', 'I design interiors, furniture and objects with a focus on material, proportion and everyday life.'),
    email: 'studio@klaraopravilova.cz',
  })

  const pages = [
    ['home', 'Interior & object design', 'Interior & object design', 'Klára Opravilová', 'Klara Opravilova', 'Navrhuji interiéry, nábytek a objekty s důrazem na materiál, proporci a každodenní život.', 'I design interiors, furniture and objects with a focus on material, proportion and everyday life.'],
    ['about', 'Studio', 'Studio', 'Prostor začíná pozorováním.', 'Space begins with observation.', 'Studio pracuje napříč měřítkem — od celku interiéru po detail kliky, svítidla nebo skleněného objektu.', 'The studio works across scales — from an entire interior to the detail of a handle, lamp or glass object.'],
    ['services', 'Spolupráce', 'Services', 'Od prvního konceptu po poslední detail.', 'From the first concept to the final detail.', 'Rozsah spolupráce se vždy skládá podle projektu, místa a lidí, kteří ho budou používat.', 'Every collaboration is shaped around the project, the place and the people who will use it.'],
    ['contact', 'Kontakt', 'Contact', 'Pojďme něco vytvořit.', 'Let’s make something.', 'Pro nové projekty, spolupráce nebo jen první rozhovor napište e-mail.', 'For new projects, collaborations or an initial conversation, send an email.'],
  ] as const

  for (const [key, csEye, enEye, csTitle, enTitle, csIntro, enIntro] of pages) {
    transaction.createOrReplace({
      _id: `seed-page-${key}`, _type: 'pageContent', pageKey: key,
      eyebrow: localString(csEye, enEye), title: localString(csTitle, enTitle), intro: localText(csIntro, enIntro),
      body: key === 'about' ? localText('Klára přistupuje k interiéru jako k soustavě vztahů mezi lidmi, světlem, materiálem a předměty. Navrhuje klidné základy, do kterých může postupně vstupovat život, osobní sbírky a proměna v čase.', 'Klara approaches an interior as a set of relationships between people, light, materials and objects. She creates calm foundations that can gradually absorb life, personal collections and change over time.') : undefined,
      heroImage: key === 'home' ? image(assetIds[0], 'hero', 'Abstraktní studie interiéru v tlumených barvách', 'Abstract interior study in muted colours') : undefined,
    })
  }

  const services = [
    ['interior', 'Interiérový design', 'Interior design', 'Kompletní návrh interiéru od dispozice a materiálového konceptu po autorský dozor.', 'A complete interior design from layout and material concept to creative supervision.', 'Byty, domy, menší komerční prostory', 'Homes and small commercial spaces'],
    ['furniture', 'Nábytek a objekty', 'Furniture and objects', 'Návrh solitérních kusů i nábytku na míru jako přirozené součásti prostoru.', 'Bespoke furniture and singular objects conceived as a natural part of their space.', 'Zakázkové kusy a malé série', 'Bespoke pieces and small editions'],
    ['direction', 'Koncept a styling', 'Concept and styling', 'Materiálový směr, barevnost, výběr objektů a finální vizuální sjednocení projektu.', 'Material direction, colour, object selection and final visual coherence.', 'Konzultace a dílčí spolupráce', 'Consulting and focused collaborations'],
  ] as const

  services.forEach(([id, csTitle, enTitle, csDescription, enDescription, csFor, enFor], index) => {
    transaction.createOrReplace({_id: `seed-service-${id}`, _type: 'service', title: localString(csTitle, enTitle), description: localText(csDescription, enDescription), forWhom: localText(csFor, enFor), sortOrder: index})
  })

  works.forEach((work, index) => {
    transaction.createOrReplace({
      _id: work._id, _type: 'workItem', title: localString(work.title[0], work.title[1]),
      slug: {_type: 'slug', current: work.slug}, workType: work.workType,
      categories: [{_key: 'category', _type: 'reference', _ref: work.category}],
      year: work.year, location: work.location ? localString(work.location[0], work.location[1]) : undefined,
      shortDescription: localText(work.short[0], work.short[1]), body: localText(work.body[0], work.body[1]),
      role: localText(work.role[0], work.role[1]), materials: work.materials, dimensions: work.dimensions,
      status: work.status, heroImage: image(assetIds[work.image], 'hero', `Barevná studie projektu ${work.title[0]}`, `Colour study for ${work.title[1]}`),
      gallery: [
        image(assetIds[work.image], 'gallery-main', `Detail projektu ${work.title[0]}`, `Detail of ${work.title[1]}`),
        image(assetIds[(work.image + 1) % assetIds.length], 'gallery-context', `Materiálový kontext projektu ${work.title[0]}`, `Material context of ${work.title[1]}`),
      ],
      isFeatured: index < 5, isPublic: true, sortOrder: index,
    })
  })

  await transaction.commit()
  console.log(`Seed complete: ${pages.length} pages, ${services.length} services, ${works.length} works.`)
}

seed().catch((error) => {
  console.error(error)
  process.exit(1)
})
