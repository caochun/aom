import { useApi } from '../hooks/useApi'
import { getGraph, getMetrics, getTimeline } from '../services/api'
import { mockMetrics, mockTimeline } from '../services/mockData'

function MetricCard({ label, current, unit, trend }) {
  const max = Math.max(...trend)
  const min = Math.min(...trend)
  const range = max - min || 1
  const points = trend.map((v, i) => {
    const x = (i / (trend.length - 1)) * 80
    const y = 28 - ((v - min) / range) * 24
    return `${x},${y}`
  }).join(' ')

  const isUp = trend.length >= 2 && trend[trend.length - 1] > trend[trend.length - 2]

  return (
    <div className="card p-4">
      <div className="text-xs text-gray-500 mb-1">{label}</div>
      <div className="flex items-end justify-between">
        <div>
          <span className="text-2xl font-semibold text-gray-900">{current}</span>
          <span className="text-xs text-gray-400 ml-1">{unit}</span>
        </div>
        <svg width="80" height="28" className="text-blue-500">
          <polyline points={points} fill="none" stroke="currentColor" strokeWidth="1.5" />
        </svg>
      </div>
      <div className={`text-xs mt-1 ${isUp ? 'text-amber-600' : 'text-green-600'}`}>
        {isUp ? '↑ 上升' : '→ 稳定'}
      </div>
    </div>
  )
}

function ServiceMinimap({ data, onNavigate }) {
  if (!data || !data.nodes) return null

  const services = data.nodes.filter(n => n.type === 'service')
  const infra = data.nodes.filter(n => n.type === 'infra')
  const deps = data.edges.filter(e => e.type === 'dependsOn')

  const nodeMap = {}
  const spacing = 120
  const offsetY = 30

  services.forEach((s, i) => {
    nodeMap[s.id] = { x: 40 + i * spacing, y: offsetY, ...s }
  })
  infra.forEach((inf, i) => {
    nodeMap[inf.id] = { x: 40 + i * spacing, y: offsetY + 80, ...inf }
  })

  return (
    <div className="card p-4 cursor-pointer hover:border-blue-300" onClick={() => onNavigate('topology')}>
      <div className="flex items-center justify-between mb-3">
        <span className="text-xs text-gray-500 font-medium">服务拓扑</span>
        <span className="text-[10px] text-gray-400">点击查看详情 →</span>
      </div>
      <svg width="100%" height="140" viewBox={`0 0 ${Math.max(services.length, infra.length) * spacing + 40} 140`}>
        {deps.map((e, i) => {
          const src = nodeMap[e.source]
          const tgt = nodeMap[e.target]
          if (!src || !tgt) return null
          return <line key={i} x1={src.x} y1={src.y} x2={tgt.x} y2={tgt.y} stroke="#cbd5e1" strokeWidth="1" strokeDasharray="4,3" />
        })}
        {Object.values(nodeMap).map(n => (
          <g key={n.id}>
            <circle
              cx={n.x} cy={n.y} r={n.type === 'service' ? 16 : 12}
              fill={n.type === 'service' ? '#eff6ff' : '#f5f3ff'}
              stroke={n.type === 'service' ? '#3b82f6' : '#8b5cf6'}
              strokeWidth="1.5"
            />
            <circle cx={n.x + 12} cy={n.y - 12} r={3} fill="#22c55e" />
            <text x={n.x} y={n.y + (n.type === 'service' ? 28 : 24)} textAnchor="middle" className="text-[9px]" fill="#64748b">
              {n.data?.name || n.id}
            </text>
          </g>
        ))}
      </svg>
    </div>
  )
}

function EventItem({ event }) {
  const typeColors = {
    deploy: 'bg-blue-500',
    scale: 'bg-green-500',
    failure: 'bg-red-500',
    alert: 'bg-amber-500',
    recovery: 'bg-gray-400',
  }

  const ago = timeAgo(event.timestamp)

  return (
    <div className="flex items-start gap-3 py-2">
      <div className={`w-2 h-2 rounded-full mt-1.5 shrink-0 ${typeColors[event.type] || 'bg-gray-400'}`} />
      <div className="min-w-0 flex-1">
        <div className="text-xs text-gray-700 truncate">
          <span className="text-gray-400">{event.service}</span> {event.description}
        </div>
        <div className="text-[10px] text-gray-400 mt-0.5">{ago}</div>
      </div>
    </div>
  )
}

function timeAgo(ts) {
  const diff = Date.now() - new Date(ts).getTime()
  const m = Math.floor(diff / 60000)
  if (m < 1) return '刚刚'
  if (m < 60) return `${m}分钟前`
  const h = Math.floor(m / 60)
  if (h < 24) return `${h}小时前`
  return `${Math.floor(h / 24)}天前`
}

export default function Overview({ app, env, onNavigate }) {
  const { data: graphData } = useApi(
    () => getGraph(app, env),
    null,
    [app, env]
  )

  const { data: metrics, isMock: metricsMock } = useApi(
    () => getMetrics(app, env),
    mockMetrics,
    [app, env]
  )

  const { data: timeline, isMock: timelineMock } = useApi(
    () => getTimeline(app, env, { limit: 8 }),
    mockTimeline,
    [app, env]
  )

  return (
    <div className="p-6 h-full overflow-auto">
      {/* Minimap */}
      <ServiceMinimap data={graphData} onNavigate={onNavigate} />

      {/* Metrics */}
      {metrics && (
        <div className="grid grid-cols-4 gap-4 mt-4">
          {Object.values(metrics).map(m => (
            <MetricCard key={m.label} {...m} />
          ))}
        </div>
      )}
      {metricsMock && (
        <div className="text-[10px] text-gray-400 mt-1 text-right">模拟数据</div>
      )}

      {/* Two columns */}
      <div className="grid grid-cols-2 gap-4 mt-4">
        {/* Active Events */}
        <div className="card p-4">
          <div className="text-xs text-gray-500 font-medium mb-3">活跃事件</div>
          <div className="space-y-1">
            {timeline?.events?.filter(e => e.type === 'alert' || e.type === 'failure').slice(0, 4).map(e => (
              <EventItem key={e.id} event={e} />
            ))}
            {(!timeline?.events?.filter(e => e.type === 'alert' || e.type === 'failure').length) && (
              <div className="text-xs text-gray-400 py-4 text-center">无活跃告警</div>
            )}
          </div>
        </div>

        {/* Recent Actions */}
        <div className="card p-4">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs text-gray-500 font-medium">最近动作</span>
            <button
              onClick={() => onNavigate('timeline')}
              className="text-[10px] text-blue-500 hover:text-blue-600"
            >
              查看全部 →
            </button>
          </div>
          <div className="space-y-1">
            {timeline?.events?.slice(0, 5).map(e => (
              <EventItem key={e.id} event={e} />
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}
