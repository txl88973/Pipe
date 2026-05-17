import {
  Button,
  Divider,
  Form,
  Input,
  InputNumber,
  Layout,
  Menu,
  Modal,
  Select,
  Space,
  Tag,
  Typography,
  message,
} from 'antd';
import { useMemo, useState, type PropsWithChildren } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { logoutSession, useAuthStore } from '../../features/auth';
import { useCreateMockAlarmMutation } from '../../features/alarms';
import { SelectedEntityPanel } from '../../features/scene/components/SelectedEntityPanel';
import { useCreateDeviceMutation, useCreatePipelineMutation, usePipelinesQuery } from '../../features/scene/queries';
import { useUIStore } from '../store/uiStore';

/**
 * 工作台主壳（AppShell）
 *
 * 结构职责：
 * - 顶部：当前用户信息与退出
 * - 左侧：主导航菜单（按角色裁剪）
 * - 中部：路由子页面内容
 * - 右侧：快捷操作区 + 选中对象详情
 */

const { Header, Sider, Content } = Layout;

type NavItem = { // 给左侧菜单定义类型
  key: string;
  label: string;
};

type PipelineFormValues = {// “新增管线”表单的数据结构，非后端最终结构
  name: string;
  type: string;
  diameter: number;
  material: string;
  pointsText: string;
};

type DeviceFormValues = {// “新增设备”表单的数据结构
  name: string;
  type: string;
  status: 'normal' | 'warning';
  pipelineId: string;
  lng: number;
  lat: number;
  alt: number;
  manufacturer?: string;
  installDate?: string;
};

const COMMON_ITEMS: NavItem[] = [
  { key: '/workspace', label: '工作台' },
  { key: '/inspections', label: '巡检' },
];

const ADMIN_ITEMS: NavItem[] = [
  { key: '/alarms', label: '告警中心' },
  { key: '/dashboard', label: '看板' },
];

// 文本点位解析器：把多行输入转换为 [lng, lat, alt] 数组，并做格式校验。
function parsePipelinePoints(pointsText: string): [number, number, number][] {
  const lines = pointsText
    .split('\n')// 按换行切成多行数组
    .map((line) => line.trim())// 每行去掉前后空格
    .filter(Boolean);// 把空行过滤

  if (lines.length < 2) {
    throw new Error('至少需要 2 行点位数据。');
  }

  return lines.map((line, index) => {// 对每一行做转换
    const parts = line.split(/[\s,]+/).filter(Boolean);// 每行再按逗号或空格拆分

    if (parts.length < 2 || parts.length > 3) {
      throw new Error(`第 ${index + 1} 行格式错误，示例：106.10935,38.50254,-1.2`);
    }

    const lng = Number(parts[0]);
    const lat = Number(parts[1]);
    const alt = parts[2] ? Number(parts[2]) : -1.5;

    if (![lng, lat, alt].every((value) => Number.isFinite(value))) {
      throw new Error(`第 ${index + 1} 行存在非数字字段。`);
    }

    return [lng, lat, alt] as [number, number, number];
  });
}

