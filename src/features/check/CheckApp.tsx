'use client'
import { Button } from '@/ui/Button'
import { Notice } from '@/ui/Notice'
import { TooltipProvider } from '@/ui/primitives/Tooltip'
import { CheckForm } from './CheckForm'
import { Results } from './Results'
import { useCheck } from './useCheck'

/** The home page is the tool: input, then results as they arrive. */
export function CheckApp() {
  const s = useCheck()
  const rateLimited = s.views.some((v) => v.run.status === 'done' && v.run.check.result.failures.includes('rate-limited'))

  return (
    <TooltipProvider>
      <div className="mx-auto flex max-w-column flex-col gap-8">
        <CheckForm
          text={s.text}
          fieldKey={s.fieldKey}
          secret={s.secret}
          parsed={s.parsed}
          running={s.running}
          setText={s.setText}
          rejectSecretPaste={s.rejectSecretPaste}
          check={s.check}
          tryExample={s.tryExample}
        />
      </div>

      {(s.views.length > 0 || !s.online) && (
        <section aria-labelledby="results-title" className="mx-auto mt-10 flex max-w-wide flex-col gap-4">
          <h2 id="results-title" className="sr-only">
            Results
          </h2>
          {!s.online && <Notice title="You’re offline.">Checks will continue when you’re back online.</Notice>}
          {rateLimited && !s.running && (
            <Notice title="A public API is limiting requests." action={<Button onClick={s.retryFailed}>Retry</Button>}>
              Wait a minute, then retry.
            </Notice>
          )}
          {s.views.length > 0 && (
            <Results views={s.views} example={s.demo} running={s.running} onRetry={s.retry} onRetryFailed={s.retryFailed} />
          )}
        </section>
      )}
    </TooltipProvider>
  )
}
