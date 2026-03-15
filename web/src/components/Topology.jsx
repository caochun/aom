import { useState, useRef, useCallback, useMemo } from 'react'
import { useApi } from '../hooks/useApi'
import { getGraph, getDeployEnv, getArch } from '../services/api'

// ── Layout constants ────────────────────────────────────────────────────────

const BAND_GAP = 60
const NODE_GAP = 24
const INGRESS_H = 72
const SERVICE_H = 110
const COMPUTE_PAD = { x: 10, y: 28, bottom: 10 }
const INFRA_H = 80
const NODE_W = 220
const START_X = 40
const LABEL_H = 28

// ── Edge path helpers ───────────────────────────────────────────────────────

function verticalCurve(sx, sy, tx, ty) {
  const cy1 = sy + (ty - sy) * 0.4
  const cy2 = sy + (ty - sy) * 0.6
  return `M${sx},${sy} C${sx},${cy1} ${tx},${cy2} ${tx},${ty}`
}

function horizontalCurve(sx, sy, tx, ty) {
  const cx = (sx + tx) / 2
  return `M${sx},${sy} C${cx},${sy} ${cx},${ty} ${tx},${ty}`
}

// ── Impact analysis (BFS upstream) ──────────────────────────────────────────

function getImpactedNodes(nodeId, edges) {
  const impacted = new Set()
  const queue = [nodeId]
  while (queue.length > 0) {
    const current = queue.shift()
    for (const e of edges) {
      if (e.target === current && !impacted.has(e.source)) {
        impacted.add(e.source)
        queue.push(e.source)
      }
    }
  }
  return impacted
}

// ── Node components ─────────────────────────────────────────────────────────

function IngressNodeCard({ node, isSelected, onClick }) {
  const d = node.data || {}
  const bind = d.bind || {}
  const ports = [bind.http && `:${bind.http}`, bind.https && `:${bind.https}`].filter(Boolean).join(' / ')

  return (
    <foreignObject x={node.x} y={node.y} width={NODE_W} height={INGRESS_H}>
      <div
        onClick={() => onClick(node)}
        className={`h-full rounded-lg border px-3 py-2 cursor-pointer transition-all ${
          isSelected ? 'border-amber-500 bg-amber-50 shadow-md' :
          'border-gray-200 bg-white hover:border-amber-300 hover:shadow-sm'
        }`}
      >
        <div className="flex items-center gap-1.5">
          <span className="text-sm">🌐</span>
          <span className="text-sm font-medium text-gray-900">{d.name}</span>
        </div>
        <div className="text-[10px] text-gray-500 mt-1">{d.type} · {ports}</div>
        <div className="text-[10px] text-gray-400 mt-0.5">{(d.routes || []).length} routes</div>
      </div>
    </foreignObject>
  )
}

