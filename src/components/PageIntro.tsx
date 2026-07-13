type PageIntroProps = {
  eyebrow?: string
  title: string
  intro?: string
}

export function PageIntro({eyebrow, title, intro}: PageIntroProps) {
  return (
    <header className="page-intro">
      {eyebrow ? <p className="eyebrow">{eyebrow}</p> : null}
      <h1>{title}</h1>
      {intro ? <p>{intro}</p> : null}
    </header>
  )
}
