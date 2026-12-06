import { motion, useReducedMotion } from 'motion/react';
import { ArrowRight, ExternalLink, Gift, MapPin, Plane } from 'lucide-react';
import { siteContent } from '../content/siteContent';
import { giftPhotoCredits, giftPhotoCreditsById } from '../content/giftPhotoCredits';

export default function GiftTips() {
  const content = siteContent.gifts;
  const shouldReduceMotion = useReducedMotion();
  const initialReveal = shouldReduceMotion ? { opacity: 1, y: 0 } : { opacity: 0, y: 24 };
  const revealTransition = shouldReduceMotion ? { duration: 0 } : undefined;

  return (
    <section id={content.sectionId} className="paper-surface scroll-mt-24 overflow-hidden py-28 sm:py-32">
      <div className="mx-auto max-w-7xl px-6">
        <motion.div
          initial={initialReveal}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: '-80px' }}
          transition={revealTransition}
          className="mx-auto max-w-4xl text-center"
        >
          <Gift aria-hidden="true" className="mx-auto mb-6 h-10 w-10 text-olive" />
          <p className="mb-4 text-xs font-bold uppercase tracking-[0.3em] text-jade">
            {content.eyebrow}
          </p>
          <h2 className="text-5xl leading-tight sm:text-6xl">
            {content.heading}
          </h2>
          <div className="mx-auto mt-8 max-w-3xl space-y-5 text-base font-light leading-relaxed text-stone-dark/70 sm:text-lg">
            {content.introduction.map((paragraph) => (
              <p key={paragraph}>{paragraph}</p>
            ))}
          </div>
        </motion.div>

        <motion.div
          initial={initialReveal}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: '-80px' }}
          transition={revealTransition}
          className="relative mt-16 overflow-hidden rounded-[2.5rem] bg-[#33382F] px-6 py-12 text-cream shadow-2xl sm:px-10 lg:px-16"
        >
          <div className="absolute right-0 top-0 h-64 w-64 rounded-full bg-sage/10 blur-3xl" />
          <div className="relative text-center">
            <Plane aria-hidden="true" className="mx-auto mb-5 h-8 w-8 text-sage" />
            <h3 className="text-4xl italic">{content.routeHeading}</h3>
            <p className="mt-3 text-xs font-bold uppercase tracking-[0.25em] text-gold-soft">
              {content.travelDates}
            </p>
            <ol
              aria-label={`${content.routeHeading}, ${content.travelDates}`}
              aria-describedby="gift-route-note"
              className="mt-8 flex flex-wrap items-center justify-center gap-x-3 gap-y-4 text-sm leading-relaxed text-cream/75"
            >
              {content.route.map((stop, index) => (
                <li key={`${stop}-${index}`} className="flex items-center gap-3">
                  <span>{stop}</span>
                  {index < content.route.length - 1 && (
                    <ArrowRight aria-hidden="true" className="h-3.5 w-3.5 shrink-0 text-sage" />
                  )}
                </li>
              ))}
            </ol>
            <p id="gift-route-note" className="mx-auto mt-6 max-w-2xl text-sm leading-relaxed text-cream/75">
              {content.routeNote}
            </p>
          </div>
        </motion.div>

        <div className="mt-24">
          <div className="mx-auto max-w-3xl text-center">
            <p className="text-xs font-bold uppercase tracking-[0.3em] text-jade">
              {content.contributionsEyebrow}
            </p>
            <h3 className="mt-4 text-4xl leading-tight sm:text-5xl">
              {content.contributionsHeading}
            </h3>
            {content.paymentLinksEnabled && content.paymentProvider && (
              <p className="mx-auto mt-5 max-w-2xl text-sm leading-relaxed text-stone-dark/60">
                {content.externalPaymentNote}{' '}
                <a
                  href={content.paymentProvider.privacyHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  referrerPolicy="no-referrer"
                  className="font-semibold text-stone-dark underline decoration-stone-dark/40 underline-offset-4 outline-none focus-visible:ring-2 focus-visible:ring-jade focus-visible:ring-offset-2 focus-visible:ring-offset-cream"
                >
                  Privacyinformatie van {content.paymentProvider.name}
                  <span className="sr-only"> (opent in een nieuw tabblad)</span>
                </a>
              </p>
            )}
          </div>

          {content.contributionGroups.map((group) => (
            <section key={group.id} aria-labelledby={`gift-group-${group.id}`} className="mt-16 sm:mt-20">
              <h4 id={`gift-group-${group.id}`} className="mx-auto mb-8 max-w-3xl text-center text-3xl leading-tight sm:text-4xl">
                {group.title}
              </h4>
              <ul className="grid gap-6 md:grid-cols-2 xl:grid-cols-3">
                {content.contributions.filter((contribution) => contribution.groupId === group.id).map((contribution, index) => (
                  <motion.li
                    key={contribution.id}
                    initial={initialReveal}
                    whileInView={{ opacity: 1, y: 0 }}
                    viewport={{ once: true, margin: '-60px' }}
                    transition={shouldReduceMotion
                      ? { duration: 0 }
                      : { delay: Math.min(index % 2, 1) * 0.08 }}
                    className="flex h-full flex-col overflow-hidden rounded-3xl border border-olive/15 bg-paper/80 shadow-[0_14px_36px_rgba(47,33,29,0.08)]"
                  >
                    <figure>
                      <div className="aspect-[3/2] overflow-hidden">
                        <img
                          src={contribution.image}
                          alt={giftPhotoCreditsById.get(contribution.id)?.alt || contribution.imageAlt}
                          width={giftPhotoCreditsById.get(contribution.id)?.width || 900}
                          height={giftPhotoCreditsById.get(contribution.id)?.height || 600}
                          loading="lazy"
                          decoding="async"
                          className="h-full w-full object-cover"
                        />
                      </div>
                      {contribution.imageCaption && (
                        <figcaption className="px-6 pt-3 text-xs leading-relaxed text-stone-dark/60 sm:px-7">
                          {contribution.imageCaption}
                        </figcaption>
                      )}
                    </figure>
                    <div className="flex flex-1 flex-col p-6 sm:p-7">
                      <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.2em] text-jade">
                        <MapPin aria-hidden="true" className="h-4 w-4 shrink-0" />
                        {contribution.location}
                      </p>
                      <h5 className="mt-4 font-serif text-3xl leading-tight">{contribution.title}</h5>
                      <p className="mt-4 flex-1 text-sm font-light leading-relaxed text-stone-dark/65 sm:text-base">
                        {contribution.description}
                      </p>

                      <div className="mt-8 border-t border-stone-dark/10 pt-6">
                        {content.paymentLinksEnabled &&
                        content.paymentProvider &&
                        contribution.paymentHref &&
                        contribution.amountLabel &&
                        contribution.recipientLabel ? (
                          <>
                            <p className="mb-4 text-sm font-semibold text-stone-dark">
                              {contribution.amountLabel} · aan {contribution.recipientLabel} · via {content.paymentProvider.name}
                            </p>
                            <a
                              href={contribution.paymentHref}
                              target="_blank"
                              rel="noopener noreferrer"
                              referrerPolicy="no-referrer"
                              aria-label={`${contribution.ctaLabel}, ${contribution.amountLabel}, via ${content.paymentProvider.name}; opent in een nieuw tabblad`}
                              className="inline-flex min-h-11 items-center gap-2 rounded-full bg-stone-dark px-5 py-3 text-[10px] font-bold uppercase tracking-[0.16em] text-cream outline-none transition-colors hover:bg-jade focus-visible:ring-2 focus-visible:ring-jade focus-visible:ring-offset-2 focus-visible:ring-offset-paper"
                            >
                              {contribution.ctaLabel}
                              <ExternalLink aria-hidden="true" className="h-3.5 w-3.5" />
                            </a>
                          </>
                        ) : (
                          <>
                            <button
                              type="button"
                              disabled
                              className="min-h-11 cursor-not-allowed rounded-full bg-stone-dark/10 px-5 py-3 text-[10px] font-bold uppercase tracking-[0.16em] text-stone-dark/45"
                            >
                              {contribution.ctaLabel}
                            </button>
                            <p className="mt-3 text-xs text-taupe">
                              {content.paymentUnavailableLabel}
                            </p>
                          </>
                        )}
                      </div>
                    </div>
                  </motion.li>
                ))}
              </ul>
            </section>
          ))}

          <details className="mx-auto mt-12 max-w-4xl rounded-2xl border border-olive/15 px-5 py-4 text-xs leading-relaxed text-stone-dark/70 sm:px-6">
            <summary className="min-h-11 cursor-pointer content-center font-semibold outline-none focus-visible:ring-2 focus-visible:ring-jade focus-visible:ring-offset-4 focus-visible:ring-offset-cream">
              Fotoverantwoording
            </summary>
            <ul className="mt-4 space-y-3">
              {giftPhotoCredits.map((credit) => (
                <li key={credit.id}>
                  {credit.generated ? credit.title : (
                    <a href={credit.sourceUrl} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2">
                      {credit.title}<span className="sr-only"> (opent in een nieuw tabblad)</span>
                    </a>
                  )}{' '}
                  — {credit.author} ·{' '}
                  {credit.generated ? credit.license : (
                    <a href={credit.licenseUrl} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2">
                      {credit.license}<span className="sr-only"> (opent in een nieuw tabblad)</span>
                    </a>
                  )}
                  <span className="block">{credit.changes}</span>
                </li>
              ))}
            </ul>
          </details>
        </div>

        <motion.div
          initial={initialReveal}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: '-80px' }}
          transition={revealTransition}
          className="mx-auto mt-24 max-w-3xl text-center"
        >
          <h3 className="text-4xl italic sm:text-5xl">{content.thanksHeading}</h3>
          <div className="mt-7 space-y-4 text-base font-light leading-relaxed text-stone-dark/70 sm:text-lg">
            {content.thanksText.map((paragraph) => (
              <p key={paragraph}>{paragraph}</p>
            ))}
          </div>
          <p className="mt-8 font-accent text-3xl italic text-jade">{content.signature}</p>
        </motion.div>
      </div>
    </section>
  );
}
