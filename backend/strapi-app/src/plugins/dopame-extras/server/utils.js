'use strict';

// Shared helpers for the dopame-extras server. Permission checks reuse the
// content-manager permission-checker so the plugin never widens what the
// logged-in admin may read/create/update/delete on a given content type.

const { errors } = require('@strapi/utils');

const COLLECTION_UID = /^api::[a-z][a-z0-9]*(?:-[a-z0-9]+)*\.[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/;
const DOCUMENT_ID = /^[A-Za-z0-9]{1,64}$/;

const isCollectionUid = (uid) => typeof uid === 'string' && COLLECTION_UID.test(uid);
const isDocumentId = (value) => typeof value === 'string' && DOCUMENT_ID.test(value);

const getChecker = (strapi, ctx, uid) =>
  strapi.plugin('content-manager').service('permission-checker').create({
    userAbility: ctx.state.userAbility,
    model: uid,
  });

// Throws 403 when the current admin lacks `action` on the content type.
const assertCan = (strapi, ctx, uid, action) => {
  const checker = getChecker(strapi, ctx, uid);
  if (checker.cannot[action]()) {
    throw new errors.ForbiddenError();
  }
  return checker;
};

const can = (strapi, ctx, uid, action) => {
  try {
    return getChecker(strapi, ctx, uid).can[action]();
  } catch {
    return false;
  }
};

// The content-manager main field is the human title shown in list views.
const mainFieldOf = (strapi, uid) => {
  const schema = strapi.contentType(uid);
  const configured = schema?.config?.get?.('mainField') ?? schema?.mainField;
  if (configured && schema.attributes[configured]) return configured;
  for (const candidate of ['title', 'name', 'label', 'subject']) {
    if (schema.attributes[candidate]) return candidate;
  }
  const firstString = Object.entries(schema.attributes).find(
    ([, attr]) => attr.type === 'string' || attr.type === 'text'
  );
  return firstString ? firstString[0] : 'documentId';
};

const titleOf = (strapi, uid, doc) => {
  if (!doc) return '';
  const field = mainFieldOf(strapi, uid);
  const value = doc[field];
  if (typeof value === 'string' && value.trim()) return value.slice(0, 200);
  return String(doc.documentId ?? '');
};

// All collection types the current admin can read (used by search & lists).
const readableCollectionTypes = (strapi, ctx) =>
  Object.keys(strapi.contentTypes).filter(
    (uid) =>
      isCollectionUid(uid) &&
      strapi.contentTypes[uid].kind === 'collectionType' &&
      can(strapi, ctx, uid, 'read')
  );

module.exports = {
  COLLECTION_UID,
  DOCUMENT_ID,
  isCollectionUid,
  isDocumentId,
  getChecker,
  assertCan,
  can,
  mainFieldOf,
  titleOf,
  readableCollectionTypes,
};