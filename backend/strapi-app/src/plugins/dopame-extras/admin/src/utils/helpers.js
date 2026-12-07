export const editViewLink = (uid, documentId) =>
  `/content-manager/collection-types/${encodeURIComponent(uid)}/${encodeURIComponent(documentId)}`;

export const apiPath = (suffix) => `/dopame-extras${suffix}`;

export const query = (params) =>
  Object.entries(params)
    .filter(([, v]) => v !== undefined && v !== null && v !== '')
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`)
    .join('&');