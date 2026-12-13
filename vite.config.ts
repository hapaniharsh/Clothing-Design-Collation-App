import { defineConfig } from 'vite';

export default defineConfig({
  build: {
    rollupOptions: {
      onwarn(warning, warn) {
        // React Router ships React Server Component directives in its browser entry modules.
        const moduleId=warning.id?.replaceAll('\\','/');
        if (warning.code==='MODULE_LEVEL_DIRECTIVE' && moduleId?.includes('/node_modules/react-router/') && warning.message.includes('"use client"')) return;
        warn(warning);
      },
    },
  },
});
