"use client"

import { useEffect, useState } from "react"

async function copyText(value: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(value)
      return true
    }
  } catch {
    // Clipboard access may be denied even when the API is present.
  }

  // Plain HTTP panels may only have the selection-based browser command.
  const previous = document.activeElement
  const field = document.createElement("textarea")
  try {
    field.value = value
    field.readOnly = true
    field.style.cssText = "position:fixed;top:0;left:0;opacity:0;pointer-events:none"
    document.body.appendChild(field)
    field.select()
    return document.execCommand("copy")
  } catch {
    return false
  } finally {
    field.remove()
    if (previous instanceof HTMLElement) previous.focus({ preventScroll: true })
  }
}

export function useCopy(value: string) {
  const [result, setResult] = useState<boolean | null>(null)
  useEffect(() => {
    if (result === null) return
    const timer = setTimeout(() => setResult(null), result ? 1500 : 4000)
    return () => clearTimeout(timer)
  }, [result])

  async function copy() {
    setResult(null)
    setResult(await copyText(value))
  }

  return {
    copy,
    copied: result === true,
    failure: result === false && <span role="alert" className="text-xs text-danger">کپی نشد</span>,
  }
}
