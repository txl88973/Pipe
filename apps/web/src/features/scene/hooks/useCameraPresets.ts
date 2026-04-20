import { useMemo } from 'react';

export type SceneCameraApi = {
  overview: () => void;
  topView: () => void;
};

export function useCameraPresets(api: SceneCameraApi | null) {
  return useMemo(
    () => ({
      goOverview: () => {
        api?.overview();
      },
      goTopView: () => {
        api?.topView();
      },
    }),
    [api],
  );
}
