import { useState, useMemo } from 'react'
import { useApi } from '../hooks/useApi'
import { getDeployEnv, getArch } from '../services/api'

// ── Authorization Levels ────────────────────────────────────────────────────

const AUTH_LEVELS = [
  { id: 'shadow', label: '影子模式', desc: '系统生成建议，人工执行' },
  { id: 'assisted', label: '辅助模式', desc: '人工审批后系统执行' },
  { id: 'supervised', label: '监督模式', desc: '低风险自动执行，人工抽检' },
  { id: 'autonomous', label: '自主模式', desc: '大部分自动执行，异常通知' },
]

function AuthSlider({ level, onChange }) {
  const idx = AUTH_LEVELS.findIndex(l => l.id === level)
  const current = AUTH_LEVELS[idx] || AUTH_LEVELS[0]

  return (
    <div>
      <div className="flex items-center justify-between mb-1">
        {AUTH_LEVELS.map((l, i) => (
          <button
            key={l.id}
            onClick={() => onChange(l.id)}
            className={`text-[10px] px-1 transition-all ${
              i <= idx ? 'text-blue-600' : 'text-gray-400'
            }`}
          >
            {l.label}
          </button>
        ))}
      </div>
      <div className="h-1.5 bg-gray-200 rounded-full relative">
        <div
          className="h-full bg-blue-500 rounded-full transition-all"
          style={{ width: `${((idx + 1) / AUTH_LEVELS.length) * 100}%` }}
        />
      </div>
      <div className="text-[10px] text-gray-400 mt-1">{current.desc}</div>
    </div>
  )
}

// ── Update Strategy Visualization ───────────────────────────────────────────

function UpdateStrategyCard({ strategy }) {
  if (!strategy) return <div className="text-xs text-gray-400">未配置</div>

  return (
    <div className="space-y-1.5">
      <div className="flex items-center gap-2">
        <span className={`text-[10px] px-2 py-0.5 rounded border ${
          strategy.type === 'rolling' ? 'bg-blue-50 text-blue-600 border-blue-200' :
          strategy.type === 'recreate' ? 'bg-yellow-50 text-yellow-600 border-yellow-200' :
          'bg-purple-50 text-purple-600 border-purple-200'
        }`}>
          {strategy.type}
        </span>
        {strategy.max_unavailable != null && (
          <span className="text-[10px] text-gray-400">最大不可用: {strategy.max_unavailable}</span>
        )}
      </div>
      {strategy.canary && (
        <div className="pl-2 border-l-2 border-blue-200 space-y-0.5">
          <div className="text-[10px] text-blue-600">金丝雀发布</div>
          <div className="text-[10px] text-gray-500">
            {strategy.canary.instances} 实例 → 观察 {strategy.canary.observation_period} → 全量
          </div>
          {strategy.canary.rollback_on?.map((cond, i) => (
            <div key={i} className="text-[10px] text-red-500">回滚条件: {cond}</div>
          ))}
        </div>
      )}
    </div>
  )
}

// ── Scaling Visualization ───────────────────────────────────────────────────

function ScalingCard({ scaling, currentReplicas }) {
  if (!scaling) return <div className="text-xs text-gray-400">未配置弹性伸缩</div>

  const min = scaling.min || 0
  const max = scaling.max || 10
  const current = currentReplicas || min
  const pct = ((current - min) / (max - min)) * 100

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between text-[10px] text-gray-400">
        <span>min: {min}</span>
        <span className="text-gray-800 font-medium">当前: {current}</span>
        <span>max: {max}</span>
      </div>
      <div className="h-2 bg-gray-200 rounded-full relative">
        <div className="h-full bg-green-200 rounded-full" style={{ width: `${pct}%` }} />
        <div
          className="absolute top-1/2 -translate-y-1/2 w-3 h-3 bg-green-500 rounded-full border-2 border-white"
          style={{ left: `${pct}%`, marginLeft: '-6px' }}
        />
      </div>
      {scaling.metrics?.map((m, i) => (
        <div key={i} className="flex items-center justify-between text-[10px]">
          <span className="text-gray-400">{m.name || m.type}</span>
          <span className="text-gray-500">目标: {m.target}</span>
        </div>
      ))}
    </div>
  )
}

// ── Health Check Display ────────────────────────────────────────────────────

function HealthCheckCard({ healthCheck }) {
  if (!healthCheck) return <div className="text-xs text-gray-400">未配置</div>

  return (
    <div className="space-y-1.5">
      {healthCheck.liveness && (
        <div className="flex items-center gap-2">
          <span className="text-[10px] px-1.5 py-0.5 rounded bg-green-50 text-green-600 border border-green-200">存活</span>
          <span className="text-[10px] text-gray-500">{healthCheck.liveness.http}</span>
          <span className="text-[10px] text-gray-400">每{healthCheck.liveness.interval}</span>
        </div>
      )}
      {healthCheck.readiness && (
        <div className="flex items-center gap-2">
          <span className="text-[10px] px-1.5 py-0.5 rounded bg-blue-50 text-blue-600 border border-blue-200">就绪</span>
          <span className="text-[10px] text-gray-500">{healthCheck.readiness.http}</span>
          <span className="text-[10px] text-gray-400">每{healthCheck.readiness.interval}</span>
        </div>
      )}
    </div>
  )
}

