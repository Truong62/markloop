import { AppShell } from '@/components/app-shell'
import { UpgradeProvider } from '@/contexts/upgrade-context'

function App() {
  return (
    <UpgradeProvider>
      <AppShell />
    </UpgradeProvider>
  )
}

export default App
