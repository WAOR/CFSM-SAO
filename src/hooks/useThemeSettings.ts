import { useCallback, useEffect, useMemo, useSyncExternalStore } from "react";
import { usePublicConfig } from "@/hooks/usePublicConfig";
import {
  getLocalThemeSettings,
  subscribeLocalThemeSettings,
} from "@/services/themeSettingsStore";
import {
  normalizeThemeSettings,
  withPreferredAppearance,
  readStoredPalette,
  persistPalette,
  readStoredDarkBrandColor,
  persistDarkBrandColor,
  isMatrixColorTheme,
  type Appearance,
  type ResolvedThemeSettings,
} from "@/utils/themeSettings";
import {
  readStoredSiteBrandIcon,
  persistSiteBrandIcon,
  isSiteBrandIconId,
} from "@/components/brand-icons";

type RawThemeSettings = Parameters<typeof normalizeThemeSettings>[0];

let cachedRemote: RawThemeSettings = undefined;
let cachedLocal: Record<string, unknown> | null = null;
let cachedPreferred: Appearance | undefined = undefined;
let cachedResolved: ResolvedThemeSettings | null = null;

/**
 * 后端 `theme_options` 作为站点级预设，本地存储作为访客自己的覆盖。
 * 两者都没设置的键落到主题默认值；默认外观例外，先垫一层后台「默认外观」（`preferred_theme`）。
 */
function getResolvedThemeSettings(
  remote: RawThemeSettings,
  local: Record<string, unknown>,
  preferred: Appearance | undefined,
): ResolvedThemeSettings {
  if (
    cachedResolved &&
    remote === cachedRemote &&
    local === cachedLocal &&
    preferred === cachedPreferred
  ) {
    return cachedResolved;
  }
  cachedRemote = remote;
  cachedLocal = local;
  cachedPreferred = preferred;
  const resolved = normalizeThemeSettings(
    withPreferredAppearance(preferred, {
      ...(remote ?? {}),
      ...local,
    }) as RawThemeSettings,
  );
  if (!remote?.matrixColorTheme && !local?.matrixColorTheme && typeof window !== "undefined") {
    const cachedPalette = readStoredPalette();
    if (cachedPalette) {
      resolved.matrixColorTheme = cachedPalette;
    }
  }
  if (
    typeof remote?.enableDarkBrandColor !== "boolean" &&
    typeof local?.enableDarkBrandColor !== "boolean" &&
    typeof window !== "undefined"
  ) {
    const cachedDarkBrandColor = readStoredDarkBrandColor();
    if (cachedDarkBrandColor !== null) {
      resolved.enableDarkBrandColor = cachedDarkBrandColor;
    }
  }
  if (
    !remote?.siteBrandIcon &&
    !local?.siteBrandIcon &&
    typeof window !== "undefined"
  ) {
    const cachedBrandIcon = readStoredSiteBrandIcon();
    if (cachedBrandIcon) {
      resolved.siteBrandIcon = cachedBrandIcon;
    }
  }
  cachedResolved = resolved;
  return cachedResolved;
}

type ThemeSettingsState = ResolvedThemeSettings & {
  /**
   * 服务端 config 到达后为 true。config 请求失败时它也会变 true，
   * 让应用回退到默认值，而不是一直空白。
   */
  isReady: boolean;
  isLoading: boolean;
  isError: boolean;
};

export function useLocalThemeSettings(): Record<string, unknown> {
  const getSnapshot = useCallback(() => getLocalThemeSettings(), []);
  return useSyncExternalStore(subscribeLocalThemeSettings, getSnapshot, getSnapshot);
}

