# 自主运维平台设计——从第一性原理出发

> 背景：面向某企业信息/通信系统运维场景的自主运维平台设计思考

---

## 先定义"自主"的本质

运维的本质是**管理系统状态**：让实际状态持续趋近于期望状态，并在偏离时做出响应。

"自主"不是"无人"，而是**把判断力从人的大脑转移到系统**，人退化为策略制定者和例外处理者。

这个转移有三个阶梯，对应三个层次：

```
层次三：演化自主   ← 系统能从结果反馈中修正自己的策略
层次二：决策自主   ← 系统能感知状态、判断该做什么、执行并验证
层次一：流程自主   ← 系统能按预定规则执行操作，消除人肉步骤
```

---

## 第一层：流程自主

### 核心命题

> 把运维操作从"靠人记忆"变成"靠系统执行"

这一层解决的不是智能问题，是**知识结构化**问题。

### 平台需要的四个核心模型

#### ① 对象模型（Object Model）

运维管什么？需要一个统一的对象树：

```
IT 资产
├── 应用系统
│   ├── 服务（微服务/单体）
│   └── 版本（制品 + 配置的组合快照）
├── 基础设施
│   ├── 计算（物理机/虚机/容器）
│   ├── 存储（数据库/对象存储/文件系统）
│   └── 网络（负载均衡/防火墙/DNS）
└── 环境
    ├── 安全区（I区/II区/III区）
    └── 地域（总部/分公司/分支机构）
```

每个对象有三个维度的属性：

| 维度 | 含义 | 来源 |
|------|------|------|
| 期望状态（desired） | 应该是什么样 | 配置文件 / CMDB |
| 实际状态（actual） | 现在是什么样 | 监控 / 探测 |
| 历史状态（history） | 曾经是什么样 | 变更记录 |

#### ② 操作模型（Operation Model）

运维做什么？把操作抽象成有结构的对象，而不是脚本：

```yaml
operation:
  id: restart-service
  target: service
  preconditions:
    - service.status == "running"
    - no active alarms on target
  steps:
    - action: drain-traffic
      timeout: 30s
    - action: stop-process
      timeout: 60s
    - action: start-process
      timeout: 120s
    - action: health-check
      retries: 3
  rollback:
    - action: start-process
  postconditions:
    - service.status == "running"
    - service.response_time < 2000ms
```

**前置条件、步骤、回滚、后置验证**是完整四元组，缺一不可：
- 没有前置条件的操作是**危险的**
- 没有后置验证的操作是**盲目的**

#### ③ 工作流模型（Workflow Model）

操作如何组合？复杂运维场景需要编排：

```
触发器（Trigger）→ 工作流实例（Workflow Instance）→ 操作序列（Steps）→ 验证（Verification）
```

工作流的关键特性：

- **幂等性**：同一个工作流执行两次，结果一致
- **可中断**：在任意步骤暂停，等待人工审批或外部事件
- **可审计**：每个步骤的输入输出、执行人、时间戳全部留存

#### ④ 配置变更模型（Configuration Change Model）

前面三个模型描述的是**运行时操作**——重启服务、扩容实例、故障切换。但还有一类同样重要的操作：**对 DSL 配置本身的修改**。

DSL 是声明式的期望状态，但"谁来决定期望状态应该是什么"本身是一个需要管控的过程。为服务分配 4C8G 还是 2C4G、服务绑哪个 MySQL 实例、网络出站规则怎么定——这些都是需要多角色参与的决策：

| 配置变更类型 | 典型决策者 | 需要参与的角色 |
|-------------|-----------|---------------|
| 计算资源分配（CPU/内存/副本数） | 运维工程师 | 容量评估 + 运维主管审批 |
| 基础设施绑定（服务绑哪个 DB/缓存） | DBA + 应用架构师 | 连接方式 + 隔离策略协商 |
| 网络策略（egress/policies） | 安全工程师 | 安全审核 |
| 伸缩策略（scaling min/max/指标） | 运维 + 架构师 | 容量规划 |
| 版本更新（服务版本号） | 开发 + 运维 | 变更评审 |
| 环境晋级（stage → prod） | 运维 + 测试 | 验收确认 |

**核心原则：DSL 保持纯粹的声明式，变更管理是 DSL 之外的独立工作流。**

DSL 只描述"系统应该是什么样"，不混入流程逻辑。决策的**结果**写在 DSL 里，决策的**过程**（谁发起、谁审核、为什么改）由外部工作流管理：

```
变更请求（ChangeRequest）
├── 元信息：谁发起、什么时间、变更原因
├── 变更内容：哪个 DSL 文件、改了什么（结构化 diff）
├── 审核记录：审核人、审核意见
└── 状态机：draft → submitted → approved → applied → verified
                                        ↘ rejected
```

这个工作流和运行时操作的工作流模型（③）是**同构的**——都有发起人、审核人、前置条件、执行、验证。区别在于操作对象：一个是运行中的系统，一个是 DSL 配置文件。

**为什么不把变更流程嵌入 DSL？** DSL 的职责是描述目标状态，不应该承载流程逻辑。如果在 DSL 里加入"谁有权修改这个字段"、"修改需要谁审批"，DSL 就从声明式退化成过程式。变更管理是平台能力，不是配置文件的责任。

**多环境是配置变更的自然载体。** 不同环境通过不同的部署 DSL 文件表达差异，而非"同步"机制：

```
workspace/billing-platform/
  app-arch.yaml               ← 一份，所有环境共享（架构不因环境而变）
  deploy/
    dev.yaml                  ← 1 副本、低资源、无 HA、宽松网络
    test.yaml                 ← 2 副本、中等资源、基本 HA
    stage.yaml                ← 接近生产、完整 HA
    prod.yaml                 ← 完整配置、HA、监控、金丝雀、严格网络
```

