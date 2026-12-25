/** "Who is playing?": the guest taps their own face among the people the camera sees. */
import { useEffect, useRef, useState } from 'react'

import type { PlayerChoice } from '../../shared/api/client'
import styles from './PlayerPickerOverlay.module.css'

interface Props {
  people: PlayerChoice[]
  timeoutSeconds: number
  /** `guessed`: nobody answered in time, so the pre-selected face was used. */
  onDone: (players: string[], guessed: boolean) => void
}

export function PlayerPickerOverlay({ people, timeoutSeconds, onDone }: Props) {
  // The pre-selected person comes first, so a long list never hides them.
  const [ordered] = useState(() =>
    [...people].sort((a, b) => Number(b.closest) - Number(a.closest)),
  )
  const [picked, setPicked] = useState<string[]>(() => (ordered[0] ? [ordered[0].id] : []))
  const [left, setLeft] = useState(timeoutSeconds)
  const [answered, setAnswered] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  const go = useRef<HTMLButtonElement>(null)
  const finished = useRef(false)

  const finish = (players: string[], guessed: boolean) => {
    if (finished.current) return
    finished.current = true
    onDone(players, guessed)
  }

  useEffect(() => {
    go.current?.focus()
  }, [])

  useEffect(() => {
    if (left <= 0) {
      finish(picked, !answered)
      return undefined
    }
    const timer = window.setTimeout(() => setLeft((n) => n - 1), 1000)
    return () => window.clearTimeout(timer)
  })

  const toggle = (id: string) => {
    setAnswered(true)
    // A booth must never stay stuck: a tap gives the full time again instead of stopping it.
    setLeft(timeoutSeconds)
    setPicked((now) => (now.includes(id) ? now.filter((p) => p !== id) : [...now, id]))
  }

  return (
    <div
      className={styles.backdrop}
      onKeyDown={(event) => {
        if (event.key === 'Escape') {
          event.preventDefault()
          finish([], false)
          return
        }
        if (event.key !== 'Tab' || !box.current) return
        const focusable = box.current.querySelectorAll<HTMLButtonElement>('button:not([disabled])')
        const edge = focusable[event.shiftKey ? 0 : focusable.length - 1]
        if (document.activeElement === edge) {
          event.preventDefault()
          focusable[event.shiftKey ? focusable.length - 1 : 0]?.focus()
        }
      }}
    >
      <div
        ref={box}
        role="dialog"
        aria-modal="true"
        aria-labelledby="pb-picker-title"
        className={styles.card}
      >
        <h2 id="pb-picker-title" className={styles.title}>
          ใครเป็นคนเล่น? · Who is playing?
        </h2>
        <p className={styles.text}>แตะหน้าของคุณ เลือกได้หลายคน · Tap your face, one or more</p>
        <div className={styles.grid}>
          {ordered.map((person) => (
            <button
              key={person.id}
              type="button"
              className={styles.person}
              aria-pressed={picked.includes(person.id)}
              onClick={() => toggle(person.id)}
            >
              {person.photo ? (
                <img className={styles.face} src={person.photo} alt="" />
              ) : (
                <span className={styles.face} aria-hidden="true">
                  ?
                </span>
              )}
              <span>{person.codename || 'ผู้เล่น · Player'}</span>
            </button>
          ))}
        </div>
        <p className={styles.count} role="timer">
          เริ่มเองใน {left} วินาที · Starts in {left} s
        </p>
        <div className={styles.actions}>
          <button
            ref={go}
            type="button"
            className={styles.primary}
            disabled={picked.length === 0}
            onClick={() => finish(picked, false)}
          >
            เริ่ม · Start
          </button>
          <button type="button" className={styles.secondary} onClick={() => finish([], false)}>
            ไม่ใช่ฉัน / ข้าม · Skip
          </button>
        </div>
      </div>
    </div>
  )
}
