import { useState } from 'react'

const views = [
  {
    id: 'overview',
    label: '全局态势',
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" className="w-5 h-5">
        <rect x="3" y="3" width="7" height="7" rx="1" />
        <rect x="14" y="3" width="7" height="7" rx="1" />
        <rect x="3" y="14" width="7" height="7" rx="1" />
        <rect x="14" y="14" width="7" height="7" rx="1" />
      </svg>
    ),
  },
  {
    id: 'topology',
    label: '运行时拓扑',
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" className="w-5 h-5">
        <circle cx="12" cy="5" r="2.5" />
        <circle cx="5" cy="19" r="2.5" />
        <circle cx="19" cy="19" r="2.5" />
        <path d="M12 7.5V12M12 12L5 16.5M12 12L19 16.5" />
      </svg>
    ),
  },
  {
    id: 'reconciliation',
    label: '协调循环',
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" className="w-5 h-5">
        <path d="M4 12h16M4 12l4-4M4 12l4 4" />
        <path d="M20 12H4M20 12l-4-4M20 12l-4 4" opacity="0.4" />
        <rect x="9" y="2" width="6" height="4" rx="1" />
        <rect x="9" y="18" width="6" height="4" rx="1" />
      </svg>
    ),
  },
  {
    id: 'timeline',
    label: '运维时间线',
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" className="w-5 h-5">
        <path d="M12 2v20" />
        <circle cx="12" cy="6" r="2" fill="currentColor" />
        <path d="M14 6h5" />
        <circle cx="12" cy="12" r="2" fill="currentColor" />
        <path d="M10 12H5" />
        <circle cx="12" cy="18" r="2" fill="currentColor" />
        <path d="M14 18h5" />
      </svg>
    ),
  },
  {
    id: 'policies',
    label: '策略管理',
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" className="w-5 h-5">
        <path d="M12 2L3 7v6c0 5.55 3.84 10.74 9 12 5.16-1.26 9-6.45 9-12V7l-9-5z" />
        <path d="M9 12l2 2 4-4" />
      </svg>
    ),
  },
  {
    id: 'changes',
    label: '变更管理',
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" className="w-5 h-5">
        <path d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2" />
        <rect x="9" y="3" width="6" height="4" rx="1" />
        <path d="M9 14l2 2 4-4" />
      </svg>
    ),
  },
]

export default function Sidebar({ activeView, onViewChange }) {
  const [hoveredId, setHoveredId] = useState(null)

  return (
    <div className="w-16 bg-white border-r border-gray-200 flex flex-col items-center py-4 shrink-0">
      {/* Logo */}
      <div className="mb-6 text-xs font-bold text-blue-600 tracking-wider">AOM</div>

      {/* Navigation */}
      <nav className="flex flex-col gap-1 flex-1">
        {views.map(v => {
          const isActive = activeView === v.id
          return (
            <div key={v.id} className="relative">
              <button
                onClick={() => onViewChange(v.id)}
                onMouseEnter={() => setHoveredId(v.id)}
                onMouseLeave={() => setHoveredId(null)}
                className={`
                  w-10 h-10 flex items-center justify-center rounded-lg transition-all
                  ${isActive
                    ? 'bg-blue-50 text-blue-600'
                    : 'text-gray-400 hover:text-gray-600 hover:bg-gray-50'
                  }
                `}
              >
                {isActive && (
                  <div className="absolute left-0 top-1/2 -translate-y-1/2 w-0.5 h-5 bg-blue-600 rounded-r" />
                )}
                {v.icon}
              </button>
              {/* Tooltip */}
              {hoveredId === v.id && (
                <div className="absolute left-full ml-2 top-1/2 -translate-y-1/2 px-2 py-1 bg-gray-800 text-white text-xs rounded whitespace-nowrap z-50">
                  {v.label}
                </div>
              )}
            </div>
          )
        })}
      </nav>

      {/* Version */}
      <div className="text-[10px] text-gray-400">v0.2</div>
    </div>
  )
}
