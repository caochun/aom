// Mock data for new API endpoints (billing-platform scenario)

export function mockMetrics() {
  return {
    qps: { current: 1247, trend: [980, 1050, 1100, 1180, 1247], unit: 'req/s', label: 'QPS' },
    p99: { current: 245, trend: [220, 230, 215, 240, 245], unit: 'ms', label: 'P99 延迟' },
    errorRate: { current: 0.12, trend: [0.08, 0.10, 0.09, 0.11, 0.12], unit: '%', label: '错误率' },
    resourceUtil: { current: 62, trend: [55, 58, 60, 61, 62], unit: '%', label: '资源利用率' },
  }
}

export function mockReconciliation() {
  const now = new Date()
  return {
    diffs: [
      {
        category: 'service',
        name: 'billing-service',
        fields: [
          { field: 'version', desired: 'v2.3.0', actual: 'v2.2.1', status: 'drifted' },
          { field: 'replicas', desired: 3, actual: 5, status: 'policy-allowed', note: '弹性伸缩活跃 (min:3, max:10)' },
          { field: 'health', desired: 'healthy', actual: 'healthy', status: 'synced' },
        ]
      },
      {
        category: 'service',
        name: 'user-service',
        fields: [
          { field: 'version', desired: 'v1.4.2', actual: 'v1.4.2', status: 'synced' },
          { field: 'replicas', desired: 3, actual: 3, status: 'synced' },
          { field: 'health', desired: 'healthy', actual: 'healthy', status: 'synced' },
        ]
      },
      {
        category: 'service',
        name: 'bill-service',
        fields: [
          { field: 'version', desired: 'v1.8.0', actual: 'v1.8.0', status: 'synced' },
          { field: 'replicas', desired: 2, actual: 2, status: 'synced' },
          { field: 'health', desired: 'healthy', actual: 'healthy', status: 'synced' },
        ]
      },
      {
        category: 'service',
        name: 'notification-service',
        fields: [
          { field: 'version', desired: 'v1.2.1', actual: 'v1.2.1', status: 'synced' },
          { field: 'replicas', desired: 2, actual: 2, status: 'synced' },
          { field: 'health', desired: 'healthy', actual: 'healthy', status: 'synced' },
        ]
      },
      {
        category: 'infra',
        name: 'mysql-billing',
        fields: [
          { field: 'status', desired: 'running', actual: 'running', status: 'synced' },
          { field: 'replication_lag', desired: '<10s', actual: '2.3s', status: 'synced' },
        ]
      },
      {
        category: 'infra',
        name: 'redis-cache',
        fields: [
          { field: 'status', desired: 'running', actual: 'running', status: 'synced' },
          { field: 'mem_fragmentation', desired: '<1.5', actual: '1.2', status: 'synced' },
        ]
      },
    ],
    pendingActions: [
      {
        id: 'act-1',
        priority: 1,
        type: 'deploy',
        description: '更新 billing-service v2.2.1 → v2.3.0',
        impact: '金丝雀发布: 先更新 1 实例，观察 10 分钟',
        strategy: 'canary',
      },
    ],
    auditTrail: [
      {
        timestamp: new Date(now - 30 * 60000).toISOString(),
        decision: 'billing-service 扩容 3 → 5 实例',
        trigger: 'QPS 超过目标值 800 (当前: 1247)',
        outcome: 'succeeded',
      },
      {
        timestamp: new Date(now - 2 * 3600000).toISOString(),
        decision: 'user-service 健康检查通过',
        trigger: '周期性协调检查',
        outcome: 'no-action',
      },
      {
        timestamp: new Date(now - 5 * 3600000).toISOString(),
        decision: 'redis-cache 主从切换完成',
        trigger: '主节点健康检查连续 3 次失败',
        outcome: 'succeeded',
      },
      {
        timestamp: new Date(now - 24 * 3600000).toISOString(),
        decision: 'notification-service 部署 v1.2.1',
        trigger: '版本漂移检测',
        outcome: 'succeeded',
      },
    ],
  }
}

export function mockTimeline() {
  const now = new Date()
  return {
    events: [
      {
        id: 'evt-1', type: 'scale',
        timestamp: new Date(now - 30 * 60000).toISOString(),
        service: 'billing-service',
        description: '扩容 3 → 5 实例',
        trigger: 'QPS 突增 (1247 > 800 目标值)',
        correlatedWith: ['evt-2'],
      },
      {
        id: 'evt-2', type: 'alert',
        timestamp: new Date(now - 32 * 60000).toISOString(),
        service: 'billing-service',
        description: 'QPS 阈值超标',
        trigger: '自定义指标 qps > 800',
        correlatedWith: [],
      },
      {
        id: 'evt-3', type: 'recovery',
        timestamp: new Date(now - 5 * 3600000).toISOString(),
        service: 'redis-cache',
        description: '故障切换完成: 从节点提升为主节点',
        trigger: '主节点健康检查连续 3 次超时',
        correlatedWith: ['evt-4'],
      },
      {
        id: 'evt-4', type: 'failure',
        timestamp: new Date(now - 5.1 * 3600000).toISOString(),
        service: 'redis-cache',
        description: '主节点无响应',
        trigger: '健康检查超时',
        correlatedWith: [],
      },
      {
        id: 'evt-5', type: 'deploy',
        timestamp: new Date(now - 24 * 3600000).toISOString(),
        service: 'notification-service',
        description: '部署 v1.2.1 (滚动更新)',
        trigger: '版本漂移检测',
        correlatedWith: [],
      },
      {
        id: 'evt-6', type: 'deploy',
        timestamp: new Date(now - 48 * 3600000).toISOString(),
        service: 'user-service',
        description: '部署 v1.4.2 (滚动更新)',
        trigger: '版本漂移检测',
        correlatedWith: [],
      },
      {
        id: 'evt-7', type: 'scale',
        timestamp: new Date(now - 72 * 3600000).toISOString(),
        service: 'billing-service',
        description: '缩容 6 → 3 实例',
        trigger: 'QPS 降低 (420 < 800 目标值), CPU 15%',
        correlatedWith: [],
      },
    ]
  }
}

