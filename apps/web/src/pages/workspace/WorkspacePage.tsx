import {
  Alert,
  Card,
  Form,
  Input,
  InputNumber,
  Modal,
  Select,
  Space,
  Spin,
  Typography,
  message,
} from 'antd';
import { Suspense, lazy, useMemo, useState } from 'react';
import { useAuthStore } from '../../features/auth';
import { useUIStore } from '../../app/store/uiStore';
import { unprojectScenePoint, type ScenePoint } from '../../features/scene/adapters/coordinate'; // 场景坐标转换
import { SceneToolbar } from '../../features/scene/components/SceneToolbar';
import { useCameraPresets, type SceneCameraApi } from '../../features/scene/hooks/useCameraPresets';
import { useCreatePipelineMutation, useDevicesQuery, usePipelinesQuery } from '../../features/scene/queries';

const SceneCanvas = lazy(() =>
  import('../../features/scene/components/SceneCanvas').then((module) => ({ default: module.SceneCanvas })),
);

/**
 * 工作台首页（3D 场景主页面）
 *
 * 关键能力：
 * - 场景图层加载（管线/设备）
 * - 视角切换与搜索定位
 * - 场景绘制新增管线（左键加点、右键结束）
 */ 

type PipelineCreateForm = {// 绘制新增管线的表单补充元数据
  name: string;
  type: string;
  diameter: number;
  material: string;
};

const DEFAULT_PIPELINE_FORM: PipelineCreateForm = {// 表单默认值
  name: '',
  type: 'water',
  diameter: 200,
  material: 'PE',
};

function SceneCanvasFallback() {
  return (
    <div
      style={{
        height: 620,
        width: '100%',
        display: 'grid',
        placeItems: 'center',
        borderRadius: 8,
        background: '#121619',
        color: '#bfbfbf',
      }}
    >
      三维场景加载中...
    </div>
  );
}

export function WorkspacePage() {
  // 相机 API 由 SceneCanvas 暴露，供工具栏触发预设视角。
  const [cameraApi, setCameraApi] = useState<SceneCameraApi | null>(null);
  const [drawMode, setDrawMode] = useState(false);// 绘制模式控制开关
  const [drawPoints, setDrawPoints] = useState<ScenePoint[]>([]);// 已绘制点位
  const [createModalOpen, setCreateModalOpen] = useState(false);// 控制弹窗开关
  const [form] = Form.useForm<PipelineCreateForm>();

  const user = useAuthStore((state) => state.user);
  const isAdmin = user?.role === 'admin';

  const setSelectedEntity = useUIStore((state) => state.setSelectedEntity);
  const setDetailDrawerOpen = useUIStore((state) => state.setDetailDrawerOpen);

  const createPipelineMutation = useCreatePipelineMutation();// 创建管线mutation
  const { goOverview, goTopView } = useCameraPresets(cameraApi);// 相机预设hook

  const pipelinesQuery = usePipelinesQuery({});
  const devicesQuery = useDevicesQuery();

  const pipelines = useMemo(() => pipelinesQuery.data ?? [], [pipelinesQuery.data]);
  const devices = useMemo(() => devicesQuery.data ?? [], [devicesQuery.data]);

  const searchOptions = useMemo(// 把两种实体统一转换成工具栏搜索选项
    () => [
      ...pipelines.map((item) => ({
        value: `pipeline:${item.id}`,
        label: `[管线] ${item.name} (${item.id})`,
      })),
      ...devices.map((item) => ({
        value: `device:${item.id}`,
        label: `[设备] ${item.name} (${item.id})`,
      })),
    ],
    [devices, pipelines],
  );

  const loading = pipelinesQuery.isLoading || devicesQuery.isLoading;
  const error = pipelinesQuery.error || devicesQuery.error;

  // 进入绘制模式：仅 admin 可用。
  const startDrawMode = () => {
    if (!isAdmin) {
      message.warning('仅管理员可绘制新增管线。');
      return;
    }

    setDrawMode(true);// 开启绘制模式
    setDrawPoints([]);// 清空旧点
    form.setFieldsValue(DEFAULT_PIPELINE_FORM);
    message.info('已进入绘制模式：左键加点，右键结束。');
  };

  const cancelDrawMode = () => {
    setCreateModalOpen(false);
    setDrawMode(false);
    setDrawPoints([]);
  };

  // 结束绘制：至少两点才能形成一条可提交的管线。
  const finishDraw = () => {
    if (drawPoints.length < 2) {
      message.warning('至少绘制 2 个点才能生成管线。');
      return;
    }

    setCreateModalOpen(true);// 点数足够才打开创建弹窗
  };

  // 将场景坐标反投影为经纬度后提交创建。
  const submitCreatedPipeline = async () => {
    const values = await form.validateFields();// 取表单值

    await createPipelineMutation.mutateAsync({// 发请求创建
      ...values,
      points: drawPoints.map((point) => unprojectScenePoint(point, -1.5)),// 把场景反投影回真实点
    });

    message.success('新增管线成功。');
    setCreateModalOpen(false);
    setDrawMode(false);
    setDrawPoints([]);
    form.resetFields();
  };

  return (
    <Space direction="vertical" size="middle" style={{ width: '100%' }}>
      <SceneToolbar
        canDrawPipeline={isAdmin}
        drawMode={drawMode}
        drawPointCount={drawPoints.length}
        searchOptions={searchOptions}
        onOverview={goOverview}
        onTopView={goTopView}
        onStartDraw={startDrawMode}
        onCancelDraw={cancelDrawMode}
        onSearchSelect={(value) => {
          const [entityType, entityId] = value.split(':');

          if ((entityType !== 'pipeline' && entityType !== 'device') || !entityId) {
            return;
          }

          setSelectedEntity({ type: entityType, id: entityId });
          setDetailDrawerOpen(true);
        }}
      />

      {error ? <Alert type="error" message="数据加载失败，请检查后端服务。" showIcon /> : null}

      <Card
        styles={{ body: { padding: 8 } }}
        title={
          <Space>
            <Typography.Text>三维场景</Typography.Text>
            <Typography.Text type="secondary">
              管线 {pipelines.length} / 设备 {devices.length}
            </Typography.Text>
          </Space>
        }
      >
        {loading ? <Spin style={{ marginBottom: 8 }} /> : null}
        <Suspense fallback={<SceneCanvasFallback />}>
          <SceneCanvas
            drawMode={drawMode}
            drawPoints={drawPoints}
            pipelines={pipelines}
            devices={devices}
            onCameraReady={setCameraApi}
            onDrawAddPoint={(point) => setDrawPoints((prev) => [...prev, point])}
            onDrawFinish={finishDraw}
          />
        </Suspense>
      </Card>

      <Modal
        title="提交新增管线"
        open={createModalOpen}
        confirmLoading={createPipelineMutation.isPending}
        onCancel={() => setCreateModalOpen(false)}
        onOk={() => void submitCreatedPipeline()}
        okText="提交"
      >
        <Typography.Paragraph type="secondary" style={{ marginBottom: 12 }}>
          当前绘制点位：{drawPoints.length}（左键继续加点，右键可再次结束）
        </Typography.Paragraph>

        <Form form={form} layout="vertical" initialValues={DEFAULT_PIPELINE_FORM}>
          <Form.Item label="管线名称" name="name" rules={[{ required: true, message: '请输入名称' }]}>
            <Input placeholder="例如：New Pipe" />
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
        </Form>
      </Modal>
    </Space>
  );
}
