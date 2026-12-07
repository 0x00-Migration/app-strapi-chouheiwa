'use strict';

// Recycle-bin capture: before an api:: collection-type document is permanently
// deleted, snapshot it into the trash store so it can be restored later. This
// uses the official document-service middleware hook and never blocks or
// alters the delete itself; a snapshot failure degrades to upstream behaviour.

const { isCollectionUid, titleOf } = require('../utils');
const { buildPopulate } = require('../trash-transform');

const TRASH = 'plugin::dopame-extras.trash-item';

const authorNameOf = (user) =>
  [user.firstname, user.lastname].filter(Boolean).join(' ') || user.username || user.email || 'Admin';

module.exports = ({ strapi }) => {
  const middleware = async (ctx, next) => {
    if (ctx.action !== 'delete') return next();
    const uid = ctx.uid;
    if (!isCollectionUid(uid)) return next();
    const schema = strapi.contentType(uid);
    if (!schema || schema.kind !== 'collectionType') return next();
    const documentId = ctx.params && ctx.params.documentId;
    if (!documentId) return next();

    try {
      const populate = buildPopulate(strapi, uid);
      const doc = await strapi.documents(uid).findOne({ documentId, populate });
      if (doc) {
        const user = strapi.requestContext && strapi.requestContext.get()?.state?.user;
        await strapi.db.query(TRASH).create({
          data: {
            contentType: uid,
            entryDocumentId: documentId,
            title: titleOf(strapi, uid, doc),
            data: doc,
            deletedBy: user ? user.id : null,
            deletedByName: user ? authorNameOf(user) : null,
            deletedAt: new Date(),
          },
        });
      }
    } catch (error) {
      strapi.log.warn(`[dopame-extras] trash snapshot skipped for ${uid}: ${error.message}`);
    }
    return next();
  };
  return middleware;
};