/** ③ 色彩预检：一站式同屏完成输出档案选择/体检、离屏软打样与越界检查，以及可选的 CGATS 分光实测验证。 */

import { useEffect, useMemo, useRef, useState } from "react";
import { useEditor } from "../store/editor";
import {
  api,
  triggerBlobDownload,
  type ProfileInfo,
  type ProfileValidationReport,
  type VerifyResponse,
} from "../lib/api";
import { bitmapToPngBlob, canvasToPngBlob, renderOffscreen } from "../editor/renderer";
import { Icon } from "../components/icons";
import { preflightVerdict } from "../flow/stages";

const CLASS_LABEL: Record<string, string> = {
  prtr: "印刷机",
  mntr: "显示器",
  scnr: "扫描仪",
  spac: "色彩空间",
  link: "设备链接",
  abst: "抽象",
  nmcl: "命名色",
};

const VERDICT_LABEL: Record<VerifyResponse["verdict"], string> = {
  PASS: "实测通过",
  WARNING: "临界（警示带）",
  FAIL: "未通过",
};

/** 排序权重：优先印刷机（prtr）与 CMYK，方便印前快速选中。 */
function profileRank(p: ProfileInfo): number {
  const space = p.color_space.trim().toUpperCase();
  if (p.device_class === "prtr" && space === "CMYK") return 0;
  if (space === "CMYK") return 1;
  if (p.device_class === "prtr") return 2;
  if (p.device_class === "spac") return 3;
  if (p.device_class === "mntr") return 4;
  return 5;
}