function ServiceNodeCard({ node, isSelected, selectedView, isImpacted, onClickCompute, onClickService }) {
  const d = node.data || {}
  const scaling = d.scaling
  const computeType = d.computeType || 'container'
  const computeLabel = computeType === 'docker-container' ? 'docker' :
                       computeType === 'kubernetes-pod' ? 'k8s' : computeType
  const strategy = d.update_strategy

  const outerW = NODE_W + COMPUTE_PAD.x * 2
  const outerH = SERVICE_H + COMPUTE_PAD.y + COMPUTE_PAD.bottom
  const isComputeSelected = isSelected && selectedView === 'compute'
  const isServiceSelected = isSelected && selectedView === 'service'

  return (
    <foreignObject x={node.x - COMPUTE_PAD.x} y={node.y - COMPUTE_PAD.y} width={outerW} height={outerH}>
      <div
        onClick={(e) => { e.stopPropagation(); onClickCompute(node) }}
        className={`h-full rounded-xl border-2 border-dashed px-2.5 pt-1 pb-2 cursor-pointer transition-all ${
          isComputeSelected ? 'border-blue-400 bg-blue-100/60' :
          isServiceSelected ? 'border-blue-300 bg-blue-50/30' :
          isImpacted ? 'border-red-300 bg-red-50/30' :
          'border-gray-300 bg-gray-50/60 hover:border-blue-300'
        }`}
      >
        {/* Compute shell header */}
        <div className="flex items-center justify-between mb-1">
          <span className="text-[9px] text-gray-400 font-mono uppercase">{computeLabel}</span>
          <div className="flex items-center gap-2 text-[9px] text-gray-400">
            {d.cpu && <span>CPU {d.cpu}</span>}
            {d.memory && <span>{d.memory}</span>}
            {d.replicas > 0 && (
              <span className="font-medium text-gray-600">
                ×{d.replicas}
                {scaling && <span className="text-gray-400 font-normal"> ({scaling.min}~{scaling.max})</span>}
              </span>
            )}
          </div>
        </div>

        {/* Inner service card */}
        <div
          onClick={(e) => { e.stopPropagation(); onClickService(node) }}
          className={`rounded-lg border px-3 py-2 h-[calc(100%-20px)] cursor-pointer transition-all ${
            isServiceSelected ? 'border-blue-500 bg-white shadow-md' :
            isComputeSelected ? 'border-gray-200 bg-white' :
            isImpacted ? 'border-red-300 bg-white' :
            'border-gray-200 bg-white hover:border-blue-400 hover:shadow-sm'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-gray-900 truncate">{d.name}</span>
            <div className="w-2 h-2 rounded-full bg-green-500 shrink-0" title="healthy" />
          </div>
          {d.version && <div className="text-[10px] text-blue-600 mt-0.5">{d.version}</div>}
          <div className="flex items-center gap-1.5 mt-1.5 flex-wrap">
            {strategy && (
              <span className={`text-[9px] px-1.5 py-0.5 rounded border ${
                strategy.canary
                  ? 'bg-amber-50 text-amber-600 border-amber-200'
                  : 'bg-gray-50 text-gray-500 border-gray-200'
              }`}>
                {strategy.type}{strategy.canary ? ' + canary' : ''}
              </span>
            )}
            {d.health_check && (
              <span className="text-[9px] px-1.5 py-0.5 rounded bg-green-50 text-green-600 border border-green-200">health ✓</span>
            )}
          </div>
        </div>
      </div>
    </foreignObject>
  )
}

function InfraNodeCard({ node, isSelected, isImpacted, onClick }) {
  const d = node.data || {}
  const typeIcon = {
    mysql: '🗄️', redis: '⚡', rabbitmq: '🐰', kafka: '📨', postgresql: '🐘',
  }
  const icon = Object.entries(typeIcon).find(([k]) => (d.type || '').toLowerCase().includes(k))?.[1] || '📦'

  return (
    <foreignObject x={node.x} y={node.y} width={NODE_W} height={INFRA_H}>
      <div
        onClick={() => onClick(node)}
        className={`h-full rounded-lg border px-3 py-2 cursor-pointer transition-all ${
          isSelected ? 'border-purple-500 bg-purple-50 shadow-md' :
          isImpacted ? 'border-red-300 bg-red-50' :
          'border-gray-200 bg-white hover:border-purple-300 hover:shadow-sm'
        }`}
      >
        <div className="flex items-center gap-1.5">
          <span>{icon}</span>
          <span className="text-sm font-medium text-gray-900 truncate">{d.name}</span>
          <div className="w-2 h-2 rounded-full bg-green-500 shrink-0 ml-auto" />
        </div>
        <div className="text-[10px] text-gray-500 mt-1">{d.type}</div>
        <div className="flex items-center gap-2 mt-0.5 text-[10px]">
          {d.topology && <span className="text-purple-600">{d.topology}{d.slaves > 0 ? `(${d.slaves})` : ''}</span>}
          {d.provision && <span className="text-gray-400">via {d.provision}</span>}
        </div>
      </div>
    </foreignObject>
  )
}

function ExternalNodeCard({ node, isSelected, onClick }) {
  const d = node.data || {}
  return (
    <foreignObject x={node.x} y={node.y} width={NODE_W} height={INFRA_H}>
      <div
        onClick={() => onClick(node)}
        className={`h-full rounded-lg border border-dashed px-3 py-2 cursor-pointer transition-all ${
          isSelected ? 'border-amber-500 bg-amber-50 shadow-md' :
          'border-gray-300 bg-gray-50 hover:border-amber-300 hover:shadow-sm'
        }`}
      >
        <div className="flex items-center gap-1.5">
          <span className="text-sm">🔗</span>
          <span className="text-sm font-medium text-gray-700 truncate">{d.name}</span>
        </div>
        <div className="text-[10px] text-gray-400 mt-1">{d.protocol}:{d.port}</div>
        <div className="text-[10px] text-gray-400 mt-0.5">外部服务</div>
      </div>
    </foreignObject>
  )
}

// ── Detail panel ────────────────────────────────────────────────────────────
// API returns PascalCase keys (Go default). Helper to access by PascalCase.

function DetailPanel({ node, detailView, deployEnv, archData, onClose }) {
  if (!node) return null
  const d = node.data || {}

  // Look up full DSL specs
  let svcDeploy = null
  let svcArch = null
  let svcBinding = null
  let svcEgress = null
  let svcPolicies = []
  let infraSpec = null
  let ingressSpec = null

  if (node.type === 'service') {
    svcDeploy = deployEnv?.Services?.find(s => s.Name === d.name)
    svcArch = archData?.Services?.find(s => s.Name === d.name)
    svcBinding = deployEnv?.Bindings?.find(b => b.Service === d.name)
    svcEgress = deployEnv?.Network?.Egress?.find(eg => eg.Service === d.name)
    svcPolicies = (deployEnv?.Network?.Policies || []).filter(p => p.From === d.name)
  }
  if (node.type === 'infra') {
    infraSpec = deployEnv?.Dependencies?.find(dep => dep.Name === d.name)
  }
  if (node.type === 'ingress') {
    ingressSpec = deployEnv?.Network?.Ingress?.find(ing => ing.Name === d.name)
  }

  const panelTitle = node.type === 'service'
    ? (detailView === 'compute' ? `${d.name} — 计算资源` : d.name)
    : d.name
  const panelTag = node.type === 'service'
    ? (detailView === 'compute' ? 'compute' : 'service')
    : node.type

  return (
    <div className="w-80 bg-white border-l border-gray-200 overflow-y-auto shrink-0">
      <div className="flex items-center justify-between p-4 border-b border-gray-100">
        <h3 className="text-sm font-semibold text-gray-900">{panelTitle}</h3>
        <button onClick={onClose} className="text-gray-400 hover:text-gray-600 text-lg">&times;</button>
      </div>
      <div className="p-4 space-y-4">
        <div>
          <span className="text-[10px] px-2 py-0.5 rounded bg-gray-100 text-gray-500">{panelTag}</span>
        </div>

        {/* ── Ingress detail ── */}
        {ingressSpec && (
          <>
            <Section title="基本信息">
              <Row label="类型" value={ingressSpec.Type} />
              <Row label="IP" value={ingressSpec.Bind?.IP} />
              <Row label="HTTP" value={ingressSpec.Bind?.HTTP} />
              <Row label="HTTPS" value={ingressSpec.Bind?.HTTPS} />
            </Section>
            {ingressSpec.TLS && (
              <Section title="TLS">
                <Row label="证书" value={ingressSpec.TLS.Cert} />
                <Row label="密钥" value={ingressSpec.TLS.Key} />
              </Section>
            )}
            {ingressSpec.Routes?.length > 0 && (
              <Section title="路由规则">
                {ingressSpec.Routes.map((r, i) => (
                  <Row key={i} label={r.Path} value={`${r.Service}:${r.Port}`} />
                ))}
              </Section>
            )}
          </>
        )}

        {/* ── Compute detail (outer shell click) ── */}
        {node.type === 'service' && detailView === 'compute' && svcDeploy && (
          <>
            {svcDeploy.Compute && (
              <Section title="计算资源" source="deploy-env">
                <Row label="计算类型" value={svcDeploy.Compute.Type} />
                <Row label="CPU" value={svcDeploy.Compute.Resources?.CPU} />
                <Row label="内存" value={svcDeploy.Compute.Resources?.Memory} />
                <Row label="存储" value={svcDeploy.Compute.Resources?.Storage || null} />
                <Row label="副本数" value={svcDeploy.Compute.Resources?.Replicas} />
                {svcDeploy.Compute.Ports?.length > 0 && (
                  <Row label="端口" value={svcDeploy.Compute.Ports.join(', ')} />
                )}
              </Section>
            )}
            {svcDeploy.Scaling && (
              <Section title="弹性伸缩">
                <Row label="范围" value={`${svcDeploy.Scaling.Min} ~ ${svcDeploy.Scaling.Max}`} />
                {svcDeploy.Scaling.Metrics?.map((m, i) => (
                  <Row key={i} label={m.Name || m.Type} value={`目标 ${m.Target}`} />
                ))}
              </Section>
            )}
            {svcDeploy.UpdateStrategy && (
              <Section title="发布策略">
                <Row label="类型" value={svcDeploy.UpdateStrategy.Type} />
                <Row label="最大不可用" value={svcDeploy.UpdateStrategy.MaxUnavailable || null} />
                {svcDeploy.UpdateStrategy.Canary && (
                  <div className="mt-1 pl-2 border-l-2 border-blue-200 space-y-0.5">
                    <div className="text-[10px] text-blue-600 font-medium">金丝雀发布</div>
                    <Row label="实例数" value={svcDeploy.UpdateStrategy.Canary.Instances} />
                    <Row label="观察期" value={svcDeploy.UpdateStrategy.Canary.ObservationPeriod} />
                    {svcDeploy.UpdateStrategy.Canary.RollbackOn?.map((cond, i) => (
                      <div key={i} className="text-[10px] text-red-500">回滚: {cond}</div>
                    ))}
                  </div>
                )}
              </Section>
            )}
            {svcDeploy.HealthCheck && (
              <Section title="健康检查">
                {svcDeploy.HealthCheck.Liveness && (
                  <div className="space-y-0.5">
                    <div className="text-[10px] text-green-600 font-medium">存活探针</div>
                    <Row label="路径" value={svcDeploy.HealthCheck.Liveness.HTTP} />
                    <Row label="间隔" value={svcDeploy.HealthCheck.Liveness.Interval} />
                    <Row label="超时" value={svcDeploy.HealthCheck.Liveness.Timeout || null} />
                    <Row label="失败阈值" value={svcDeploy.HealthCheck.Liveness.FailureThreshold || null} />
                  </div>
                )}
                {svcDeploy.HealthCheck.Readiness && (
                  <div className="space-y-0.5 mt-1.5">
                    <div className="text-[10px] text-blue-600 font-medium">就绪探针</div>
                    <Row label="路径" value={svcDeploy.HealthCheck.Readiness.HTTP} />
                    <Row label="间隔" value={svcDeploy.HealthCheck.Readiness.Interval} />
                  </div>
                )}
              </Section>
            )}
            {/* Bindings belong to compute context */}
            {svcBinding && (
              <Section title="基础设施绑定">
                {svcBinding.Requires?.map((req, i) => (
                  <div key={i} className="text-xs py-1.5 border-b border-gray-50 last:border-0">
                    <div className="flex items-center gap-1.5">
                      <span className="text-[9px] px-1.5 py-0.5 rounded bg-purple-50 text-purple-600 border border-purple-200">{req.Protocol}</span>
                      <span className="text-gray-700">{req.Dependency}</span>
                    </div>
                    <div className="text-[10px] text-gray-400 mt-0.5 pl-1 space-x-2">
                      {req.Verify && <span>验证: <code className="text-gray-500">{req.Verify}</code></span>}
                      {req.Timeout && <span>超时: {req.Timeout}</span>}
                    </div>
                  </div>
                ))}
                {svcBinding.Env && Object.keys(svcBinding.Env).length > 0 && (
                  <div className="mt-2">
                    <div className="text-[10px] text-gray-400 font-medium mb-1">环境变量</div>
                    {Object.entries(svcBinding.Env).map(([k, v]) => (
                      <div key={k} className="py-0.5">
                        <div className="text-[10px] font-mono text-gray-600">{k}</div>
                        <div className="text-[10px] font-mono text-gray-400 truncate" title={v}>{v}</div>
                      </div>
                    ))}
                  </div>
                )}
              </Section>
            )}
            {/* Network: egress & policies */}
            {(svcEgress || svcPolicies.length > 0) && (
              <Section title="网络策略">
                {svcEgress?.Allow?.length > 0 && (
                  <div className="mb-1.5">
                    <div className="text-[10px] text-gray-400 font-medium mb-0.5">出站规则</div>
                    {svcEgress.Allow.map((a, i) => (
                      <div key={i} className="text-[10px] text-gray-600 font-mono">{a.Protocol}://{a.Target}:{a.Port}</div>
                    ))}
                  </div>
                )}
                {svcPolicies.map((p, i) => (
                  <div key={i} className="text-[10px] text-gray-600">
                    → {p.To?.join(', ')} <span className="text-gray-400">端口 {p.Ports?.join(', ')}</span>
                  </div>
                ))}
              </Section>
            )}
          </>
        )}

        {/* ── Service detail (inner card click) ── */}
        {node.type === 'service' && detailView === 'service' && (
          <>
            {svcArch && (
              <>
                <Section title="架构定义" source="app-arch">
                  <Row label="流水线" value={svcArch.Pipeline} />
                  <Row label="仓库" value={svcArch.Repository} mono />
                  {svcArch.DependsOn?.length > 0 && (
                    <Row label="依赖服务" value={svcArch.DependsOn.join(', ')} />
                  )}
                </Section>
                {svcArch.Provides?.length > 0 && (
                  <Section title="提供接口">
                    {svcArch.Provides.map((p, i) => (
                      <div key={i} className="text-xs py-1 border-b border-gray-50 last:border-0">
                        <div className="flex items-center gap-1.5">
                          <span className="text-[9px] px-1.5 py-0.5 rounded bg-green-50 text-green-600 border border-green-200">{p.Protocol}</span>
                          <span className="text-gray-700 font-mono text-[11px]">{p.Path || p.Exchange}</span>
                        </div>
                        {p.Events?.length > 0 && (
                          <div className="text-[10px] text-gray-400 mt-0.5 pl-1">events: {p.Events.join(', ')}</div>
                        )}
                      </div>
                    ))}
                  </Section>
                )}
                {svcArch.Consumes?.length > 0 && (
                  <Section title="消费接口">
                    {svcArch.Consumes.map((c, i) => (
                      <div key={i} className="text-xs py-1 border-b border-gray-50 last:border-0">
                        <div className="flex items-center gap-1.5">
                          <span className="text-[9px] px-1.5 py-0.5 rounded bg-amber-50 text-amber-600 border border-amber-200">{c.Protocol}</span>
                          <span className="text-gray-500">{c.Service}</span>
                        </div>
                        {(c.Path || c.Queue) && (
                          <div className="text-[10px] text-gray-400 mt-0.5 pl-1 font-mono">{c.Path || `queue: ${c.Queue}`}</div>
                        )}
                      </div>
                    ))}
                  </Section>
                )}
              </>
            )}
            {svcDeploy && (
              <Section title="部署规格" source="deploy-env">
                <Row label="版本" value={svcDeploy.Version} />
                <Row label="制品类型" value={svcDeploy.Accepts} />
              </Section>
            )}
          </>
        )}

        {/* ── External service detail ── */}
        {node.type === 'external' && (
          <Section title="外部服务">
            <Row label="地址" value={d.name} mono />
            <Row label="端口" value={d.port} />
            <Row label="协议" value={d.protocol} />
          </Section>
        )}

        {/* ── Infrastructure detail ── */}
        {infraSpec && (
          <>
            <Section title="基本信息">
              <Row label="类型" value={infraSpec.Type} />
            </Section>
            {infraSpec.Provision && (
              <Section title="部署方式">
                <Row label="方式" value={infraSpec.Provision.Via} />
                <Row label="镜像" value={infraSpec.Provision.Image || null} />
                {infraSpec.Provision.Env && Object.keys(infraSpec.Provision.Env).length > 0 && (
                  <div className="mt-1">
                    <div className="text-[10px] text-gray-400 font-medium mb-0.5">环境变量</div>
                    {Object.entries(infraSpec.Provision.Env).map(([k, v]) => (
                      <div key={k} className="py-0.5">
                        <div className="text-[10px] font-mono text-gray-600">{k}</div>
                        <div className="text-[10px] font-mono text-gray-400 truncate" title={v}>{v}</div>
                      </div>
                    ))}
                  </div>
                )}
              </Section>
            )}
            {infraSpec.Topology && (
              <Section title="高可用拓扑">
                <Row label="模式" value={infraSpec.Topology.Mode} />
                <Row label="从节点" value={infraSpec.Topology.Slaves || null} />
              </Section>
            )}
            {infraSpec.Failover && (
              <Section title="故障切换">
                <Row label="自动切换" value={infraSpec.Failover.Auto ? '是' : '否'} />
                <Row label="最大复制延迟" value={infraSpec.Failover.MaxReplicationLag || null} />
              </Section>
            )}
            {infraSpec.Backup && (
              <Section title="备份策略">
                <Row label="调度" value={infraSpec.Backup.Schedule} />
                <Row label="保留" value={infraSpec.Backup.Retention} />
              </Section>
            )}
            {infraSpec.Monitoring?.length > 0 && (
              <Section title="监控告警">
                {infraSpec.Monitoring.map((m, i) => (
                  <div key={i} className="flex items-center justify-between text-xs py-0.5">
                    <span className="text-gray-500">{m.Metric}</span>
                    <div className="flex items-center gap-1.5">
                      <span className="text-gray-700">{m.Threshold}</span>
                      <span className={`text-[9px] px-1 py-0.5 rounded ${
                        m.Severity === 'critical' ? 'bg-red-50 text-red-600' : 'bg-amber-50 text-amber-600'
                      }`}>{m.Severity}</span>
                    </div>
                  </div>
                ))}
              </Section>
            )}
          </>
        )}
      </div>
    </div>
  )
}

function Section({ title, source, children }) {
  return (
    <div>
      <div className="flex items-center gap-2 mb-1.5">
        <div className="text-[10px] text-gray-400 font-semibold uppercase tracking-wider">{title}</div>
        {source && <span className="text-[9px] px-1 py-0.5 rounded bg-gray-50 text-gray-400 border border-gray-100">{source}</span>}
      </div>
      <div className="space-y-1">{children}</div>
    </div>
  )
}

function Row({ label, value, mono }) {
  if (value == null || value === '' || value === 0) return null
  return (
    <div className="flex items-start justify-between text-xs gap-2">
      <span className="text-gray-500 shrink-0">{label}</span>
      <span className={`text-gray-800 text-right break-all ${mono ? 'font-mono text-[10px]' : ''}`}>{String(value)}</span>
    </div>
  )
}

// ── Layout computation ──────────────────────────────────────────────────────

function computeLayout(graphData) {
  if (!graphData) return { nodes: [], edges: [], width: 0, height: 0 }

  const ingresses = graphData.nodes.filter(n => n.type === 'ingress')
  const services = graphData.nodes.filter(n => n.type === 'service')
  const infras = graphData.nodes.filter(n => n.type === 'infra')
  const externals = graphData.nodes.filter(n => n.type === 'external')

  const nodePos = {}
  let currentY = 20

  // ── Band 1: Ingress ──
  const ingressBandY = currentY
  currentY += LABEL_H
  ingresses.forEach((n, i) => {
    nodePos[n.id] = { x: START_X + i * (NODE_W + NODE_GAP), y: currentY }
  })
  currentY += INGRESS_H + BAND_GAP

  // ── Band 2: Services (with compute shell) ──
  const serviceBandY = currentY
  currentY += LABEL_H
  const svcOuterW = NODE_W + COMPUTE_PAD.x * 2
  const svcOuterH = SERVICE_H + COMPUTE_PAD.y + COMPUTE_PAD.bottom
  services.forEach((n, i) => {
    nodePos[n.id] = { x: START_X + COMPUTE_PAD.x + i * (svcOuterW + NODE_GAP), y: currentY + COMPUTE_PAD.y }
  })
  currentY += svcOuterH + BAND_GAP

  // ── Band 3: Infrastructure + External ──
  const infraBandY = currentY
  currentY += LABEL_H
  const infraAndExt = [...infras, ...externals]
  infraAndExt.forEach((n, i) => {
    nodePos[n.id] = { x: START_X + i * (NODE_W + NODE_GAP), y: currentY }
  })
  currentY += INFRA_H + 40

  // Compute total width
  const maxCount = Math.max(ingresses.length, services.length, infraAndExt.length)
  const totalW = START_X * 2 + maxCount * (svcOuterW + NODE_GAP)

  // Position nodes
  const positionedNodes = graphData.nodes.map(n => ({
    ...n,
    x: nodePos[n.id]?.x ?? 0,
    y: nodePos[n.id]?.y ?? 0,
  }))

  // Compute edges with paths
  const EDGE_STYLES = {
    route:     { stroke: '#d97706', dash: '', width: 1.5 },
    dependsOn: { stroke: '#94a3b8', dash: '6,4', width: 1.2 },
    binding:   { stroke: '#7c3aed', dash: '4,3', width: 1.2 },
    egress:    { stroke: '#ea580c', dash: '6,3', width: 1.2 },
  }

  const positionedEdges = (graphData.edges || []).map(e => {
    const src = nodePos[e.source]
    const tgt = nodePos[e.target]
    if (!src || !tgt) return null

    const srcNode = graphData.nodes.find(n => n.id === e.source)
    const tgtNode = graphData.nodes.find(n => n.id === e.target)
    if (!srcNode || !tgtNode) return null

    let path, labelX, labelY

    if (e.type === 'route') {
      // ingress → service: vertical down
      const sx = src.x + NODE_W / 2, sy = src.y + INGRESS_H
      const tx = tgt.x + NODE_W / 2, ty = tgt.y - COMPUTE_PAD.y
      path = verticalCurve(sx, sy, tx, ty)
      labelX = (sx + tx) / 2
      labelY = (sy + ty) / 2 - 6
    } else if (e.type === 'dependsOn') {
      // service → service: horizontal within the band
      const sx = src.x + NODE_W, sy = src.y + SERVICE_H / 2
      const tx = tgt.x, ty = tgt.y + SERVICE_H / 2
      path = horizontalCurve(sx, sy, tx, ty)
      labelX = (sx + tx) / 2
      labelY = Math.min(sy, ty) - 10
    } else if (e.type === 'binding' || e.type === 'egress') {
      // service → infra/external: vertical down
      const sx = src.x + NODE_W / 2, sy = src.y + SERVICE_H + COMPUTE_PAD.bottom
      const tx = tgt.x + NODE_W / 2, ty = tgt.y
      path = verticalCurve(sx, sy, tx, ty)
      labelX = (sx + tx) / 2 + 14
      labelY = (sy + ty) / 2
    } else {
      return null
    }

    const style = EDGE_STYLES[e.type] || EDGE_STYLES.dependsOn
    return { ...e, path, labelX, labelY, style }
  }).filter(Boolean)

  return {
    nodes: positionedNodes,
    edges: positionedEdges,
    width: totalW,
    height: currentY,
    bands: [
      { label: 'INGRESS', y: ingressBandY },
      { label: 'SERVICES', y: serviceBandY },
      { label: 'INFRASTRUCTURE', y: infraBandY },
    ],
  }
}

// ── Main component ──────────────────────────────────────────────────────────

export default function Topology({ app, env }) {
  const [selectedNode, setSelectedNode] = useState(null)
  const [detailView, setDetailView] = useState(null) // 'service' | 'compute' | null
  const [impactMode, setImpactMode] = useState(false)
  const [impactedNodes, setImpactedNodes] = useState(new Set())
  const [transform, setTransform] = useState({ x: 0, y: 0, scale: 1 })
  const dragRef = useRef({ dragging: false, startX: 0, startY: 0 })

  const { data: graphData } = useApi(() => getGraph(app, env), null, [app, env])
  const { data: deployEnv } = useApi(() => getDeployEnv(app, env), null, [app, env])
  const { data: archData } = useApi(() => getArch(app), null, [app])

  const layout = useMemo(() => computeLayout(graphData), [graphData])

  const selectNode = useCallback((node, view) => {
    setSelectedNode(prev => (prev?.id === node.id && detailView === view) ? null : node)
    setDetailView(prev => (selectedNode?.id === node.id && prev === view) ? null : view)
    if (impactMode && node) {
      const allEdges = (graphData?.edges || []).filter(e => ['dependsOn', 'binding', 'route', 'egress'].includes(e.type))
      setImpactedNodes(getImpactedNodes(node.id, allEdges))
    }
  }, [impactMode, graphData, selectedNode, detailView])

  const handleNodeClick = useCallback((node) => {
    selectNode(node, node.type)
  }, [selectNode])

  const handleComputeClick = useCallback((node) => {
    selectNode(node, 'compute')
  }, [selectNode])

  const handleServiceClick = useCallback((node) => {
    selectNode(node, 'service')
  }, [selectNode])

  const toggleImpact = useCallback(() => {
    setImpactMode(prev => !prev)
    if (impactMode) setImpactedNodes(new Set())
  }, [impactMode])

  const handleMouseDown = useCallback((e) => {
    if (e.target.closest('foreignObject')) return
    dragRef.current = { dragging: true, startX: e.clientX - transform.x, startY: e.clientY - transform.y }
  }, [transform])

  const handleMouseMove = useCallback((e) => {
    if (!dragRef.current.dragging) return
    setTransform(prev => ({ ...prev, x: e.clientX - dragRef.current.startX, y: e.clientY - dragRef.current.startY }))
  }, [])

  const handleMouseUp = useCallback(() => { dragRef.current.dragging = false }, [])

  const handleWheel = useCallback((e) => {
    e.preventDefault()
    const delta = e.deltaY > 0 ? 0.9 : 1.1
    setTransform(prev => ({ ...prev, scale: Math.min(2, Math.max(0.3, prev.scale * delta)) }))
  }, [])

  return (
    <div className="flex h-full">
      <div className="flex-1 flex flex-col min-w-0">
        {/* Toolbar */}
        <div className="flex items-center gap-3 px-4 py-2 border-b border-gray-200 bg-white">
          <button
            onClick={toggleImpact}
            className={`px-3 py-1 text-xs rounded transition-all ${
              impactMode ? 'bg-red-50 text-red-600 border border-red-200' : 'bg-gray-50 text-gray-500 border border-gray-200 hover:border-gray-300'
            }`}
          >
            {impactMode ? '影响面分析 ON' : '影响面分析'}
          </button>
          <span className="text-[10px] text-gray-400">
            {impactMode ? '点击节点查看其故障传播路径' : '拖拽平移 · 滚轮缩放 · 点击节点查看详情'}
          </span>
        </div>

        {/* SVG Canvas */}
        <div className="flex-1 overflow-hidden bg-gray-50">
          <svg
            width="100%" height="100%"
            onMouseDown={handleMouseDown}
            onMouseMove={handleMouseMove}
            onMouseUp={handleMouseUp}
            onMouseLeave={handleMouseUp}
            onWheel={handleWheel}
          >
            <g transform={`translate(${transform.x},${transform.y}) scale(${transform.scale})`}>
              {/* Band labels */}
              {layout.bands?.map(band => (
                <text key={band.label} x={12} y={band.y + 16} className="text-[10px]" fill="#94a3b8" fontWeight="600" letterSpacing="0.08em">
                  {band.label}
                </text>
              ))}

              {/* Band separator lines */}
              {layout.bands?.map((band, i) => i > 0 && (
                <line key={`sep-${i}`} x1={0} y1={band.y - 16} x2={layout.width} y2={band.y - 16} stroke="#e2e8f0" strokeWidth="1" strokeDasharray="4,4" />
              ))}

              {/* Edges */}
              {layout.edges.map((e, i) => {
                const isImpact = impactMode && (impactedNodes.has(e.source) || impactedNodes.has(e.target))
                return (
                  <g key={i}>
                    <path
                      d={e.path}
                      fill="none"
                      stroke={isImpact ? '#ef4444' : e.style.stroke}
                      strokeWidth={isImpact ? 2.5 : e.style.width}
                      strokeDasharray={e.style.dash}
                      opacity={impactMode && !isImpact ? 0.12 : 0.7}
                    />
                    {e.label && (
                      <text x={e.labelX} y={e.labelY} textAnchor="middle" fill={isImpact ? '#ef4444' : '#94a3b8'} className="text-[9px]">{e.label}</text>
                    )}
                  </g>
                )
              })}

              {/* Nodes */}
              {layout.nodes.map(n => {
                const isSelected = selectedNode?.id === n.id
                const isImpacted = impactedNodes.has(n.id)
                const dimmed = impactMode && !isImpacted && selectedNode?.id !== n.id
                return (
                  <g key={n.id} opacity={dimmed ? 0.15 : 1}>
                    {n.type === 'ingress' && <IngressNodeCard node={n} isSelected={isSelected} onClick={handleNodeClick} />}
                    {n.type === 'service' && <ServiceNodeCard node={n} isSelected={isSelected} selectedView={isSelected ? detailView : null} isImpacted={isImpacted} onClickCompute={handleComputeClick} onClickService={handleServiceClick} />}
                    {n.type === 'infra' && <InfraNodeCard node={n} isSelected={isSelected} isImpacted={isImpacted} onClick={handleNodeClick} />}
                    {n.type === 'external' && <ExternalNodeCard node={n} isSelected={isSelected} onClick={handleNodeClick} />}
                  </g>
                )
              })}
            </g>
          </svg>
        </div>
      </div>

      {selectedNode && <DetailPanel node={selectedNode} detailView={detailView} deployEnv={deployEnv} archData={archData} onClose={() => { setSelectedNode(null); setDetailView(null) }} />}
    </div>
  )
}
