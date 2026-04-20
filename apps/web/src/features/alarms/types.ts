/**
 * 告警领域类型定义
 *
 * 这些类型是“接口契约在前端的映射”，用于：
 * - 限制页面和查询参数的可选值
 * - 保证告警页、巡检页、场景联动的数据形状一致
 */

// 告警等级
export type AlarmLevel = 'low' | 'medium' | 'high' | 'critical';
// 告警状态机（简化版）
export type AlarmStatus = 'open' | 'ack' | 'closed';
// 指派状态（用于列表筛选与展示）
export type AlarmAssignmentStatus = 'unassigned' | 'assigned';

// 告警列表项（/alarms）
export type AlarmItem = {
  id: string;
  level: AlarmLevel;
  status: AlarmStatus;
  targetType: 'pipeline' | 'device';
  targetId: string;
  content: string;
  createdAt: string;
  updatedAt: string;
  comment?: string;
  assignmentStatus: AlarmAssignmentStatus;
  assigneeId?: string;
  assigneeName?: string;
  assignedById?: string;
  assignedByName?: string;
  assignedAt?: string;
};

// 告警轨迹事件（/alarms/:id/events）
export type AlarmEventItem = {
  id: string;
  alarmId: string;
  eventType: string;
  fromStatus?: AlarmStatus;
  toStatus?: AlarmStatus;
  comment?: string;
  operatorId?: string;
  createdAt: string;
};

// 告警可指派对象（当前只拉 inspector）
export type AlarmAssigneeItem = {
  id: string;
  name: string;
  role: 'admin' | 'inspector';
};

// 告警列表查询参数
export type AlarmQuery = {
  level?: AlarmLevel;
  status?: AlarmStatus;
  assignmentStatus?: AlarmAssignmentStatus;
  assigneeId?: string;
};
