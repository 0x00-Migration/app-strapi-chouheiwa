'use strict';

const { errors } = require('@strapi/utils');
const { readableCollectionTypes, titleOf } = require('../utils');

const SEARCHABLE = new Set(['string', 'text', 'richtext', 'email', 'uid', 'enumeration']);
const PER_TYPE = 5;
const MAX_TOTAL = 50;
const MAX_TERM = 100;

module.exports = ({ strapi }) => ({
  async search(ctx, { q }) {
    const term = String(q ?? '').trim().slice(0, MAX_TERM);
    if (!term) return { groups: [], total: 0, term };
    const types = readableCollectionTypes(strapi, ctx);
    const groups = [];
    let total = 0;
    for (const uid of types) {
      if (total >= MAX_TOTAL) break;
      const schema = strapi.contentType(uid);
      const fields = Object.entries(schema.attributes)
        .filter(([, attr]) => SEARCHABLE.has(attr.type))
        .map(([name]) => name);
      if (!fields.length) continue;
      const filters = { $or: fields.map((f) => ({ [f]: { $containsi: term } })) };
      let docs = [];
      try {
        docs = await strapi.documents(uid).findMany({
          filters,
          pagination: { limit: PER_TYPE },
          orderBy: { updatedAt: 'desc' },
        });
      } catch (error) {
        strapi.log.warn(`[dopame-extras] search skipped ${uid}: ${error.message}`);
        continue;
      }
      if (!docs.length) continue;
      const items = docs.map((doc) => ({
        documentId: doc.documentId,
        title: titleOf(strapi, uid, doc),
      }));
      total += items.length;
      groups.push({
        uid,
        displayName: schema.info?.displayName || uid,
        items,
      });
    }
    return { groups, total, term };
  },
});