module.exports = ({ env }) => ({
  host: env('HOST', '127.0.0.1'),
  url: env('STRAPI_PUBLIC_URL', ''),
  ...(process.env.ACDE_APP_DATA ? { logger: { updates: { enabled: false } } } : {}),
  port: env.int('PORT', 1337),
  app: {
    keys: env.array('APP_KEYS'),
  },
  webhooks: {
    populateRelations: env.bool('WEBHOOKS_POPULATE_RELATIONS', false),
  },
});