dev 用 1 副本而 prod 用 3 副本，不是需要修复的"偏差"，而是**不同环境对同一架构的不同部署决策**。环境晋级（如"将 stage 验证通过的版本号更新到 prod"）就是一个普通的配置变更请求，走正常的审批流程。

### 这一层最容易踩的坑

**坑一：把流程自动化等同于脚本化**

把 Shell 脚本封装成平台调用，这不是流程自主，这是把混乱藏起来。脚本没有前置验证、没有回滚、没有状态管理，出问题比手工操作更难排查。

**坑二：CMDB 数据不准导致自动化失效**

自动化的前提是知道"当前是什么"。如果 CMDB 里的配置和实际不符，自动化操作就会在错误的假设上执行，后果可能比手工更糟。CMDB 的准确性是流程自主的地基，不是选配项。

**坑三：DSL 直接修改，绕过变更管理**

最危险的场景是：运维人员直接改了 prod.yaml 的 CPU 配置然后 apply，没有经过任何审批。系统忠实执行了"期望状态"，但这个"期望"是未经评估的。DSL 声明了系统应该怎样，但**谁有权改变这个"应该"，需要平台层面的管控，而不是靠人的自觉**。

---

## 第二层：决策自主

### 核心命题

> 系统持续感知实际状态与期望状态的差量，在授权范围内自主决策并执行

这一层是平台能力的核心跃升。

### 架构核心：Reconcile Loop

借鉴 Kubernetes 控制器的设计思想，针对运维场景调整：

```
┌─────────────────────────────────────────────────────────┐
│                    Reconcile Loop                        │
│                                                         │
│  Observe          Diff            Decide        Act     │
│  ───────          ────            ──────        ───     │
│  采集实际   →    计算差量    →   生成动作    →  执行     │
│  状态             (期望-实际)     候选集         (受控)  │
│                                    ↓                    │
│                               Policy Engine             │
│                               (哪些可自动，哪些要审批)   │
└─────────────────────────────────────────────────────────┘
```

#### Observe（观测）

不只是监控告警，要有**主动探测**。

监控告警是被动的（出了问题才知道），主动探测是定期去问"你还好吗"。对于网络隔离的企业环境，主动探测尤其重要——很多告警可能根本发不出来。

```
被动：监控系统推告警 → 平台收到 → 触发响应
主动：平台定期 → 探测目标 → 比对期望状态 → 发现偏差
```

#### Diff（差量计算）

不是简单的字段比对，而是**语义比对**：

```
期望：service A 运行 3 个实例，版本 v2.1
实际：service A 运行 2 个实例，版本 v2.0

差量不是"实例数-1，版本不对"
差量是"需要：扩容1实例 + 升级到v2.1"
这两个操作有顺序依赖：先升级再扩，还是先扩再升？
```

差量计算需要理解**操作语义**，不只是数值差。

#### Decide（决策）

决策引擎要回答三个问题：

1. **做什么（What）**：从差量推导出候选操作集
2. **怎么做（How）**：选择操作策略（激进/保守）
3. **能不能做（Whether）**：Policy Engine 判断是否需要人工介入

**Policy Engine** 是整个决策自主层的安全阀：

```
操作候选
    ↓
┌───────────────────────────────┐
│         Policy Engine         │
│                               │
│  影响面评估  ←── 拓扑知识      │
│  风险评级    ←── 历史数据      │
│  时间窗口    ←── 变更日历      │
│  权限检查    ←── RBAC          │
└───────────────────────────────┘
    ↓                ↓
  自动执行        进入审批队列
```

#### Act（执行）

执行不是一锤子买卖，要有**验证闭环**：

```
执行操作 → 等待稳定期 → 验证后置条件 → 更新实际状态
                ↓
           如果超时/失败 → 触发回滚 → 告警升级
```

### 审批工作流：人在回路的设计

审批不是功能，是**架构约束**。审批模型需要支持分级：

| 审批类型 | 触发条件 | 审批人 |
|----------|----------|--------|
| 自动审批 | 低风险 + 工作时间窗口 | 无需人工 |
| 单人审批 | 中风险 或 非工作时间 | 运维负责人 |
| 双人复核 | 高风险 / 生产核心系统 | 运维 + 安全双签 |
| 报批审批 | 极高风险 / 跨区操作 | 需走 OA 流程 |

**关键设计要点：审批流程本身也要自动化。**

"需要审批"不等于"发个消息等人回"。审批请求要有：
- 清晰的操作描述和影响面分析（帮审批人快速判断）
- 超时自动降级（审批超时 → 升级给上级 → 最终自动拒绝）
- 审批上下文（为什么要做这个操作，触发来源）

### 最重要的设计原则：渐进式授权

不要一开始就给系统完整的自主权，从保守到积极逐步扩大边界：

```
阶段一（Shadow Mode）：系统生成操作建议，人工执行，收集准确率数据
阶段二（Assisted Mode）：人工审批后系统执行，人工验证结果
阶段三（Supervised Mode）：低风险操作自动执行，人工抽检
阶段四（Autonomous Mode）：大部分操作自动执行，异常才通知人
```

每个阶段需要量化指标作为晋级条件，例如"连续 30 天操作准确率 > 99.5% 才能进入下一阶段"。

---

## 第三层：演化自主

### 核心命题

> 系统从每次操作的结果中提取经验，持续优化自己的决策策略

这一层是平台从"工具"变成"专家"的关键。

### 演进的三条路径

#### 路径一：操作经验积累（最容易实现）

把每次操作的输入输出结构化存储，形成**操作经验库**：

