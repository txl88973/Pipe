/**
 * 看板领域类型定义
 *
 * 这些类型对应 /dashboard/overview 返回结构，
 * 用于页面图表和统计卡片的类型约束。
 */

// 告警趋势点
export type AlarmTrendItem = {
  date: string;
  count: number;
};

// 巡检完成情况
export type InspectionCompletion = {
  done: number;
  total: number;
};

// 巡检风险分布
export type RiskLevelDistributionItem = {
  level: 'low' | 'medium' | 'high';
  count: number;
};

// 告警状态分布
export type AlarmStatusDistributionItem = {
  status: 'open' | 'ack' | 'closed';
  count: number;
};

// 告警目标类型分布
export type AlarmTargetDistributionItem = {
  targetType: 'pipeline' | 'device';
  count: number;
};

// /dashboard/overview 返回主结构
export type DashboardOverview = {
  alarmTrend: AlarmTrendItem[];
  inspectionCompletion: InspectionCompletion;
  riskLevelDistribution: RiskLevelDistributionItem[];
  alarmStatusDistribution: AlarmStatusDistributionItem[];
  alarmTargetDistribution: AlarmTargetDistributionItem[];
};

// /dashboard/overview 查询参数
export type DashboardOverviewQuery = {
  from?: string;
  to?: string;
};
