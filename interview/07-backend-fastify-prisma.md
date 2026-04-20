# 07 后端支撑：Fastify / Prisma / PostgreSQL

## 问题 1：为什么后端选 Fastify？
### 回答
因为这个项目的后端定位是“轻量支撑型”，主要职责是鉴权、基础 CRUD、告警状态流转、巡检写入和看板聚合。Fastify 的插件化、类型友好和性能都比较适合这种场景。它比 Express 更强调插件注册、路由模块化和较好的 TS 体验。

### 相关知识点
- Fastify 适合轻量、模块化、性能较好的 Node 服务。
- 对当前项目来说，后端不是主角，但需要稳定且结构清晰。

### 代码定位
- 应用装配：`apps/server/src/app.ts:15`
- 注册插件：`apps/server/src/app.ts:18`
- 注册路由：`apps/server/src/app.ts:38`

### 延伸提示
不要把这题答成“Fastify 天下第一”，说“更适合当前项目定位”就够了。

## 问题 2：后端分了哪些层？
### 回答
当前后端大致分成四层：
1. `app.ts` 做应用装配和插件注册。
2. `routes.ts` 做 HTTP 路由、权限和参数处理。
3. `data.ts` 做查库和 DTO 映射。
4. `prisma.ts` 提供数据库客户端。

这套分层能保证路由层不直接写太多数据库细节，数据层也不碰 HTTP 协议。

### 相关知识点
- 路由层和数据层分离是后端可维护性的基础之一。
- 即使是轻量项目，也值得做最小分层。

### 代码定位
- 应用装配：`apps/server/src/app.ts`
- 认证路由：`apps/server/src/modules/auth/routes.ts`
- 认证数据层：`apps/server/src/modules/auth/data.ts`
- Prisma client：`apps/server/src/lib/prisma.ts`

### 延伸提示
这题不要过度包装成复杂分层，当前是轻量清晰型。

## 问题 3：Prisma 在这个项目里起什么作用？
### 回答
Prisma 是数据库访问层。它把 `User / Pipeline / Device / Alarm / AlarmEvent / Inspection` 这些表映射成可直接在 TypeScript 里调用的模型查询接口，路由和数据层通过 Prisma 查询、创建、更新记录，而不是手写 SQL。

这让当前项目能更快地把业务重点放在接口和数据流上，而不是耗在 SQL 细节上。

### 相关知识点
- Prisma 是 ORM/数据库客户端，不是数据库本身。
- 它的优势是类型体验和开发效率。

### 代码定位
- Prisma client：`apps/server/src/lib/prisma.ts`
- 认证查用户：`apps/server/src/modules/auth/data.ts:48`
- 巡检写入：`apps/server/src/modules/inspections/data.ts`
- 看板聚合巡检：`apps/server/src/modules/dashboard/routes.ts:151`

### 延伸提示
面试时最好把 Prisma 说成“后端支撑工具”，不要硬说成自己精通数据库优化。

## 问题 4：后端统一响应结构有什么好处？
### 回答
当前项目后端统一返回 `{ code, message, data, requestId }`。这样前端请求层可以统一解包和错误处理，不需要每个接口单独适配。`requestId` 还能帮助定位具体请求，方便查日志和排错。

统一响应结构对前后端协作很重要，因为它让接口的“外壳”稳定，业务只需要关注 `data` 部分。

### 相关知识点
- 契约稳定性比字段多寡更重要。
- 统一响应壳能降低请求层复杂度。

### 代码定位
- 响应工具：`apps/server/src/common/response.ts`
- 404 统一返回：`apps/server/src/app.ts:64`
- 前端响应解包：`apps/web/src/services/api/client.ts:75`

### 延伸提示
这题很适合顺带讲 axios client 为什么能统一封装。

## 问题 5：Fastify 在 `app.ts` 里注册了哪些关键能力？
### 回答
主要有三类：
1. `@fastify/cors`，解决浏览器跨域访问。
2. `@fastify/jwt`，提供 JWT 签发和校验能力。
3. `@fastify/websocket`，为 `/ws/alarms` 提供 WS 支撑。

然后再把 auth、pipeline、device、alarm、inspection、dashboard 这些业务路由统一挂到 `/api/v1` 前缀下。

### 相关知识点
- Fastify 的核心思想之一就是插件注册。
- 插件化让非业务能力和业务路由解耦。

