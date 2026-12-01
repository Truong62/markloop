import { QueryClientProvider } from '@tanstack/react-query'
import { createRoot } from 'react-dom/client'
import { RouterProvider } from 'react-router'
import { Toaster } from './components/ui/sonner.tsx'
import { AuthProvider } from './contexts/auth-context.tsx'
import { ThemeProvider } from './contexts/theme-provider.tsx'
import './i18n'
import './index.css'
import { queryClient } from './lib/query-client.ts'
import router from './routes'

createRoot(document.getElementById('root')!).render(
  <ThemeProvider defaultTheme="dark" storageKey="vite-ui-theme">
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <RouterProvider router={router} />
      </AuthProvider>
      <Toaster richColors position="top-right" />
    </QueryClientProvider>
  </ThemeProvider>,
)
