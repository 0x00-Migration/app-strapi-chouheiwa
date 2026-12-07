const allowedMediaTypes = [
  'image/*',
  'video/*',
  'audio/*',
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.*',
  'text/plain',
  'text/csv',
];

const deniedTypes = [
  'image/svg+xml',
  'application/vnd.microsoft.portable-executable',
  'application/x-msdownload',
  'application/x-msdos-program',
  'application/x-executable',
  'application/x-dosexec',
  'application/x-sh',
  'text/x-shellscript',
  'application/x-mach-binary',
];

module.exports = () => ({
  documentation: {
    enabled: true,
    config: {
      // The desktop webview opens Swagger in the application's window rather
      // than a browser tab. Keep a real link back to the authenticated Admin UI.
      externalDocs: {
        description: 'Return to Strapi Admin',
        url: 'http://acde.local/admin',
      },
    },
  },
  'users-permissions': {
    config: {
      jwtManagement: 'refresh',
      sessions: {
        httpOnly: true,
      },
    },
  },
  upload: {
    config: {
      provider: 'local',
      security: {
        allowedTypes: allowedMediaTypes,
        deniedTypes,
      },
    },
  },
  // DopameOS extras: favorites, recycle bin, global search and entry notes.
  // A local plugin (official extension point); no upstream business JS changed.
  'dopame-extras': {
    enabled: true,
    resolve: './src/plugins/dopame-extras',
  },
});
