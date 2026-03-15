import { useState } from 'react'
import { useApi } from '../hooks/useApi'
import { getReconciliation } from '../services/api'
import { mockReconciliation } from '../services/mockData'

const STATUS_STYLE = {
  synced: { bg: 'bg-green-50', border: 'border-green-200', text: 'text-green-700', icon: '✓', label: '一致' },
  drifted: { bg: 'bg-amber-50', border: 'border-amber-200', text: 'text-amber-700', icon: '⚠', label: '漂移' },
  'policy-allowed': { bg: 'bg-blue-50', border: 'border-blue-200', text: 'text-blue-700', icon: 'ℹ', label: '策略允许' },
}

function DiffTable({ diffs }) {
  if (!diffs || diffs.length === 0) return null

  const grouped = {}
  for (const d of diffs) {
    if (!grouped[d.category]) grouped[d.category] = []
    grouped[d.category].push(d)
  }
  const categoryLabels = { service: '服务', infra: '基础设施' }

  return (
    <div className="space-y-4">
      {Object.entries(grouped).map(([cat, items]) => (
        <div key={cat}>
          <div className="text-xs text-gray-400 font-semibold uppercase tracking-wider mb-2">{categoryLabels[cat] || cat}</div>
          <div className="space-y-2">
            {items.map(item => <DiffItem key={item.name} item={item} />)}
          </div>
        </div>
      ))}
    </div>
  )
}

