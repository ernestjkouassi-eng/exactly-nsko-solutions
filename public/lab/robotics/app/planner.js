/*
 * NSKO Robotics: the command step.
 *
 * In the open source robot stack, a paid AI model reads the sentence and calls
 * the robot's skills (go to a named place, explore, stop). This demo runs with
 * no key and no network, so the sentence is matched against a fixed list of
 * places and actions here. "Walk to the door and look around" is the saved
 * example run; other simple commands work the same way.
 */
;(function (root) {
  'use strict'
  const PLACES = {
    door: ['door', 'doorway', 'exit', 'way out', 'hall'],
    window: ['window', 'windows', 'glass'],
    sofa: ['sofa', 'couch', 'settee', 'lounge'],
    table: ['table', 'desk', 'dining', 'chairs'],
    shelves: ['shelves', 'shelf', 'bookcase', 'bookshelf', 'books', 'storage'],
    dock: ['dock', 'charger', 'charge', 'base', 'home', 'back', 'start'],
  }
  const LOOK = ['look around', 'look about', 'scan', 'check the room', 'check around', 'have a look', 'look']
  const NAMES = { door: 'the door', window: 'the window', sofa: 'the sofa', table: 'the table', shelves: 'the shelves', dock: 'the dock' }

  function clauses(text) {
    return text.toLowerCase().replace(/[.!?]/g, ' ').split(/\s*(?:,|\band then\b|\bthen\b|\band\b|;)\s*/).map((s) => s.trim()).filter(Boolean)
  }

  /** text -> { steps: [{ kind: 'go' | 'look', place?, label, call }], understood, unknown[] } */
  function plan(text) {
    text = String(text || '').slice(0, 140)
    const steps = [], unknown = []
    for (const c of clauses(text)) {
      let hit = false
      for (const [place, words] of Object.entries(PLACES)) {
        if (words.some((w) => new RegExp('\\b' + w + '\\b').test(c))) {
          steps.push({ kind: 'go', place, label: `Walk to ${NAMES[place]}`, call: `go_to("${place}")` })
          hit = true
          break
        }
      }
      if (!hit && /\bturn around\b/.test(c)) { steps.push({ kind: 'turn', label: 'Turn around', call: 'turn(180)' }); hit = true }
      if (LOOK.some((w) => c.includes(w))) { steps.push({ kind: 'look', label: 'Look around', call: 'look_around()' }); hit = true }
      if (!hit && /\b(stop|stay|sit|wait)\b/.test(c)) { steps.push({ kind: 'stop', label: 'Stop and wait', call: 'stop()' }); hit = true }
      if (!hit) unknown.push(c)
    }
    const understood = steps.map((s) => s.label.toLowerCase()).join(', then ')
    return { steps, unknown, understood: understood ? understood[0].toUpperCase() + understood.slice(1) : '' }
  }

  root.NSKOCommand = { plan, PLACES: Object.keys(PLACES), NAMES }
})(typeof globalThis !== 'undefined' ? globalThis : window)
