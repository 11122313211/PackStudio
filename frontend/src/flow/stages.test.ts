import { describe, expect, it } from "vitest";
import type { EditorState } from "../store/editor";
import { deriveStageViews, preflightVerdict } from "./stages";

function makeState(overrides: Partial<EditorState> = {}): EditorState {
  return {
    boxSpec: { model_code: "carton.box_v2.straight", length: 90, width: 50, height: 130 },
    dieline: null,
    dielineName: "",
    dielineEcma: "",
    dielineFefco: "",
    netSize: null,
    validation: null,
    layers: [],
    guides: [],
    camera: { x: 0, y: 0, scale: 3 },
    tool: "select",
    showGrid: true,
    units: "mm",
    selectionId: null,
    measure: { active: false, start: null, end: null },
    spacePanning: false,
    cursor: null,
    proofVisible: false,
    oogVisible: false,
    deviceProfilePath: "",
    proofIntent: "relative",
    proofBpc: true,
    proofThreshold: 4,
    proofMetric: "de00",
    proofStats: null,
    proofStale: false,
    verifyStale: false,
    picked: null,
    proofImage: null,
    oogImage: null,
    stage: "structure",
    audit: null,
    verifyReport: null,
    profiles: [],
    exportCount: 0,
    theme: "dark",
    toasts: [],
    backendOnline: true,
    busy: false,
    busyTask: null,
    fitRequest: 0,
    past: [],
    future: [],
    ...overrides,
  } as EditorState;
}

const DUMMY_DIELINE = { segments: [], panels: [], viewBox: { x: 0, y: 0, w: 300, h: 200 } };
const DUMMY_LAYER = {
  id: "l1",
  name: "art.png",
  kind: "image" as const,
  x: 0,
  y: 0,
  w: 100,
  h: 100,
  rotation: 0,
  opacity: 1,
  visible: true,
  locked: false,
  bitmap: null,
};

describe("四阶段包装印前工作流与色彩预检状态推导", () => {
  it("初始空状态：①②③ 均可用（解除图稿假锁），仅 ④ 交付锁定", () => {
    const views = deriveStageViews(makeState());
    expect(views.structure.status).toBe("ready");
    expect(views.artwork.status).toBe("ready");
    expect(views.preflight.status).toBe("ready");
    expect(views.deliver.status).toBe("locked");
  });

  it("先导入图稿未生成刀版时：② 正常完成且 ④ 解锁可导展平图", () => {
    const views = deriveStageViews(makeState({ layers: [DUMMY_LAYER] }));
    expect(views.artwork.status).toBe("done");
    expect(views.deliver.status).toBe("ready");
  });

  it("常规用户仅跑软打样（无需上传 CGATS）：越界可控即直接绿灯 pass，高越界转 warn", () => {
    const okState = makeState({
      dieline: DUMMY_DIELINE,
      dielineName: "直线盒",
      netSize: { width: 300, height: 200 },
      validation: { passed: true, checks: [], manual_review: [] },
      layers: [DUMMY_LAYER],
      proofStats: { oog_count: 10, oog_ratio: 0.005, delta_e_max: 3.1, delta_e_mean: 0.9, threshold: 4, metric: "de00" },
    });
    expect(preflightVerdict(okState)).toBe("pass");
    expect(deriveStageViews(okState).preflight.status).toBe("done");

    const highOog = {
      ...okState,
      proofStats: { oog_count: 500, oog_ratio: 0.08, delta_e_max: 9.2, delta_e_mean: 2.8, threshold: 4, metric: "de00" as const },
    };
    expect(preflightVerdict(highOog)).toBe("warn");
    expect(deriveStageViews(highOog).preflight.status).toBe("issue");
  });

  it("进阶 CGATS 实测通过→verified，超差→fail，内容变更过期→stale", () => {
    const baseReport = {
      verdict: "PASS" as const,
      passed: true,
      reference: "Fogra39",
      tolerance: 5,
      report: {
        profile_description: "RSWOP",
        intent: "relative_colorimetric",
        bpc: true,
        reference_name: "Fogra39",
        patches: [],
        stats: { count: 9, mean: 0.6, max: 1.1, stdev: 0.2, percentiles: { p95: 1.0 }, worst: [] },
        iso: [],
        passed: true,
        tolerance: 5,
        channel_diagnostics: null,
      },
    };
    const verified = makeState({
      layers: [DUMMY_LAYER],
      proofStats: { oog_count: 0, oog_ratio: 0, delta_e_max: 1.2, delta_e_mean: 0.4, threshold: 4, metric: "de00" },
      verifyReport: baseReport,
    });
    expect(preflightVerdict(verified)).toBe("verified");
    expect(deriveStageViews(verified).preflight.status).toBe("done");

    const failed = { ...verified, verifyReport: { ...baseReport, verdict: "FAIL" as const, passed: false } };
    expect(preflightVerdict(failed)).toBe("fail");
    expect(deriveStageViews(failed).preflight.status).toBe("issue");

    const stale = { ...verified, proofStale: true };
    expect(preflightVerdict(stale)).toBe("stale");
    expect(deriveStageViews(stale).preflight.status).toBe("issue");
    expect(deriveStageViews(stale).preflight.summary).toContain("已过期");
  });
});