```
经验记录 = {
    场景指纹:   操作前的环境状态特征向量
    操作序列:   执行了什么步骤
    结果:      成功 / 失败 / 部分成功
    耗时分布:   各步骤耗时
    副作用:    操作后发生了哪些告警（正常现象 or 副作用）
    回滚情况:   是否触发了回滚
}
```

当下次遇到相似场景时，系统可以：
- 推荐历史上成功率高的操作策略
- 预警历史上这个操作经常引发的副作用
- 估计操作耗时（帮助变更窗口规划）

#### 路径二：策略自动调优（中等难度）

Policy Engine 里的阈值初始是人工设定的，但应该能根据历史数据自动校准：

```
初始策略：重启服务 = 低风险，自动执行
观测到：某类服务重启后，30% 概率触发上游告警
策略调整：该类服务重启 → 升为中风险，需要审批
```

这不是"AI 改规则"，而是**数据驱动的规则审查**，最终还是人确认后生效。

#### 路径三：根因推理能力增长（最难，最有价值）

告警来了，不只是执行预案，而是能推断根因：

```
原始告警：数据库连接池耗尽
                ↓
传统做法：执行"重启应用服务器"预案
                ↓
演进后：
  - 查历史：类似告警上次根因是慢查询堆积
  - 查现状：当前是否有长时间运行的 SQL？
  - 推断根因：
      是慢查询    → 执行"终止慢查询 + 清理连接池"
      是连接泄漏  → 执行"重启特定实例 + 告警研发"
      是流量突增  → 执行"扩容 + 限流"
```

根因推理需要**拓扑感知**（知道系统之间的依赖关系）和**时序关联**（知道告警之间的时间顺序）。

### 演进的基础设施要求

演化自主不能凭空发生，需要平台底层支撑：

**数据要求：**
- 操作日志：结构化，不是文本日志
- 状态快照：操作前后的完整状态对比
- 关联图谱：告警-操作-结果的因果链
- 反馈机制：操作结果的人工标注（误操作 / 根因判断错误）

**反馈闭环：**
```
执行操作 → 收集结果 → 人工评价 → 更新经验库 → 影响下次决策
```

---

## 三层的协同关系

三个层次不是独立的，它们是**同一个系统的不同成熟度阶段**：

```
第三层（演进）
    ↕  经验反哺策略，策略指导操作
第二层（决策）
    ↕  决策需要结构化操作，操作结果反馈给决策
第一层（流程）
```

### 建设顺序与设计顺序相反

实际建设顺序只能是 **1 → 2 → 3**，但**设计要从第三层往回推**。

如果一开始不考虑"将来要支持演进"：
- 第一层的日志就会是非结构化文本
- 第二层的决策过程就不会被记录
- 等到想做第三层时发现没有数据，一切要推倒重来

**这是大型平台建设最常见的陷阱：按阶段需求设计，导致层层返工。**

正确做法是：在第一层建设时，就按第三层的数据需求设计日志结构和状态模型；在第二层建设时，就把决策过程完整记录下来，即使暂时没有系统来消费这些数据。

---

## 典型实例：电费营销微服务系统的全生命周期

> 以下用一个从部署上线到日常运维到故障自愈的完整生命周期，逐层展示自主运维平台如何工作。

### 系统背景

某企业新建的电费营销微服务系统，取代原有单体应用，服务 2000 万用户的电费查询、缴费、账单推送等功能。

#### 服务拓扑

```
                        ┌──────────┐
            用户请求 ──→│ API 网关  │
                        └────┬─────┘
                   ┌─────────┼──────────┐
                   ↓         ↓          ↓
            ┌──────────┐ ┌────────┐ ┌──────────┐
            │ 用户服务  │ │费用服务│ │ 账单服务  │
            └────┬─────┘ └───┬────┘ └────┬─────┘
                 │           │           │
                 ↓           ↓           ↓
            ┌────────┐  ┌────────┐  ┌────────┐
            │ MySQL  │  │ MySQL  │  │ MySQL  │
            │(用户库) │  │(费用库)│  │(账单库) │
            └────────┘  └────────┘  └────────┘
                              ↑
                         ┌────────┐
                         │ Redis  │ (缓存 + 会话)
                         └────────┘
                              ↑
            ┌──────────┐ ┌──────────┐
            │消息队列   │ │通知服务   │
            │(RabbitMQ)│→│(短信/邮件)│
            └──────────┘ └──────────┘
```

#### 环境规划

四套环境，各有不同的部署 DSL（参见前文"配置变更模型"中的多环境设计）：

```
开发环境 (dev)     ← 开发人员自测，deploy/dev.yaml
测试环境 (test)    ← 集成测试 + 验收，deploy/test.yaml
预生产环境 (stage) ← 仿真验证，安全III区，deploy/stage.yaml
生产环境 (prod)    ← 线上服务，安全III区，deploy/prod.yaml
```

以下实例以 prod 环境为主线展示。

---

### 阶段一：首次部署上线

#### 没有平台时怎么部署？

```
运维人员拿到一份 Word 部署手册（38页），手工操作：

第 1 天：
  1. 申请 6 台虚拟机（提工单，等 3 天）
  2. 安装操作系统、配置网络（手动）
  3. 安装 JDK、Nginx、Docker（手动）

第 4 天：
  4. 部署 MySQL 三套实例，导入建表脚本
  5. 部署 Redis 集群
  6. 部署 RabbitMQ
  7. 分别验证连通性（手动 telnet）

第 5 天：
  8. 部署 5 个微服务（逐个改配置文件、拷贝 jar 包、写启动脚本）
  9. 配置 Nginx 路由
  10. 联调测试

第 6~7 天：
  11. 出了问题，发现第 8 步某个配置写错了
  12. 改完重来一遍
  13. 再次联调，通过

部署到生产环境时，重复以上全部步骤，再来 7 天。
```

#### 第一层（流程自主）：部署即代码

