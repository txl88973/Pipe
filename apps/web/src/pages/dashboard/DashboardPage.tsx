import { Alert, Card, Col, Empty, Row, Select, Space, Spin, Statistic, Typography } from 'antd';
import { useMemo, useState } from 'react';
import ReactEChartsCore from 'echarts-for-react/lib/core';
import * as echarts from 'echarts/core';
import { BarChart, LineChart, PieChart } from 'echarts/charts';
import {
  GridComponent,
  LegendComponent,
  TooltipComponent,
  type GridComponentOption,
  type LegendComponentOption,
  type TooltipComponentOption,
} from 'echarts/components';
import { CanvasRenderer } from 'echarts/renderers';
import type { BarSeriesOption, LineSeriesOption, PieSeriesOption } from 'echarts/charts';
import type { ComposeOption } from 'echarts/core';
import { useDashboardOverviewQuery } from '../../features/dashboard';

/**
 * 看板页面（DashboardPage）
 *
 * 目标：把后端聚合指标 DashboardOverview 可视化成
 * - 4 个 KPI 卡片
 * - 4 张图（趋势 / 状态分布 / 风险分布 / 目标分布）
 *
 * 设计点：
 * - 时间范围由 preset 统一控制（7/30/90 天）
 * - 图表 option 全部 useMemo，避免无意义重算
 */

// 按需注册 ECharts 组件，减小运行时体积。
echarts.use([LineChart, BarChart, PieChart, GridComponent, LegendComponent, TooltipComponent, CanvasRenderer]);

// 看板时间范围预设
type RangePreset = '7d' | '30d' | '90d';
// 统一图表 option 类型，给各图表 useMemo 提供类型约束。
type ChartOption = ComposeOption<
  | TooltipComponentOption
  | GridComponentOption
  | LegendComponentOption
  | LineSeriesOption
  | BarSeriesOption
  | PieSeriesOption
>;

// 把 7/30/90 天预设转换成后端接口需要的 from/to ISO 时间。
function buildRangeParams(preset: RangePreset) {
  const to = new Date();
  const days = preset === '7d' ? 7 : preset === '30d' ? 30 : 90;
  const from = new Date(to.getTime() - (days - 1) * 24 * 60 * 60 * 1000);

  from.setUTCHours(0, 0, 0, 0);
  to.setUTCHours(23, 59, 59, 999);

  return {
    from: from.toISOString(),
    to: to.toISOString(),
  };
}

