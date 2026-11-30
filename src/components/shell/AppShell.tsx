import { useState, useEffect } from "react";
import { Outlet, ScrollRestoration, useLocation } from "react-router-dom";
import { Lock, WifiOff, RotateCw, ArrowRight } from "lucide-react";
import { TurnstileGate } from "./TurnstileGate";
import { RealtimeSessionPrompt } from "./RealtimeSessionPrompt";
import { SiteThemeSyncNotice } from "./SiteThemeSyncNotice";
import { Spinner } from "@/components/ui/Spinner";
import { useAppearance } from "@/hooks/useAppearance";
import { useAuth } from "@/hooks/useAuth";
import { usePublicConfig } from "@/hooks/usePublicConfig";
import { useSiteMetadata, readStoredSiteMetadata } from "@/hooks/useSiteMetadata";
import { useTurnstileVerificationRequired } from "@/hooks/useTurnstileVerification";
import { useMetricColorsSync } from "@/hooks/useMetricColors";
import { useNodeStoreStatus } from "@/hooks/useNode";
import { getAdminUrl } from "@/services/cfsm/config";
import { HomeSkeleton } from "./HomeSkeleton";
import {
  BrandIcon,
  readStoredSiteBrandIcon,
  isSiteBrandIconId,
  DEFAULT_SITE_BRAND_ICON,
} from "@/components/brand-icons";
import {
  readStoredPalette,
  persistPalette,
  readStoredDarkBrandColor,
  persistDarkBrandColor,
  isMatrixColorTheme,
} from "@/utils/themeSettings";
import { useThemeSettings } from "@/hooks/useThemeSettings";