把 Word 文档变成结构化的声明式定义：

**应用拓扑描述**（`app-arch.yaml`）

不只描述"有哪些服务"，还描述服务之间的**运行时调用关系**（`provides`/`consumes`），为后续影响面分析提供拓扑知识：

```yaml
# app-arch.yaml — 描述"这个系统由什么组成，谁调用谁"
kind: AppArchitecture
name: billing-platform
description: 电费营销微服务系统

services:
  - name: user-service
    pipeline: java-springboot
    repository: https://git.energyco.internal/billing/user-service.git
    provides:
      - protocol: http
        path: /api/users/**

  - name: billing-service
    pipeline: java-springboot
    repository: https://git.energyco.internal/billing/billing-service.git
    depends_on: [user-service]
    provides:
      - protocol: http
        path: /api/billing/**
      - protocol: amqp
        exchange: billing-events
        events: [BillGenerated, PaymentReceived]
    consumes:
      - service: user-service
        protocol: http
        path: /api/users/{id}
      - service: rabbitmq
        protocol: amqp
        queue: order-events

  - name: bill-service
    pipeline: java-springboot
    repository: https://git.energyco.internal/billing/bill-service.git
    depends_on: [billing-service]
    provides:
      - protocol: http
        path: /api/bills/**
    consumes:
      - service: billing-service
        protocol: http
        path: /api/billing/{id}

  - name: notification-service
    pipeline: java-springboot
    repository: https://git.energyco.internal/billing/notification-service.git
    depends_on: [bill-service]
    consumes:
      - service: rabbitmq
        protocol: amqp
        queue: billing-events
```

**部署环境描述**（`deploy/prod.yaml`）

不只描述"跑几个实例"，还声明**运维策略**——怎么发布（`update_strategy`）、怎么伸缩（`scaling`）、怎么探活（`health_check`）、基础设施怎么高可用（`topology`/`failover`）、出了问题怎么发现（`monitoring`）、部署后怎么验证连通性（`requires`）、网络怎么隔离（`egress`/`policies`）：

```yaml
# deploy/prod.yaml — 描述"部署在哪里、怎么管"
kind: DeploymentEnv
name: billing-prod
environment: prod
app: billing-platform

services:
  - name: user-service
    accepts: docker-image
    version: v1.4.2
    compute:
      type: docker-container
      resources:
        cpu: "2"
        memory: 4Gi
        replicas: 3
      ports: [8081]
    update_strategy:
      type: rolling
      max_unavailable: 1
    health_check:
      liveness:
        http: /actuator/health
        interval: 10s
        timeout: 5s
        failure_threshold: 3
      readiness:
        http: /actuator/health/readiness
        interval: 5s

  - name: billing-service
    accepts: docker-image
    version: v2.3.0
    compute:
      type: docker-container
      resources:
        cpu: "4"
        memory: 8Gi
        replicas: 3
      ports: [8082]
    update_strategy:
      type: rolling
      max_unavailable: 1
      canary:
        instances: 1
        observation_period: 10m
        rollback_on:
          - "error_rate > 1%"
          - "p99 > 3000ms"
    scaling:
      min: 3
      max: 10
      metrics:
        - type: cpu
          target: "70%"
        - type: custom
          name: qps
          target: "800"
    health_check:
      liveness:
        http: /actuator/health
        interval: 10s
        timeout: 5s
        failure_threshold: 3
      readiness:
        http: /actuator/health/readiness
        interval: 5s

  - name: bill-service
    accepts: docker-image
    version: v1.8.0
    compute:
      type: docker-container
      resources:
        cpu: "2"
        memory: 4Gi
        replicas: 2
      ports: [8083]
    update_strategy:
      type: rolling
      max_unavailable: 1
    health_check:
      liveness:
        http: /actuator/health
        interval: 10s

  - name: notification-service
    accepts: docker-image
    version: v1.2.1
    compute:
      type: docker-container
      resources:
        cpu: "1"
        memory: 2Gi
        replicas: 2
      ports: [8084]
    update_strategy:
      type: rolling
      max_unavailable: 1

dependencies:
  - name: mysql-user
    type: mysql:8.0
    provision:
      via: docker
      image: mysql:8.0
      env:
        MYSQL_ROOT_PASSWORD: "${vault.mysql-user-root-pwd}"
        MYSQL_DATABASE: user_db
    topology:
      mode: master-slave
      slaves: 1
    failover:
      auto: true
      max_replication_lag: 10s
    backup:
      schedule: "0 2 * * *"
      retention: 7d
    monitoring:
      - metric: connections_used_ratio
        threshold: "90%"
        severity: critical

  - name: mysql-billing
    type: mysql:8.0
    provision:
      via: docker
      image: mysql:8.0
      env:
        MYSQL_ROOT_PASSWORD: "${vault.mysql-billing-root-pwd}"
        MYSQL_DATABASE: billing_db
    topology:
      mode: master-slave
      slaves: 1
    failover:
      auto: true
      max_replication_lag: 10s
    backup:
      schedule: "0 2 * * *"
      retention: 7d

  - name: redis-cache
    type: redis:7
    provision:
      via: docker
      image: redis:7-alpine
    topology:
      mode: master-slave
      slaves: 1
    failover:
      auto: true
      max_replication_lag: 5s
    monitoring:
      - metric: mem_fragmentation_ratio
        threshold: "1.5"
        severity: warning
      - metric: connected_clients
        threshold: "90%"
        severity: critical

  - name: rabbitmq
    type: rabbitmq:3.12
    provision:
      via: docker
      image: rabbitmq:3.12-management
      env:
        RABBITMQ_DEFAULT_USER: admin
        RABBITMQ_DEFAULT_PASS: "${vault.rabbitmq-pwd}"
    topology:
      mode: cluster

bindings:
  - service: user-service
    requires:
      - dependency: mysql-user
        protocol: jdbc
        verify: "SELECT 1"
        timeout: 10s
      - dependency: redis-cache
        protocol: redis
        verify: PING
        timeout: 5s
    env:
      SPRING_DATASOURCE_URL: "jdbc:mysql://${mysql-user.host}:${mysql-user.config.port}/user_db"
      SPRING_DATASOURCE_PASSWORD: "${vault.mysql-user-root-pwd}"
      SPRING_REDIS_HOST: "${redis-cache.host}"

  - service: billing-service
    requires:
      - dependency: mysql-billing
        protocol: jdbc
        verify: "SELECT 1"
        timeout: 10s
      - dependency: redis-cache
        protocol: redis
        verify: PING
      - dependency: rabbitmq
        protocol: amqp
        verify: "LIST QUEUES"
        timeout: 10s
    env:
      SPRING_DATASOURCE_URL: "jdbc:mysql://${mysql-billing.host}:${mysql-billing.config.port}/billing_db"
      SPRING_DATASOURCE_PASSWORD: "${vault.mysql-billing-root-pwd}"
      SPRING_REDIS_HOST: "${redis-cache.host}"
      SPRING_RABBITMQ_HOST: "${rabbitmq.host}"

  - service: notification-service
    requires:
      - dependency: rabbitmq
        protocol: amqp
        verify: "LIST QUEUES"
        timeout: 10s
    env:
      SPRING_RABBITMQ_HOST: "${rabbitmq.host}"
      SMS_GATEWAY_URL: "http://sms-gateway.internal:9090"

network:
  ingress:
    - name: main-gateway
      type: nginx
      bind: { ip: "0.0.0.0", http: 80, https: 443 }
      routes:
        - path: /api/users
          service: user-service
          port: 8081
        - path: /api/billing
          service: billing-service
          port: 8082
        - path: /api/bills
          service: bill-service
          port: 8083
  egress:
    - service: notification-service
      allow:
        - target: sms-gateway.internal
          port: 9090
          protocol: http
    - service: billing-service
      allow: []                        # 禁止访问外部网络
  policies:
    - from: bill-service
      to: [billing-service]
      ports: [8082]
    - from: notification-service
      to: [billing-service]
      ports: [8082]
```

