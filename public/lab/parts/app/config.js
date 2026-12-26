// The product name lives here and only here. Change it and reload.
window.NSKO_CONFIG = {
  NAME: 'NSKO Parts',
  LINE: 'Describe it. Print it.',
  // The saved design the demo opens on, and the one the film shows.
  DEFAULT_PART: 'pipe_bracket',
  SITE: 'nskosolutions.co.uk',
  // Live mode (an AI writes the model script from any description) is OFF. It needs a business AI key,
  // which is kept on a server, never in this page. Until then the demo plays saved example runs.
  LIVE: {
    enabled: false,
    endpoint: '',      // e.g. 'https://api.<our-server>/parts/design' (our server holds the key)
    model: '',         // the AI model chosen when the key is bought
  },
}