export function DashboardPage() {
  // 默认展示最近 7 天。
  const [preset, setPreset] = useState<RangePreset>('7d');

  // preset 变化时重新计算查询参数并触发看板 query。
  const range = useMemo(() => buildRangeParams(preset), [preset]);
  const overviewQuery = useDashboardOverviewQuery(range);

  const overview = overviewQuery.data;

  // KPI 卡片数据：在前端从聚合结果中二次计算。
  const totalAlarmCount =
    overview?.alarmTrend.reduce((sum, item) => sum + item.count, 0) ?? 0;

  const openAlarmCount =
    overview?.alarmStatusDistribution.find((item) => item.status === 'open')?.count ?? 0;

  const highRiskCount =
    overview?.riskLevelDistribution.find((item) => item.level === 'high')?.count ?? 0;

  const completion = overview?.inspectionCompletion;
  const completionRate =
    completion && completion.total > 0 ? Math.round((completion.done / completion.total) * 100) : 0;

  // 图1：告警趋势（折线）
  const trendOption = useMemo<ChartOption>(
    () => ({
      tooltip: { trigger: 'axis' },
      xAxis: {
        type: 'category',
        data: overview?.alarmTrend.map((item) => item.date) ?? [],
      },
      yAxis: { type: 'value', minInterval: 1 },
      grid: { left: 48, right: 20, top: 24, bottom: 36 },
      series: [
        {
          type: 'line',
          smooth: true,
          data: overview?.alarmTrend.map((item) => item.count) ?? [],
          areaStyle: {},
          lineStyle: { width: 3 },
          itemStyle: { color: '#1677ff' },
        },
      ],
    }),
    [overview?.alarmTrend],
  );

  // 图2：告警状态分布（柱状）
  const statusOption = useMemo<ChartOption>(
    () => ({
      tooltip: { trigger: 'axis' },
      xAxis: {
        type: 'category',
        data: overview?.alarmStatusDistribution.map((item) => item.status) ?? [],
      },
      yAxis: { type: 'value', minInterval: 1 },
      grid: { left: 48, right: 20, top: 24, bottom: 36 },
      series: [
        {
          type: 'bar',
          data: overview?.alarmStatusDistribution.map((item) => item.count) ?? [],
          itemStyle: {
            color: '#13c2c2',
            borderRadius: [6, 6, 0, 0],
          },
        },
      ],
    }),
    [overview?.alarmStatusDistribution],
  );

  // 图3：巡检风险分布（环形饼图）
  const riskOption = useMemo<ChartOption>(
    () => ({
      tooltip: { trigger: 'item' },
      legend: { bottom: 0 },
      series: [
        {
          type: 'pie',
          radius: ['38%', '68%'],
          data:
            overview?.riskLevelDistribution.map((item) => ({
              name: item.level,
              value: item.count,
            })) ?? [],
          label: { formatter: '{b}: {c}' },
        },
      ],
    }),
    [overview?.riskLevelDistribution],
  );

  // 图4：告警目标分布（柱状）
  const targetOption = useMemo<ChartOption>(
    () => ({
      tooltip: { trigger: 'axis' },
      xAxis: {
        type: 'category',
        data: overview?.alarmTargetDistribution.map((item) => item.targetType) ?? [],
      },
      yAxis: { type: 'value', minInterval: 1 },
      grid: { left: 48, right: 20, top: 24, bottom: 36 },
      series: [
        {
          type: 'bar',
          data: overview?.alarmTargetDistribution.map((item) => item.count) ?? [],
          itemStyle: {
            color: '#52c41a',
            borderRadius: [6, 6, 0, 0],
          },
        },
      ],
    }),
    [overview?.alarmTargetDistribution],
  );

  return (
    <Space direction="vertical" size="middle" style={{ width: '100%' }}>
      <Card>
        <Space style={{ width: '100%', justifyContent: 'space-between' }}>
          <Typography.Text strong>运营看板</Typography.Text>
          <Select<RangePreset>
            style={{ width: 160 }}
            value={preset}
            onChange={setPreset}
            options={[
              { value: '7d', label: '近 7 天' },
              { value: '30d', label: '近 30 天' },
              { value: '90d', label: '近 90 天' },
            ]}
          />
        </Space>
      </Card>

      {overviewQuery.isLoading ? <Card><Spin /></Card> : null}
      {overviewQuery.error ? <Alert type="error" message="看板数据拉取失败" showIcon /> : null}

      {/* 仅在拿到 overview 后渲染指标和图表，空数据走 Empty。 */}
      {overview ? (
        <>
          <Row gutter={[16, 16]}>
            <Col xs={24} md={12} lg={6}>
              <Card>
                <Statistic title="告警总量" value={totalAlarmCount} />
              </Card>
            </Col>
            <Col xs={24} md={12} lg={6}>
              <Card>
                <Statistic title="未关闭告警" value={openAlarmCount} valueStyle={{ color: '#cf1322' }} />
              </Card>
            </Col>
            <Col xs={24} md={12} lg={6}>
              <Card>
                <Statistic title="巡检完成率" value={completionRate} suffix="%" />
              </Card>
            </Col>
            <Col xs={24} md={12} lg={6}>
              <Card>
                <Statistic title="高风险巡检" value={highRiskCount} valueStyle={{ color: '#fa541c' }} />
              </Card>
            </Col>
          </Row>

          <Row gutter={[16, 16]}>
            <Col xs={24} lg={12}>
              <Card title="告警趋势">
                <ReactEChartsCore echarts={echarts} option={trendOption} style={{ height: 280 }} />
              </Card>
            </Col>

            <Col xs={24} lg={12}>
              <Card title="告警状态分布">
                <ReactEChartsCore echarts={echarts} option={statusOption} style={{ height: 280 }} />
              </Card>
            </Col>

            <Col xs={24} lg={12}>
              <Card title="巡检风险分布">
                <ReactEChartsCore echarts={echarts} option={riskOption} style={{ height: 280 }} />
              </Card>
            </Col>

            <Col xs={24} lg={12}>
              <Card title="告警目标分布">
                <ReactEChartsCore echarts={echarts} option={targetOption} style={{ height: 280 }} />
              </Card>
            </Col>
          </Row>
        </>
      ) : (
        <Card>
          <Empty description="暂无看板数据" />
        </Card>
      )}
    </Space>
  );
}
