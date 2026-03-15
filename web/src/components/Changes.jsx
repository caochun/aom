import { useState } from 'react'
import { useApi } from '../hooks/useApi'
import { getChanges, submitChange, approveChange, rejectChange, applyChange, verifyChange } from '../services/api'
import { mockChanges } from '../services/mockData'

const STATUS_STYLE = {
  draft:     { bg: 'bg-gray-100', text: 'text-gray-600', label: '草稿' },
  submitted: { bg: 'bg-blue-50', text: 'text-blue-600', label: '已提交' },
  reviewing: { bg: 'bg-amber-50', text: 'text-amber-600', label: '审核中' },
  approved:  { bg: 'bg-green-50', text: 'text-green-600', label: '已批准' },
  rejected:  { bg: 'bg-red-50', text: 'text-red-600', label: '已拒绝' },
  applied:   { bg: 'bg-purple-50', text: 'text-purple-600', label: '已执行' },
  verified:  { bg: 'bg-green-50', text: 'text-green-700', label: '已验证' },
}

const CATEGORY_LABEL = {
  resource_allocation: '资源分配',
  infra_binding: '基础设施绑定',
  env_planning: '环境规划',
  version_update: '版本更新',
  scaling_policy: '伸缩策略',
  network_policy: '网络策略',
}

const CATEGORY_STYLE = {
  resource_allocation: 'bg-blue-50 text-blue-600 border-blue-200',
  infra_binding: 'bg-purple-50 text-purple-600 border-purple-200',
  env_planning: 'bg-cyan-50 text-cyan-600 border-cyan-200',
  version_update: 'bg-green-50 text-green-600 border-green-200',
  scaling_policy: 'bg-amber-50 text-amber-600 border-amber-200',
  network_policy: 'bg-red-50 text-red-600 border-red-200',
}

const STATUS_FILTERS = ['all', 'draft', 'submitted', 'reviewing', 'approved', 'applied', 'verified', 'rejected']
const STATUS_FILTER_LABELS = { all: '全部', draft: '草稿', submitted: '已提交', reviewing: '审核中', approved: '已批准', applied: '已执行', verified: '已验证', rejected: '已拒绝' }

function timeAgo(ts) {
  const diff = Date.now() - new Date(ts).getTime()
  const m = Math.floor(diff / 60000)
  if (m < 1) return '刚刚'
  if (m < 60) return `${m}分钟前`
  const h = Math.floor(m / 60)
  if (h < 24) return `${h}小时前`
  return `${Math.floor(h / 24)}天前`
}

// ── Change List ─────────────────────────────────────────────────────────────