### 代码定位
- CORS：`apps/server/src/app.ts:18`
- JWT：`apps/server/src/app.ts:24`
- WebSocket：`apps/server/src/app.ts:29`
- 业务前缀：`apps/server/src/app.ts:38`

### 延伸提示
这是学习 Fastify 时非常关键的入口文件。

## 问题 6：为什么后端 routes.ts 里还有很多手写校验？
### 回答
因为当前项目没有全量切到 Fastify schema-first 模式。现在主要依赖 TypeScript 类型加手写校验来保证运行时安全，例如枚举检查、字段存在性、状态机检查、目标对象存在性等。这样做在小中型项目里能工作，但边界没有 schema-first 那么清晰。

这也是当前技术债之一：已经理解 Fastify schema，但还没有系统落到所有接口里。

### 相关知识点
- TS 类型不能替代运行时校验。
- schema 更适合收口结构校验，业务规则仍需手写。

### 代码定位
- 登录手写校验：`apps/server/src/modules/auth/routes.ts:23`
- 告警状态手写校验：`apps/server/src/modules/alarms/routes.ts:125`
- 巡检写入手写校验：`apps/server/src/modules/inspections/routes.ts:66`
- 学习版 schema demo：`apps/server/src/modules/inspections/routes-schema-demo.ts`

### 延伸提示
如果面试官问 schema，你可以承认：已经学习并做了 demo，但没全量改造项目。

## 问题 7：PostgreSQL 在这里主要存哪些数据？
### 回答
当前主要存六类业务数据：用户、管线、设备、告警、告警事件、巡检。用户用于登录和角色；管线和设备是场景对象；告警和告警事件是实时业务对象；巡检是执行结果。它们共同构成了整个项目的业务数据基础。

### 相关知识点
- 表拆分应按业务职责，而不是页面划分。
- 快照型数据和轨迹型数据通常要区分。

### 代码定位
- 数据模型：`apps/server/prisma/schema.prisma`
- seed：`apps/server/prisma/seed.ts`

### 延伸提示
这题建议直接按表名 + 职责回答，不要泛泛而谈。

## 问题 8：为什么说这个后端是“支撑型后端”而不是“复杂后端架构”？
### 回答
因为当前后端目标很明确：支撑前端业务闭环，提供基础鉴权、CRUD、状态流转和聚合接口。它没有做复杂的微服务拆分、消息队列、多实例广播、数据库优化等重型后端能力。对于一个前端主导的实习项目，这种后端深度是合理且真实的。

### 相关知识点
- 项目定位决定技术深度，不要为了“看起来全栈”而过度包装。
- 简历里应强调“后端协作能力”，不要硬吹“后端架构能力”。

### 代码定位
- 应用装配：`apps/server/src/app.ts`
- 告警实时：`apps/server/src/modules/alarms/stream.ts`
- 看板聚合：`apps/server/src/modules/dashboard/routes.ts`

### 延伸提示
这题能帮你防止被后端深挖时失真。

## 问题 9：为什么这个项目的 WebSocket 还不算完整生产方案？
### 回答
因为它目前是单进程内存连接池模式，多实例部署时并没有外部消息总线同步；另外也没有更复杂的心跳、退避重连和多租户隔离。当前实现已经足够支撑单实例演示和业务闭环，但还不是重生产级方案。

### 相关知识点
- 进程内连接池适合单实例 demo 或轻量部署。
- 真正的生产级广播通常需要 Redis pub/sub 或消息总线。

### 代码定位
- 进程内连接池：`apps/server/src/modules/alarms/stream.ts:42`
- 代码注释说明：`apps/server/src/modules/alarms/stream.ts:42`

### 延伸提示
这题答得诚实反而更稳。

## 问题 10：如果后端继续演进，你最先会补什么？
### 回答
我会先补三块：
1. 更系统的 schema 校验和响应序列化。
2. refresh token 和更完整的 auth 生命周期。
3. 更生产化的 WebSocket 广播机制和监控。

这些改动都比“盲目增加更多业务表”更有价值，因为它们能提升边界清晰度和系统稳定性。

### 相关知识点
- 技术债优先级应看边界和稳定性。
- 小项目演进时，先补基础设施比先扩业务更划算。

### 代码定位
- `app.ts`：`apps/server/src/app.ts`
- auth：`apps/server/src/modules/auth/routes.ts`
- ws：`apps/server/src/modules/alarms/stream.ts`
- schema demo：`apps/server/src/modules/inspections/routes-schema-demo.ts`

### 延伸提示
这题适合体现你能看清项目下一步，而不是只会堆功能。