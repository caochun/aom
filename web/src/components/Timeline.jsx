import { useState, useMemo } from 'react'
import { useApi } from '../hooks/useApi'
import { getTimeline } from '../services/api'
import { mockTimeline } from '../services/mockData'

const EVENT_TYPES = {
  deploy:   { color: 'bg-blue-500', ring: 'ring-blue-500/30', label: '部署', icon: '🚀' },
  scale:    { color: 'bg-green-500', ring: 'ring-green-500/30', label: '伸缩', icon: '📈' },
  failure:  { color: 'bg-red-500', ring: 'ring-red-500/30', label: '故障', icon: '❌' },
  alert:    { color: 'bg-yellow-500', ring: 'ring-yellow-500/30', label: '告警', icon: '⚠️' },
  recovery: { color: 'bg-gray-400', ring: 'ring-gray-400/30', label: '恢复', icon: '✅' },
}

function TimelineEvent({ event, allEvents }) {
  const [expanded, setExpanded] = useState(false)
  const type = EVENT_TYPES[event.type] || EVENT_TYPES.deploy

  const correlated = event.correlatedWith
    ?.map(id => allEvents.find(e => e.id === id))
    .filter(Boolean) || []

  return (
    <div className="flex gap-4">
      {/* Timeline line + dot */}
      <div className="flex flex-col items-center w-8 shrink-0">
        <div className={`w-3 h-3 rounded-full ${type.color} ring-4 ${type.ring} z-10`} />
        <div className="w-px flex-1 bg-gray-200" />
      </div>

      {/* Content */}
      <div className="flex-1 pb-6 min-w-0">
        <div
          className="card p-3 cursor-pointer hover:border-gray-300 transition-all"
          onClick={() => setExpanded(!expanded)}
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="text-[10px] px-1.5 py-0.5 rounded bg-gray-100 text-gray-600">
                {type.icon} {type.label}
              </span>
              <span className="text-xs text-gray-500">{event.service}</span>
            </div>
            <span className="text-[10px] text-gray-400">{formatTimestamp(event.timestamp)}</span>
          </div>
          <div className="text-sm text-gray-800 mt-1.5">{event.description}</div>
          <div className="text-[10px] text-gray-400 mt-1">
            触发: {event.trigger}
          </div>

          {/* Correlated events */}
          {expanded && correlated.length > 0 && (
            <div className="mt-3 pl-3 border-l-2 border-gray-200 space-y-2">
              <div className="text-[10px] text-gray-400 font-semibold">关联事件</div>
              {correlated.map(ce => {
                const ct = EVENT_TYPES[ce.type] || EVENT_TYPES.deploy
                return (
                  <div key={ce.id} className="flex items-start gap-2">
                    <div className={`w-2 h-2 rounded-full ${ct.color} mt-1 shrink-0`} />
                    <div>
                      <div className="text-xs text-gray-700">{ce.description}</div>
                      <div className="text-[10px] text-gray-400">
                        {ce.service} · {formatTimestamp(ce.timestamp)}
                      </div>
                    </div>
                  </div>
                )
              })}
            </div>
          )}

          {correlated.length > 0 && (
            <div className="text-[10px] text-blue-500 mt-2">
              {expanded ? '收起' : `${correlated.length} 个关联事件`}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

function formatTimestamp(ts) {
  const d = new Date(ts)
  const now = new Date()
  const diff = now - d
  const min = Math.floor(diff / 60000)
  if (min < 1) return '刚刚'
  if (min < 60) return `${min}分钟前`
  const h = Math.floor(min / 60)
  if (h < 24) return `${h}小时前`
  const days = Math.floor(h / 24)
  if (days < 7) return `${days}天前`
  return d.toLocaleDateString('zh-CN', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })
}

const TIME_RANGES = [
  { label: '1小时', value: 1 },
  { label: '6小时', value: 6 },
  { label: '24小时', value: 24 },
  { label: '7天', value: 168 },
  { label: '全部', value: 0 },
]

export default function Timeline({ app, env }) {
  const [activeTypes, setActiveTypes] = useState(new Set(['deploy', 'scale', 'failure', 'alert', 'recovery']))
  const [timeRange, setTimeRange] = useState(0)

  const { data, loading, isMock } = useApi(
    () => getTimeline(app, env),
    mockTimeline,
    [app, env]
  )

  const toggleType = (type) => {
    setActiveTypes(prev => {
      const next = new Set(prev)
      if (next.has(type)) next.delete(type)
      else next.add(type)
      return next
    })
  }

  const filteredEvents = useMemo(() => {
    if (!data?.events) return []
    let events = data.events.filter(e => activeTypes.has(e.type))
    if (timeRange > 0) {
      const cutoff = Date.now() - timeRange * 3600000
      events = events.filter(e => new Date(e.timestamp).getTime() > cutoff)
    }
    return events
  }, [data, activeTypes, timeRange])

  return (
    <div className="p-6 h-full overflow-auto">
      {/* Filter bar */}
      <div className="flex items-center justify-between mb-6">
        <div className="flex items-center gap-2">
          {Object.entries(EVENT_TYPES).map(([key, val]) => (
            <button
              key={key}
              onClick={() => toggleType(key)}
              className={`px-2 py-1 text-[10px] rounded border transition-all ${
                activeTypes.has(key)
                  ? 'bg-gray-100 text-gray-700 border-gray-300'
                  : 'bg-transparent text-gray-400 border-transparent'
              }`}
            >
              {val.icon} {val.label}
            </button>
          ))}
          {isMock && <span className="text-[10px] px-1.5 py-0.5 rounded bg-gray-100 text-gray-400 ml-2">模拟数据</span>}
        </div>
        <div className="flex items-center gap-1">
          {TIME_RANGES.map(r => (
            <button
              key={r.value}
              onClick={() => setTimeRange(r.value)}
              className={`px-2 py-1 text-[10px] rounded transition-all ${
                timeRange === r.value
                  ? 'bg-blue-50 text-blue-600'
                  : 'text-gray-400 hover:text-gray-600'
              }`}
            >
              {r.label}
            </button>
          ))}
        </div>
      </div>

      {/* Timeline stream */}
      {loading && <div className="text-center text-gray-400 py-12">加载中...</div>}

      {filteredEvents.length === 0 && !loading && (
        <div className="text-center text-gray-400 py-12 text-sm">该时间范围内无事件</div>
      )}

      <div>
        {filteredEvents.map(event => (
          <TimelineEvent key={event.id} event={event} allEvents={data?.events || []} />
        ))}
      </div>
    </div>
  )
}
