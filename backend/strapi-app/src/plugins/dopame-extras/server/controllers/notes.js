'use strict';

module.exports = ({ strapi }) => ({
  async list(ctx) {
    const { uid, documentId } = ctx.query;
    ctx.body = await strapi.plugin('dopame-extras').service('notes').list(ctx, { uid, documentId });
  },
  async add(ctx) {
    const { uid, documentId, body } = ctx.request.body || {};
    ctx.body = await strapi.plugin('dopame-extras').service('notes').add(ctx, { uid, documentId, body });
  },
  async remove(ctx) {
    const { id } = ctx.params;
    ctx.body = await strapi.plugin('dopame-extras').service('notes').remove(ctx, { id });
  },
});