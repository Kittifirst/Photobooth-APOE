import type { CSSProperties } from 'react'

import styles from './BoothFooter.module.css'

export type FooterMark = {
  mode: 'text' | 'image' | 'none'
  text: string
  image_url: string | null
  height_pct: number
}

/** Largest share of the screen height the mark may take (the band under the raised controls). */
export const FOOTER_BAND_PCT = 16

/**
 * The client's mark in the band at the bottom of every booth screen: its words drawn as a
 * wordmark, or its own picture fitted inside the band (never cropped or stretched), or nothing.
 * Each Event Profile chooses it, so every client gets its own.
 */
export function BoothFooter({ footer }: { footer: FooterMark | undefined }) {
  if (!footer || footer.mode === 'none') return null
  const height = Math.min(Math.max(footer.height_pct, 1), FOOTER_BAND_PCT)
  const style = { '--pb-footer-h': String(height) } as CSSProperties
  if (footer.mode === 'image' && footer.image_url) {
    return (
      <div className={styles.footer} style={style} data-testid="booth-footer">
        <img className={styles.image} src={footer.image_url} alt={footer.text || 'Event logo'} />
      </div>
    )
  }
  if (!footer.text.trim()) return null
  return (
    <div className={styles.footer} style={style} data-testid="booth-footer">
      <Wordmark text={footer.text} />
    </div>
  )
}

/**
 * The words as a quiet wordmark: a short leading word ("a", "the") set small and italic, the
 * rest in capitals with wide spacing, between two fine rules.
 */
export function Wordmark({ text }: { text: string }) {
  const words = text.trim().split(/\s+/)
  const first = words[0] ?? ''
  const lead = words.length > 1 && first.length <= 3 ? first : null
  const rest = (lead ? words.slice(1) : words).join(' ')
  return (
    <span className={styles.wordmark} aria-label={text.trim()}>
      <span className={styles.rule} aria-hidden="true" />
      <span className={styles.words} aria-hidden="true">
        {lead && <span className={styles.lead}>{lead}</span>}
        <span className={styles.main}>{rest}</span>
      </span>
      <span className={styles.rule} aria-hidden="true" />
    </span>
  )
}