export function PreflightStage() {
  const profiles = useEditor((s) => s.profiles);
  const loadProfiles = useEditor((s) => s.loadProfiles);
  const layers = useEditor((s) => s.layers);
  const verdict = useEditor(preflightVerdict);
  const deviceProfilePath = useEditor((s) => s.deviceProfilePath);
  const proofIntent = useEditor((s) => s.proofIntent);
  const proofBpc = useEditor((s) => s.proofBpc);
  const proofThreshold = useEditor((s) => s.proofThreshold);
  const proofMetric = useEditor((s) => s.proofMetric);
  const proofStats = useEditor((s) => s.proofStats);
  const proofStale = useEditor((s) => s.proofStale);
  const proofVisible = useEditor((s) => s.proofVisible);
  const oogVisible = useEditor((s) => s.oogVisible);
  const proofImage = useEditor((s) => s.proofImage);
  const setProof = useEditor((s) => s.setProof);
  const setStage = useEditor((s) => s.setStage);
  const toast = useEditor((s) => s.toast);
  const setBusy = useEditor((s) => s.setBusy);
  const busy = useEditor((s) => s.busy);
  const busyTask = useEditor((s) => s.busyTask);
  const backendOnline = useEditor((s) => s.backendOnline);

  const [classFilter, setClassFilter] = useState("");
  const [keyword, setKeyword] = useState("");
  const [valReport, setValReport] = useState<{ path: string; report: ProfileValidationReport } | null>(null);

  useEffect(() => {
    if (backendOnline || profiles.length === 0) {
      void loadProfiles();
    }
  }, [backendOnline, profiles.length, loadProfiles]);

  const sortedProfiles = useMemo(() => {
    const q = keyword.trim().toLowerCase();
    return [...profiles]
      .filter((p) => {
        // 过滤系统目录中非有效 ICC（无法解析或缺少色空间标识的条目）
        if (!p.color_space.trim() || p.description === "<unreadable>") {
          return false;
        }
        if (classFilter && p.device_class !== classFilter) {
          return false;
        }
        return q ? (p.description + " " + p.path + " " + p.color_space).toLowerCase().includes(q) : true;
      })
      .sort((a, b) => profileRank(a) - profileRank(b) || a.description.localeCompare(b.description));
  }, [profiles, classFilter, keyword]);

  const usableCount = useMemo(
    () => profiles.filter((p) => p.color_space.trim() && p.description !== "<unreadable>").length,
    [profiles],
  );

  const currentVal = valReport && valReport.path === deviceProfilePath ? valReport.report : null;
  const hasArtwork = layers.length > 0;
  const metricLabel = (proofStats?.metric ?? proofMetric) === "de00" ? "ΔE00" : "ΔE76";

  const validateSelected = async () => {
    if (!deviceProfilePath) {
      return;
    }
    setBusy(true, "validate");
    try {
      const r = await api.validateProfile(deviceProfilePath);
      setValReport({ path: deviceProfilePath, report: r.report });
      toast(
        r.report.valid ? "档案结构体检通过（19 条规则）" : `档案体检发现 ${r.report.counts.error} 个错误`,
        r.report.valid ? "ok" : "error",
      );
    } catch (err) {
      toast(err instanceof Error ? err.message : String(err), "error");
    } finally {
      setBusy(false);
    }
  };

  const runProof = async () => {
    const state = useEditor.getState();
    const off = renderOffscreen({
      dieline: state.dieline,
      layers: state.layers,
      maxEdgePx: 2048,
      includeDieline: false,
    });
    if (!off) {
      toast("请先导入图稿", "error");
      return;
    }
    const blob = await canvasToPngBlob(off.canvas);
    if (!blob) {
      toast("离屏快照编码失败", "error");
      return;
    }
    setBusy(true, "proof");
    try {
      const form = new FormData();
      form.append("file", new File([blob], "artwork.png", { type: "image/png" }));
      if (deviceProfilePath) {
        form.append("device_profile", deviceProfilePath);
      }
      form.append("intent", proofIntent);
      form.append("bpc", String(proofBpc));
      form.append("oog_threshold", String(proofThreshold));
      form.append("metric", proofMetric);
      const r = await api.proof(form);
      const loadBmp = async (url: string, label: string) => {
        const resp = await fetch(url);
        if (!resp.ok) {
          throw new Error(`加载${label}失败（HTTP ${resp.status}）`);
        }
        return createImageBitmap(await resp.blob());
      };
      const [proofBmp, oogBmp] = await Promise.all([
        loadBmp(api.downloadUrl(r.proof.id, r.proof.filename), "打样图"),
        loadBmp(api.downloadUrl(r.out_of_gamut.id, r.out_of_gamut.filename), "越界掩图"),
      ]);
      setProof({
        proofImage: proofBmp,
        oogImage: oogBmp,
        proofStats: r.stats,
        proofVisible: true,
      });
      const mTag = (r.stats.metric ?? proofMetric) === "de00" ? "ΔE00" : "ΔE76";
      toast(
        `软打样完成：越界 ${(r.stats.oog_ratio * 100).toFixed(2)}%（${mTag}>${r.stats.threshold}）`,
        "ok",
      );
    } catch (err) {
      toast(err instanceof Error ? err.message : String(err), "error");
    } finally {
      setBusy(false);
    }
  };

  const saveBitmap = async (bmp: ImageBitmap | null, filename: string) => {
    if (!bmp) return;
    const blob = await bitmapToPngBlob(bmp);
    if (blob) {
      triggerBlobDownload(blob, filename);
    }
  };

  const bannerCls =
    verdict === "verified" || verdict === "pass"
      ? "pass"
      : verdict === "fail"
        ? "fail"
        : verdict === "warn" || verdict === "stale"
          ? "stale"
          : "idle";

  return (
    <>
      {/* 1. 输出档案与打样配置（同屏可调，无需跳 Tab） */}
      <div className="row">
        <span className="section-title" style={{ margin: 0, flex: 1 }}>
          输出 ICC 档案
        </span>
        <span className="hint" style={{ margin: 0 }}>
          共 {usableCount} 个
        </span>
        <button
          className="small ghost"
          disabled={busy}
          title="强制重新扫描系统 ICC 目录"
          onClick={() => void loadProfiles(true)}
        >
          <Icon name="refresh" size={12} />
        </button>
      </div>
      <div className="row">
        <select
          value={classFilter}
          onChange={(e) => setClassFilter(e.target.value)}
          style={{ width: 78, flex: "0 0 auto" }}
          aria-label="设备类别筛选"
        >
          <option value="">全部</option>
          <option value="prtr">印刷机</option>
          <option value="mntr">显示器</option>
          <option value="spac">色空间</option>
          <option value="scnr">扫描仪</option>
        </select>
        <input
          type="text"
          placeholder="筛选档案名 / CMYK…"
          value={keyword}
          onChange={(e) => setKeyword(e.target.value)}
          style={{ flex: 1 }}
        />
      </div>
      <div className="row">
        <select
          value={deviceProfilePath}
          onChange={(e) => setProof({ deviceProfilePath: e.target.value })}
          aria-label="选择输出设备 ICC 档案"
          style={{ flex: 1 }}
        >
          <option value="">内置 sRGB（默认，推荐选 CMYK 档案）</option>
          {sortedProfiles.map((p) => (
            <option key={p.path} value={p.path} title={`${p.description || p.path}（${CLASS_LABEL[p.device_class] ?? p.device_class}）`}>
              {(p.description || p.path).slice(0, 36)}（{p.color_space.trim()}）
            </option>
          ))}
        </select>
        <button
          className="small ghost"
          disabled={busy || !deviceProfilePath}
          title="对当前输出档案运行 19 条 ICC 结构体检"
          onClick={() => void validateSelected()}
        >
          {busy && busyTask === "validate" ? "体检中…" : "体检"}
        </button>
      </div>

      {currentVal ? (
        <details className="fold-box" open={!currentVal.valid}>
          <summary className="fold-summary">
            <span>档案结构体检（19 条规则）</span>
            <span className={"badge " + (currentVal.valid ? "ok" : "bad")}>
              {currentVal.valid ? "通过" : `${currentVal.counts.error} 错误`}
            </span>
          </summary>
          <div className="profile-issue" style={{ marginTop: 4 }}>
            {currentVal.issues.length === 0 ? (
              <div>未发现结构异常。</div>
            ) : (
              <>
                {currentVal.issues.slice(0, 8).map((issue, i) => (
                  <div key={i}>
                    <span className={`sev-${issue.severity.toLowerCase()}`}>{issue.severity}</span>{" "}
                    {issue.message}
                    {issue.location ? `（${issue.location}）` : ""}
                  </div>
                ))}
                {currentVal.issues.length > 8 ? <div>…共 {currentVal.issues.length} 条</div> : null}
              </>
            )}
          </div>
        </details>
      ) : null}

      <div className="row" style={{ marginTop: 8 }}>
        <label>意图</label>
        <select value={proofIntent} onChange={(e) => setProof({ proofIntent: e.target.value })} aria-label="渲染意图">
          <option value="relative">相对比色（默认）</option>
          <option value="perceptual">感知（照片）</option>
          <option value="saturation">饱和度</option>
          <option value="absolute">绝对比色（打样）</option>
        </select>
      </div>
      <div className="row">
        <label>黑点补偿</label>
        <input
          type="checkbox"
          checked={proofBpc}
          onChange={(e) => setProof({ proofBpc: e.target.checked })}
        />
        <label style={{ marginLeft: 8 }}>越界阈值</label>
        <input
          type="number"
          min={0.5}
          max={20}
          step={0.5}
          style={{ width: 60, flex: "0 0 auto" }}
          value={proofThreshold}
          onChange={(e) => setProof({ proofThreshold: Number(e.target.value) || 4 })}
        />
        <select
          value={proofMetric}
          onChange={(e) => setProof({ proofMetric: e.target.value as "de00" | "de76" })}
          aria-label="色差口径"
          style={{ width: 72, flex: "0 0 auto" }}
        >
          <option value="de00">ΔE00</option>
          <option value="de76">ΔE76</option>
        </select>
      </div>

      {/* 2. 离屏软打样与越界检查 */}
      <div className="divider" />
      <div className={"loop-banner " + bannerCls}>
        <span className="loop-dot" />
        <span className="loop-text">
          {verdict === "idle" && (
            <>
              <b>等待软打样</b> — 对纯图稿离屏模拟印刷色域，自动标出超差区域。
            </>
          )}
          {verdict === "pass" && (
            <>
              <b>色彩预检通过</b> — 越界占比可控，可直接进入 ④ 输出交付。
            </>
          )}
          {verdict === "warn" && (
            <>
              <b>色域越界偏高</b> — 建议在上方调整渲染意图或换用更匹配的输出档案后重跑。
            </>
          )}
          {verdict === "stale" && (
            <>
              <b>{proofStale ? "软打样已过期" : "实测报告已过期"}</b> — 刀版、图稿或色彩参数已变动，请重新运行。
            </>
          )}
          {verdict === "verified" && (
            <>
              <b>分光实测通过</b> — ΔE00 达标，可放心交付出片。
            </>
          )}
          {verdict === "fail" && (
            <>
              <b>分光实测超差</b> — 按下方通道诊断调整图稿或输出档案后重验。
            </>
          )}
        </span>
      </div>
      {verdict === "fail" ? (
        <div className="loop-actions">
          <button className="small" onClick={() => setStage("artwork")}>
            回 ② 调整图稿
          </button>
        </div>
      ) : null}

      <div className="row">
        <button
          className="primary"
          style={{ flex: 1 }}
          disabled={!hasArtwork || busy}
          title={!hasArtwork ? "请先在 ② 导入图稿" : "按世界坐标离屏渲染纯图稿进行软打样"}
          onClick={() => void runProof()}
        >
          {busy && busyTask === "proof"
            ? "打样计算中…"
            : proofStale
              ? "重新打样（已过期）"
              : proofStats
                ? "重新软打样"
                : "运行离屏软打样"}
        </button>
      </div>
      {!hasArtwork ? <p className="hint">尚无图稿：先在 ② 导入 PDF/图片（或拖入画布）后即可运行软打样。</p> : null}

      {proofStats ? (
        <>
          <div className="check-list" style={{ marginTop: 6 }}>
            <div className={"check-item" + (proofStale ? " warn" : "")}>
              <span className="dot" style={{ background: proofStale ? "var(--warn)" : "var(--accent)" }} />
              <span className="cid">打样均值</span>
              <span className="cdetail">
                {metricLabel} 均值 {proofStats.delta_e_mean} · 最大 {proofStats.delta_e_max}
                {proofStale ? " · 已过期" : ""}
              </span>
            </div>
            <div className={"check-item " + (proofStats.oog_ratio > 0.02 ? "warn" : "pass")}>
              <span className="dot" />
              <span className="cid">色域越界</span>
              <span className="cdetail">
                {proofStats.oog_count} 像素（{(proofStats.oog_ratio * 100).toFixed(2)}% &gt; {proofStats.threshold}）
              </span>
            </div>
          </div>
          <div className="row" style={{ marginTop: 6 }}>
            <label className="toggle-label" style={{ flex: "0 0 auto" }}>
              <input
                type="checkbox"
                checked={proofVisible}
                onChange={(e) => setProof({ proofVisible: e.target.checked })}
              />
              <span>打样层</span>
            </label>
            <label className="toggle-label">
              <input
                type="checkbox"
                checked={oogVisible}
                onChange={(e) => setProof({ oogVisible: e.target.checked })}
              />
              <span>越界掩图</span>
            </label>
          </div>
          <div className="row">
            <button
              className="small"
              style={{ flex: 1 }}
              disabled={!proofImage}
              onClick={() => void saveBitmap(proofImage, "proof.png")}
            >
              下载打样 PNG
            </button>
            <button
              className="small"
              style={{ flex: 1 }}
              disabled={!proofImage}
              onClick={() => void saveBitmap(useEditor.getState().oogImage, "out_of_gamut.png")}
            >
              下载越界掩图
            </button>
          </div>
        </>
      ) : null}

      <p className="hint hint-inline" style={{ marginTop: 8 }}>
        <Icon name="eyedropper" size={12} />
        <span>按 I 取色可在画布任意位置实时查看 RGB / CMYK / TAC / Lab（显示于底部状态栏）。</span>
      </p>

      {/* 3. 进阶可选：CGATS 分光实测验证 */}
      <div className="divider" />
      <OptionalVerifyCard disabled={busy} />

      {verdict === "pass" || verdict === "verified" ? (
        <div className="row" style={{ marginTop: 10 }}>
          <button className="ghost" style={{ flex: 1 }} onClick={() => setStage("deliver")}>
            下一步：输出交付 <Icon name="chevron-down" size={12} style={{ transform: "rotate(-90deg)" }} />
          </button>
        </div>
      ) : null}
    </>
  );
}