export function mockChanges() {
  const now = new Date()
  return [
    {
      id: 'cr-20260315-0001',
      app: 'billing-platform',
      env: 'prod',
      target: 'deployment-env',
      category: 'resource_allocation',
      status: 'reviewing',
      title: '增加 billing-service CPU 到 4 核',
      rationale: '月末出账高峰期 CPU 使用率持续 >85%，需要扩容单实例资源',
      requestedBy: '运维-张工',
      reviewedBy: '',
      createdAt: new Date(now - 2 * 3600000).toISOString(),
      updatedAt: new Date(now - 1 * 3600000).toISOString(),
      changes: [
        { path: 'services.billing-service.compute.resources.cpu', old: '2', new: '4' },
        { path: 'services.billing-service.compute.resources.memory', old: '4Gi', new: '8Gi' },
      ],
      comments: [
        { author: '架构师-李工', text: '同意扩容，但建议同时调整 scaling.max 到 12', createdAt: new Date(now - 1.5 * 3600000).toISOString() },
      ],
    },
    {
      id: 'cr-20260314-0003',
      app: 'billing-platform',
      env: 'prod',
      target: 'deployment-env',
      category: 'infra_binding',
      status: 'approved',
      title: 'notification-service 绑定独立 Redis 实例',
      rationale: '通知服务的缓存模式与计费服务差异大，共享 Redis 导致内存碎片率过高',
      requestedBy: 'DBA-王工',
      reviewedBy: '架构师-李工',
      createdAt: new Date(now - 24 * 3600000).toISOString(),
      updatedAt: new Date(now - 12 * 3600000).toISOString(),
      changes: [
        { path: 'dependencies[+]', old: '', new: 'redis-notification (redis:7, standalone)' },
        { path: 'bindings.notification-service.requires[1]', old: 'redis-cache', new: 'redis-notification' },
      ],
      comments: [
        { author: '架构师-李工', text: '已评估影响面，批准', createdAt: new Date(now - 12 * 3600000).toISOString() },
      ],
    },
    {
      id: 'cr-20260313-0001',
      app: 'billing-platform',
      env: '',
      target: 'app-architecture',
      category: 'version_update',
      status: 'applied',
      title: 'billing-service 新增阶梯电价接口',
      rationale: '新增 /api/billing/tiered-pricing 接口，bill-service 需要消费',
      requestedBy: '开发-陈工',
      reviewedBy: '架构师-李工',
      createdAt: new Date(now - 72 * 3600000).toISOString(),
      updatedAt: new Date(now - 48 * 3600000).toISOString(),
      changes: [
        { path: 'services.billing-service.provides[+]', old: '', new: 'http /api/billing/tiered-pricing' },
        { path: 'services.bill-service.consumes[+]', old: '', new: 'billing-service http /api/billing/tiered-pricing' },
      ],
      comments: [],
    },
    {
      id: 'cr-20260310-0002',
      app: 'billing-platform',
      env: 'prod',
      target: 'deployment-env',
      category: 'scaling_policy',
      status: 'verified',
      title: '调整 billing-service 弹性伸缩上限',
      rationale: '历史数据表明月末峰值需要 10 实例，当前 max=10 已不够',
      requestedBy: '运维-张工',
      reviewedBy: '运维主管-赵工',
      createdAt: new Date(now - 120 * 3600000).toISOString(),
      updatedAt: new Date(now - 96 * 3600000).toISOString(),
      changes: [
        { path: 'services.billing-service.scaling.max', old: '10', new: '15' },
      ],
      comments: [
        { author: '运维主管-赵工', text: '确认资源池充足，批准', createdAt: new Date(now - 108 * 3600000).toISOString() },
      ],
    },
    {
      id: 'cr-20260315-0005',
      app: 'billing-platform',
      env: 'prod',
      target: 'deployment-env',
      category: 'network_policy',
      status: 'draft',
      title: 'billing-service 开放对外部支付网关的出站访问',
      rationale: '新增在线支付功能，需要调用外部支付网关 API',
      requestedBy: '开发-陈工',
      createdAt: new Date(now - 0.5 * 3600000).toISOString(),
      updatedAt: new Date(now - 0.5 * 3600000).toISOString(),
      changes: [
        { path: 'network.egress.billing-service.allow[+]', old: '', new: 'https://payment-gateway.energyco.com:443' },
      ],
      comments: [],
    },
  ]
}
