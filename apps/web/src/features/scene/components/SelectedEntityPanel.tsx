import { Button, Descriptions, Empty, Skeleton, Space, Tag, Typography } from 'antd';
import { useUIStore } from '../../../app/store/uiStore';
import { useDeviceDetailQuery, usePipelineDetailQuery } from '../queries';

/**
 * 右侧选中对象详情面板（SelectedEntityPanel）
 *
 * 行为说明：
 * - 只在 detailDrawerOpen=true 且 selectedEntity 存在时显示详情
 * - 通过 selectedEntity.type 决定请求管线详情还是设备详情
 * - 数据源来自 Query（服务端状态），而不是本地拼装
 */

export function SelectedEntityPanel() {
  const selectedEntity = useUIStore((state) => state.selectedEntity);
  const detailDrawerOpen = useUIStore((state) => state.detailDrawerOpen);
  const setDetailDrawerOpen = useUIStore((state) => state.setDetailDrawerOpen);

  // 这里把 id 拆成两个 query key 条件，确保只触发一个详情请求。
  const pipelineId = selectedEntity?.type === 'pipeline' ? selectedEntity.id : null;
  const deviceId = selectedEntity?.type === 'device' ? selectedEntity.id : null;

  const pipelineDetailQuery = usePipelineDetailQuery(pipelineId);
  const deviceDetailQuery = useDeviceDetailQuery(deviceId);

  // 未打开抽屉或未选中对象：展示空态。
  if (!detailDrawerOpen || !selectedEntity) {
    return <Empty description="未选中对象" image={Empty.PRESENTED_IMAGE_SIMPLE} />;
  }

  // 分支一：渲染管线详情。
  if (selectedEntity.type === 'pipeline') {
    if (pipelineDetailQuery.isLoading) {
      return <Skeleton active paragraph={{ rows: 6 }} />;
    }

    if (pipelineDetailQuery.error || !pipelineDetailQuery.data) {
      return <Typography.Text type="danger">详情加载失败</Typography.Text>;
    }

    const detail = pipelineDetailQuery.data;

    return (
      <Space direction="vertical" style={{ width: '100%' }} size="middle">
        <Space style={{ justifyContent: 'space-between', width: '100%' }}>
          <Tag color="blue">PIPELINE</Tag>
          <Button size="small" onClick={() => setDetailDrawerOpen(false)}>
            关闭
          </Button>
        </Space>

        <Descriptions size="small" column={1}>
          <Descriptions.Item label="编号">{detail.id}</Descriptions.Item>
          <Descriptions.Item label="名称">{detail.name}</Descriptions.Item>
          <Descriptions.Item label="类型">{detail.type}</Descriptions.Item>
          <Descriptions.Item label="状态">{detail.status}</Descriptions.Item>
          <Descriptions.Item label="材质">{detail.material}</Descriptions.Item>
          <Descriptions.Item label="管径">{detail.diameter}</Descriptions.Item>
          <Descriptions.Item label="长度">{detail.length}</Descriptions.Item>
          <Descriptions.Item label="埋深">{detail.depth}</Descriptions.Item>
          <Descriptions.Item label="更新时间">{new Date(detail.updatedAt).toLocaleString()}</Descriptions.Item>
        </Descriptions>
      </Space>
    );
  }

  // 分支二：渲染设备详情。
  if (deviceDetailQuery.isLoading) {
    return <Skeleton active paragraph={{ rows: 6 }} />;
  }

  if (deviceDetailQuery.error || !deviceDetailQuery.data) {
    return <Typography.Text type="danger">详情加载失败</Typography.Text>;
  }

  const detail = deviceDetailQuery.data;

  return (
    <Space direction="vertical" style={{ width: '100%' }} size="middle">
      <Space style={{ justifyContent: 'space-between', width: '100%' }}>
        <Tag color="green">DEVICE</Tag>
        <Button size="small" onClick={() => setDetailDrawerOpen(false)}>
          关闭
        </Button>
      </Space>

      <Descriptions size="small" column={1}>
        <Descriptions.Item label="编号">{detail.id}</Descriptions.Item>
        <Descriptions.Item label="名称">{detail.name}</Descriptions.Item>
        <Descriptions.Item label="类型">{detail.type}</Descriptions.Item>
        <Descriptions.Item label="状态">{detail.status}</Descriptions.Item>
        <Descriptions.Item label="所属管线">{detail.pipelineId}</Descriptions.Item>
        <Descriptions.Item label="厂商">{detail.manufacturer ?? '-'}</Descriptions.Item>
        <Descriptions.Item label="安装日期">{detail.installDate ?? '-'}</Descriptions.Item>
        <Descriptions.Item label="更新时间">{new Date(detail.updatedAt).toLocaleString()}</Descriptions.Item>
      </Descriptions>
    </Space>
  );
}
