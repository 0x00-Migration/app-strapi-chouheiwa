'use strict';

const { errors } = require('@strapi/utils');
const { assertCan, can, isCollectionUid, isDocumentId } = require('../utils');

const NOTE = 'plugin::dopame-extras.note';
const MAX_BODY = 2000;

const authorNameOf = (user) =>
  [user.firstname, user.lastname].filter(Boolean).join(' ') || user.username || user.email || 'Admin';

module.exports = ({ strapi }) => ({
  async list(ctx, { uid, documentId }) {
    if (!isCollectionUid(uid) || !isDocumentId(documentId)) {
      throw new errors.ValidationError('Invalid content type or documentId.');
    }
    assertCan(strapi, ctx, uid, 'read');
    const rows = await strapi.db
      .query(NOTE)
      .findMany({ where: { contentType: uid, entryDocumentId: documentId }, orderBy: { createdAt: 'asc' } });
    return {
      items: rows.map((r) => ({
        id: r.id,
        author: r.author,
        authorName: r.authorName,
        body: r.body,
        createdAt: r.createdAt,
        mine: r.author === ctx.state.user.id,
      })),
    };
  },

  async add(ctx, { uid, documentId, body }) {
    if (!isCollectionUid(uid) || !isDocumentId(documentId)) {
      throw new errors.ValidationError('Invalid content type or documentId.');
    }
    assertCan(strapi, ctx, uid, 'read');
    const text = String(body ?? '').trim();
    if (!text || text.length > MAX_BODY) {
      throw new errors.ValidationError(`Note must be 1-${MAX_BODY} characters.`);
    }
    const doc = await strapi.documents(uid).findOne({ documentId });
    if (!doc) throw new errors.NotFoundError();
    const user = ctx.state.user;
    const authorName = authorNameOf(user);
    const created = await strapi.db.query(NOTE).create({
      data: { contentType: uid, entryDocumentId: documentId, author: user.id, authorName, body: text },
    });
    return {
      id: created.id,
      author: created.author,
      authorName,
      body: text,
      createdAt: created.createdAt,
      mine: true,
    };
  },

  async remove(ctx, { id }) {
    const numeric = Number(id);
    if (!Number.isInteger(numeric)) throw new errors.ValidationError('Invalid note id.');
    const row = await strapi.db.query(NOTE).findOne({ where: { id: numeric } });
    if (!row) throw new errors.NotFoundError();
    assertCan(strapi, ctx, row.contentType, 'read');
    // Authors delete their own note; editors (update permission) may moderate any.
    if (row.author !== ctx.state.user.id && !can(strapi, ctx, row.contentType, 'update')) {
      throw new errors.ForbiddenError();
    }
    await strapi.db.query(NOTE).delete({ where: { id: numeric } });
    return { deleted: true };
  },
});