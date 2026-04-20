import { create } from 'zustand';

type EntityType = 'pipeline' | 'device';

type SelectedEntity = {
  id: string;
  type: EntityType;
};

type LayerVisibility = {// 图层隐显配置
  pipelines: boolean;
  devices: boolean;
  alarms: boolean;
};

/**
 * UI 交互状态（Zustand）
 *
 * 这份 store 只存“前端本地交互态”：
 * - 当前选中/悬浮对象
 * - 图层显隐
 * - 详情抽屉开关
 * - 当前高亮告警
 *
 * 服务端事实数据（告警列表、巡检记录等）不放这里，统一由 TanStack Query 管理。
 */
type UIState = {
  detailDrawerOpen: boolean;
  highlightedAlarmId: string | null;
  hoveredEntity: SelectedEntity | null;// 鼠标悬浮到的实体
  selectedEntity: SelectedEntity | null;// 鼠标选中的实体
  layerVisibility: LayerVisibility;
  setDetailDrawerOpen: (open: boolean) => void;
  setHighlightedAlarmId: (alarmId: string | null) => void;
  setHoveredEntity: (entity: SelectedEntity | null) => void;
  setSelectedEntity: (entity: SelectedEntity | null) => void;
  setLayerVisible: (layer: keyof LayerVisibility, visible: boolean) => void;
};

export const useUIStore = create<UIState>((set) => ({// 创建store
  detailDrawerOpen: false,
  highlightedAlarmId: null,
  hoveredEntity: null, 
  selectedEntity: null,
  layerVisibility: {
    pipelines: true,
    devices: true,
    alarms: true,
  },
  setDetailDrawerOpen: (open) => set({ detailDrawerOpen: open }),
  setHighlightedAlarmId: (alarmId) => set({ highlightedAlarmId: alarmId }),
  setHoveredEntity: (entity) => set({ hoveredEntity: entity }),
  setSelectedEntity: (entity) => set({ selectedEntity: entity }),
  setLayerVisible: (layer, visible) =>
    set((state) => ({
      layerVisibility: {
        ...state.layerVisibility,
        [layer]: visible,
      },
    })),
}));
