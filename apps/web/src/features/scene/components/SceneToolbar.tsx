import { AutoComplete, Button, Card, Space, Switch, Tag, Typography } from 'antd';
import { useState } from 'react';
import { useUIStore } from '../../../app/store/uiStore';

/**
 * 场景工具栏
 *
 * 提供：
 * - 图层显隐开关
 * - 相机预设视角
 * - 对象搜索与定位
 * - 绘制新增管线入口
 */

export type SceneSearchOption = {
  label: string;
  value: string;
};

type SceneToolbarProps = {
  canDrawPipeline: boolean;
  drawMode: boolean;
  drawPointCount: number;
  searchOptions: SceneSearchOption[];
  onOverview: () => void;
  onTopView: () => void;
  onSearchSelect: (value: string) => void;
  onStartDraw: () => void;
  onCancelDraw: () => void;
};

export function SceneToolbar({
  canDrawPipeline,
  drawMode,
  drawPointCount,
  searchOptions,
  onOverview,
  onTopView,
  onSearchSelect,
  onStartDraw,
  onCancelDraw,
}: SceneToolbarProps) {
  // 搜索框值仅用于 UI 展示，不作为服务端查询条件持久化。
  const [searchValue, setSearchValue] = useState('');
  const layerVisibility = useUIStore((state) => state.layerVisibility);
  const setLayerVisible = useUIStore((state) => state.setLayerVisible);

  return (
    <Card styles={{ body: { padding: 12 } }}>
      <Space wrap size="middle">
        <Typography.Text>
          管线
          <Switch
            checked={layerVisibility.pipelines}
            onChange={(checked) => setLayerVisible('pipelines', checked)}
            style={{ marginLeft: 8 }}
          />
        </Typography.Text>

        <Typography.Text>
          设备
          <Switch
            checked={layerVisibility.devices}
            onChange={(checked) => setLayerVisible('devices', checked)}
            style={{ marginLeft: 8 }}
          />
        </Typography.Text>

        <Typography.Text>
          告警脉冲
          <Switch
            checked={layerVisibility.alarms}
            onChange={(checked) => setLayerVisible('alarms', checked)}
            style={{ marginLeft: 8 }}
          />
        </Typography.Text>

        <Button onClick={onOverview}>默认视角</Button>
        <Button onClick={onTopView}>顶视图</Button>

        <AutoComplete
          style={{ width: 280 }}
          value={searchValue}
          options={searchOptions}
          placeholder="搜索设备/管线并飞行定位"
          onSearch={setSearchValue}
          onSelect={(value) => {
            setSearchValue(value);
            onSearchSelect(value);
          }}
          allowClear
        />

        {canDrawPipeline ? (
          !drawMode ? (
            <Button type="primary" onClick={onStartDraw}>
              绘制新增管线
            </Button>
          ) : (
            <>
              <Tag color="processing">绘制中：已采集 {drawPointCount} 点</Tag>
              <Tag color="orange">左键加点 / 右键结束</Tag>
              <Button onClick={onCancelDraw}>取消绘制</Button>
            </>
          )
        ) : (
          <Button disabled>绘制新增管线（仅管理员）</Button>
        )}
      </Space>
    </Card>
  );
}
