'use strict';

module.exports = ({ strapi }) => ({
  async list(ctx) {
    ctx.body = await strapi.plugin('dopame-extras').service('trash').list(ctx);
  },
  async restore(ctx) {
    const { id } = ctx.params;
    ctx.body = await strapi.plugin('dopame-extras').service('trash').restore(ctx, { id });
  },
  async purge(ctx) {
    const { id } = ctx.params;
    ctx.body = await strapi.plugin('dopame-extras').service('trash').purge(ctx, { id });
  },
});