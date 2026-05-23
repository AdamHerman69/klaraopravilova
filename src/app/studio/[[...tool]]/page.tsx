import {NextStudio} from 'next-sanity/studio'

import config from '../../../../sanity.config'
import {hasSanityConfig} from '../../../sanity/lib/env'

export const dynamic = 'force-static'

export {metadata, viewport} from 'next-sanity/studio'

export default function StudioPage() {
  if (!hasSanityConfig) {
    return (
      <main style={{fontFamily: 'system-ui, sans-serif', padding: '2rem'}}>
        <h1>Sanity is not connected yet</h1>
        <p>
          Copy <code>.env.local.example</code> to <code>.env.local</code> and
          fill in <code>NEXT_PUBLIC_SANITY_PROJECT_ID</code>.
        </p>
      </main>
    )
  }

  return <NextStudio config={config} />
}