**平台自动生成执行计划**

```
$ ops-platform plan billing-platform prod

执行计划 billing-platform / prod
=====================================

阶段 1: BUILD (4 steps)
  [pending] build user-service         → maven package + docker build (v1.4.2)
  [pending] build billing-service      → maven package + docker build (v2.3.0)
  [pending] build bill-service         → maven package + docker build (v1.8.0)
  [pending] build notification-service → maven package + docker build (v1.2.1)

阶段 2: PROVISION (4 steps)
  [pending] provision mysql-user       → docker mysql:8.0 (master-slave, 1 slave)
  [pending] provision mysql-billing    → docker mysql:8.0 (master-slave, 1 slave)
  [pending] provision redis-cache      → docker redis:7   (master-slave, failover=auto)
  [pending] provision rabbitmq         → docker rabbitmq:3.12 (cluster)

阶段 3: DEPLOY (4 steps, 拓扑排序)
  [pending] deploy user-service        → 3 instances, rolling (health: /actuator/health)
  [pending] deploy billing-service     → 3 instances, canary 1→观察10m→全量 (after: user-service)
  [pending] deploy bill-service        → 2 instances, rolling (after: billing-service)
  [pending] deploy notification-service→ 2 instances, rolling (after: bill-service)

阶段 4: VERIFY CONNECTIVITY (3 steps)
  [pending] verify user-service        → mysql-user (SELECT 1), redis-cache (PING)
  [pending] verify billing-service     → mysql-billing (SELECT 1), redis-cache, rabbitmq
  [pending] verify notification-service→ rabbitmq (LIST QUEUES)

阶段 5: NETWORK (1 step)
  [pending] configure main-gateway     → nginx routes (3 rules) + egress + policies

总计: 16 steps, 0 skipped

确认执行? [y/N]
```

注意与之前的差异：**计划里多了版本号、高可用拓扑、发布策略、健康检查路径、连通性验证、网络策略**——这些全部来自 DSL 声明，不再靠运维人员记忆。

**第一层的价值**：同一套定义文件，dev/test/stage/prod 四个环境全部一键部署，不再依赖 Word 手册，不再因为"配置少写一个字母"而反复排错。

---

### 阶段二：日常版本发布

系统上线后，费用服务需要发一个新版本，增加阶梯电价计算功能。

#### 没有平台时的发布流程

```
1. 开发提交代码 → 打包 → 把 jar 发给运维
2. 运维写变更单 → 等审批 → 登录服务器
3. 手动停掉旧版本 → 替换 jar 包 → 改配置 → 启动
4. 验证功能 → 测试人员手动回归
5. 如果失败 → 把旧 jar 包找出来 → 恢复

问题：
  - 发布窗口只能选半夜（怕影响业务）
  - 回滚靠"有没有备份旧包"，经常找不到
  - 3个实例手动逐个操作，容易遗漏
```

#### 第一层：发布操作标准化

