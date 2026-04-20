import { Alert, Button, Card, List, Select, Space, Spin, Tag, Typography, message } from 'antd';
import { useEffect, useMemo, useState } from 'react';
import { useUIStore } from '../../app/store/uiStore';
import {
  useAlarmAssigneesQuery,
  useAlarmEventsQuery,
  useAlarmsQuery,
  useAssignAlarmMutation,
  useUpdateAlarmStatusMutation,
  type AlarmAssignmentStatus,
  type AlarmEventItem,
  type AlarmLevel,
  type AlarmStatus,
} from '../../features/alarms';

/**
 * 告警中心页面（AlarmsPage）
 *
 * 主要职责：
 * - 展示告警列表并支持多条件筛选
 * - 对告警执行状态流转（open -> ack -> closed）
 * - 管理告警指派（选择巡检员、保存/取消指派）
 * - 展示当前高亮告警的处理轨迹（AlarmEvent）
 */

const LEVEL_LABELS: Record<AlarmLevel, string> = {// 后端返回枚举值，前端映射为中文
  low: '低',
  medium: '中',
  high: '高',
  critical: '紧急',
};

const STATUS_LABELS: Record<AlarmStatus, string> = {// 标签状态
  open: '待处理',
  ack: '已确认',
  closed: '已关闭',
};

const ASSIGNMENT_LABELS: Record<AlarmAssignmentStatus, string> = {// 指派状态
  unassigned: '未指派',
  assigned: '已指派',
};

function getTargetTypeLabel(type: 'pipeline' | 'device') {
  return type === 'pipeline' ? '管线' : '设备';
}

// 体现“事件流”设计。把“事件对象”转成页面上的一句话。
function getEventLabel(event: AlarmEventItem) {
  if (event.eventType === 'created') {
    return '告警创建';
  }

  if (event.eventType === 'status_changed') {
    const from = event.fromStatus ? STATUS_LABELS[event.fromStatus] : '-';
    const to = event.toStatus ? STATUS_LABELS[event.toStatus] : '-';
    return `状态变更 ${from} -> ${to}`;
  }

  if (event.eventType === 'assigned') {
    return '已指派巡检员';
  }

  if (event.eventType === 'reassigned') {
    return '已重新指派巡检员';
  }

  if (event.eventType === 'unassigned') {
    return '已取消指派';
  }

  return event.eventType;
}

// 错误信息兜底函数，不要把错误一律显示成“失败”，尽量把后端返回的具体报错取出来
function getErrorMessage(error: unknown, fallback: string) {
  if (error && typeof error === 'object') {
    const payload = error as {
      message?: string;
      response?: {
        data?: {
          message?: string;
        };
      };
    };

    if (payload.response?.data?.message) {
      return payload.response.data.message;
    }

    if (payload.message) {
      return payload.message;
    }
  }

  return fallback;
}

