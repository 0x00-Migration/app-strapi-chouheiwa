'use strict';

const auth = ['admin::isAuthenticatedAdmin'];

module.exports = {
  admin: {
    type: 'admin',
    routes: [
      { method: 'GET', path: '/favorites', handler: 'favorites.list', config: { policies: auth } },
      { method: 'GET', path: '/favorites/status', handler: 'favorites.isFavorited', config: { policies: auth } },
      { method: 'POST', path: '/favorites/toggle', handler: 'favorites.toggle', config: { policies: auth } },

      { method: 'GET', path: '/notes', handler: 'notes.list', config: { policies: auth } },
      { method: 'POST', path: '/notes', handler: 'notes.add', config: { policies: auth } },
      { method: 'DELETE', path: '/notes/:id', handler: 'notes.remove', config: { policies: auth } },

      { method: 'GET', path: '/search', handler: 'search.search', config: { policies: auth } },

      { method: 'GET', path: '/trash', handler: 'trash.list', config: { policies: auth } },
      { method: 'POST', path: '/trash/:id/restore', handler: 'trash.restore', config: { policies: auth } },
      { method: 'DELETE', path: '/trash/:id', handler: 'trash.purge', config: { policies: auth } },
    ],
  },
};