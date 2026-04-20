# 03 鉴权与权限

## 问题 1：这个项目的登录流程是什么？
### 回答
登录流程是：前端在登录页提交用户名和密码，请求后端 `/auth/login`；后端验证账号密码成功后签发 JWT，并返回 `accessToken + user`；前端把 token 和用户信息存到本地，再写入 auth store；之后所有 API 请求通过 axios 拦截器自动带上 `Authorization: Bearer <token>`；路由守卫和页面逻辑再根据 `user.role` 做前端能力裁剪。

### 相关知识点
- JWT 是轻量的无状态认证方式。
- 登录态恢复通常依赖本地存储和 `/auth/me`。
- 鉴权和权限是两件事：前者确认你是谁，后者确认你能做什么。

### 代码定位
- 登录接口：`apps/server/src/modules/auth/routes.ts:22`
- 验证用户：`apps/server/src/modules/auth/data.ts:48`
- auth store：`apps/web/src/features/auth/store.ts:15`
- 请求注入 token：`apps/web/src/services/api/client.ts:29`

### 延伸提示
这题适合按“前端提交 -> 后端校验 -> 前端持久化 -> 后续请求携带”四步讲。

## 问题 2：JWT 里放了什么，为什么这样放？
### 回答
JWT 里放的是 `sub`、`name`、`role`。`sub` 是用户唯一标识，供后端接口识别当前用户；`name` 是展示字段；`role` 用于后续权限判断。这个 payload 足够支持当前项目的登录态和角色校验，不需要把更多用户字段塞进去。

这样做的原则是只放必要信息，避免 token 过大，也减少泄露面。

### 相关知识点
- JWT payload 不是越多越好。
- token 里通常放身份和最基础的授权信息。
- 真正的完整用户信息仍可以通过 `/auth/me` 拿。

### 代码定位
- JWT payload：`apps/server/src/modules/auth/routes.ts:31`
- JWT 注册：`apps/server/src/app.ts:24`

### 延伸提示
如果面试官问“为什么不放权限列表”，你可以说当前项目用角色粒度就足够了。

## 问题 3：前端路由守卫是怎么做的？
### 回答
前端用 `RequireAuth` 和 `RequireRole` 两层守卫。`RequireAuth` 负责判断是否登录，未登录则跳到 `/login`；`RequireRole` 在登录基础上进一步判断角色，比如 `/alarms` 和 `/dashboard` 只允许 admin 进入。

这样做把“是否登录”和“是否有权限访问该页面”拆开，路由定义会更清晰。

### 相关知识点
- 路由守卫是前端体验层，不是最终安全边界。
- 页面级权限和按钮级权限可以同时存在。

### 代码定位
- 路由定义：`apps/web/src/app/router/index.tsx:61`
- 受保护布局：`apps/web/src/app/router/index.tsx:47`
- admin-only 页面：`apps/web/src/app/router/index.tsx:87`
- 守卫组件：`apps/web/src/app/router/guards.tsx`

### 延伸提示
可以说明：即使前端守卫被绕过，后端仍然会校验。

## 问题 4：为什么前后端都做权限控制？
### 回答
因为两边职责不同。前端权限控制负责界面体验，比如隐藏无权限菜单、禁用按钮、避免用户点击后才报错；后端权限控制负责真实安全，防止用户绕过前端直接请求接口。如果只做前端，不安全；只做后端，体验差。

这个项目是双层权限控制：前端裁剪显示，后端校验真实访问。

### 相关知识点
- 前端权限不可信，后端权限必须可信。
- 安全边界永远在后端。
- 最佳实践通常是双层校验。

### 代码定位
- 前端菜单和路由限制：`apps/web/src/app/router/index.tsx:87`
- 后端 `/users` admin-only：`apps/server/src/modules/auth/routes.ts:67`
- 后端 `/alarms/:id/status` admin-only：`apps/server/src/modules/alarms/routes.ts:119`
- 后端 `/inspections` inspector-only：`apps/server/src/modules/inspections/routes.ts:60`

### 延伸提示
这是面试中很基础但很重要的一题，回答要直接。

## 问题 5：`admin` 和 `inspector` 在前端具体差异有哪些？
### 回答
主要有三类差异：
1. 页面访问差异：`alarms` 和 `dashboard` 只给 admin。
2. 工作台操作差异：绘制新增管线、模拟新告警、右侧新增管线/设备入口只给 admin。
3. 巡检页差异：admin 只读查看，inspector 可以提交巡检表单。

也就是说，两个角色不是完全两套页面，而是“统一壳 + 差异能力”。

### 相关知识点
- 统一工作台比两套页面更利于维护。
- 权限差异最好在同一交互骨架里裁剪，而不是复制页面。