export function AppShell() {
  useAppearance();
  useSiteMetadata();
  useMetricColorsSync();
  const themeSettings = useThemeSettings();

  const { pathname, search } = useLocation();
  const publicConfig = usePublicConfig();
  const auth = useAuth();

  const cachedPalette = readStoredPalette();
  const searchParamsPalette = typeof window !== "undefined"
    ? new URLSearchParams(window.location.search).get("palette")
    : null;
  const urlPalette = isMatrixColorTheme(searchParamsPalette) ? searchParamsPalette : null;
  const rawConfigPalette = publicConfig.data?.theme_settings?.matrixColorTheme;
  const validRawConfigPalette = isMatrixColorTheme(rawConfigPalette) ? rawConfigPalette : null;

  const activePalette =
    urlPalette ||
    validRawConfigPalette ||
    (publicConfig.isPending
      ? (cachedPalette || themeSettings.matrixColorTheme || "aurora")
      : (themeSettings.matrixColorTheme || "aurora"));

  useEffect(() => {
    if (themeSettings.matrixColorTheme) {
      persistPalette(themeSettings.matrixColorTheme);
      if (typeof document !== "undefined") {
        document.documentElement.dataset.palette = themeSettings.matrixColorTheme;
      }
    }
  }, [themeSettings.matrixColorTheme]);

  const cachedMeta = readStoredSiteMetadata();
  const siteName =
    publicConfig.data?.sitename?.trim() ||
    cachedMeta.siteName ||
    (publicConfig.isPending ? "" : "CF-Server-Monitor");

  // 即时响应和防闪烁逻辑：优先读取本地缓存，防止初次渲染闪烁默认图标
  const cachedBrandIcon = readStoredSiteBrandIcon();
  const rawConfigIcon = publicConfig.data?.theme_settings?.siteBrandIcon;
  const activeBrandIcon =
    isSiteBrandIconId(rawConfigIcon)
      ? rawConfigIcon
      : (cachedBrandIcon || (isSiteBrandIconId(themeSettings.siteBrandIcon) ? themeSettings.siteBrandIcon : DEFAULT_SITE_BRAND_ICON));

  const cachedDarkBrandColor = readStoredDarkBrandColor();
  const rawConfigDarkBrandColor = publicConfig.data?.theme_settings?.enableDarkBrandColor;
  const activeDarkBrandColor =
    typeof rawConfigDarkBrandColor === "boolean"
      ? rawConfigDarkBrandColor
      : (cachedDarkBrandColor !== null
          ? cachedDarkBrandColor
          : (themeSettings.enableDarkBrandColor !== false));

  useEffect(() => {
    persistDarkBrandColor(activeDarkBrandColor);
  }, [activeDarkBrandColor]);

  // 跨组件即时监听（当在 ThemeManage 切换图标或彩色开关时，顶栏立即可见变更）
  const [liveBrandIcon, setLiveBrandIcon] = useState<string | null>(null);
  const [liveDarkBrandColor, setLiveDarkBrandColor] = useState<boolean | null>(null);

  useEffect(() => {
    const handleBrandIcon = (e: Event) => {
      const customEvent = e as CustomEvent<string>;
      if (customEvent.detail) setLiveBrandIcon(customEvent.detail);
      else setLiveBrandIcon(readStoredSiteBrandIcon());
    };
    const handleDarkBrandColor = (e: Event) => {
      const customEvent = e as CustomEvent<boolean>;
      if (typeof customEvent.detail === "boolean") setLiveDarkBrandColor(customEvent.detail);
      else setLiveDarkBrandColor(readStoredDarkBrandColor());
    };
    window.addEventListener("sao:brand-icon-change", handleBrandIcon);
    window.addEventListener("sao:dark-brand-color-change", handleDarkBrandColor);
    return () => {
      window.removeEventListener("sao:brand-icon-change", handleBrandIcon);
      window.removeEventListener("sao:dark-brand-color-change", handleDarkBrandColor);
    };
  }, []);

  const currentBrandIcon = liveBrandIcon || activeBrandIcon;
  const currentDarkBrandColor = liveDarkBrandColor !== null ? liveDarkBrandColor : activeDarkBrandColor;

  useEffect(() => {
    if (typeof document !== "undefined") {
      document.documentElement.dataset.darkBrandColor = currentDarkBrandColor ? "true" : "false";
    }
  }, [currentDarkBrandColor]);

  const needsVerification = useTurnstileVerificationRequired();
  const normalizedPath = (pathname.replace(/\/+$/, "") || "/").toLowerCase();
  const isDataRoute =
    normalizedPath === "/" ||
    normalizedPath === "/assets" ||
    normalizedPath.startsWith("/server/") ||
    normalizedPath.startsWith("/instance/");
  const isAuthorized = publicConfig.data?.authorization === true || auth.data?.logged_in === true;
  const isCheckingAccess =
    isDataRoute &&
    (publicConfig.isPending ||
      (publicConfig.data?.private_site === true && !isAuthorized && auth.isPending));
  const isMockError =
    new URLSearchParams(search).get("mock_error") === "1" ||
    new URLSearchParams(search).get("mock-error") === "1" ||
    (typeof window !== "undefined" &&
      (new URLSearchParams(window.location.search).get("mock_error") === "1" ||
        new URLSearchParams(window.location.search).get("mock-error") === "1"));
  const accessError =
    isMockError || (isDataRoute && publicConfig.isError && !publicConfig.data);
  const isPrivateVisitor =
    isDataRoute &&
    publicConfig.data?.private_site === true &&
    !publicConfig.isPending &&
    !auth.isPending &&
    !isAuthorized;
  const awaitingVerification = isDataRoute && needsVerification;
  const isThemeManage =
    new URLSearchParams(search).get("view") === "theme-manage" ||
    (typeof window !== "undefined" && new URLSearchParams(window.location.search).get("view") === "theme-manage");
  const isHomeDashboard = normalizedPath === "/" && !isThemeManage;
  const canHydrateHome =
    isHomeDashboard &&
    !isCheckingAccess &&
    !accessError &&
    !awaitingVerification &&
    !isPrivateVisitor;
  const homeStoreStatus = useNodeStoreStatus(canHydrateHome);
  const isCheckingHomeData =
    canHydrateHome && !homeStoreStatus.hydrated && !homeStoreStatus.nodeInfoError;
  const isCheckingShell = isCheckingAccess || isCheckingHomeData;

  return (
    <div
      className="relative flex min-h-screen flex-col"
      data-palette={activePalette}
      data-dark-brand-color={currentDarkBrandColor ? "true" : "false"}
    >
      <TurnstileGate />
      {/* SAO 风格顶部导航 Bar 框架 */}
      <header className="mao-top-nav-bar">
        <div className="mx-auto flex h-14 w-full max-w-430 items-center justify-between px-3 sm:px-5 md:px-6 lg:px-8">
          <div className="mao-nav-brand-left flex items-center gap-3">
            <span className="mao-nav-brand-icon" aria-hidden="true">
              <BrandIcon id={currentBrandIcon} />
            </span>
            <span className="mao-nav-title" title={siteName}>
              {siteName}
            </span>
          </div>
          <div className="flex items-center gap-2 min-w-9" />
        </div>
      </header>
      <main className="app-main flex-1 px-3 pb-8 pt-6 sm:px-5 md:px-6 lg:px-8">
        <div className="mx-auto w-full max-w-430">
          {isCheckingShell ? (
            isHomeDashboard && !isPrivateVisitor ? (
              <HomeSkeleton />
            ) : (
              <div className="flex min-h-[60vh] items-center justify-center">
                <Spinner size={24} />
              </div>
            )
          ) : accessError ? (
            <AccessError onRetry={() => void publicConfig.refetch()} />
          ) : awaitingVerification ? (
            <div className="min-h-[60vh]" aria-hidden />
          ) : isPrivateVisitor ? (
            <PrivateSiteGate />
          ) : (
            <Outlet />
          )}
        </div>
      </main>
      <ScrollRestoration />
      <RealtimeSessionPrompt />
      <SiteThemeSyncNotice />
    </div>
  );
}

