/**
 * 巡检领域类型定义
 *
 * 目标：统一巡检页、告警联动和接口请求体的数据语义。
 */

// 巡检目标对象类型
export type InspectionTargetType = 'pipeline' | 'device';
// 巡检结果枚举
export type InspectionResult = 'ok' | 'need_follow_up' | 'critical';

// 巡检列表项（服务端返回）
export type InspectionItem = {
  id: string;
  targetType: InspectionTargetType;
  targetId: string;
  riskScore: number;
  result: InspectionResult;
  content: string;
  inspectorId: string;
  inspectorName: string;
  sourceAlarmId?: string;
  createdAt: string;
  updatedAt: string;
};

// 巡检列表查询参数
export type InspectionQuery = {
  targetId?: string;
  inspectorId?: string;
};

// 新建巡检请求体
export type CreateInspectionBody = {
  targetType: InspectionTargetType;
  targetId: string;
  riskScore: number;
  result: InspectionResult;
  content: string;
  sourceAlarmId?: string;
};
