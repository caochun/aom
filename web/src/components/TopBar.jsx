const VIEW_TITLES = {
  overview: '全局态势',
  topology: '运行时拓扑',
  reconciliation: '协调循环',
  timeline: '运维时间线',
  policies: '策略管理',
  changes: '变更管理',
}

export default function TopBar({ activeView, app, env, apps, envs, onAppChange, onEnvChange }) {
  return (
    <div className="h-12 bg-white border-b border-gray-200 flex items-center px-4 shrink-0">
      {/* Left: selectors */}
      <div className="flex items-center gap-4">
        <div className="flex items-center gap-2">
          <span className="text-xs text-gray-500 font-medium">应用</span>
          <select
            value={app || ''}
            onChange={e => onAppChange(e.target.value)}
            className="min-w-[140px]"
          >
            <option value="">选择应用...</option>
            {apps.map(a => <option key={a} value={a}>{a}</option>)}
          </select>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-xs text-gray-500 font-medium">环境</span>
          <select
            value={env || ''}
            onChange={e => onEnvChange(e.target.value)}
            disabled={!app}
            className="min-w-[100px]"
          >
            <option value="">选择环境...</option>
            {envs.map(e => <option key={e} value={e}>{e}</option>)}
          </select>
        </div>
      </div>

      {/* Center: view title */}
      <div className="flex-1 text-center">
        <span className="text-sm font-medium text-gray-700">
          {VIEW_TITLES[activeView] || ''}
        </span>
      </div>

      {/* Right: status */}
      <div className="flex items-center gap-2">
        <div className="w-2 h-2 rounded-full bg-green-500" title="API 连接正常" />
        <span className="text-xs text-gray-400">{app && env ? `${app} / ${env}` : ''}</span>
      </div>
    </div>
  )
}