function AccessError({ onRetry }: { onRetry: () => void }) {
  const [refreshing, setRefreshing] = useState(false);

  const handleRefresh = () => {
    setRefreshing(true);
    if (typeof window !== "undefined") {
      const sp = new URLSearchParams(window.location.search);
      if (sp.has("mock_error") || sp.has("mock-error")) {
        sp.delete("mock_error");
        sp.delete("mock-error");
        const nextUrl =
          window.location.pathname + (sp.toString() ? `?${sp.toString()}` : "");
        window.location.href = nextUrl;
        return;
      }
      window.location.reload();
    } else {
      onRetry();
    }
  };

  return (
    <div className="flex min-h-[60vh] items-center justify-center py-10">
      <section className="access-error-card" role="alert" aria-live="assertive">
        <div className="access-error-icon-wrap" aria-hidden="true">
          <WifiOff size={22} strokeWidth={2} />
        </div>
        <div className="space-y-1.5">
          <h2 className="access-error-title">无法读取站点配置</h2>
          <p className="access-error-desc">
            与监控服务通信失败或接口未响应，请检查网络连接后重试。
          </p>
        </div>
        <div className="access-error-actions">
          <button
            type="button"
            onClick={handleRefresh}
            disabled={refreshing}
            className="access-error-refresh-btn"
          >
            <RotateCw
              size={14}
              className={refreshing ? "animate-spin" : ""}
              aria-hidden="true"
            />
            <span>{refreshing ? "正在刷新…" : "刷新页面"}</span>
          </button>
        </div>
      </section>
    </div>
  );
}

function PrivateSiteGate() {
  return (
    <div className="flex min-h-[60vh] items-center justify-center py-10">
      <section className="access-error-card" role="alert">
        <div className="access-error-icon-wrap is-lock" aria-hidden="true">
          <Lock size={22} strokeWidth={2} />
        </div>
        <div className="space-y-1.5">
          <h2 className="access-error-title">站点已设为私有</h2>
          <p className="access-error-desc">
            该探针已被站长设为私有访问，登录后即可查看节点实时状态。
          </p>
        </div>
        <div className="access-error-actions">
          <a
            href={getAdminUrl()}
            target="_blank"
            rel="noopener noreferrer"
            className="access-error-refresh-btn"
          >
            <span>前往登录</span>
            <ArrowRight size={14} aria-hidden="true" />
          </a>
        </div>
      </section>
    </div>
  );
}