```yaml
operation:
  id: rolling-update
  target: service
  risk_level: medium
  params:
    new_version: string         # 新版本号
    canary_ratio: float         # 金丝雀比例，默认 0.33
  preconditions:
    - target.status == "running"
    - target.healthy_instances >= target.min_instances
    - new_version != target.current_version
  steps:
    # 第一步：金丝雀发布——只更新 1 个实例
    - action: deploy-instance
      params:
        instance: target.instances[0]
        version: new_version
      timeout: 300s

    - action: health-check
      params:
        instance: target.instances[0]
        checks: [http_200, response_time_p99, error_rate]
        duration: 300s            # 观察 5 分钟
      gate: canary-verification   # 这里暂停，等验证通过

    # 第二步：全量滚动更新
    - action: rolling-deploy
      params:
        instances: target.instances[1:]
        version: new_version
        batch_size: 1             # 每次更新 1 个实例
        interval: 60s             # 每批间隔 60 秒
      timeout: 600s

    - action: health-check
      params:
        scope: all_instances
        checks: [http_200, response_time_p99, error_rate]
        duration: 120s

  rollback:
    - action: rolling-deploy
      params:
        version: target.previous_version
        batch_size: all           # 回滚时全量一起回
  postconditions:
    - target.all_instances.version == new_version
    - target.error_rate < 0.1%
    - target.response_time_p99 < 2000ms
```

这份操作定义说清楚了几件事：先金丝雀再全量、观察 5 分钟确认无误、失败自动回滚到旧版本。**无论谁来执行，步骤都一样。**

#### 第二层：差量感知 + 智能调度

开发提交了新的 Docker 镜像 `billing-service:v2.3.0`。平台自动感知到期望状态变化：

```
期望状态变更检测：
  billing-service 期望版本: v2.2.1 → v2.3.0
  其他服务: 无变化

差量分析：
  ┌──────────────────────────────────────────────────┐
  │ 变更影响分析                                      │
  │                                                   │
  │ 直接变更:  billing-service v2.2.1 → v2.3.0        │
  │ 代码变更:  +1200行 / -300行 (主要在计费模块)       │
  │ 配置变更:  新增 2 个配置项(阶梯电价相关)           │
  │ 数据库变更: 新增 1 张表, 修改 1 张表               │
  │                                                   │
  │ 下游影响:  bill-service (依赖 billing-service)     │
  │           notification-service (间接依赖)          │
  │ 下游需更新: 否 (API 向后兼容)                      │
  │                                                   │
  │ 风险评级:  中 (含数据库结构变更)                    │
  │ 建议发布窗口: 工作日 10:00-16:00 (非月末出账期)    │
  └──────────────────────────────────────────────────┘
```

关键能力：
- **拓扑感知**：通过 `consumes` 声明知道 bill-service 调用 billing-service 的 `/api/billing/{id}`，自动评估下游影响——不再依赖人工记忆"谁调了谁"
- **变更日历**：避开月末出账高峰，自动推荐发布窗口
- **数据库变更检测**：发现有 DDL 变更，自动升级风险等级
- **发布策略**：从 DSL 的 `update_strategy.canary` 读取金丝雀参数，不需要每次发布时手动指定

```
Plan 生成：

  Phase 1: DATABASE MIGRATION
    [pending] billing-db: 执行 flyway migrate (v2.2.1 → v2.3.0)

  Phase 2: ROLLING UPDATE
    [pending] billing-service: 金丝雀发布 1/3 实例
    [gate]   canary-verification: 观察 5 分钟
    [pending] billing-service: 全量滚动更新 2/3 实例

  Phase 3: DOWNSTREAM VERIFICATION
    [pending] bill-service: 集成健康检查
    [pending] notification-service: 集成健康检查

  Phase 4: SMOKE TEST
    [pending] 执行端到端冒烟测试套件

  Policy Engine 决定:
    风险等级: 中 (含 DB 变更)
    审批要求: 单人审批 + DBA 确认数据库脚本
```

注意第二层做了几件第一层做不到的事：
1. **自动识别需要数据库迁移**，并把它排在服务更新之前
2. **自动安排下游验证**，确认 billing-service 的变更不影响 bill-service
3. **增加端到端冒烟测试**，不只是单服务健康检查

#### 第三层：发布经验积累与优化

经过 20 次发布后，系统积累了这些经验：

```
发布经验分析报告：

billing-service 历史发布统计（最近 20 次）：
  成功率:              95% (19/20)
  平均发布耗时:        23 分钟
  金丝雀阶段发现问题:  3 次 (15%)
  全量阶段发现问题:    1 次 (5%)
  回滚次数:            1 次

金丝雀观察期分析：
  5 分钟内发现问题:    2 次
  5 分钟后才暴露问题:  1 次 (第 8 分钟，内存泄漏)
  → 建议: 将金丝雀观察期从 5 分钟延长到 10 分钟

发布时间分析：
  周一发布失败率:      20%（全周最高）
  周三发布失败率:      0%（全周最低）
  → 建议: 优先选择周二~周四作为发布窗口

依赖风险模式：
  billing-service 更新后 bill-service 出现异常: 2/20 次
  每次都是因为 billing-service 返回了新的字段格式
  → 建议: billing-service 发布前，自动运行 bill-service 的契约测试
```

系统自动将这些经验应用到下一次发布：

```
第 21 次发布，Plan 自动调整：

  变更（与之前相比）：
  [调整] 金丝雀观察期: 5min → 10min      (基于历史数据)
  [新增] Phase 0: 契约测试                (基于依赖风险模式)
  [新增] 发布窗口建议: 周三 14:00          (基于成功率统计)
  [调整] 超时时间: 300s → 240s             (基于历史耗时 p99)
```

---

### 阶段三：月末出账高峰的弹性伸缩

每月 25~28 日是电费出账高峰，费用服务的请求量是平时的 5 倍。

#### 第一层：伸缩操作定义