// ── Policy Simulator ────────────────────────────────────────────────────────

function PolicySimulator({ services }) {
  const [metric, setMetric] = useState('qps')
  const [value, setValue] = useState(1600)

  const prediction = useMemo(() => {
    if (!services) return null
    const results = []

    for (const svc of services) {
      if (!svc.scaling) continue
      for (const m of (svc.scaling.metrics || [])) {
        const targetName = m.name || m.type
        if (targetName !== metric) continue

        const target = parseFloat(m.target) || 0
        if (target === 0) continue

        const currentReplicas = svc.compute?.resources?.replicas || svc.scaling.min || 1
        const neededReplicas = Math.ceil((value / target) * currentReplicas)
        const clampedReplicas = Math.min(Math.max(neededReplicas, svc.scaling.min), svc.scaling.max)

        if (clampedReplicas !== currentReplicas) {
          results.push({
            service: svc.name,
            from: currentReplicas,
            to: clampedReplicas,
            action: clampedReplicas > currentReplicas ? '扩容' : '缩容',
          })
        }
      }
    }
    return results
  }, [services, metric, value])

  return (
    <div className="card p-4">
      <div className="text-xs text-gray-400 font-semibold mb-3">策略模拟器</div>
      <div className="flex items-center gap-3 mb-3">
        <select
          value={metric}
          onChange={e => setMetric(e.target.value)}
          className="text-xs"
        >
          <option value="qps">QPS</option>
          <option value="cpu">CPU</option>
        </select>
        <span className="text-xs text-gray-400">=</span>
        <input
          type="number"
          value={value}
          onChange={e => setValue(Number(e.target.value))}
          className="w-24 bg-white border border-gray-200 rounded px-2 py-1 text-xs text-gray-800 focus:border-blue-500 outline-none"
        />
        <span className="text-[10px] text-gray-400">假设值</span>
      </div>

      {prediction && prediction.length > 0 ? (
        <div className="space-y-1.5">
          <div className="text-[10px] text-gray-400 mb-1">预测响应：</div>
          {prediction.map((p, i) => (
            <div key={i} className="flex items-center gap-2 text-xs">
              <span className={p.action === '扩容' ? 'text-green-600' : 'text-yellow-600'}>
                {p.action}
              </span>
              <span className="text-gray-700">{p.service}</span>
              <span className="text-gray-400">{p.from} → {p.to} 实例</span>
            </div>
          ))}
        </div>
      ) : (
        <div className="text-[10px] text-gray-400">无伸缩动作触发</div>
      )}
    </div>
  )
}

// ── Main component ──────────────────────────────────────────────────────────

export default function Policies({ app, env }) {
  const [authLevels, setAuthLevels] = useState({})

  const { data: deployEnv } = useApi(
    () => getDeployEnv(app, env),
    null,
    [app, env]
  )

  const services = deployEnv?.services || []

  const handleAuthChange = (svcName, level) => {
    setAuthLevels(prev => ({ ...prev, [svcName]: level }))
  }

  return (
    <div className="p-6 h-full overflow-auto">
      <div className="flex items-center justify-between mb-6">
        <h2 className="text-base font-semibold text-gray-900">运维策略管理</h2>
      </div>

      {/* Policy cards grid */}
      <div className="grid grid-cols-2 gap-4 mb-6">
        {services.map(svc => (
          <div key={svc.name} className="card p-4 space-y-4">
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium text-gray-900">{svc.name}</span>
              <span className="text-[10px] text-blue-500">{svc.version}</span>
            </div>

            {/* Update Strategy */}
            <div>
              <div className="text-[10px] text-gray-400 font-semibold uppercase tracking-wider mb-1.5">发布策略</div>
              <UpdateStrategyCard strategy={svc.update_strategy} />
            </div>

            {/* Scaling */}
            <div>
              <div className="text-[10px] text-gray-400 font-semibold uppercase tracking-wider mb-1.5">弹性伸缩</div>
              <ScalingCard scaling={svc.scaling} currentReplicas={svc.compute?.resources?.replicas} />
            </div>

            {/* Health Check */}
            <div>
              <div className="text-[10px] text-gray-400 font-semibold uppercase tracking-wider mb-1.5">健康检查</div>
              <HealthCheckCard healthCheck={svc.health_check} />
            </div>

            {/* Authorization Level */}
            <div>
              <div className="text-[10px] text-gray-400 font-semibold uppercase tracking-wider mb-1.5">授权级别</div>
              <AuthSlider
                level={authLevels[svc.name] || 'supervised'}
                onChange={(level) => handleAuthChange(svc.name, level)}
              />
            </div>
          </div>
        ))}
      </div>

      {/* Simulator */}
      <PolicySimulator services={services} />
    </div>
  )
}
