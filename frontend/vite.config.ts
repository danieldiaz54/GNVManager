import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react()],
  build: {
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            {
              name: 'vendor-react',
              test: /node_modules[\\/](react|react-dom|react-router|react-router-dom|scheduler)[\\/]/,
              priority: 20,
            },
            {
              name: 'vendor-ui',
              test: /node_modules[\\/](lucide-react|@radix-ui|react-day-picker|date-fns)[\\/]/,
              priority: 15,
            },
            {
              name: 'vendor-http',
              test: /node_modules[\\/](axios)[\\/]/,
              priority: 10,
            },
          ],
        },
      },
    },
  },
});
