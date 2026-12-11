/** ④ 输出交付：紧凑矢量刀版导出、离屏高清展平 PNG、已转档 CMYK 产物汇集与发片前摘要。 */

import { useState } from "react";
import { useEditor } from "../store/editor";
import { api, triggerBlobDownload, triggerDownload } from "../lib/api";
import { buildStructurePayload } from "../lib/boxPayload";
import { canvasToPngBlob, renderOffscreen } from "../editor/renderer";
import { Icon } from "../components/icons";
import { preflightVerdict } from "../flow/stages";

const FORMATS: { key: string; label: string; sub: string; desc: string }[] = [
  { key: "pdf_spot", label: "专色 PDF", sub: "印厂四版分色", desc: "四色版分色（Cut/Valley/Mountain/Bleed）" },
  { key: "svg", label: "SVG", sub: "矢量分层", desc: "矢量刀版（切/压/糊分层）" },
  { key: "dxf", label: "DXF", sub: "CAD R12", desc: "CAD 交换（R12）" },
  { key: "pdf", label: "PDF", sub: "标准矢量", desc: "PDF 1.4 矢量刀版" },
  { key: "cf2", label: "CF2", sub: "激光切割", desc: "激光切割 XML" },
];

export function DeliverStage() {
  const boxSpec = useEditor((s) => s.boxSpec);
  const busy = useEditor((s) => s.busy);
  const setBusy = useEditor((s) => s.setBusy);
  const toast = useEditor((s) => s.toast);
  const dieline = useEditor((s) => s.dieline);
  const dielineName = useEditor((s) => s.dielineName);
  const layers = useEditor((s) => s.layers);
  const profiles = useEditor((s) => s.profiles);
  const deviceProfilePath = useEditor((s) => s.deviceProfilePath);
  const proofStats = useEditor((s) => s.proofStats);
  const proofStale = useEditor((s) => s.proofStale);
  const verifyReport = useEditor((s) => s.verifyReport);
  const verifyStale = useEditor((s) => s.verifyStale);
  const audit = useEditor((s) => s.audit);
  const validation = useEditor((s) => s.validation);
  const markExported = useEditor((s) => s.markExported);
  const setStage = useEditor((s) => s.setStage);
  const verdict = useEditor(preflightVerdict);
  const [dpi, setDpi] = useState(300);
  const [includeDieline, setIncludeDieline] = useState(true);

  const exportFormat = async (format: string) => {
    setBusy(true, "export");
    try {
      const r = await api.exportDieline(buildStructurePayload(boxSpec), format);
      triggerDownload(api.downloadUrl(r.id, r.filename), r.filename);
      markExported();
      toast(`已导出 ${r.filename}（${(r.size / 1024).toFixed(1)} KB）`, "ok");
    } catch (err) {
      toast(err instanceof Error ? err.message : String(err), "error");
    } finally {
      setBusy(false);
    }
  };

  const flatten = async () => {
    const off = renderOffscreen({
      dieline,
      layers,
      dpi,
      includeDieline: includeDieline && Boolean(dieline),
    });
    if (!off) {
      toast("画布暂无可导出内容", "error");
      return;
    }
    const blob = await canvasToPngBlob(off.canvas);
    if (!blob) {
      toast("展平 PNG 编码失败", "error");
      return;
    }
    triggerBlobDownload(blob, `flat_${off.effectiveDpi}dpi${includeDieline && dieline ? "_dieline" : ""}.png`);
    markExported();
    const clampNote = off.clamped ? `（受画布上限约束，实际 ${off.effectiveDpi} DPI）` : "";
    toast(`已导出展平图 ${off.width}×${off.height}px${clampNote}`, "ok");
  };

  const profile = profiles.find((p) => p.path === deviceProfilePath);
  const convertedLayers = layers.filter((l) => Boolean(l.convertedOutput));
  const hasAnything = Boolean(dieline) || layers.length > 0;

  return (
    <>
      <div className="row">
        <span className="section-title" style={{ margin: 0, flex: 1 }}>
          矢量刀版导出
        </span>
        {!dieline ? <span className="badge">需先生成刀版</span> : null}
      </div>
      <div className="export-grid">
        {FORMATS.map((f) => (
          <button
            key={f.key}
            className="export-btn"
            disabled={busy || !dieline}
            title={dieline ? f.desc : "请先在 ① 生成刀版"}
            onClick={() => void exportFormat(f.key)}
          >
            <b>{f.label}</b>
            <span>{f.sub}</span>
          </button>
        ))}
      </div>

      <div className="divider" />
      <span className="section-title">高清展平图（PNG）</span>
      <div className="row">
        <label style={{ flex: "0 0 auto" }}>DPI</label>
        <select value={dpi} onChange={(e) => setDpi(Number(e.target.value))} style={{ width: 82 }}>
          <option value={96}>96</option>
          <option value={150}>150</option>
          <option value={300}>300</option>
        </select>
        <button className="primary" style={{ flex: 1 }} disabled={!hasAnything} onClick={() => void flatten()}>
          展平导出 PNG
        </button>
      </div>
      <div className="row">
        <label className="toggle-label">
          <input
            type="checkbox"
            checked={includeDieline}
            disabled={!dieline}
            onChange={(e) => setIncludeDieline(e.target.checked)}
          />
          <span>叠加矢量刀版线（取消仅导出纯图稿）</span>
        </label>
      </div>

      {convertedLayers.length > 0 ? (
        <>
          <div className="divider" />
          <span className="section-title">已转档色彩产物（{convertedLayers.length}）</span>
          <div className="check-list">
            {convertedLayers.map((l) => (
              <div className="row" key={l.id} style={{ margin: "2px 0" }}>
                <button
                  className="small ghost"
                  style={{ flex: 1, textAlign: "left" }}
                  onClick={() => {
                    triggerDownload(
                      api.downloadUrl(l.convertedOutput!.id, l.convertedOutput!.filename),
                      l.convertedOutput!.filename,
                    );
                    markExported();
                  }}
                >
                  <Icon name="share" size={12} /> {l.name}（{l.convertedOutput!.colorSpace || "ICC"} ·{" "}
                  {l.convertedOutput!.filename}）
                </button>
              </div>
            ))}
          </div>
        </>
      ) : null}

      <div className="divider" />
      <div className="row">
        <span className="section-title" style={{ margin: 0, flex: 1 }}>
          发片前检查
        </span>
        <span
          className={
            "badge " +
            (verdict === "pass" || verdict === "verified"
              ? "ok"
              : verdict === "fail"
                ? "bad"
                : verdict === "warn" || verdict === "stale"
                  ? "warn"
                  : "")
          }
        >
          {verdict === "verified"
            ? "实测通过"
            : verdict === "pass"
              ? "预检通过"
              : verdict === "fail"
                ? "实测超差"
                : verdict === "stale"
                  ? "已过期"
                  : verdict === "warn"
                    ? "越界偏高"
                    : "待预检"}
        </span>
      </div>
      <div className="check-list">
        <div className={"check-item " + (dieline ? (validation?.passed ? "pass" : "fail") : "")}>
          <span className="dot" />
          <span className="cid">结构</span>
          <span className="cdetail">
            {dieline
              ? `${dielineName} · 机械校验${validation?.passed ? "通过" : "未通过"}`
              : "未生成刀版（仅可导出展平图稿）"}
          </span>
        </div>
        <div className={"check-item " + (layers.length > 0 ? "pass" : "")}>
          <span className="dot" />
          <span className="cid">图稿</span>
          <span className="cdetail">
            {layers.length > 0 ? `${layers.length} 图层${audit ? " · 已审计" : ""}` : "未导入图稿（仅刀版交付）"}
          </span>
        </div>
        <div
          className={
            "check-item " +
            (verdict === "pass" || verdict === "verified"
              ? "pass"
              : verdict === "fail"
                ? "fail"
                : verdict === "warn" || verdict === "stale"
                  ? "warn"
                  : "")
          }
        >
          <span className="dot" />
          <span className="cid">色彩</span>
          <span className="cdetail">
            {deviceProfilePath ? profile?.description || deviceProfilePath : "内置 sRGB"}
            {proofStats
              ? ` · 越界 ${(proofStats.oog_ratio * 100).toFixed(2)}%${proofStale ? "（已过期）" : ""}`
              : " · 未软打样"}
            {verifyReport
              ? ` · 实测 ΔE00 ${verifyReport.report.stats.mean.toFixed(2)}${verifyStale ? "（已过期）" : ""}`
              : ""}
          </span>
        </div>
      </div>

      {verdict === "fail" || verdict === "stale" || verdict === "warn" ? (
        <div className="loop-actions">
          <button className="small" onClick={() => setStage("preflight")}>
            回 ③ {verdict === "stale" ? "重新预检" : "调整色彩参数"}
          </button>
        </div>
      ) : null}
      {verdict === "fail" || verdict === "stale" ? (
        <p className="hint" style={{ marginTop: 6, color: "var(--warn)" }}>
          <Icon name="warn" size={11} /> 当前预检已过期或实测超差，建议回 ③ 确认后再交印厂出片。
        </p>
      ) : null}
    </>
  );
}
