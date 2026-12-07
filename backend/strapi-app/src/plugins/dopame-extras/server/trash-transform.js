'use strict';

// Snapshot/restore helpers for the recycle bin. The snapshot keeps owned
// component data and reduces relations/media to references so a restore can
// re-link them through the document service (which resolves documentId/id).

const SYSTEM_FIELDS = new Set([
  'id',
  'documentId',
  'createdAt',
  'updatedAt',
  'publishedAt',
  'locale',
  'localizations',
  'createdBy',
  'updatedBy',
]);

// Populate owned components fully and relations/media as references only.
const buildPopulate = (strapi, uid) => {
  const schema = strapi.contentType(uid) || strapi.components[uid];
  if (!schema) return {};
  const populate = {};
  for (const [name, attr] of Object.entries(schema.attributes)) {
    if (attr.type === 'relation' || attr.type === 'media') {
      populate[name] = { fields: ['id', 'documentId'] };
    } else if (attr.type === 'component') {
      populate[name] = { populate: buildPopulate(strapi, attr.component) };
    } else if (attr.type === 'dynamiczone') {
      const on = {};
      for (const comp of attr.components || []) {
        on[comp] = { populate: buildPopulate(strapi, comp) };
      }
      populate[name] = { on };
    }
  }
  return populate;
};

const reduceRef = (value) => {
  if (value && typeof value === 'object') {
    if (value.documentId) return { documentId: value.documentId };
    if (value.id !== undefined) return { id: value.id };
    return null;
  }
  return value;
};

const cleanComponent = (strapi, compUid, value) => {
  if (!value || typeof value !== 'object') return value;
  const schema = strapi.components[compUid];
  if (!schema) return value;
  const out = {};
  for (const [name, attr] of Object.entries(schema.attributes)) {
    const v = value[name];
    if (v === undefined || v === null) continue;
    out[name] = transformValue(strapi, attr, v);
  }
  return out;
};

const transformValue = (strapi, attr, value) => {
  if (attr.type === 'relation' || attr.type === 'media') {
    return Array.isArray(value) ? value.map(reduceRef).filter(Boolean) : reduceRef(value);
  }
  if (attr.type === 'component') {
    const clean = (v) => cleanComponent(strapi, attr.component, v);
    return Array.isArray(value) ? value.map(clean) : clean(value);
  }
  if (attr.type === 'dynamiczone') {
    return (Array.isArray(value) ? value : []).map((item) => ({
      __component: item.__component,
      ...cleanComponent(strapi, item.__component, item),
    }));
  }
  return value;
};

// Reduce a populated snapshot to create-compatible data (schema attributes only).
const toCreateData = (strapi, uid, snapshot) => {
  const schema = strapi.contentType(uid);
  const out = {};
  for (const [name, attr] of Object.entries(schema.attributes)) {
    if (SYSTEM_FIELDS.has(name)) continue;
    const value = snapshot?.[name];
    if (value === undefined || value === null) continue;
    out[name] = transformValue(strapi, attr, value);
  }
  return out;
};

module.exports = { buildPopulate, toCreateData };