function DiffItem({ item }) {
  const [expanded, setExpanded] = useState(true)
  const hasDrift = item.fields.some(f => f.status !== 'synced')

  return (
    <div className={`card overflow-hidden ${hasDrift ? 'border-amber-200' : ''}`}>
      <div className="flex items-center justify-between px-4 py-2 cursor-pointer hover:bg-gray-50" onClick={() => setExpanded(!expanded)}>
        <div className="flex items-center gap-2">
          <span className="text-sm font-medium text-gray-900">{item.name}</span>
          {hasDrift && (
            <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-50 text-amber-700 border border-amber-200">需要协调</span>
          )}
        </div>
        <span className="text-gray-400 text-xs">{expanded ? '▾' : '▸'}</span>
      </div>
      {expanded && (
        <div className="px-4 pb-3">
          <table className="w-full">
            <thead>
              <tr className="text-[10px] text-gray-400 uppercase tracking-wider">
                <th className="text-left py-1 w-24">字段</th>
                <th className="text-left py-1">期望状态</th>
                <th className="text-center py-1 w-20">状态</th>
                <th className="text-left py-1">实际状态</th>
              </tr>
            </thead>
            <tbody>
              {item.fields.map((f, i) => {
                const st = STATUS_STYLE[f.status] || STATUS_STYLE.synced
                return (
                  <tr key={i} className="border-t border-gray-100">
                    <td className="py-1.5 text-xs text-gray-500">{f.field}</td>
                    <td className="py-1.5 text-xs text-gray-700">{String(f.desired)}</td>
                    <td className="py-1.5 text-center">
                      <span className={`inline-flex items-center gap-1 text-[10px] px-1.5 py-0.5 rounded ${st.bg} ${st.text} border ${st.border}`}>
                        {st.icon} {st.label}
                      </span>
                    </td>
                    <td className="py-1.5 text-xs">
                      <span className={f.status === 'drifted' ? 'text-amber-700 font-medium' : 'text-gray-700'}>{String(f.actual)}</span>
                      {f.note && <div className="text-[10px] text-blue-600 mt-0.5">{f.note}</div>}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}

function ActionQueue({ actions }) {
  if (!actions || actions.length === 0) {
    return <div className="card p-4 text-center text-xs text-gray-400">无待执行动作，系统状态与期望一致</div>
  }

  return (
    <div className="space-y-2">
      {actions.map(a => (
        <div key={a.id} className="card p-3 flex items-center gap-3">
          <div className="w-6 h-6 rounded-full bg-amber-50 border border-amber-200 flex items-center justify-center text-[10px] text-amber-700 font-bold shrink-0">{a.priority}</div>
          <div className="flex-1 min-w-0">
            <div className="text-xs text-gray-800">{a.description}</div>
            <div className="text-[10px] text-gray-400 mt-0.5">{a.impact}</div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button className="px-3 py-1 text-[10px] rounded bg-green-50 text-green-700 border border-green-200 hover:bg-green-100">批准</button>
            <button className="px-3 py-1 text-[10px] rounded bg-gray-50 text-gray-500 border border-gray-200 hover:bg-gray-100">拒绝</button>
          </div>
        </div>
      ))}
    </div>
  )
}

function AuditTrail({ trail }) {
  const [expanded, setExpanded] = useState(false)
  if (!trail || trail.length === 0) return null

  const shown = expanded ? trail : trail.slice(0, 3)
  const outcomeStyle = { succeeded: 'text-green-600', failed: 'text-red-600', 'no-action': 'text-gray-400' }

  return (
    <div>
      <div className="flex items-center gap-2 mb-2">
        <span className="text-xs text-gray-400 font-semibold">决策审计轨迹</span>
        {trail.length > 3 && (
          <button onClick={() => setExpanded(!expanded)} className="text-[10px] text-blue-500 hover:text-blue-600">
            {expanded ? '收起' : `查看全部 (${trail.length})`}
          </button>
        )}
      </div>
      <div className="space-y-1.5">
        {shown.map((entry, i) => (
          <div key={i} className="flex items-start gap-3 py-1.5 border-b border-gray-100 last:border-0">
            <div className="text-[10px] text-gray-400 w-20 shrink-0 pt-0.5">{formatTime(entry.timestamp)}</div>
            <div className="flex-1 min-w-0">
              <div className="text-xs text-gray-700">{entry.decision}</div>
              <div className="text-[10px] text-gray-400 mt-0.5">触发: {entry.trigger}</div>
            </div>
            <span className={`text-[10px] shrink-0 ${outcomeStyle[entry.outcome] || 'text-gray-400'}`}>
              {entry.outcome === 'succeeded' ? '成功' : entry.outcome === 'failed' ? '失败' : '无操作'}
            </span>
          </div>
        ))}
      </div>
    </div>
  )
}

function formatTime(ts) {
  const diff = Date.now() - new Date(ts).getTime()
  const m = Math.floor(diff / 60000)
  if (m < 1) return '刚刚'
  if (m < 60) return `${m}分钟前`
  const h = Math.floor(m / 60)
  if (h < 24) return `${h}小时前`
  return `${Math.floor(h / 24)}天前`
}

export default function Reconciliation({ app, env }) {
  const [paused, setPaused] = useState(false)

  const { data, loading, isMock, refresh } = useApi(
    () => getReconciliation(app, env),
    mockReconciliation,
    [app, env]
  )

  const driftCount = data?.diffs?.reduce((acc, d) => acc + d.fields.filter(f => f.status === 'drifted').length, 0) || 0
  const syncedCount = data?.diffs?.reduce((acc, d) => acc + d.fields.filter(f => f.status === 'synced').length, 0) || 0

  return (
    <div className="p-6 h-full overflow-auto">
      <div className="flex items-center justify-between mb-6">
        <div className="flex items-center gap-4">
          <h2 className="text-base font-semibold text-gray-900">Reconcile Loop</h2>
          <div className="flex items-center gap-3 text-xs">
            <span className="text-green-600">{syncedCount} 一致</span>
            {driftCount > 0 && <span className="text-amber-600">{driftCount} 漂移</span>}
            <span className="text-gray-400">{data?.pendingActions?.length || 0} 待执行</span>
          </div>
          {isMock && <span className="text-[10px] px-1.5 py-0.5 rounded bg-gray-100 text-gray-400">模拟数据</span>}
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => setPaused(!paused)}
            className={`px-3 py-1 text-xs rounded border transition-all ${
              paused ? 'bg-amber-50 text-amber-700 border-amber-200' : 'bg-gray-50 text-gray-500 border-gray-200 hover:border-gray-300'
            }`}
          >
            {paused ? '⏸ 已暂停' : '⏵ 自动协调中'}
          </button>
          <button onClick={refresh} className="px-3 py-1 text-xs rounded bg-gray-50 text-gray-500 border border-gray-200 hover:border-gray-300">刷新</button>
        </div>
      </div>

      {loading && <div className="text-center text-gray-400 text-sm py-12">加载中...</div>}

      {data && (
        <div className="space-y-6">
          <DiffTable diffs={data.diffs} />
          <div>
            <div className="text-xs text-gray-400 font-semibold uppercase tracking-wider mb-2">待执行动作</div>
            <ActionQueue actions={data.pendingActions} />
          </div>
          <AuditTrail trail={data.auditTrail} />
        </div>
      )}
    </div>
  )
}
