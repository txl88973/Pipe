import {
  Alert,
  Button,
  Card,
  Form,
  Input,
  InputNumber,
  List,
  Select,
  Space,
  Spin,
  Tag,
  Typography,
  message,
} from 'antd';
import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useAuthStore } from '../../features/auth';
import { useAlarmsQuery, type AlarmItem } from '../../features/alarms';
import {
  useCreateInspectionMutation,
  useInspectionsQuery,
  type CreateInspectionBody,
  type InspectionResult,
  type InspectionTargetType,
} from '../../features/inspections';
import { useDevicesQuery, usePipelinesQuery } from '../../features/scene';

/**
 * 巡检页面（InspectionsPage）
 *
 * 业务目标：
 * - inspector：处理已指派告警并提交巡检结果
 * - admin：只读查看告警任务与巡检记录，不可提交
 *
 * 页面拆分为三块：
 * 1) 已指派告警任务列表
 * 2) 巡检提交表单（仅 inspector）
 * 3) 巡检历史记录列表
 */

const RESULT_COLORS: Record<InspectionResult, string> = {
  ok: 'green',
  need_follow_up: 'orange',
  critical: 'red',
};

const RESULT_LABELS: Record<InspectionResult, string> = {
  ok: '正常',
  need_follow_up: '需跟进',
  critical: '严重',
};

const TARGET_TYPE_LABELS: Record<InspectionTargetType, string> = {
  pipeline: '管线',
  device: '设备',
};

const ALARM_LEVEL_LABELS: Record<AlarmItem['level'], string> = {
  low: '低',
  medium: '中',
  high: '高',
  critical: '紧急',
};

const ALARM_STATUS_LABELS: Record<AlarmItem['status'], string> = {
  open: '待处理',
  ack: '已确认',
  closed: '已关闭',
};

