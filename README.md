# AOM — 自主运维平台

AOM（Autonomous Operations Management）是一个面向企业应用的自主运维平台。核心理念：**用声明式 DSL 定义系统的期望状态，由平台持续驱动实际状态趋近期望状态，人退化为策略制定者和例外处理者。**

> 详细设计思考见 [docs/autonomous-ops-platform-design.md](docs/autonomous-ops-platform-design.md)

---

## 三层能力模型

```
层次三：演化自主   ← 系统从结果反馈中修正策略（规划中）
层次二：决策自主   ← 系统感知差量、自主决策、受控执行（部分实现）
层次一：流程自主   ← 声明式 DSL 消除人肉操作（已实现）
```

---

## DSL 体系

AOM 围绕两类 Stakeholder 设计 DSL，通过**可部署制品类型**形成契约接口：

```
应用开发者                              基础设施运营者
─────────────────                      ─────────────────────────────
AppPipeline (构建流水线)                DeploymentEnv (部署环境)
AppArchitecture (服务拓扑)              ├── 计算资源 + 运维策略
                                        ├── 基础设施 + 高可用拓扑
Pipeline ──[produces]──► docker-image   ├── 绑定 + 连通性验证
                              ↑         ├── 网络（入站/出站/策略）
                         契约接口        └── 多环境（dev/test/prod）
DeploymentEnv ──[accepts]──┘
```

### AppArchitecture — 服务拓扑

描述应用由哪些服务组成、运行时调用关系（`provides`/`consumes`）。一份定义，所有环境共享。

### DeploymentEnv — 部署环境

描述某个环境下的完整部署配置：计算资源、发布策略（rolling/canary）、弹性伸缩、健康检查、基础设施高可用（主从/集群/故障切换）、备份、监控告警、网络隔离。

不同环境通过不同的 DSL 文件自然表达差异：

```
workspace/billing-platform/
  app-arch.yaml          ← 架构定义，跨环境共享
  deploy/
    dev.yaml             ← 开发：1 副本、低资源、无 HA
    prod.yaml            ← 生产：完整 HA、金丝雀、严格网络
```

### AppPipeline — 构建流水线

描述源码到制品的转换 DAG。支持多出口（jar-file / docker-image），引擎按需规划执行路径。

---

## 配置变更管理

DSL 的修改（资源分配、基础设施绑定、网络策略等）通过外部工作流管控，DSL 本身保持纯粹声明式：

```
ChangeRequest: draft → submitted → approved → applied → verified
                                            ↘ rejected
```

每次变更记录 who/what/why/when，支持审核意见和结构化 diff。

---

## 运维控制中心（Web UI）

6 个视图，覆盖自主运维的核心场景：

| 视图 | 功能 |
|------|------|
| 全局态势（Overview） | 指标仪表盘 + 服务拓扑缩略图 + 活跃事件 |
| 运行时拓扑（Topology） | 三层服务地图（Ingress → Services → Infrastructure），计算外壳包裹服务内核，影响面分析 |
| 协调循环（Reconciliation） | 期望/实际状态 Diff 表 + 待执行动作队列 + 决策审计轨迹 |
| 运维时间线（Timeline） | 事件流 + 类型过滤 + 事件关联 |
| 策略管理（Policies） | 策略卡片 + 伸缩模拟器 + 授权级别控制 |
| 变更管理（Changes） | 配置变更请求列表 + 审批工作流 + 结构化 Diff |

---

## 项目结构