### 代码定位
- 路由差异：`apps/web/src/app/router/index.tsx:87`
- 工具栏绘制差异：`apps/web/src/features/scene/components/SceneToolbar.tsx:94`
- 巡检页提交差异：`apps/web/src/pages/inspections/InspectionsPage.tsx:281`
- 工作台 admin 判断：`apps/web/src/pages/workspace/WorkspacePage.tsx:59`

### 延伸提示
这题可以很自然地引到“为什么不用两套页面”。

## 问题 6：后端怎么识别当前登录用户？
### 回答
后端在请求进入受保护接口前，会通过 `ensureAuth` 校验 JWT，并把解析后的用户信息挂到 `request.user` 上。之后路由层就可以通过 `request.user.sub` 识别用户 ID，通过 `request.user.role` 做角色判断。

所以后端大部分权限逻辑都依赖 `request.user`，不是自己重复解析 token。

### 相关知识点
- Fastify 的 preHandler 适合做鉴权守卫。
- JWT 校验后通常会把身份挂到 request 上，供后续中间层复用。

### 代码定位
- JWT 注册：`apps/server/src/app.ts:24`
- 登录后 `/auth/me` 用 `request.user`：`apps/server/src/modules/auth/routes.ts:53`
- `/alarms` 用 `request.user.role`：`apps/server/src/modules/alarms/routes.ts:96`
- `/inspections` 用 `request.user.sub`：`apps/server/src/modules/inspections/routes.ts:132`

### 延伸提示
你可以把 `request.user` 理解成“已经解好的登录身份”。

## 问题 7：当前项目做了无感刷新吗？
### 回答
没有。当前项目只有 `accessToken`，没有 `refresh token`。如果后端返回 401，前端会清空登录态并跳到登录页。这是一个轻量实现，适合当前项目规模，但不适合长时在线的生产系统。

所以如果面试官问，你要明确说：当前是简化版 JWT 鉴权，没有做 token 续期。

### 相关知识点
- 无感刷新通常需要 access token + refresh token 双 token 方案。
- 401 直接退出是最简单可行的实现，但体验一般。

### 代码定位
- 401 清登录态：`apps/web/src/services/api/client.ts:42`
- 登录存储：`apps/web/src/features/auth/store.ts:18`

### 延伸提示
可以补一句：如果继续演进，我会在请求层做 refresh 队列重放。

## 问题 8：为什么 `/users` 只允许 admin 调用？
### 回答
因为这个接口的主要用途是“告警指派时拉巡检员候选列表”。这个动作属于管理动作，不属于巡检员职责。把 `/users` 限制为 admin，可以避免 inspector 拿到不必要的用户列表信息。

### 相关知识点
- 用户列表属于敏感信息。
- 只给确实有业务需求的角色开放。

### 代码定位
- `/users` 路由：`apps/server/src/modules/auth/routes.ts:67`
- 告警页获取巡检员列表：`apps/web/src/features/alarms/queries.ts:61`

### 延伸提示
这题能反映你是否真的理解“权限要按业务需求最小化”。

## 问题 9：为什么 inspector 不能直接关闭告警？
### 回答
因为在当前业务定义里，告警关闭是管理动作，不是执行动作。巡检员负责执行现场检查并提交记录，管理员根据全局视角来决定确认、关闭和重新指派。这样做能避免状态混乱，也符合职责分离原则。

### 相关知识点
- 关闭告警意味着对系统状态负责，通常是更高权限动作。
- 巡检结果和告警关闭不是同一个动作。

### 代码定位
- 告警状态修改 admin-only：`apps/server/src/modules/alarms/routes.ts:119`
- 巡检提交 inspector-only：`apps/server/src/modules/inspections/routes.ts:60`

### 延伸提示
被追问时可以说：如果业务需要也可以放开，但当前设计是管理和执行分层。

## 问题 10：如果后续要升级鉴权系统，你会先做什么？
### 回答
我会优先做三件事：
1. access token + refresh token。
2. 更细粒度的响应式权限策略，比如按钮级配置统一收口。
3. 更清晰的错误恢复体验，比如 token 过期后自动尝试刷新，失败再跳登录。

我不会第一步就上特别重的 auth 平台，因为当前项目规模还不需要。

### 相关知识点
- 鉴权系统升级要优先补“体验和安全边界”，不是先追求复杂模型。
- 角色够用时，不要过早演进成细粒度权限矩阵。

### 代码定位
- auth store：`apps/web/src/features/auth/store.ts`
- client 拦截器：`apps/web/src/services/api/client.ts`
- auth 路由：`apps/server/src/modules/auth/routes.ts`

### 延伸提示
这题要体现你知道下一步怎么做，但也知道当前项目没必要过度设计。