```yaml
operation:
  id: scale-out-service
  target: service
  risk_level: low
  params:
    target_instances: int
  preconditions:
    - target_instances > target.current_instances
    - target_instances <= target.max_instances      # 不超过上限
    - compute.available_resources >= required        # 资源够用
  steps:
    - action: create-instances
      params:
        count: target_instances - target.current_instances
        from_image: target.current_version
      timeout: 300s
    - action: health-check
      params:
        scope: new_instances
      timeout: 120s
    - action: register-to-loadbalancer
      params:
        instances: new_instances
  postconditions:
    - target.running_instances == target_instances
    - target.all_instances.healthy == true

operation:
  id: scale-in-service
  target: service
  risk_level: low
  params:
    target_instances: int
  preconditions:
    - target_instances >= target.min_instances       # 不低于下限
    - target.current_load < 60%                      # 负载确实低了
  steps:
    - action: select-instances-to-remove
      params:
        count: target.current_instances - target_instances
        strategy: least-connections                  # 移除连接最少的
    - action: drain-traffic
      timeout: 60s
    - action: deregister-from-loadbalancer
    - action: stop-instances
  postconditions:
    - target.running_instances == target_instances
```

#### 第二层：预测性伸缩决策

Reconcile Loop 不是等到系统撑不住了再扩容，而是**提前预判**：

```
持续观测（每分钟）：
  ┌──────────────────────────────────────────────────┐
  │ billing-service 负载趋势                          │
  │                                                   │
  │ 实例数: 3    CPU: 45%    QPS: 1200    P99: 800ms │
  │                                                   │
  │ 时间上下文:                                       │
  │   今天: 3月25日（出账期第一天）                     │
  │   当前: 09:30                                     │
  │   历史同期 QPS 峰值: 6000 (通常在 10:00~11:00)    │
  │                                                   │
  │ 预判:                                             │
  │   30 分钟后 QPS 预计达到 4000                      │
  │   当前 3 实例容量上限约 QPS 2400                   │
  │   需要在 09:45 前完成扩容                          │
  └──────────────────────────────────────────────────┘

决策：
  操作: scale-out billing-service
  当前: 3 实例 → 目标: 8 实例
  DSL 约束: scaling.min=3, scaling.max=10 → 8 在范围内 ✓
  依据: 历史同期数据 + 当前增长趋势
  时机: 立即（距峰值还有 30 分钟，扩容需要 5 分钟）

Policy Engine：
  风险: 低（扩容操作，不影响现有服务，且在 DSL 声明的 max 范围内）
  决定: 自动执行，通知运维组长

执行：
  09:32  创建 5 个新实例 ✓
  09:35  健康检查通过 ✓
  09:36  注册到负载均衡 ✓
  09:36  通知: billing-service 已扩容 3→8 实例（出账高峰预测）

高峰过后（17:00）：
  观测: QPS 已降至 800, CPU 15%
  决策: scale-in billing-service 8→3 实例
  执行: 逐步缩容，释放资源
```

#### 第三层：伸缩策略的自我修正

```
季度伸缩分析：

1月出账期：
  预测峰值 QPS: 5500    实际峰值: 5800    误差: +5%
  扩容到 8 实例          实际需要: 8       合适 ✓

2月出账期：
  预测峰值 QPS: 5500    实际峰值: 7200    误差: +31%
  扩容到 8 实例          实际需要: 10      不足 ✗
  → 10:15 出现 P99 > 3000ms，紧急追加 2 实例

3月出账期（策略已修正）：
  预测模型调整: 考虑同比增长率（用户数月增 3%）
  预测峰值 QPS: 7400    扩容到 10 实例
  实际峰值: 7100        资源利用率: 85%   合适 ✓

策略演进记录：
  v1: 固定扩容到 8 实例（拍脑袋）
  v2: 基于去年同期 × 1.1 系数
  v3: 基于去年同期 × 用户增长率 × 季节系数
      → 预测准确率从 69% 提升到 94%
```

---

### 阶段四：故障场景——Redis 集群异常

上线三个月后，周三下午 14:22，Redis 缓存集群出现问题。

#### 第一层提供的能力

DSL 中已经声明了 Redis 的高可用拓扑和故障切换策略：

```yaml
# deploy/prod.yaml 中的 redis-cache 定义（已在 DSL 中声明）
- name: redis-cache
  type: redis:7
  topology:
    mode: master-slave
    slaves: 1                            # 有 1 个从节点
  failover:
    auto: true                           # 允许自动切换
    max_replication_lag: 5s              # 延迟不超过 5s 才可切换
  monitoring:
    - metric: mem_fragmentation_ratio
      threshold: "1.5"
      severity: warning                  # 碎片率预警
    - metric: connected_clients
      threshold: "90%"
      severity: critical
```

平台基于这些声明，自动生成了 Redis 相关的操作预案：

```yaml
operation:
  id: redis-failover
  target: redis-cluster
  risk_level: high
  preconditions:
    - redis.slave_nodes >= 1             # 有从节点可切换
  steps:
    - action: check-replication-lag
      params:
        max_lag: 10s                     # 确认从节点数据延迟可接受
    - action: promote-slave
      timeout: 30s
    - action: update-dns-or-config       # 更新所有消费方的连接地址
    - action: verify-connectivity
      params:
        clients: [user-service, billing-service, bill-service]
    - action: health-check
      duration: 120s
  rollback:
    - action: revert-dns
    - action: demote-new-master
  postconditions:
    - redis.master.status == "running"
    - all_clients.redis_connection == "healthy"
```

#### 第二层的处理过程

