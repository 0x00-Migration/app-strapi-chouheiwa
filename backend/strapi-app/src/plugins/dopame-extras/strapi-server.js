'use strict';

const favorite = require('./server/content-types/favorite/schema.json');
const trashItem = require('./server/content-types/trash-item/schema.json');
const note = require('./server/content-types/note/schema.json');
const trashOnDelete = require('./server/middlewares/trash-on-delete');

module.exports = {
  register() {},
  bootstrap({ strapi }) {
    // Capture deletions of user collection types into the recycle bin.
    strapi.documents.use(trashOnDelete({ strapi }));
  },
  contentTypes: {
    favorite: { schema: favorite },
    'trash-item': { schema: trashItem },
    note: { schema: note },
  },
  routes: require('./server/routes'),
  controllers: {
    favorites: require('./server/controllers/favorites'),
    notes: require('./server/controllers/notes'),
    search: require('./server/controllers/search'),
    trash: require('./server/controllers/trash'),
  },
  services: {
    favorites: require('./server/services/favorites'),
    notes: require('./server/services/notes'),
    search: require('./server/services/search'),
    trash: require('./server/services/trash'),
  },
};