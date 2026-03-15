import { useState, useEffect, useCallback } from 'react'
import Sidebar from './components/Sidebar'
import TopBar from './components/TopBar'
import Overview from './components/Overview'
import Topology from './components/Topology'
import Reconciliation from './components/Reconciliation'
import Timeline from './components/Timeline'
import Policies from './components/Policies'
import Changes from './components/Changes'
import { listApps, listEnvs } from './services/api'

export default function App() {
  const [activeView, setActiveView] = useState('overview')
  const [apps, setApps] = useState([])
  const [envs, setEnvs] = useState([])
  const [selectedApp, setSelectedApp] = useState('')
  const [selectedEnv, setSelectedEnv] = useState('')

  // Load app list on mount
  useEffect(() => {
    listApps()
      .then(setApps)
      .catch(() => setApps([]))
  }, [])

  // Load env list when app changes
  useEffect(() => {
    if (!selectedApp) {
      setEnvs([])
      setSelectedEnv('')
      return
    }
    listEnvs(selectedApp)
      .then(list => {
        setEnvs(list)
        setSelectedEnv(list.length === 1 ? list[0] : '')
      })
      .catch(() => setEnvs([]))
  }, [selectedApp])

  // Auto-select first app
  useEffect(() => {
    if (apps.length > 0 && !selectedApp) {
      setSelectedApp(apps[0])
    }
  }, [apps])

  const handleAppChange = useCallback((app) => {
    setSelectedApp(app)
    setSelectedEnv('')
  }, [])

  const ready = selectedApp && selectedEnv

  const renderView = () => {
    // Changes view only needs app, not env
    if (activeView === 'changes') {
      if (!selectedApp) {
        return (
          <div className="flex-1 flex items-center justify-center text-gray-500 text-sm">
            请选择应用以查看变更管理
          </div>
        )
      }
      return <Changes app={selectedApp} />
    }

    if (!ready) {
      return (
        <div className="flex-1 flex items-center justify-center text-gray-500 text-sm">
          请选择应用和环境以查看运维状态
        </div>
      )
    }

    const props = { app: selectedApp, env: selectedEnv, onNavigate: setActiveView }

    switch (activeView) {
      case 'overview':
        return <Overview {...props} />
      case 'topology':
        return <Topology {...props} />
      case 'reconciliation':
        return <Reconciliation {...props} />
      case 'timeline':
        return <Timeline {...props} />
      case 'policies':
        return <Policies {...props} />
      default:
        return null
    }
  }

  return (
    <div className="flex h-full">
      <Sidebar activeView={activeView} onViewChange={setActiveView} />
      <div className="flex-1 flex flex-col min-w-0">
        <TopBar
          activeView={activeView}
          app={selectedApp}
          env={selectedEnv}
          apps={apps}
          envs={envs}
          onAppChange={handleAppChange}
          onEnvChange={setSelectedEnv}
        />
        <main className="flex-1 overflow-auto">
          <div className="view-enter h-full" key={activeView}>
            {renderView()}
          </div>
        </main>
      </div>
    </div>
  )
}
