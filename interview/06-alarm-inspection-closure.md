# 06 告警与巡检闭环

## 问题 1：为什么说巡检是告警处理闭环的一部分？
### 回答
因为告警只能说明“系统发现了异常”，不能说明“异常被怎么处理了”。巡检记录把人的执行结果补进来了，包括目标对象、风险评分、结论和处理内容。这样告警不再只是一个未完成事件，而是可以被跟踪到现场处理结果。

### 相关知识点
- 告警是任务源，巡检是执行结果。
- 闭环的价值在于“结果回流”。

### 代码定位
- 任务卡数据：`apps/web/src/pages/inspections/InspectionsPage.tsx:95`
- 巡检提交：`apps/web/src/pages/inspections/InspectionsPage.tsx:197`
- 看板聚合巡检：`apps/server/src/modules/dashboard/routes.ts:151`

### 延伸提示
这题最好强调“不是展示系统，是业务闭环系统”。

## 问题 2：`sourceAlarmId` 有什么用？
### 回答
`sourceAlarmId` 是巡检记录和来源告警之间的关联键。它的作用是让这条巡检记录可以被追溯到“是由哪条告警触发的”。这样后续查看巡检记录时，不只是知道处理了哪个对象，还知道它对应的告警来源。

### 相关知识点
- 关联字段是形成闭环的关键。
- 没有 `sourceAlarmId`，巡检记录就会更像孤立填表。

### 代码定位
- 表单隐藏字段：`apps/web/src/pages/inspections/InspectionsPage.tsx:340`
- 告警带入表单：`apps/web/src/pages/inspections/InspectionsPage.tsx:218`
- 后端校验：`apps/server/src/modules/inspections/routes.ts:103`

### 延伸提示
可以补一句：它不是必填，因为也允许做普通巡检。

## 问题 3：告警任务怎么带入巡检表单？
### 回答
巡检页上方有已指派告警任务列表。inspector 点击“填入巡检表单”时，会把告警的 `targetType`、`targetId`、默认风险评分、默认结论、描述文案以及 `sourceAlarmId` 一次性写入表单，然后自动滚到表单区域。这让用户不需要重复选择目标对象，减少误填。

### 相关知识点
- 任务卡带表单是降低操作成本的典型交互方式。
- 这类联动要优先保留“可校验”和“可重置”的能力。

### 代码定位
- 任务卡操作按钮：`apps/web/src/pages/inspections/InspectionsPage.tsx:249`
- 表单预填逻辑：`apps/web/src/pages/inspections/InspectionsPage.tsx:218`
- 自动滚动：`apps/web/src/pages/inspections/InspectionsPage.tsx:229`

### 延伸提示
这是你现场演示时非常好展示的一条交互链路。

## 问题 4：为什么 admin 不能直接提交巡检？
### 回答
因为当前流程里 admin 的职责是调度和管理，inspector 的职责是执行和反馈。让 admin 也能提交巡检，会让“谁负责执行现场任务”这个边界变模糊。当前项目用角色差异保证这两类动作分离：admin 负责指派和查看，inspector 负责提交结果。

### 相关知识点
- 角色设计要服务于流程清晰，而不是只看“技术上能不能做”。
- 不同角色共享页面没问题，但动作权限要分开。

### 代码定位
- 前端只对 inspector 渲染表单：`apps/web/src/pages/inspections/InspectionsPage.tsx:281`
- 后端只允许 inspector 提交：`apps/server/src/modules/inspections/routes.ts:60`

### 延伸提示
如果被问为什么不让 admin 兜底提交，你可以说那会是业务扩展，不是当前主流程。

## 问题 5：为什么 `ack` 之后还需要巡检，不直接 close？
### 回答
因为 `ack` 只代表“管理员已经确认看到这条告警”，不代表告警对应的问题已经被现场验证或处理。很多异常需要先让巡检员去确认到底是不是误报、风险多大、是否需要跟进。只有执行侧处理完成后，管理员才更有依据去关闭告警。

### 相关知识点
- `ack` 是管理动作，巡检是执行动作。
- 中间态能让流程更真实，也更适合业务复盘。

