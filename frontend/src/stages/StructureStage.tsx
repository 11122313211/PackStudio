/** ① 刀版结构：选型、主尺寸、折叠式工艺参数、刀版生成、智能折叠机械校验与 3D 折叠。 */

import { useEffect, useState } from "react";
import { useEditor } from "../store/editor";
import { api, type BoxChoice, type BoxReportItem } from "../lib/api";
import { buildFoldPreviewUrl } from "../lib/boxPayload";
import { Icon } from "../components/icons";
import { PT_PER_MM } from "../editor/types";

export function StructureStage() {
  const boxSpec = useEditor((s) => s.boxSpec);
  const setBoxSpec = useEditor((s) => s.setBoxSpec);
  const generateDieline = useEditor((s) => s.generateDieline);
  const setStage = useEditor((s) => s.setStage);
  const busy = useEditor((s) => s.busy);
  const busyTask = useEditor((s) => s.busyTask);
  const dieline = useEditor((s) => s.dieline);
  const dielineName = useEditor((s) => s.dielineName);
  const ecma = useEditor((s) => s.dielineEcma);
  const fefco = useEditor((s) => s.dielineFefco);
  const netSize = useEditor((s) => s.netSize);
  const validation = useEditor((s) => s.validation);
  const units = useEditor((s) => s.units);
  const backendOnline = useEditor((s) => s.backendOnline);

  const [choices, setChoices] = useState<BoxChoice[]>([]);
  const [report, setReport] = useState<BoxReportItem[]>([]);

  useEffect(() => {
    if (choices.length > 0) {
      return;
    }
    api
      .boxes()
      .then((d) => {
        setChoices(d.choices.filter((c) => c.status === "available"));
        setReport(d.report);
      })
      .catch(() => undefined);
  }, [backendOnline, choices.length]);

  const current = report.find((r) => r.code === boxSpec.model_code);
  const fmt = (mm: number) => (units === "pt" ? `${(mm * PT_PER_MM).toFixed(1)} pt` : `${mm.toFixed(1)} mm`);

  const customParamCount = [boxSpec.tuck_height, boxSpec.glue_width, boxSpec.shrink, boxSpec.bleed].filter(
    (v) => v != null && Number.isFinite(v),
  ).length;

  const failedChecks = validation ? validation.checks.filter((c) => !c.passed) : [];

  return (
    <>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void generateDieline();
        }}
      >
        <div className="row">
          <select
            value={boxSpec.model_code}
            onChange={(e) => setBoxSpec({ model_code: e.target.value })}
            aria-label="盒型"
          >
            {choices.length === 0 ? <option value={boxSpec.model_code}>加载盒型目录中…</option> : null}
            {choices.map((c) => (
              <option key={c.value} value={c.value}>
                {c.label}
              </option>
            ))}
          </select>
        </div>
        {current ? (
          <p className="hint">
            ECMA {current.ecma || "—"} · FEFCO {current.fefco || "—"} · {current.family}
          </p>
        ) : null}

        <div className="grid3">
          <div className="field">
            <span>长 L (mm)</span>
            <input
              type="number"
              min={1}
              step={1}
              value={boxSpec.length}
              onChange={(e) => setBoxSpec({ length: Number(e.target.value) })}
            />
          </div>
          <div className="field">
            <span>宽 W (mm)</span>
            <input
              type="number"
              min={1}
              step={1}
              value={boxSpec.width}
              onChange={(e) => setBoxSpec({ width: Number(e.target.value) })}
            />
          </div>
          <div className="field">
            <span>高 H (mm)</span>
            <input
              type="number"
              min={1}
              step={1}
              value={boxSpec.height}
              onChange={(e) => setBoxSpec({ height: Number(e.target.value) })}
            />
          </div>
        </div>

        <details className="fold-box">
          <summary className="fold-summary">
            <span>工艺参数（插耳 / 糊口 / 缩收 / 出血）</span>
            <span className={"badge" + (customParamCount > 0 ? " accent" : "")}>
              {customParamCount > 0 ? `已设 ${customParamCount} 项` : "默认"}
            </span>
          </summary>
          <div className="grid2" style={{ marginTop: 6 }}>
            <div className="field">
              <span>插耳深 (mm)</span>
              <input
                type="number"
                min={0}
                step={0.5}
                placeholder="默认 12"
                value={boxSpec.tuck_height ?? ""}
                onChange={(e) =>
                  setBoxSpec({ tuck_height: e.target.value === "" ? undefined : Number(e.target.value) })
                }
              />
            </div>
            <div className="field">
              <span>糊口宽 (mm)</span>
              <input
                type="number"
                min={0}
                step={0.5}
                placeholder="默认 11"
                value={boxSpec.glue_width ?? ""}
                onChange={(e) =>
                  setBoxSpec({ glue_width: e.target.value === "" ? undefined : Number(e.target.value) })
                }
              />
            </div>
            <div className="field">
              <span>缩收量 (mm)</span>
              <input
                type="number"
                min={0}
                step={0.1}
                placeholder="默认 0.5"
                value={boxSpec.shrink ?? ""}
                onChange={(e) => setBoxSpec({ shrink: e.target.value === "" ? undefined : Number(e.target.value) })}
              />
            </div>
            <div className="field">
              <span>出血 (mm)</span>
              <input
                type="number"
                min={0}
                step={0.5}
                placeholder="默认 3"
                value={boxSpec.bleed ?? ""}
                onChange={(e) => setBoxSpec({ bleed: e.target.value === "" ? undefined : Number(e.target.value) })}
              />
            </div>
          </div>
        </details>

        <div className="row" style={{ marginTop: 8 }}>
          <button type="submit" className="primary" style={{ flex: 1 }} disabled={busy}>
            {busy && busyTask === "dieline" ? "生成中…" : dieline ? "重新生成刀版" : "生成刀版"}
          </button>
        </div>
      </form>

      {netSize ? (
        <>
          <div className="divider" />
          <div className="row">
            <span className="hint" style={{ margin: 0, flex: 1 }}>
              {dielineName}
              {ecma ? ` · ${ecma}` : ""}
              {fefco ? ` · FEFCO ${fefco}` : ""}
              <br />
              展开尺寸{" "}
              <b style={{ color: "var(--ink)" }}>
                {fmt(netSize.width)} × {fmt(netSize.height)}
              </b>
            </span>
            <button className="small ghost" onClick={() => window.open(buildFoldPreviewUrl(boxSpec), "_blank")}>
              <Icon name="play" size={12} /> 3D 折叠
            </button>
          </div>
        </>
      ) : null}

      {dieline && dieline.panels.length > 0 ? (
        <details className="fold-box">
          <summary className="fold-summary">
            <span>面板清单</span>
            <span className="badge">{dieline.panels.length} 面</span>
          </summary>
          <div className="check-list" style={{ marginTop: 6 }}>
            {dieline.panels.map((p) => (
              <div className="check-item pass" key={p.id}>
                <span className="dot" />
                <span className="cid">{p.name}</span>
                <span className="cdetail">
                  {p.w.toFixed(1)} × {p.h.toFixed(1)} mm @ ({p.x.toFixed(1)}, {p.y.toFixed(1)})
                </span>
              </div>
            ))}
          </div>
        </details>
      ) : null}

      {validation ? (
        <>
          <div className="divider" />
          <details className="fold-box" open={!validation.passed}>
            <summary className="fold-summary">
              <span>机械校验（{validation.checks.length} 项）</span>
              <span className={"badge " + (validation.passed ? "ok" : "bad")}>
                {validation.passed
                  ? `${validation.checks.length}/${validation.checks.length} 通过`
                  : `${failedChecks.length} 项未通过`}
              </span>
            </summary>
            <div className="check-list" style={{ marginTop: 6 }}>
              {validation.checks.map((c) => (
                <div className={"check-item " + (c.passed ? "pass" : "fail")} key={c.id}>
                  <span className="dot" />
                  <span className="cid">{c.name}</span>
                  <span className="cdetail">{c.detail}</span>
                </div>
              ))}
            </div>
            {validation.manual_review.length > 0 ? (
              <p className="hint">人工复核：{validation.manual_review.join("、")}</p>
            ) : null}
          </details>
        </>
      ) : null}

      {dieline && validation?.passed ? (
        <div className="row" style={{ marginTop: 10 }}>
          <button className="ghost" style={{ flex: 1 }} onClick={() => setStage("artwork")}>
            下一步：导入图稿 <Icon name="chevron-down" size={12} style={{ transform: "rotate(-90deg)" }} />
          </button>
        </div>
      ) : null}
    </>
  );
}
