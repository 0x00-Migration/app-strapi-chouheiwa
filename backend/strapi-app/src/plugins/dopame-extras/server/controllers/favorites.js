'use strict';

module.exports = ({ strapi }) => ({
  async isFavorited(ctx) {
    const { uid, documentId } = ctx.query;
    ctx.body = await strapi.plugin('dopame-extras').service('favorites').isFavorited(ctx, { uid, documentId });
  },
  async toggle(ctx) {
    const { uid, documentId } = ctx.request.body || {};
    ctx.body = await strapi.plugin('dopame-extras').service('favorites').toggle(ctx, { uid, documentId });
  },
  async list(ctx) {
    ctx.body = await strapi.plugin('dopame-extras').service('favorites').list(ctx);
  },
});