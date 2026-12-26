// The product name lives here and only here. Change it and reload.
window.NSKO_CONFIG = {
  NAME: 'NSKO Land',
  LINE: 'Ask the ground.',
  // The saved question the demo opens on, and the one the film shows.
  DEFAULT_QUESTION: 'conselice',
  SITE: 'nskosolutions.co.uk',
  // Live mode (ask about any place and date) is OFF. It needs two things on OUR server, never in this page:
  //   1. a business AI key (Anthropic API) for the part that reads the question and picks the place and dates;
  //   2. a satellite data service (a free public Sentinel-2 catalogue, or a paid one for heavy use).
  // The measuring itself (clouds, water, before/after rule) runs on our server with open models and needs no key.
  // Until then the demo plays saved example runs made on real Copernicus Sentinel-2 images.
  LIVE: {
    enabled: false,
    endpoint: '',      // e.g. 'https://api.<our-server>/land/ask' (our server holds the key)
    model: '',         // the AI model chosen when the business key is bought
  },
}
