/** 四阶段包装印前工作流：阶段定义 + 软门控状态推导（纯函数，输入 store 快照）。
 *
 *  定位：轻量本地包装印前组装与色彩预检工作台。
 *  主流程：① 刀版结构 → ② 图稿与图层 → ③ 色彩预检（输出档案/软打样/可选实测） → ④ 输出交付。
 *
 *  约定：
 *  - ② 图稿与 ③ 色彩预检不设前置硬锁，允许先拖入 PDF 审计或先选定输出档案；
 *  - CGATS 分光实测作为专业可选项：常规用户完成离屏软打样即可进入绿灯交付，不再被强迫上传实测文件；
 *  - 任何刀版、图稿或色彩参数修改都会自动把旧打样/实测标为过期（stale），避免误放行出片。
 */

import type { EditorState } from "../store/editor";
import { useEditor } from "../store/editor";
import { useShallow } from "zustand/react/shallow";

export type StageId = "structure" | "artwork" | "preflight" | "deliver";
export type StageStatus = "locked" | "ready" | "done" | "issue";
export type PreflightVerdict = "idle" | "pass" | "warn" | "verified" | "fail" | "stale";

export interface StageView {
  id: StageId;
  index: number;
  /** 步进器短标（2 字） */
  label: string;
  /** 面板标题 */
  title: string;
  status: StageStatus;
  /** 标题行右侧摘要（done/issue 时的状态一句话） */
  summary: string;
  /** locked 时的人话原因 */
  lockedReason: string;
}

export const STAGE_ORDER: StageId[] = ["structure", "artwork", "preflight", "deliver"];

/** 软打样色域越界警示线（超过 2% 提示调整意图或输出档案）。 */
export const OOG_WARN_RATIO = 0.02;

const META: Record<StageId, { index: number; label: string; title: string }> = {
  structure: { index: 1, label: "结构", title: "刀版结构" },
  artwork: { index: 2, label: "图稿", title: "图稿与图层" },
  preflight: { index: 3, label: "预检", title: "色彩预检" },
  deliver: { index: 4, label: "交付", title: "输出交付" },
};

/** PDF 审计是否带警告（宽松契约下安全取字段）。 */
function auditWarnings(s: EditorState): number {
  if (!s.audit) {
    return 0;
  }
  const warnings = s.audit["warnings"];
  return Array.isArray(warnings) ? warnings.length : 0;
}

/** 色彩预检总体判定（状态栏胶囊 + ③ 横幅 + ④ 交付清单共用）。
 *  idle=未运行 · pass=软打样通过 · warn=色域越界偏高 · verified=分光实测通过 · fail=实测超差 · stale=已过期 */
export function preflightVerdict(s: EditorState): PreflightVerdict {
  if ((s.proofStats && s.proofStale) || (s.verifyReport && s.verifyStale)) {
    return "stale";
  }
  if (s.verifyReport) {
    return s.verifyReport.passed ? "verified" : "fail";
  }
  if (s.proofStats) {
    return s.proofStats.oog_ratio > OOG_WARN_RATIO ? "warn" : "pass";
  }
  return "idle";
}

function view(
  id: StageId,
  status: StageStatus,
  summary = "",
  lockedReason = "",
): StageView {
  return { id, ...META[id], status, summary, lockedReason };
}

/** 从 store 快照推导四阶段状态（RightPanel/FlowTracker/StatusBar 共用）。 */
export function deriveStageViews(s: EditorState): Record<StageId, StageView> {
  const artworkCount = s.layers.length;
  const verdict = preflightVerdict(s);
  const chosenProfile = s.profiles.find((p) => p.path === s.deviceProfilePath);

  /* ① 刀版结构：退出条件 = 刀版生成且 14 项机械校验通过 */
  const structure = s.dieline
    ? s.validation?.passed
      ? view(
          "structure",
          "done",
          `${s.dielineName} · ${s.netSize?.width.toFixed(0) ?? "?"}×${s.netSize?.height.toFixed(0) ?? "?"}mm`,
        )
      : view("structure", "issue", "机械校验未通过")
    : view("structure", "ready");

  /* ② 图稿与图层：不设刀版硬锁，允许先拖入 PDF 审计再定盒型；审计有警告 → issue */
  const artwork =
    artworkCount === 0
      ? view("artwork", "ready", s.audit ? "已审计" : "")
      : auditWarnings(s) > 0
        ? view("artwork", "issue", `${artworkCount} 图层 · 审计有警告`)
        : view("artwork", "done", `${artworkCount} 图层${s.audit ? " · 已审计" : ""}`);

  /* ③ 色彩预检：不设硬锁，随时可配置输出档案/体检/取色；有图稿即可跑软打样 */
  let preflight: StageView;
  if (verdict === "stale") {
    preflight = view("preflight", "issue", s.proofStale ? "打样已过期 · 需重跑" : "实测已过期 · 需重验");
  } else if (verdict === "fail" && s.verifyReport) {
    preflight = view("preflight", "issue", `实测超差 · ΔE00 ${s.verifyReport.report.stats.mean.toFixed(2)}`);
  } else if (verdict === "verified" && s.verifyReport) {
    preflight = view("preflight", "done", `实测通过 · ΔE00 ${s.verifyReport.report.stats.mean.toFixed(2)}`);
  } else if (verdict === "warn" && s.proofStats) {
    preflight = view("preflight", "issue", `色域越界 ${(s.proofStats.oog_ratio * 100).toFixed(1)}%`);
  } else if (verdict === "pass" && s.proofStats) {
    preflight = view("preflight", "done", `越界 ${(s.proofStats.oog_ratio * 100).toFixed(2)}% · 预检通过`);
  } else {
    preflight = view(
      "preflight",
      "ready",
      s.deviceProfilePath ? chosenProfile?.description || "已选输出档案" : "",
    );
  }

  /* ④ 输出交付：有刀版或图稿即可交付（刀版矢量需 ①，高清展平支持任意内容） */
  const deliver =
    !s.dieline && artworkCount === 0
      ? view("deliver", "locked", "", "先在 ① 生成刀版或 ② 导入图稿，再输出交付产物")
      : s.exportCount > 0
        ? view(
            "deliver",
            "done",
            `已导出 ${s.exportCount} 次${verdict === "stale" ? " · 预检已过期" : verdict === "fail" ? " · 实测超差" : ""}`,
          )
        : view("deliver", "ready");

  return { structure, artwork, preflight, deliver };
}

/** 状态推导依赖的字段（浅比较订阅，任一变化才重渲染；光标移动等高频更新不触发）。 */
const FLOW_KEYS = [
  "dieline",
  "validation",
  "netSize",
  "dielineName",
  "layers",
  "audit",
  "deviceProfilePath",
  "proofStats",
  "proofStale",
  "verifyReport",
  "verifyStale",
  "exportCount",
  "profiles",
] as const;

/** React 侧订阅钩子：按依赖字段浅比较订阅，返回四阶段视图。 */
export function useStageViews(): Record<StageId, StageView> {
  useEditor(useShallow((s) => FLOW_KEYS.map((k) => s[k])));
  return deriveStageViews(useEditor.getState());
}