export function InspectionsPage() {
  const user = useAuthStore((state) => state.user);
  const [searchParams] = useSearchParams();// 拿URL参数，用于预填表单
  const [form] = Form.useForm<CreateInspectionBody>();// 拿表单实例

  // URL 预填参数：从其他页面跳转时可直接带入巡检上下文。
  const presetTargetType = searchParams.get('targetType');
  const presetTargetId = searchParams.get('targetId');
  const presetSourceAlarmId = searchParams.get('sourceAlarmId');

  const isAdmin = user?.role === 'admin';
  const [targetFilter, setTargetFilter] = useState<string | undefined>(presetTargetId ?? undefined);

  const pipelinesQuery = usePipelinesQuery({});
  const devicesQuery = useDevicesQuery();
  const createInspectionMutation = useCreateInspectionMutation();

  // 巡检记录列表：admin 看全量；inspector 仅看自己的记录。
  const inspectionsQuery = useInspectionsQuery({
    targetId: targetFilter,
    inspectorId: isAdmin ? undefined : user?.id,
  });

  // 已指派告警任务：5 秒轮询兜底，避免 WS 断线时无感知。
  const assignedAlarmsQuery = useAlarmsQuery(
    {
      assignmentStatus: 'assigned',
    },
    {
      refetchInterval: 5_000,
    },
  );

  const assignedAlarms = useMemo(() => assignedAlarmsQuery.data ?? [], [assignedAlarmsQuery.data]);

  // inspector 只看未关闭任务；admin 查看所有已指派告警。
  const pendingAssignedAlarms = useMemo(
    () => assignedAlarms.filter((item) => item.status !== 'closed'),
    [assignedAlarms],
  );

  const pipelineOptions = useMemo(
    () =>
      (pipelinesQuery.data ?? []).map((item) => ({
        value: item.id,
        label: `[管线] ${item.name} (${item.id})`,
      })),
    [pipelinesQuery.data],
  );

  const deviceOptions = useMemo(
    () =>
      (devicesQuery.data ?? []).map((item) => ({
        value: item.id,
        label: `[设备] ${item.name} (${item.id})`,
      })),
    [devicesQuery.data],
  );

  const allTargetOptions = useMemo(() => [...pipelineOptions, ...deviceOptions], [deviceOptions, pipelineOptions]);

  // 表单监听值
  const targetType = Form.useWatch('targetType', form) as InspectionTargetType | undefined;
  const sourceAlarmId = Form.useWatch('sourceAlarmId', form) as string | undefined;
  const activeTargetType = targetType ?? 'pipeline';

  const targetOptions = activeTargetType === 'pipeline' ? pipelineOptions : deviceOptions;// 根据当前目标类型动态切换候选项

  useEffect(() => {// 处理URL预填上下文
    if (!presetTargetType || !presetTargetId || isAdmin) {
      return;
    }

    if (presetTargetType !== 'pipeline' && presetTargetType !== 'device') {
      return;
    }

    form.setFieldsValue({
      targetType: presetTargetType,
      targetId: presetTargetId,
      riskScore: 30,
      result: 'ok',
      content: '',
      sourceAlarmId: presetSourceAlarmId ?? undefined,
    });
  }, [form, isAdmin, presetSourceAlarmId, presetTargetId, presetTargetType]);

  useEffect(() => {// 没有URL预填时，给表单找默认目标
    if (presetTargetId || isAdmin) {
      return;
    }

    const fallbackTargetId = pipelineOptions[0]?.value ?? deviceOptions[0]?.value;
    if (!fallbackTargetId) {
      return;
    }

    const fallbackTargetType = pipelineOptions.length > 0 ? 'pipeline' : 'device';

    form.setFieldsValue({
      targetType: fallbackTargetType,
      targetId: fallbackTargetId,
      riskScore: 30,
      result: 'ok',
      content: '',
    });
  }, [deviceOptions, form, isAdmin, pipelineOptions, presetTargetId]);

  useEffect(() => {// 切换类型目标后，保证targetId仍然合法
    if (isAdmin) {
      return;
    }

    const selected = form.getFieldValue('targetId') as string | undefined;

    if (!selected) {
      return;
    }

    const exists = targetOptions.some((item) => item.value === selected);
    if (!exists) {
      form.setFieldValue('targetId', targetOptions[0]?.value);
    }
  }, [form, isAdmin, targetOptions]);

  // 提交流程：表单校验 -> 调用 mutation -> 成功后重置非关键字段。
  const submitInspection = async () => {
    try {
      const values = await form.validateFields();
      await createInspectionMutation.mutateAsync(values);

      message.success('巡检记录提交成功。');

      form.setFieldsValue({// 重置
        riskScore: 30,
        result: 'ok',
        content: '',
        sourceAlarmId: undefined,
      });
    } catch (error) {
      if (error instanceof Error) {
        message.error(error.message);
      }
    }
  };

  // 一键带入任务：把告警转换成巡检表单初值，形成“告警 -> 巡检”闭环。
  const loadAlarmToForm = (alarm: AlarmItem) => {
    form.setFieldsValue({
      targetType: alarm.targetType,
      targetId: alarm.targetId,
      riskScore: 60,
      result: 'need_follow_up',
      content: `来自告警 ${alarm.id}：${alarm.content}`,
      sourceAlarmId: alarm.id,
    });

    window.scrollTo({ top: 0, behavior: 'smooth' });// 自动滚动到顶部/表单区域
    message.success('已载入告警到巡检表单。');
  };

  return (
    <Space direction="vertical" size="middle" style={{ width: '100%' }}>
      <Card
        title={
          isAdmin ? `已指派告警（只读，${assignedAlarms.length}）` : `待处理告警任务（${pendingAssignedAlarms.length}）`
        }
      >
        {assignedAlarmsQuery.isLoading ? <Spin /> : null}
        {assignedAlarmsQuery.error ? <Alert type="error" message="告警任务拉取失败" showIcon /> : null}

        {!assignedAlarmsQuery.isLoading && !assignedAlarmsQuery.error ? (
          <List
            locale={{ emptyText: isAdmin ? '暂无已指派告警' : '暂无已指派告警任务' }}
            dataSource={isAdmin ? assignedAlarms : pendingAssignedAlarms}
            renderItem={(item) => (
              <List.Item
                actions={
                  isAdmin
                    ? undefined
                    : [
                        <Button key="to-form" type="primary" size="small" onClick={() => loadAlarmToForm(item)}>
                          填入巡检表单
                        </Button>,
                      ]
                }
              >
                <Space direction="vertical" size={2} style={{ width: '100%' }}>
                  <Space>
                    <Typography.Text strong>{item.id}</Typography.Text>
                    <Tag>{ALARM_LEVEL_LABELS[item.level]}</Tag>
                    <Tag color={item.status === 'ack' ? 'blue' : item.status === 'closed' ? 'green' : 'orange'}>
                      {ALARM_STATUS_LABELS[item.status]}
                    </Tag>
                  </Space>
                  <Typography.Text>{item.content}</Typography.Text>
                  <Typography.Text type="secondary">
                    {TARGET_TYPE_LABELS[item.targetType]}:{item.targetId} | {new Date(item.createdAt).toLocaleString()}
                  </Typography.Text>
                  <Typography.Text type="secondary">
                    指派给：{item.assigneeName ? `${item.assigneeName} (${item.assigneeId})` : '未指派'}
                  </Typography.Text>
                </Space>
              </List.Item>
            )}
          />
        ) : null}
      </Card>

      {/* 角色裁剪：只有 inspector 可以提交巡检，admin 为只读。 */}
      {!isAdmin ? (
        <Card title="新建巡检记录">
          <Form form={form} layout="vertical" initialValues={{ targetType: 'pipeline', riskScore: 30, result: 'ok' }}>
            {sourceAlarmId ? (
              <Alert
                showIcon
                type="info"
                message={`当前来源告警：${sourceAlarmId}`}
                description="该来源由任务卡自动带入。如需做普通巡检，可清空来源。"
                action={
                  <Button size="small" onClick={() => form.setFieldValue('sourceAlarmId', undefined)}>
                    清空来源
                  </Button>
                }
                style={{ marginBottom: 12 }}
              />
            ) : (
              <Typography.Text type="secondary" style={{ marginBottom: 12, display: 'block' }}>
                建议从上方“待处理告警任务”点击“填入巡检表单”，系统会自动关联来源告警。
              </Typography.Text>
            )}

            <Form.Item label="目标类型" name="targetType" rules={[{ required: true, message: '请选择目标类型' }]}>
              <Select
                disabled={Boolean(sourceAlarmId)}
                options={[
                  { value: 'pipeline', label: '管线' },
                  { value: 'device', label: '设备' },
                ]}
              />
            </Form.Item>

            <Form.Item label="目标对象" name="targetId" rules={[{ required: true, message: '请选择目标对象' }]}>
              <Select
                disabled={Boolean(sourceAlarmId)}
                loading={pipelinesQuery.isLoading || devicesQuery.isLoading}
                options={targetOptions}
              />
            </Form.Item>

            <Form.Item label="风险评分" name="riskScore" rules={[{ required: true, message: '请输入风险评分' }]}>
              <InputNumber min={0} max={100} style={{ width: '100%' }} />
            </Form.Item>

            <Form.Item label="巡检结果" name="result" rules={[{ required: true, message: '请选择巡检结果' }]}>
              <Select
                options={[
                  { value: 'ok', label: '正常' },
                  { value: 'need_follow_up', label: '需跟进' },
                  { value: 'critical', label: '严重' },
                ]}
              />
            </Form.Item>

            <Form.Item label="巡检内容" name="content" rules={[{ required: true, message: '请输入巡检内容' }]}>
              <Input.TextArea rows={4} placeholder="填写巡检结论、处置建议等" />
            </Form.Item>

            <Form.Item name="sourceAlarmId" hidden>
              <Input />
            </Form.Item>

            <Button type="primary" loading={createInspectionMutation.isPending} onClick={() => void submitInspection()}>
              提交巡检记录
            </Button>
          </Form>
        </Card>
      ) : null}

      <Card title={isAdmin ? '巡检记录（只读）' : '巡检记录'}>
        <Space wrap style={{ marginBottom: 16 }}>
          <Select
            allowClear
            placeholder="按目标对象筛选"
            style={{ width: 300 }}
            value={targetFilter}
            onChange={setTargetFilter}
            options={allTargetOptions}
          />

        </Space>

        {inspectionsQuery.isLoading ? <Spin /> : null}
        {inspectionsQuery.error ? <Alert type="error" message="巡检记录拉取失败" showIcon /> : null}

        <List
          dataSource={inspectionsQuery.data ?? []}
          renderItem={(item) => (
            <List.Item>
              <Space direction="vertical" size={2} style={{ width: '100%' }}>
                <Space wrap>
                  <Typography.Text strong>{item.id}</Typography.Text>
                  <Tag>{TARGET_TYPE_LABELS[item.targetType]}</Tag>
                  <Tag>{item.targetId}</Tag>
                  <Tag color={RESULT_COLORS[item.result]}>{RESULT_LABELS[item.result]}</Tag>
                  <Tag color={item.riskScore >= 80 ? 'red' : item.riskScore >= 50 ? 'orange' : 'green'}>
                    风险 {item.riskScore}
                  </Tag>
                </Space>

                <Typography.Text>{item.content}</Typography.Text>

                <Typography.Text type="secondary">
                  巡检人：{item.inspectorName} ({item.inspectorId}) | {new Date(item.createdAt).toLocaleString()}
                  {item.sourceAlarmId ? ` | 来源告警：${item.sourceAlarmId}` : ''}
                </Typography.Text>
              </Space>
            </List.Item>
          )}
        />
      </Card>
    </Space>
  );
}
