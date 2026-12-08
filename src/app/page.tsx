import { CheckApp } from '@/features/check/CheckApp'
import { SiteHeader } from '@/ui/SiteHeader'

export default function HomePage() {
  return (
    <>
      <SiteHeader />
      <main id="main" className="px-4 py-10 sm:px-6">
        <CheckApp />
      </main>
    </>
  )
}
