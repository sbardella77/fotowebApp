'use client'

import { useEffect } from 'react'

/**
 * Scroll-triggered entrance animations.
 *
 * 1. Every element with `.reveal` gets `.revealed` once it scrolls into view
 *    (see the `.reveal` rules in app/globals.css). Each element is observed
 *    once and released after its first reveal; nothing un-reveals.
 * 2. Inside `.editorial-page`, the blocks of every section except the hero
 *    are tagged automatically: grids and lists reveal child by child with a
 *    short stagger, other blocks reveal as a whole. Only blocks that start
 *    below the fold are tagged, so nothing already on screen flickers.
 *
 * `prefers-reduced-motion: reduce` shows everything at once (CSS).
 *
 * @param {{ threshold?: number, rootMarginPx?: number, key?: unknown }} options
 *   `key` re-runs the setup (e.g. the pathname after a client navigation).
 */
export function useScrollReveal({ threshold = 0.1, rootMarginPx = 40, key } = {}) {
  useEffect(() => {
    if (typeof window === 'undefined' || typeof IntersectionObserver === 'undefined') return undefined

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('revealed')
            observer.unobserve(entry.target)
          }
        })
      },
      { threshold, rootMargin: `0px 0px -${rootMarginPx}px 0px` }
    )

    const frame = window.requestAnimationFrame(() => {
      autoTagEditorialSections()
      document.querySelectorAll('.reveal:not(.revealed)').forEach((el) => observer.observe(el))
    })

    return () => {
      window.cancelAnimationFrame(frame)
      observer.disconnect()
    }
  }, [threshold, rootMarginPx, key])
}

const STAGGER_MS = 90
const STAGGER_MAX_MS = 450

function isBelowFold(el) {
  return el.getBoundingClientRect().top > window.innerHeight
}

function canTag(el) {
  return (
    el instanceof HTMLElement &&
    !el.classList.contains('reveal') &&
    !el.closest('.reveal, [data-reveal-skip]') &&
    !el.querySelector('.reveal') &&
    isBelowFold(el)
  )
}

function tag(el, delayMs = 0) {
  if (!canTag(el)) return
  el.classList.add('reveal')
  if (delayMs && !el.style.transitionDelay) el.style.transitionDelay = `${delayMs}ms`
}

/** Tags the blocks of each non-hero section of an `.editorial-page`. */
export function autoTagEditorialSections(root = document) {
  root.querySelectorAll('.editorial-page section:not(#main-content)').forEach((section) => {
    const container = section.querySelector(':scope > .container') || section
    Array.from(container.children).forEach((block) => {
      const groups = block.matches('.grid, ol, ul')
        ? [block]
        : Array.from(block.querySelectorAll('.grid, ol, ul')).filter((g) => g.children.length >= 2)
      if (groups.length === 0) {
        tag(block)
        return
      }
      // Heading/intro elements next to the grid reveal first, then the items.
      Array.from(block.children).forEach((child) => {
        if (!groups.some((g) => g === child || child.contains(g))) tag(child)
      })
      groups.forEach((group) => {
        Array.from(group.children).forEach((item, i) => tag(item, Math.min(i * STAGGER_MS, STAGGER_MAX_MS)))
      })
    })
  })
}