function ChangeList({ changes, statusFilter, onStatusFilter, onSelect }) {
  const filtered = statusFilter === 'all' ? changes : changes.filter(c => c.status === statusFilter)

  return (
    <div>
      {/* Filter bar */}
      <div className="flex items-center gap-1 mb-4 flex-wrap">
        {STATUS_FILTERS.map(s => (
          <button
            key={s}
            onClick={() => onStatusFilter(s)}
            className={`px-2.5 py-1 text-[11px] rounded transition-all ${
              statusFilter === s
                ? 'bg-blue-50 text-blue-600 border border-blue-200'
                : 'text-gray-400 hover:text-gray-600'
            }`}
          >
            {STATUS_FILTER_LABELS[s]}
            {s !== 'all' && <span className="ml-1 text-gray-400">({changes.filter(c => c.status === s).length})</span>}
          </button>
        ))}
      </div>

      {/* List */}
      {filtered.length === 0 && (
        <div className="text-center text-gray-400 text-sm py-12">无变更请求</div>
      )}
      <div className="space-y-2">
        {filtered.map(cr => {
          const st = STATUS_STYLE[cr.status] || STATUS_STYLE.draft
          const cat = CATEGORY_STYLE[cr.category] || ''
          return (
            <div
              key={cr.id}
              onClick={() => onSelect(cr)}
              className="card p-4 cursor-pointer hover:border-blue-300 transition-all"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 mb-1">
                    <span className={`text-[10px] px-1.5 py-0.5 rounded border ${cat}`}>
                      {CATEGORY_LABEL[cr.category] || cr.category}
                    </span>
                    <span className={`text-[10px] px-1.5 py-0.5 rounded ${st.bg} ${st.text}`}>
                      {st.label}
                    </span>
                    {cr.env && <span className="text-[10px] text-gray-400">{cr.env}</span>}
                  </div>
                  <div className="text-sm text-gray-900 font-medium">{cr.title}</div>
                  <div className="text-[11px] text-gray-400 mt-1">
                    {cr.requestedBy} · {timeAgo(cr.updatedAt)} · {cr.changes?.length || 0} 项变更
                  </div>
                </div>
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}

// ── Change Detail ───────────────────────────────────────────────────────────

function ChangeDetail({ cr, app, onBack, onRefresh }) {
  const [acting, setActing] = useState(false)
  const st = STATUS_STYLE[cr.status] || STATUS_STYLE.draft
  const cat = CATEGORY_STYLE[cr.category] || ''

  const doAction = async (action) => {
    setActing(true)
    try {
      if (action === 'submit') await submitChange(app, cr.id)
      else if (action === 'approve') await approveChange(app, cr.id, { reviewedBy: '当前用户' })
      else if (action === 'reject') await rejectChange(app, cr.id, { reviewedBy: '当前用户', comment: '需要修改' })
      else if (action === 'apply') await applyChange(app, cr.id)
      else if (action === 'verify') await verifyChange(app, cr.id)
      onRefresh()
    } catch (e) {
      console.error(e)
    }
    setActing(false)
  }

  return (
    <div>
      {/* Header */}
      <button onClick={onBack} className="text-xs text-blue-500 hover:text-blue-600 mb-4">← 返回列表</button>

      <div className="card p-5 space-y-5">
        {/* Title & badges */}
        <div>
          <div className="flex items-center gap-2 mb-2">
            <span className={`text-[10px] px-1.5 py-0.5 rounded border ${cat}`}>
              {CATEGORY_LABEL[cr.category] || cr.category}
            </span>
            <span className={`text-[10px] px-1.5 py-0.5 rounded ${st.bg} ${st.text}`}>
              {st.label}
            </span>
            {cr.target && <span className="text-[10px] text-gray-400">{cr.target}</span>}
            {cr.env && <span className="text-[10px] text-gray-400">· {cr.env}</span>}
          </div>
          <h2 className="text-base font-semibold text-gray-900">{cr.title}</h2>
        </div>

        {/* Metadata */}
        <div className="flex items-center gap-4 text-xs text-gray-500">
          <span>发起人: <span className="text-gray-700">{cr.requestedBy}</span></span>
          {cr.reviewedBy && <span>审核人: <span className="text-gray-700">{cr.reviewedBy}</span></span>}
          <span>创建: {timeAgo(cr.createdAt)}</span>
          <span>更新: {timeAgo(cr.updatedAt)}</span>
        </div>

        {/* Rationale */}
        {cr.rationale && (
          <div>
            <div className="text-[10px] text-gray-400 font-semibold uppercase tracking-wider mb-1">变更原因</div>
            <div className="text-sm text-gray-700 bg-gray-50 rounded p-3">{cr.rationale}</div>
          </div>
        )}

        {/* Changes diff table */}
        {cr.changes?.length > 0 && (
          <div>
            <div className="text-[10px] text-gray-400 font-semibold uppercase tracking-wider mb-2">变更内容</div>
            <table className="w-full">
              <thead>
                <tr className="text-[10px] text-gray-400 uppercase tracking-wider">
                  <th className="text-left py-1.5">路径</th>
                  <th className="text-left py-1.5">旧值</th>
                  <th className="text-center py-1.5 w-8"></th>
                  <th className="text-left py-1.5">新值</th>
                </tr>
              </thead>
              <tbody>
                {cr.changes.map((ch, i) => (
                  <tr key={i} className="border-t border-gray-100">
                    <td className="py-2 text-xs font-mono text-gray-600">{ch.path}</td>
                    <td className="py-2 text-xs">
                      {ch.old ? (
                        <span className="bg-red-50 text-red-700 px-1.5 py-0.5 rounded font-mono">{ch.old}</span>
                      ) : (
                        <span className="text-gray-300">—</span>
                      )}
                    </td>
                    <td className="py-2 text-center text-gray-300">→</td>
                    <td className="py-2 text-xs">
                      <span className="bg-green-50 text-green-700 px-1.5 py-0.5 rounded font-mono">{ch.new}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Comments */}
        {cr.comments?.length > 0 && (
          <div>
            <div className="text-[10px] text-gray-400 font-semibold uppercase tracking-wider mb-2">评审意见</div>
            <div className="space-y-2">
              {cr.comments.map((c, i) => (
                <div key={i} className="bg-gray-50 rounded p-3">
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-xs font-medium text-gray-700">{c.author}</span>
                    <span className="text-[10px] text-gray-400">{timeAgo(c.createdAt)}</span>
                  </div>
                  <div className="text-xs text-gray-600">{c.text}</div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Action buttons */}
        <div className="flex items-center gap-2 pt-2 border-t border-gray-100">
          {cr.status === 'draft' && (
            <button onClick={() => doAction('submit')} disabled={acting}
              className="px-4 py-1.5 text-xs rounded bg-blue-500 text-white hover:bg-blue-600 disabled:opacity-50">
              提交审核
            </button>
          )}
          {(cr.status === 'submitted' || cr.status === 'reviewing') && (
            <>
              <button onClick={() => doAction('approve')} disabled={acting}
                className="px-4 py-1.5 text-xs rounded bg-green-500 text-white hover:bg-green-600 disabled:opacity-50">
                批准
              </button>
              <button onClick={() => doAction('reject')} disabled={acting}
                className="px-4 py-1.5 text-xs rounded bg-red-50 text-red-600 border border-red-200 hover:bg-red-100 disabled:opacity-50">
                拒绝
              </button>
            </>
          )}
          {cr.status === 'approved' && (
            <button onClick={() => doAction('apply')} disabled={acting}
              className="px-4 py-1.5 text-xs rounded bg-purple-500 text-white hover:bg-purple-600 disabled:opacity-50">
              执行变更
            </button>
          )}
          {cr.status === 'applied' && (
            <button onClick={() => doAction('verify')} disabled={acting}
              className="px-4 py-1.5 text-xs rounded bg-green-500 text-white hover:bg-green-600 disabled:opacity-50">
              确认验证
            </button>
          )}
          <span className="text-[10px] text-gray-400 ml-2">
            {cr.status === 'draft' && '提交后进入审核流程'}
            {cr.status === 'submitted' && '等待审核人评审'}
            {cr.status === 'reviewing' && '审核进行中'}
            {cr.status === 'approved' && '已批准，可执行变更'}
            {cr.status === 'applied' && '已执行，待验证结果'}
            {cr.status === 'verified' && '流程完成'}
            {cr.status === 'rejected' && '变更已被拒绝'}
          </span>
        </div>
      </div>
    </div>
  )
}

// ── Main component ──────────────────────────────────────────────────────────

export default function Changes({ app }) {
  const [view, setView] = useState('list')
  const [selectedCR, setSelectedCR] = useState(null)
  const [statusFilter, setStatusFilter] = useState('all')

  const { data, loading, isMock, refresh } = useApi(
    () => getChanges(app),
    mockChanges,
    [app]
  )

  const changes = data || []

  const handleSelect = (cr) => {
    setSelectedCR(cr)
    setView('detail')
  }

  const handleBack = () => {
    setView('list')
    setSelectedCR(null)
    refresh()
  }

  // Count by status for header
  const activeCount = changes.filter(c => !['verified', 'rejected'].includes(c.status)).length

  return (
    <div className="p-6 h-full overflow-auto">
      <div className="flex items-center justify-between mb-6">
        <div className="flex items-center gap-4">
          <h2 className="text-base font-semibold text-gray-900">变更管理</h2>
          <div className="flex items-center gap-3 text-xs">
            <span className="text-blue-600">{activeCount} 进行中</span>
            <span className="text-gray-400">{changes.length} 总计</span>
          </div>
          {isMock && <span className="text-[10px] px-1.5 py-0.5 rounded bg-gray-100 text-gray-400">模拟数据</span>}
        </div>
      </div>

      {loading && <div className="text-center text-gray-400 text-sm py-12">加载中...</div>}

      {!loading && view === 'list' && (
        <ChangeList
          changes={changes}
          statusFilter={statusFilter}
          onStatusFilter={setStatusFilter}
          onSelect={handleSelect}
        />
      )}

      {!loading && view === 'detail' && selectedCR && (
        <ChangeDetail
          cr={selectedCR}
          app={app}
          onBack={handleBack}
          onRefresh={refresh}
        />
      )}
    </div>
  )
}
