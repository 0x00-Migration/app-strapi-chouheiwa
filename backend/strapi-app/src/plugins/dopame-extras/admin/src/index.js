import { Star, Trash, Search } from '@strapi/icons';

import FavoriteButton from './components/FavoriteButton';
import NotesButton from './components/NotesButton';

const PLUGIN_ID = 'dopame-extras';

const plugin = {
  register(app) {
    app.addMenuLink({
      to: `plugins/${PLUGIN_ID}/favorites`,
      icon: Star,
      intlLabel: { id: 'dopame-extras.menu.favorites', defaultMessage: 'Favorites' },
      permissions: [],
      Component: () => import('./pages/FavoritesPage').then((mod) => ({ default: mod.FavoritesPage })),
      position: 5,
    });
    app.addMenuLink({
      to: `plugins/${PLUGIN_ID}/trash`,
      icon: Trash,
      intlLabel: { id: 'dopame-extras.menu.trash', defaultMessage: 'Trash' },
      permissions: [],
      Component: () => import('./pages/TrashPage').then((mod) => ({ default: mod.TrashPage })),
      position: 6,
    });
    app.addMenuLink({
      to: `plugins/${PLUGIN_ID}/search`,
      icon: Search,
      intlLabel: { id: 'dopame-extras.menu.search', defaultMessage: 'Search' },
      permissions: [],
      Component: () => import('./pages/SearchPage').then((mod) => ({ default: mod.SearchPage })),
      position: 7,
    });

    app.widgets.register([
      {
        icon: Star,
        title: { id: 'dopame-extras.widget.favorites.title', defaultMessage: 'Favorites' },
        component: async () => {
          const { FavoritesWidget } = await import('./components/FavoritesWidget');
          return FavoritesWidget;
        },
        pluginId: PLUGIN_ID,
        id: 'dopame-favorites',
        link: {
          label: { id: 'dopame-extras.widget.favorites.link', defaultMessage: 'See all favorites' },
          href: `plugins/${PLUGIN_ID}/favorites`,
        },
        permissions: [{ action: 'plugin::content-manager.explorer.read' }],
      },
    ]);

    const cm = app.getPlugin('content-manager');
    if (cm && typeof cm.injectComponent === 'function') {
      cm.injectComponent('editView', 'right-links', {
        name: 'dopame-favorite-toggle',
        Component: FavoriteButton,
      });
      cm.injectComponent('editView', 'right-links', {
        name: 'dopame-notes',
        Component: NotesButton,
      });
    }
  },
  bootstrap() {},
  async registerTrads({ locales }) {
    return locales.map((locale) => ({ data: {}, locale }));
  },
};

export default plugin;