export function AppShell({ children }: PropsWithChildren) {
  const navigate = useNavigate();// 跳路由的
  const location = useLocation();// 当前路径
  const user = useAuthStore((state) => state.user);// 当前登录用户
  const clearSession = useAuthStore((state) => state.clearSession);// 退出时清掉登录态

  // 拿全局UI状态
  const setDetailDrawerOpen = useUIStore((state) => state.setDetailDrawerOpen);
  const setSelectedEntity = useUIStore((state) => state.setSelectedEntity);
  const setHighlightedAlarmId = useUIStore((state) => state.setHighlightedAlarmId);
  const highlightedAlarmId = useUIStore((state) => state.highlightedAlarmId);

  // 本组件自己的局部状态
  const [pipelineModalOpen, setPipelineModalOpen] = useState(false);
  const [deviceModalOpen, setDeviceModalOpen] = useState(false);
  // Antd Form 实例，创建两个受控表单实例，并且给它们加上 TS 类型
  const [pipelineForm] = Form.useForm<PipelineFormValues>();
  const [deviceForm] = Form.useForm<DeviceFormValues>();

  const pipelinesQuery = usePipelinesQuery({});
  const createPipelineMutation = useCreatePipelineMutation();
  const createDeviceMutation = useCreateDeviceMutation();
  const createMockAlarmMutation = useCreateMockAlarmMutation();

  // 角色裁剪：admin 才能看到告警中心/看板与新增操作入口。
  const isAdmin = user?.role === 'admin';
  const menuItems = isAdmin ? [...COMMON_ITEMS, ...ADMIN_ITEMS] : COMMON_ITEMS;

  const pipelineOptions = useMemo(// 只在 pipelinesQuery.data 变化时重新算一次
    () =>
      (pipelinesQuery.data ?? []).map((item) => ({
        label: `${item.name} (${item.id})`,
        value: item.id,
      })),
    [pipelinesQuery.data],
  );

  const onLogout = async () => {
    try {
      // 先通知后端清掉 HttpOnly refresh cookie
      await logoutSession();
    } finally {
      // 无论后端是否已经成功响应，都要把前端内存态清掉，
      // 避免用户继续带着旧的 accessToken 停留在已登录页面
      clearSession();
      navigate('/login', { replace: true });// replace: true 表示替换历史记录，防止点返回又回到登录前页面
    }
  };



  const openPipelineModal = () => {// 预填默认值
    pipelineForm.setFieldsValue({
      name: '',
      type: 'water',
      diameter: 200,
      material: 'PE',
      pointsText: '106.10935,38.50254,-1.2\n106.1101,38.50267,-1.3',
    });
    setPipelineModalOpen(true);
  };

  const openDeviceModal = () => {
    const defaultPipelineId = pipelineOptions[0]?.value;

    deviceForm.setFieldsValue({
      name: '',
      type: 'valve',
      status: 'normal',
      pipelineId: defaultPipelineId,
      lng: 106.10935,
      lat: 38.50254,
      alt: -1.2,
      manufacturer: '',
      installDate: '',
    });
    setDeviceModalOpen(true);
  };

  // 右侧“表单新增管线”：输入经纬度点位后直接提交后端。
  const submitPipeline = async () => {
    try {
      const values = await pipelineForm.validateFields();
      const points = parsePipelinePoints(values.pointsText);

      const created = await createPipelineMutation.mutateAsync({
        name: values.name,
        type: values.type,
        diameter: values.diameter,
        material: values.material,
        points,
      });

      setSelectedEntity({ type: 'pipeline', id: created.id });// 自动设为当前选中对象
      setDetailDrawerOpen(true);// 自动打开详情区
      setPipelineModalOpen(false);
      message.success('新增管线成功。');
    } catch (error) {
      if (error instanceof Error) {
        message.error(error.message);
      }
    }
  };

  // 右侧“表单新增设备”：校验通过后写入设备并联动详情面板。
  const submitDevice = async () => {
    try {
      const values = await deviceForm.validateFields();

      const created = await createDeviceMutation.mutateAsync({
        name: values.name,
        type: values.type,
        status: values.status,
        pipelineId: values.pipelineId,
        position: [values.lng, values.lat, values.alt],
        manufacturer: values.manufacturer || undefined,
        installDate: values.installDate || undefined,
      });

      setSelectedEntity({ type: 'device', id: created.id });
      setDetailDrawerOpen(true);
      setDeviceModalOpen(false);
      message.success('新增设备成功。');
    } catch (error) {
      if (error instanceof Error) {
        message.error(error.message);
      }
    }
  };


  // admin 演示能力：快速制造一条告警并联动场景高亮。
  const createMockAlarm = async () => {
    try {
      const created = await createMockAlarmMutation.mutateAsync(undefined);
      setHighlightedAlarmId(created.id);
      setSelectedEntity({ type: created.targetType, id: created.targetId });
      setDetailDrawerOpen(true);
      message.success('已生成模拟告警。');
    } catch (error) {
      if (error instanceof Error) {
        message.error(error.message);
      }
    }
  };

  return (
    <>
      <Layout style={{ minHeight: '100vh' }}>
        <Header style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', color: '#fff' }}>
          <Typography.Text style={{ color: '#fff', fontWeight: 600 }}>PipeOps Workbench</Typography.Text>
          <Space>
            <Tag color={isAdmin ? 'blue' : 'green'}>{isAdmin ? 'ADMIN' : 'INSPECTOR'}</Tag>
            <Typography.Text style={{ color: '#fff' }}>{user?.name}</Typography.Text>
            <Button onClick={onLogout}>退出</Button>
          </Space>
        </Header>

        <Layout>
          <Sider width={220} theme="light" style={{ paddingTop: 12 }}>
            <Menu
              mode="inline"
              selectedKeys={[location.pathname]}
              items={menuItems}
              onClick={({ key }) => navigate(key)}
            />
          </Sider>

          <Content style={{ padding: 16 }}>{children}</Content>

          <Sider width={260} theme="light" style={{ padding: 16 }}>
            <Typography.Title level={5}>操作区</Typography.Title>
            <Space direction="vertical" style={{ width: '100%' }}>
              <Button type="primary" block disabled={!isAdmin} onClick={openPipelineModal}>
                新增管线
              </Button>
              <Button block disabled={!isAdmin} onClick={openDeviceModal}>
                新增设备
              </Button>
              <Button block disabled={!isAdmin} loading={createMockAlarmMutation.isPending} onClick={() => void createMockAlarm()}>
                模拟新告警
              </Button>
              <Button
                block
                onClick={() => {
                  setSelectedEntity(null);
                  setDetailDrawerOpen(false);
                }}
              >
                清空选择
              </Button>
            </Space>

            <Divider />
            <Typography.Title level={5}>选中对象详情</Typography.Title>
            <SelectedEntityPanel />

            <Divider />
            <Typography.Title level={5}>联动状态</Typography.Title>
            <Typography.Text>
              高亮告警：
              {highlightedAlarmId ?? '无'}
            </Typography.Text>
          </Sider>
        </Layout>
      </Layout>

      <Modal
        title="表单新增管线"
        open={pipelineModalOpen}
        onCancel={() => setPipelineModalOpen(false)}
        onOk={() => void submitPipeline()}
        okText="提交"
        confirmLoading={createPipelineMutation.isPending}
      >
        <Form form={pipelineForm} layout="vertical">
          <Form.Item label="名称" name="name" rules={[{ required: true, message: '请输入名称' }]}>
            <Input placeholder="例如：North Branch 01" />
          </Form.Item>
          <Form.Item label="类型" name="type" rules={[{ required: true, message: '请选择类型' }]}>
            <Select
              options={[
                { value: 'water', label: 'water' },
                { value: 'gas', label: 'gas' },
                { value: 'electric', label: 'electric' },
              ]}
            />
          </Form.Item>
          <Form.Item label="管径" name="diameter" rules={[{ required: true, message: '请输入管径' }]}>
            <InputNumber min={50} max={1200} style={{ width: '100%' }} />
          </Form.Item>
          <Form.Item label="材质" name="material" rules={[{ required: true, message: '请输入材质' }]}>
            <Input placeholder="例如：PE" />
          </Form.Item>
          <Form.Item
            label="点位列表（每行：lng,lat,alt）"
            name="pointsText"
            rules={[{ required: true, message: '请输入至少两行点位' }]}
          >
            <Input.TextArea rows={4} placeholder="106.10935,38.50254,-1.2" />
          </Form.Item>
        </Form>
      </Modal>

      <Modal
        title="表单新增设备"
        open={deviceModalOpen}
        onCancel={() => setDeviceModalOpen(false)}
        onOk={() => void submitDevice()}
        okText="提交"
        confirmLoading={createDeviceMutation.isPending}
      >
        <Form form={deviceForm} layout="vertical">
          <Form.Item label="名称" name="name" rules={[{ required: true, message: '请输入名称' }]}>
            <Input placeholder="例如：Valve 05" />
          </Form.Item>
          <Form.Item label="类型" name="type" rules={[{ required: true, message: '请输入类型' }]}>
            <Input placeholder="例如：valve" />
          </Form.Item>
          <Form.Item label="状态" name="status" rules={[{ required: true, message: '请选择状态' }]}>
            <Select
              options={[
                { value: 'normal', label: 'normal' },
                { value: 'warning', label: 'warning' },
              ]}
            />
          </Form.Item>
          <Form.Item label="所属管线" name="pipelineId" rules={[{ required: true, message: '请选择管线' }]}>
            <Select loading={pipelinesQuery.isLoading} options={pipelineOptions} />
          </Form.Item>
          <Form.Item label="经度" name="lng" rules={[{ required: true, message: '请输入经度' }]}>
            <InputNumber step={0.00001} style={{ width: '100%' }} />
          </Form.Item>
          <Form.Item label="纬度" name="lat" rules={[{ required: true, message: '请输入纬度' }]}>
            <InputNumber step={0.00001} style={{ width: '100%' }} />
          </Form.Item>
          <Form.Item label="高程" name="alt" rules={[{ required: true, message: '请输入高程' }]}>
            <InputNumber step={0.1} style={{ width: '100%' }} />
          </Form.Item>
          <Form.Item label="厂商" name="manufacturer">
            <Input placeholder="可选" />
          </Form.Item>
          <Form.Item label="安装日期" name="installDate">
            <Input placeholder="YYYY-MM-DD（可选）" />
          </Form.Item>
        </Form>
      </Modal>
    </>
  );
}
