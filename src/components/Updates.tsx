import Link from 'next/link';
import { PLANNED, RELEASES } from '@/data/updates';

const REPO = 'https://github.com/CompGenomeLab/GPCRevolution';
const LINK = 'font-medium text-[#424874] hover:underline dark:text-[#E6E6FA]';

const fmtDate = (d: string) =>
  new Date(`${d}T00:00:00Z`).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' });

/** The updates, one date per push with its bullets, newest first; `limit`: only the latest dates, with a link to
 * the updates page for the rest. */
export function UpdateList({ limit }: { limit?: number }) {
  const releases = limit ? RELEASES.slice(0, limit) : RELEASES;
  return (
    <div className="space-y-5">
      {releases.map(r => (
        <div key={r.date}>
          <h3 className="text-sm sm:text-base font-semibold text-foreground">{fmtDate(r.date)}</h3>
          <ul className="mt-1.5 list-disc space-y-1 pl-5 text-sm sm:text-base text-muted-foreground marker:text-[#424874]/60 dark:marker:text-[#E6E6FA]/60">
            {r.items.map(i => (
              <li key={i.text}>
                {i.href ? <Link href={i.href} className="hover:text-foreground hover:underline">{i.text}</Link> : i.text}
              </li>
            ))}
          </ul>
        </div>
      ))}
      {limit && RELEASES.length > limit && (
        <Link href="/updates" className={`inline-block text-sm ${LINK}`}>All updates →</Link>
      )}
    </div>
  );
}

/** What is planned, and where to ask for a feature: a GitHub issue or the contact page. */
export function ComingNext() {
  return (
    <div className="space-y-4">
      <ul className="list-disc space-y-1 pl-5 text-sm sm:text-base text-muted-foreground marker:text-[#424874]/60 dark:marker:text-[#E6E6FA]/60">
        {PLANNED.map(p => <li key={p}>{p}</li>)}
      </ul>
      <p className="text-sm text-muted-foreground">
        Missing a feature? <a href={`${REPO}/issues/new`} target="_blank" rel="noopener noreferrer" className={LINK}>
          Open an issue on GitHub</a>{' '}
        or <Link href="/contact" className={LINK}>contact us</Link>.
      </p>
    </div>
  );
}
