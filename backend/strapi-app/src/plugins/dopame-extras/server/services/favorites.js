'use strict';

const { errors } = require('@strapi/utils');
const { assertCan, can, isCollectionUid, isDocumentId, titleOf } = require('../utils');

const FAVORITE = 'plugin::dopame-extras.favorite';

module.exports = ({ strapi }) => ({
  async isFavorited(ctx, { uid, documentId }) {
    if (!isCollectionUid(uid) || !isDocumentId(documentId)) {
      throw new errors.ValidationError('Invalid content type or documentId.');
    }
    assertCan(strapi, ctx, uid, 'read');
    const user = ctx.state.user.id;
    const existing = await strapi.db
      .query(FAVORITE)
      .findOne({ where: { user, contentType: uid, entryDocumentId: documentId } });
    return { favorited: Boolean(existing) };
  },

  async toggle(ctx, { uid, documentId }) {
    if (!isCollectionUid(uid) || !isDocumentId(documentId)) {
      throw new errors.ValidationError('Invalid content type or documentId.');
    }
    assertCan(strapi, ctx, uid, 'read');
    const user = ctx.state.user.id;
    const existing = await strapi.db
      .query(FAVORITE)
      .findOne({ where: { user, contentType: uid, entryDocumentId: documentId } });
    if (existing) {
      await strapi.db.query(FAVORITE).delete({ where: { id: existing.id } });
      return { favorited: false };
    }
    const doc = await strapi.documents(uid).findOne({ documentId });
    if (!doc) throw new errors.NotFoundError();
    const title = titleOf(strapi, uid, doc);
    await strapi.db
      .query(FAVORITE)
      .create({ data: { user, contentType: uid, entryDocumentId: documentId, title } });
    return { favorited: true, title };
  },

  async list(ctx) {
    const user = ctx.state.user.id;
    const rows = await strapi.db
      .query(FAVORITE)
      .findMany({ where: { user }, orderBy: { createdAt: 'desc' } });
    const items = [];
    for (const row of rows) {
      if (!can(strapi, ctx, row.contentType, 'read')) continue;
      const doc = await strapi.documents(row.contentType)
        .findOne({ documentId: row.entryDocumentId })
        .catch(() => null);
      if (!doc) continue;
      items.push({
        id: row.id,
        uid: row.contentType,
        documentId: row.entryDocumentId,
        title: titleOf(strapi, row.contentType, doc),
        displayName: strapi.contentType(row.contentType)?.info?.displayName || row.contentType,
      });
    }
    return { items };
  },
});