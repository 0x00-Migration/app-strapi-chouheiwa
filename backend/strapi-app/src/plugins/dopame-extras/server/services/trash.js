'use strict';

const { errors } = require('@strapi/utils');
const { assertCan, can } = require('../utils');
const { toCreateData } = require('../trash-transform');

const TRASH = 'plugin::dopame-extras.trash-item';

module.exports = ({ strapi }) => ({
  async list(ctx) {
    const rows = await strapi.db.query(TRASH).findMany({ orderBy: { deletedAt: 'desc' } });
    const items = [];
    for (const row of rows) {
      if (!can(strapi, ctx, row.contentType, 'read')) continue;
      const schema = strapi.contentType(row.contentType);
      items.push({
        id: row.id,
        uid: row.contentType,
        documentId: row.entryDocumentId,
        title: row.title,
        displayName: schema?.info?.displayName || row.contentType,
        deletedAt: row.deletedAt,
        deletedByName: row.deletedByName,
        canRestore: can(strapi, ctx, row.contentType, 'create'),
        canPurge: can(strapi, ctx, row.contentType, 'delete'),
      });
    }
    return { items };
  },

  async restore(ctx, { id }) {
    const numeric = Number(id);
    if (!Number.isInteger(numeric)) throw new errors.ValidationError('Invalid trash id.');
    const row = await strapi.db.query(TRASH).findOne({ where: { id: numeric } });
    if (!row) throw new errors.NotFoundError();
    assertCan(strapi, ctx, row.contentType, 'read');
    assertCan(strapi, ctx, row.contentType, 'create');
    const data = toCreateData(strapi, row.contentType, row.data);
    // Restore as a draft only: publishing stays an explicit, separate decision.
    const created = await strapi.documents(row.contentType).create({ data, status: 'draft' });
    await strapi.db.query(TRASH).delete({ where: { id: numeric } });
    return { uid: row.contentType, documentId: created.documentId };
  },

  async purge(ctx, { id }) {
    const numeric = Number(id);
    if (!Number.isInteger(numeric)) throw new errors.ValidationError('Invalid trash id.');
    const row = await strapi.db.query(TRASH).findOne({ where: { id: numeric } });
    if (!row) throw new errors.NotFoundError();
    assertCan(strapi, ctx, row.contentType, 'delete');
    await strapi.db.query(TRASH).delete({ where: { id: numeric } });
    return { purged: true };
  },
});