/* ---------------- 进阶可选：CGATS.17 分光实测验证 ---------------- */

function OptionalVerifyCard({ disabled }: { disabled: boolean }) {
  const fileRef = useRef<HTMLInputElement>(null);
  const verifyReport = useEditor((s) => s.verifyReport);
  const verifyStale = useEditor((s) => s.verifyStale);
  const setVerifyReport = useEditor((s) => s.setVerifyReport);
  const deviceProfilePath = useEditor((s) => s.deviceProfilePath);
  const proofIntent = useEditor((s) => s.proofIntent);
  const proofBpc = useEditor((s) => s.proofBpc);
  const toast = useEditor((s) => s.toast);
  const setBusy = useEditor((s) => s.setBusy);
  const busy = useEditor((s) => s.busy);
  const busyTask = useEditor((s) => s.busyTask);

  const [toleranceInput, setToleranceInput] = useState("");

  const run = async (file: File) => {
    setBusy(true, "verify");
    try {
      const tol = toleranceInput.trim() ? Number(toleranceInput) : undefined;
      const r = await api.verifyCgats(file, {
        profilePath: deviceProfilePath || undefined,
        intent: proofIntent,
        bpc: proofBpc,
        tolerance: tol != null && Number.isFinite(tol) && tol > 0 ? tol : undefined,
      });
      setVerifyReport(r);
      toast(
        `分光实测：${VERDICT_LABEL[r.verdict]}（ΔE00 均值 ${r.report.stats.mean.toFixed(2)}）`,
        r.passed ? "ok" : "error",
      );
    } catch (err) {
      toast(err instanceof Error ? err.message : String(err), "error");
    } finally {
      setBusy(false);
    }
  };

  return (
    <details className="fold-box" open={Boolean(verifyReport)}>
      <summary className="fold-summary">
        <span>进阶：分光实测验证（CGATS.17）</span>
        {verifyReport ? (
          <span
            className={
              "badge " +
              (verifyStale
                ? "warn"
                : verifyReport.passed
                  ? "ok"
                  : verifyReport.verdict === "WARNING"
                    ? "warn"
                    : "bad")
            }
          >
            {verifyStale ? "已过期" : VERDICT_LABEL[verifyReport.verdict]}
          </span>
        ) : (
          <span className="badge">可选</span>
        )}
      </summary>
      <p className="hint" style={{ marginTop: 6 }}>
        有实体打样与分光光度计时可上传 CGATS.17 文件，自动继承上方输出档案与意图对标 ISO 12647-2 / Fogra39 判定。
      </p>
      <div className="row">
        <label style={{ flex: "0 0 auto" }}>容差覆盖 ΔE00</label>
        <input
          type="number"
          min={0.5}
          max={20}
          step={0.5}
          placeholder="默认 ISO"
          value={toleranceInput}
          onChange={(e) => setToleranceInput(e.target.value)}
          style={{ width: 88, flex: "0 0 auto" }}
        />
        <button className="small" style={{ flex: 1 }} disabled={disabled} onClick={() => fileRef.current?.click()}>
          {busy && busyTask === "verify" ? "验证中…" : "上传 CGATS"}
        </button>
        <input
          ref={fileRef}
          type="file"
          accept=".txt,.csv,.cgats,.it8,.it87"
          hidden
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) {
              void run(f);
            }
            e.target.value = "";
          }}
        />
      </div>

      {verifyReport ? (
        <>
          <div className="check-list" style={{ marginTop: 6 }}>
            <div className="check-item pass">
              <span className="dot" style={{ background: verifyStale ? "var(--warn)" : "var(--accent)" }} />
              <span className="cid">ΔE00 统计</span>
              <span className="cdetail">
                均值 {verifyReport.report.stats.mean.toFixed(2)} · 最大 {verifyReport.report.stats.max.toFixed(2)} ·
                P95 {verifyReport.report.stats.percentiles["p95"]?.toFixed(2) ?? "—"}
              </span>
            </div>
          </div>
          {verifyReport.report.iso ? (
            <div className="check-list" style={{ marginTop: 4 }}>
              {verifyReport.report.iso.map((row) => (
                <div className={"check-item " + (row.passed ? "pass" : "fail")} key={row.patch_id}>
                  <span className="dot" />
                  <span className="cid">{row.target}</span>
                  <span className="cdetail">
                    ΔE00 {row.delta_e_00.toFixed(2)} / {row.tolerance}
                  </span>
                </div>
              ))}
            </div>
          ) : null}
          {verifyReport.report.channel_diagnostics?.hints.length ? (
            verifyReport.report.channel_diagnostics.hints.map((h, i) => (
              <p className="hint" key={i} style={{ color: "var(--warn)" }}>
                <Icon name="warn" size={11} /> {h}
              </p>
            ))
          ) : null}
          <details className="fold-box">
            <summary className="fold-summary">
              <span>完整实测 JSON</span>
            </summary>
            <pre className="report-pre">{JSON.stringify(verifyReport.report, null, 1)}</pre>
          </details>
        </>
      ) : null}
    </details>
  );
}
