import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
import { config } from '@/core/config'
import { searchPlaces, type Place } from '@/core/data/nominatim'
import { describeError } from '@/core/data/route-loader'

/** The place search field. Nominatim is asked on submit only, never while typing. Arrow keys move through the matches. */
export function usePlaceSearch(onChoose: (place: Place) => void) {
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState('')
  const [results, setResults] = useState<Place[] | null>(null)
  const [resultsOpen, setResultsOpen] = useState(false)
  const [activeIndex, setActiveIndex] = useState(-1)
  const searchRef = useRef<HTMLDivElement>(null)
  const searchCount = useRef(0)
  const listOpen = resultsOpen && results !== null

  // A click anywhere outside the search field closes its results.
  useEffect(() => {
    const closeOnOutsideClick = (event: PointerEvent) => {
      if (!searchRef.current?.contains(event.target as Node)) setResultsOpen(false)
    }
    document.addEventListener('pointerdown', closeOnOutsideClick)
    return () => document.removeEventListener('pointerdown', closeOnOutsideClick)
  }, [])

  // Moves the map to a place from the results and closes the list.
  const choose = (place: Place) => {
    setResultsOpen(false)
    setActiveIndex(-1)
    onChoose(place)
    setStatus(place.name)
  }

  const onQueryChange = (value: string) => {
    setQuery(value)
    setResultsOpen(false)
  }

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault()
    const text = query.trim()
    if (!text) return
    const request = ++searchCount.current
    setResultsOpen(true)
    setResults(null)
    setActiveIndex(-1)
    setStatus('Searching…')
    try {
      const places = await searchPlaces(text, config.nominatimUrl)
      if (request !== searchCount.current) return
      setResults(places)
      setStatus('')
    } catch (error) {
      if (request !== searchCount.current) return
      console.error('Place search failed:', error)
      setResultsOpen(false)
      setStatus(`Search failed: ${describeError(error)}.`)
    }
  }

  // Arrow keys move through the results, Enter picks the highlighted one, Esc closes the list.
  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Escape' && listOpen) {
      event.preventDefault()
      setResultsOpen(false)
      return
    }
    if (!listOpen || !results?.length) return
    if (event.key === 'ArrowDown') {
      event.preventDefault()
      setActiveIndex((index) => (index + 1) % results.length)
    } else if (event.key === 'ArrowUp') {
      event.preventDefault()
      setActiveIndex((index) => (index <= 0 ? results.length - 1 : index - 1))
    } else if (event.key === 'Enter' && activeIndex >= 0) {
      event.preventDefault()
      choose(results[activeIndex])
    }
  }

  return { query, status, results, listOpen, activeIndex, setActiveIndex, searchRef, onQueryChange, onSubmit, onKeyDown, choose }
}

export type PlaceSearch = ReturnType<typeof usePlaceSearch>