```
14:22:00  Observe
          监控检测: redis-cache 主节点响应超时
          主动探测: PING 失败，连续 3 次
          关联现象:
            - user-service: Redis 连接异常告警 ×3
            - billing-service: 缓存命中率从 95% 降至 0%
            - bill-service: 响应时间从 200ms 上升到 2800ms

14:22:05  Diff
          期望: redis-cache 主节点正常，所有服务缓存可用
          实际: redis-cache 主节点不可达
          影响面:
            直接影响: 3 个服务的缓存失效
            间接影响: 所有请求回源数据库，数据库压力预计 ↑400%
            用户感知: 响应变慢但未中断（服务有降级策略，跳过缓存直查 DB）

14:22:08  Decide
          候选操作:
            A. redis-failover（主从切换）  → 恢复时间 ~2min
            B. redis-restart（重启主节点） → 恢复时间 ~5min，可能丢数据
            C. 等待自动恢复               → 不确定

          探测: redis-cache 从节点状态
            → 从节点健康，复制延迟 2 秒
            → DSL 声明: topology.mode=master-slave, failover.auto=true

          决策: 选择 A（redis-failover），因为：
            - 从节点健康且延迟 2s < failover.max_replication_lag (5s)
            - DSL 声明 failover.auto=true，主从切换已预授权
            - 2 秒数据延迟在可接受范围（缓存数据可重建）

          Policy Engine:
            风险: 高（基础设施主从切换）
            当前数据库压力: 已在上升（需要尽快恢复）
            决定: 需要单人审批，但标记为【紧急】
                  审批超时: 5 分钟（超时后自动执行）

14:22:10  推送审批（紧急模式）
          ┌────────────────────────────────────────────┐
          │ [紧急审批] Redis 主从切换            14:22  │
          │                                            │
          │ 故障: redis-cache 主节点不可达              │
          │ 影响: 3 个服务缓存失效，DB 压力 ↑400%       │
          │ 操作: 切换从节点为主节点                     │
          │ 从节点状态: 健康，延迟 2s                    │
          │ 风险: 高（但不执行风险更高）                 │
          │                                            │
          │ ⚠ 5 分钟内未审批将自动执行                  │
          │                                            │
          │ [批准]  [拒绝]  [延长等待]                  │
          └────────────────────────────────────────────┘

14:23:05  运维组长批准

14:23:06  Act — 执行 redis-failover
          step 1: 检查复制延迟 → 1.8s ✓
          step 2: 从节点提升为主节点 ✓
          step 3: 更新服务配置指向新主节点 ✓
          step 4: 验证 3 个服务 Redis 连接 ✓
          step 5: 持续观察 2 分钟 ✓

14:25:10  所有指标恢复正常
          缓存命中率: 0% → 72%（缓存预热中） → 30分钟后回到 94%
          服务响应时间: 恢复到 200ms
          数据库压力: 恢复正常

14:25:11  事件关闭，归档完整处置链
```

#### 第三层：从故障中学习

```
事后分析（自动生成）：

根因调查：
  Redis 主节点进程 OOM Killed
  原因: 内存碎片率持续增长，从 1.1 → 1.8 → 2.3（一个月）
  触发: 内存碎片率达到 2.3 时，实际内存占用超过物理内存限制

经验提取：
  1. 事前指标: redis 内存碎片率 > 1.5 时应预警
     → 新增监控规则: mem_fragmentation_ratio > 1.5 → 告警
     → 新增操作预案: redis-defrag（在线碎片整理）

  2. 影响模式: Redis 故障 → 缓存击穿 → DB 压力飙升
     → 建议: billing-service 增加本地二级缓存（Caffeine）
             降低 Redis 故障时对 DB 的冲击
     → 创建优化工单分配给应用开发组

  3. 策略更新:
     原策略: Redis 故障 → 高风险 → 需审批
     建议:   Redis 主从切换（从节点健康且延迟<5s时）
             → 降为中风险 → 自动执行
     理由:   历史 3 次切换全部成功，从节点始终可靠
     状态:   待运维组长确认

  4. 预防措施:
     每周自动检查 Redis 内存碎片率
     碎片率 > 1.5: 自动执行在线碎片整理（低风险，自动）
     碎片率 > 2.0: 告警 + 安排维护窗口重启（中风险）

时间线复盘：
  从故障发生到恢复: 3 分 10 秒
  人工介入时间: 55 秒（只有审批这一个环节）
  如果按策略更新建议执行: 下次可做到 0 人工介入，2 分钟恢复
```

---

### 三层能力全景对照表

以上面四个阶段为例，对照三层各自的角色：

```
              第一层(流程)           第二层(决策)            第三层(演进)
              ───────────          ───────────           ───────────
首次部署     声明式定义消除       跨模型校验（绑定        -
             手工操作              ↔ 依赖一致性）

版本发布     标准化滚动更新       差量感知（只更新         优化金丝雀观察期
             金丝雀+回滚保障       变化的服务）            发现最佳发布窗口
                                  影响面自动分析           预测契约兼容风险

弹性伸缩     扩容/缩容操作定义    预测性伸缩              修正预测模型
             幂等、可回滚          （提前 30 分钟扩容）    准确率 69%→94%

故障自愈     主从切换操作预案      根因判断 + 策略匹配     发现碎片率前兆指标
             含前置验证和回滚      审批超时自动执行         从灭火到防火
```

### 核心启示

1. **第一层是地基**：没有结构化的操作定义，上面两层都无从谈起。你不能让系统"自主决定做什么"，如果"做"这个动作本身还是靠人登录服务器敲命令。

2. **第二层是大脑**：它需要三种知识才能做出正确决策——**拓扑知识**（谁依赖谁）、**时间知识**（出账期、发布窗口）、**历史知识**（上次这么做的结果）。这三种知识分别来自对象模型、变更日历和经验库。

3. **第三层是记忆**：它不引入新的执行能力，而是让已有能力越用越准。关键不是算法多先进，而是**数据结构从第一天就设计对了**——操作有结构化记录，决策有完整上下文，结果有人工反馈。

4. **信任的建立是非线性的**：Redis 主从切换，第一次需要审批（3 分钟恢复），第三次建议自动执行（2 分钟恢复）。看起来只快了 1 分钟，但在凌晨 3 点无人值守时，这 1 分钟就是"系统撑住了"和"系统崩了等到早上才发现"的区别。