export function AlarmsPage() {
  // 页面筛选状态：只影响列表 query 参数，不持久化到 URL。
  const [level, setLevel] = useState<AlarmLevel | undefined>(undefined);// 顶部筛选框状态
  const [status, setStatus] = useState<AlarmStatus | undefined>(undefined);
  const [assignmentStatus, setAssignmentStatus] = useState<AlarmAssignmentStatus | undefined>(undefined);
  const [updatingId, setUpdatingId] = useState<string | null>(null);// 当前正在进行“状态更新”的告警id是谁
  const [assigningId, setAssigningId] = useState<string | null>(null);// 当前哪条告警正在做“指派保存/取消指派”
  const [selectedAssigneeId, setSelectedAssigneeId] = useState<string | undefined>(undefined);// 当前“指派选择框”里选中的巡检员 id

  // 告警与场景联动关键状态：高亮告警 + 选中实体 + 详情抽屉。
  const setHighlightedAlarmId = useUIStore((state) => state.setHighlightedAlarmId);
  const setSelectedEntity = useUIStore((state) => state.setSelectedEntity);
  const setDetailDrawerOpen = useUIStore((state) => state.setDetailDrawerOpen);
  const highlightedAlarmId = useUIStore((state) => state.highlightedAlarmId);

  // Query 层负责服务端状态：告警列表 / 轨迹 / 可指派巡检员。
  const alarmsQuery = useAlarmsQuery({ level, status, assignmentStatus });
  const eventsQuery = useAlarmEventsQuery(highlightedAlarmId ?? null);
  const assigneesQuery = useAlarmAssigneesQuery();

  const updateMutation = useUpdateAlarmStatusMutation();
  const assignMutation = useAssignAlarmMutation();

  // 当前高亮告警对象：供指派区和轨迹区复用，避免重复 find。
  const highlightedAlarm = useMemo(
    () => (alarmsQuery.data ?? []).find((item) => item.id === highlightedAlarmId) ?? null,// 已知当前高亮告警 id，再从告警列表里把对应对象找出来。
    [alarmsQuery.data, highlightedAlarmId],
  );

  useEffect(() => {// 同步当前选中的指派人
    setSelectedAssigneeId(highlightedAlarm?.assigneeId);
  }, [highlightedAlarm?.assigneeId, highlightedAlarm?.id]);// 告警换了重新同步，告警的指派换了也重新同步

  // 状态流转动作：确认/关闭后，mutation 会触发 alarms + events 失效重拉。
  const onChangeStatus = async (id: string, nextStatus: AlarmStatus) => {
    setUpdatingId(id);// 记录当前正在处理的 id
    try {
      await updateMutation.mutateAsync({ id, status: nextStatus });// 这里把页面动作变成服务端操作
      message.success('告警状态更新成功。');
    } catch (error) {
      message.error(getErrorMessage(error, '告警状态更新失败。'));
    } finally {
      setUpdatingId(null);// 结束 loading
    }
  };

  // 指派动作：支持“保存指派”和“取消指派（assigneeId = null）”。
  const onAssignAlarm = async (id: string, assigneeId: string | null) => {
    setAssigningId(id);
    try {
      await assignMutation.mutateAsync({ id, assigneeId });
      message.success(assigneeId ? '告警指派成功。' : '已取消告警指派。');
    } catch (error) {
      message.error(getErrorMessage(error, '告警指派失败。'));
    } finally {
      setAssigningId(null);
    }
  };

  const assignChanged = (selectedAssigneeId ?? null) !== (highlightedAlarm?.assigneeId ?? null);// 判断是否有未保存修改

  return (
    <Space direction="vertical" size="middle" style={{ width: '100%' }}>
      <Card>
        <Space wrap>
          <Select<AlarmLevel>
            allowClear
            placeholder="按等级筛选"
            style={{ width: 160 }}
            value={level}
            onChange={setLevel}
            options={[
              { value: 'low', label: '低' },
              { value: 'medium', label: '中' },
              { value: 'high', label: '高' },
              { value: 'critical', label: '紧急' },
            ]}
          />
          <Select<AlarmStatus>
            allowClear
            placeholder="按状态筛选"
            style={{ width: 160 }}
            value={status}
            onChange={setStatus}
            options={[
              { value: 'open', label: '待处理' },
              { value: 'ack', label: '已确认' },
              { value: 'closed', label: '已关闭' },
            ]}
          />
          <Select<AlarmAssignmentStatus>
            allowClear
            placeholder="按指派状态筛选"
            style={{ width: 180 }}
            value={assignmentStatus}
            onChange={setAssignmentStatus}
            options={[
              { value: 'unassigned', label: '未指派' },
              { value: 'assigned', label: '已指派' },
            ]}
          />
        </Space>
      </Card>

      <Card title="告警列表">
        {alarmsQuery.isLoading ? <Spin /> : null}
        {alarmsQuery.error ? <Alert type="error" message="告警拉取失败" showIcon /> : null}
        <List
          dataSource={alarmsQuery.data ?? []}
          renderItem={(item) => (
            <List.Item
              style={{
                cursor: 'pointer',
                borderLeft: item.id === highlightedAlarmId ? '3px solid #1677ff' : '3px solid transparent',
                paddingLeft: 8,
              }}
              onClick={() => {
                // 选中告警后同步三处：
                // 1) 告警高亮 2) 场景实体选中 3) 右侧详情抽屉打开
                setHighlightedAlarmId(item.id);
                setSelectedEntity({ type: item.targetType, id: item.targetId });
                setDetailDrawerOpen(true);
              }}
              actions={[
                <Button
                  key="ack"
                  size="small"
                  disabled={item.status !== 'open'}
                  loading={updatingId === item.id}
                  onClick={(event) => {
                    event.stopPropagation();
                    void onChangeStatus(item.id, 'ack');
                  }}
                >
                  确认
                </Button>,
                <Button
                  key="close"
                  size="small"
                  disabled={item.status === 'closed'}
                  loading={updatingId === item.id}
                  onClick={(event) => {
                    event.stopPropagation();
                    void onChangeStatus(item.id, 'closed');
                  }}
                >
                  关闭
                </Button>,
              ]}
            >
              <Space direction="vertical" size={2}>
                <Space>
                  <Typography.Text strong>{item.id}</Typography.Text>
                  <Tag>{LEVEL_LABELS[item.level]}</Tag>
                  <Tag color={item.status === 'closed' ? 'green' : item.status === 'ack' ? 'blue' : 'orange'}>
                    {STATUS_LABELS[item.status]}
                  </Tag>
                  <Tag color={item.assignmentStatus === 'assigned' ? 'purple' : 'default'}>
                    {ASSIGNMENT_LABELS[item.assignmentStatus]}
                  </Tag>
                </Space>
                <Typography.Text>{item.content}</Typography.Text>
                <Typography.Text type="secondary">
                  {getTargetTypeLabel(item.targetType)}:{item.targetId} | {new Date(item.createdAt).toLocaleString()}
                </Typography.Text>
                <Typography.Text type="secondary">
                  指派：{item.assigneeName ? `${item.assigneeName} (${item.assigneeId})` : '未指派'}
                </Typography.Text>
              </Space>
            </List.Item>
          )}
        />
      </Card>

      <Card title={highlightedAlarmId ? `告警指派 (${highlightedAlarmId})` : '告警指派'}>
        {!highlightedAlarm ? <Typography.Text type="secondary">请选择一条告警进行指派。</Typography.Text> : null}

        {highlightedAlarm ? (
          <Space direction="vertical" style={{ width: '100%' }}>
            <Typography.Text type="secondary">
              当前指派：{highlightedAlarm.assigneeName ? `${highlightedAlarm.assigneeName} (${highlightedAlarm.assigneeId})` : '未指派'}
            </Typography.Text>

            <Select
              allowClear
              placeholder="选择巡检员"
              style={{ width: 320 }}
              loading={assigneesQuery.isLoading}
              value={selectedAssigneeId}
              onChange={(value) => setSelectedAssigneeId(value)}
              options={(assigneesQuery.data ?? []).map((item) => ({
                value: item.id,
                label: `${item.name} (${item.id})`,
              }))}
            />

            <Space>
              <Button
                type="primary"
                loading={assigningId === highlightedAlarm.id}
                disabled={!assignChanged}
                onClick={() => void onAssignAlarm(highlightedAlarm.id, selectedAssigneeId ?? null)}
              >
                保存指派
              </Button>
              <Button
                loading={assigningId === highlightedAlarm.id}
                disabled={!highlightedAlarm.assigneeId}
                onClick={() => void onAssignAlarm(highlightedAlarm.id, null)}
              >
                取消指派
              </Button>
            </Space>
          </Space>
        ) : null}
      </Card>

      <Card title={highlightedAlarmId ? `处理轨迹 (${highlightedAlarmId})` : '处理轨迹'}>
        {!highlightedAlarmId ? <Typography.Text type="secondary">请选择一条告警查看轨迹。</Typography.Text> : null}
        {highlightedAlarmId && eventsQuery.isLoading ? <Spin /> : null}
        {highlightedAlarmId && eventsQuery.error ? <Alert type="error" message="告警轨迹拉取失败" showIcon /> : null}

        {highlightedAlarmId && !eventsQuery.isLoading && !eventsQuery.error ? (
          <List
            locale={{ emptyText: '暂无轨迹事件' }}
            dataSource={eventsQuery.data ?? []}
            renderItem={(event) => (
              <List.Item>
                <Space direction="vertical" size={2} style={{ width: '100%' }}>
                  <Typography.Text strong>{getEventLabel(event)}</Typography.Text>
                  <Typography.Text type="secondary">
                    操作人：{event.operatorId ?? 'system'} | {new Date(event.createdAt).toLocaleString()}
                  </Typography.Text>
                  {event.comment ? <Typography.Text>{event.comment}</Typography.Text> : null}
                </Space>
              </List.Item>
            )}
          />
        ) : null}
      </Card>
    </Space>
  );
}