### 代码定位
- 告警状态机：`apps/server/src/modules/alarms/routes.ts:52`
- 巡检结果枚举：`apps/server/src/modules/inspections/routes.ts:40`

### 延伸提示
这是一个业务建模题，不是单纯技术题。

## 问题 6：为什么后端还要校验 `sourceAlarmId` 和目标是否一致？
### 回答
因为前端预填表单不等于请求永远可信。用户可以改请求，也可能前端出现状态错乱。如果不做后端校验，就可能出现“拿设备告警去提交管线巡检”的脏数据。后端通过查告警并比对 `targetType/targetId`，保证来源告警和巡检目标一致。

### 相关知识点
- 前端预填是体验，后端校验是数据边界。
- 关联字段只要有业务语义，就要做一致性校验。

### 代码定位
- 后端一致性校验：`apps/server/src/modules/inspections/routes.ts:105`
- 目标不一致报错：`apps/server/src/modules/inspections/routes.ts:120`

### 延伸提示
这题适合体现你理解“前端不能替代后端校验”。

## 问题 7：为什么巡检页里 admin 看所有记录，inspector 看自己的记录？
### 回答
因为 admin 需要从全局视角看巡检执行情况，inspector 只需要关心自己的工作结果。这种差异也符合角色定位：admin 更像管理者，inspector 更像执行者。

这个限制也不是只靠前端，而是查询参数在前后端都做了角色分支处理。

### 相关知识点
- 列表数据权限同样是权限模型的一部分。
- “看全量”和“看自己的”是中后台很常见的权限差异。

### 代码定位
- 前端查询参数分支：`apps/web/src/pages/inspections/InspectionsPage.tsx:89`
- 后端查询参数分支：`apps/server/src/modules/inspections/routes.ts:50`

### 延伸提示
你可以把这题和告警权限一起讲，说明系统权限模型是统一的。

## 问题 8：为什么巡检页上方任务卡只展示已指派告警？
### 回答
因为巡检员的工作来源于被分配的任务，而不是全量告警。任务卡展示的是“当前需要我处理什么”，所以自然应该只看 `assignmentStatus = assigned` 的告警。对于 inspector，还进一步过滤掉已关闭的告警，只保留待处理任务。

### 相关知识点
- 执行页应该以任务为中心，而不是以全量数据为中心。
- “已指派”本身就是一个强业务筛选条件。

### 代码定位
- 查询已指派告警：`apps/web/src/pages/inspections/InspectionsPage.tsx:95`
- inspector 过滤未关闭任务：`apps/web/src/pages/inspections/InspectionsPage.tsx:107`

### 延伸提示
这题能说明你理解“任务页”和“管理页”的差异。

## 问题 9：关闭的告警还能再指派吗？为什么？
### 回答
不能。因为关闭意味着这条告警处理流程已经结束，再指派会让业务语义混乱。后端在指派接口里显式限制了 closed alarm 不可再次指派，并返回 409 冲突错误。

### 相关知识点
- 状态机不只是前端按钮禁用，还要有后端约束。
- 409 适合表达“业务规则冲突”。

### 代码定位
- 指派逻辑捕获 closed 情况：`apps/server/src/modules/alarms/routes.ts:225`
- 409 返回：`apps/server/src/modules/alarms/routes.ts:227`

### 延伸提示
这类题目最适合体现你对边界条件的理解。

## 问题 10：你会怎么用这个项目讲“闭环”给面试官听？
### 回答
我会讲成一条清晰链路：系统发现管线或设备异常，生成告警；管理员在告警页筛选、确认并指派巡检员；巡检员在巡检页接收任务并一键带入表单提交结果；后台再把这些结果聚合成看板数据，用于复盘和调度。这条链路里，场景对象、告警、巡检和看板不是分开的，而是同一个业务故事的不同视图。

### 相关知识点
- 面试表达时，链路比单点功能更有说服力。
- 你要把“为什么这些模块存在”讲成因果，而不是列功能清单。

### 代码定位
- 告警页：`apps/web/src/pages/alarms/AlarmsPage.tsx`
- 巡检页：`apps/web/src/pages/inspections/InspectionsPage.tsx`
- 看板：`apps/web/src/pages/dashboard/DashboardPage.tsx`

### 延伸提示
这题建议背成 30 秒版本。