```
aom/
├── domain/                          # 领域模型
│   ├── app_architecture.go          # 服务拓扑（含拓扑排序）
│   ├── deployment_env.go            # 部署环境（计算/策略/基础设施/绑定/网络）
│   ├── pipeline.go                  # 构建流水线 DAG
│   ├── plan.go                      # 执行计划
│   ├── state.go                     # 运行时状态
│   ├── change_request.go            # 配置变更请求 + 状态机
│   ├── resource.go                  # 资源规格
│   └── errors.go
│
├── dsl/                             # DSL 解析层
│   ├── app_arch_parser.go           # AppArchitecture 读写
│   ├── deploy_env_parser.go         # DeploymentEnv 读写
│   ├── pipeline_parser.go           # Pipeline 解析
│   ├── change_request_parser.go     # ChangeRequest 读写
│   ├── validator.go                 # 跨模型一致性校验
│   ├── loader.go                    # Pipeline 模板加载
│   └── templates/
│       └── java-springboot-pipeline.yaml
│
├── engine/                          # 执行引擎
│   ├── engine.go                    # Plan / Apply / GetState
│   ├── planner.go                   # 差量规划（增量检测）
│   ├── executor.go                  # 步骤执行
│   ├── state.go                     # 状态持久化
│   ├── hasher.go                    # 配置哈希（变更检测）
│   ├── interpolator.go             # 绑定模板插值
│   └── runner.go                    # 命令执行器
│
├── internal/api/                    # REST API
│   ├── handler.go                   # 核心 API handlers
│   ├── change_handler.go            # 变更管理 API handlers
│   ├── graph_builder.go             # 拓扑图数据构建
│   └── router.go                    # Gin 路由
│
├── cmd/
│   ├── server/main.go               # HTTP 服务器
│   ├── validate/main.go             # DSL 校验工具
│   └── apply/main.go                # 命令行 apply
│
├── web/                             # 前端（React + Vite + Tailwind）
│   └── src/
│       ├── App.jsx                  # 根组件 + 视图切换
│       ├── components/              # 6 个视图 + 导航组件
│       ├── services/api.js          # API 客户端
│       ├── services/mockData.js     # Mock 数据（渐进式 API 实现）
│       └── hooks/useApi.js          # API Hook（含 mock 降级）
│
├── workspace/                       # 应用工作目录
│   └── billing-platform/           # 电费营销微服务系统示例
│       ├── app-arch.yaml
│       └── deploy/prod.yaml
│
└── docs/
    └── autonomous-ops-platform-design.md  # 设计文档
```

---

## 快速开始

```bash
# 安装依赖
cd web && npm install && cd ..

# 校验示例应用 DSL
go run ./cmd/validate \
  -arch      workspace/billing-platform/app-arch.yaml \
  -deploy    workspace/billing-platform/deploy/prod.yaml \
  -pipelines dsl/templates

# 构建前端
cd web && npx vite build && cd ..

# 启动服务
go run ./cmd/server \
  -workspace workspace \
  -web web \
  -pipelines dsl/templates \
  -port 9090

# 访问
open http://localhost:9090
```

---

## API 概览

| 方法 | 路径 | 说明 |
|------|------|------|
| GET | `/api/v1/apps` | 应用列表 |
| GET | `/api/v1/apps/:app/arch` | 应用架构定义 |
| GET | `/api/v1/apps/:app/envs` | 环境列表 |
| GET | `/api/v1/apps/:app/envs/:env` | 部署环境配置 |
| GET | `/api/v1/graph?app=&env=` | 运行时拓扑图数据 |
| GET | `/api/v1/apps/:app/envs/:env/reconciliation` | 期望/实际状态比对 |
| GET | `/api/v1/apps/:app/envs/:env/timeline` | 事件时间线 |
| GET | `/api/v1/apps/:app/envs/:env/metrics` | 运行指标 |
| GET | `/api/v1/apps/:app/changes` | 变更请求列表 |
| POST | `/api/v1/apps/:app/changes` | 创建变更请求 |
| POST | `/api/v1/apps/:app/changes/:id/submit` | 提交审核 |
| POST | `/api/v1/apps/:app/changes/:id/approve` | 批准 |
| POST | `/api/v1/apps/:app/changes/:id/apply` | 执行变更 |

---

## 当前状态

| 能力 | 状态 |
|------|------|
| 三层 DSL 定义 + 解析 + 跨模型校验 | ✅ |
| 执行引擎（差量规划 + 增量执行） | ✅ |
| REST API（DSL 管理 + 拓扑 + 协调 + 变更管理） | ✅ |
| Web 运维控制中心（6 个视图） | ✅ |
| 配置变更工作流 | ✅ |
| Reconcile Loop 运行时自动协调 | 🚧 |
| 操作模型（前置条件/回滚/后置验证） | 🚧 |
| 渐进式授权（Shadow → Autonomous） | 🚧 |
| 演化自主（经验库 + 策略调优） | 📋 |

---

## 许可证

MIT