export function useThemeSettings(): ThemeSettingsState {
  const { data: config, isError, isLoading } = usePublicConfig();
  const local = useLocalThemeSettings();
  const hasConfig = config != null;
  const isReady = hasConfig || isError;
  const rawThemePalette = config?.theme_settings?.matrixColorTheme;

  useEffect(() => {
    if (rawThemePalette && isMatrixColorTheme(rawThemePalette)) {
      persistPalette(rawThemePalette);
    }
  }, [rawThemePalette]);

  const rawDarkBrandColor = config?.theme_settings?.enableDarkBrandColor;
  useEffect(() => {
    if (typeof rawDarkBrandColor === "boolean") {
      persistDarkBrandColor(rawDarkBrandColor);
    }
  }, [rawDarkBrandColor]);

  const rawBrandIcon = config?.theme_settings?.siteBrandIcon;
  useEffect(() => {
    if (isSiteBrandIconId(rawBrandIcon)) {
      persistSiteBrandIcon(rawBrandIcon);
    }
  }, [rawBrandIcon]);
  const resolved = useMemo<ThemeSettingsState>(() => {
    const base = getResolvedThemeSettings(
      config?.theme_settings,
      local,
      config?.preferredAppearance,
    );
    let overrideClusterMode: "classic" | "nodes" | "worldmap-dotted" | "worldmap-outline" | undefined;
    let overrideClusterFlipBack: "classic" | "nodes" | "worldmap-dotted" | "worldmap-outline" | undefined;
    let overrideWorldMapStyle: "dotted" | "outline" | undefined;
    let overrideWorldMapTintedModes: ("dotted" | "outline")[] | undefined;
    let overrideClusterFlip: boolean | undefined;
    let overridePalette: "default" | "eva" | "divergence" | "aurora" | undefined;
    if (typeof window !== "undefined") {
      const searchParams = new URLSearchParams(window.location.search);
      const clusterParam = searchParams.get("cluster");
      const matrixParam = searchParams.get("matrix");
      const mapStyleParam = searchParams.get("mapStyle");
      if (mapStyleParam === "dotted" || mapStyleParam === "outline") {
        overrideWorldMapStyle = mapStyleParam;
      }

      if (clusterParam === "nodes" || matrixParam === "1") {
        overrideClusterMode = "nodes";
      } else if (clusterParam === "classic") {
        overrideClusterMode = "classic";
      } else if (clusterParam === "worldmap-outline") {
        overrideClusterMode = "worldmap-outline";
      } else if (clusterParam === "worldmap-dotted") {
        overrideClusterMode = "worldmap-dotted";
      } else if (clusterParam === "worldmap" || clusterParam === "map") {
        overrideClusterMode =
          overrideWorldMapStyle === "outline" ? "worldmap-outline" : "worldmap-dotted";
      }

      const flipBackParam = searchParams.get("flipBack");
      if (
        flipBackParam === "nodes" ||
        flipBackParam === "classic" ||
        flipBackParam === "worldmap-dotted" ||
        flipBackParam === "worldmap-outline"
      ) {
        overrideClusterFlipBack = flipBackParam;
      } else if (flipBackParam === "worldmap" || flipBackParam === "map") {
        overrideClusterFlipBack =
          overrideWorldMapStyle === "outline" ? "worldmap-outline" : "worldmap-dotted";
      }

      if (
        !overrideClusterMode &&
        overrideWorldMapStyle &&
        (base.clusterOverviewMode === "worldmap-dotted" ||
          base.clusterOverviewMode === "worldmap-outline")
      ) {
        overrideClusterMode =
          overrideWorldMapStyle === "outline" ? "worldmap-outline" : "worldmap-dotted";
      }

      const mapTintParam = searchParams.get("mapTint");
      if (mapTintParam === "1" || mapTintParam === "true") {
        overrideWorldMapTintedModes = ["dotted", "outline"];
      } else if (mapTintParam === "dotted" || mapTintParam === "outline") {
        overrideWorldMapTintedModes = [mapTintParam];
      } else if (mapTintParam === "0" || mapTintParam === "false") {
        overrideWorldMapTintedModes = [];
      }

      const flipParam = searchParams.get("flip");
      if (flipParam === "0" || flipParam === "false") {
        overrideClusterFlip = false;
      } else if (flipParam === "1" || flipParam === "true") {
        overrideClusterFlip = true;
      }

      const paletteParam = searchParams.get("palette");
      if (
        paletteParam === "divergence" ||
        paletteParam === "eva" ||
        paletteParam === "default" ||
        paletteParam === "aurora"
      ) {
        overridePalette = paletteParam;
      }
    }
    return {
      ...base,
      ...(overrideClusterMode ? { clusterOverviewMode: overrideClusterMode } : {}),
      ...(overrideClusterFlip !== undefined ? { enableClusterFlip: overrideClusterFlip } : {}),
      ...(overrideWorldMapStyle ? { worldMapStyle: overrideWorldMapStyle } : {}),
      ...(overrideWorldMapTintedModes !== undefined
        ? {
            worldMapTintedModes: overrideWorldMapTintedModes,
            enableWorldMapTint: overrideWorldMapTintedModes.length > 0,
          }
        : {}),
      ...(overrideClusterFlipBack
        ? { clusterFlipBackMode: overrideClusterFlipBack }
        : overrideClusterMode && overrideClusterMode === base.clusterFlipBackMode
          ? {
              clusterFlipBackMode:
                overrideClusterMode === "nodes" ? "classic" : "nodes",
            }
          : {}),
      ...(overridePalette ? { matrixColorTheme: overridePalette } : {}),
      isReady,
      isLoading: isLoading && !hasConfig,
      isError,
    };
  }, [
    config?.preferredAppearance,
    config?.theme_settings,
    hasConfig,
    isError,
    isLoading,
    isReady,
    local,
  ]);

  useEffect(() => {
    if (typeof document !== "undefined" && resolved.matrixColorTheme) {
      document.documentElement.dataset.palette = resolved.matrixColorTheme;
    }
  }, [resolved.matrixColorTheme]);

  return resolved;
}
