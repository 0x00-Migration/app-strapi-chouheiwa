'use strict';

module.exports = ({ strapi }) => ({
  async search(ctx) {
    const { q } = ctx.query;
    ctx.body = await strapi.plugin('dopame-extras').service('search').search(ctx, { q });
  },
});