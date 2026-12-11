/** 底部状态栏：后端健康（断线自动重连）、光标坐标、单位、缩放、全局吸管取色、机械校验与色彩预检胶囊。 */

import { useCallback, useEffect, useState } from "react";
import { useEditor } from "../store/editor";
import { api } from "../lib/api";
import { PT_PER_MM } from "../editor/types";
import { preflightVerdict, type PreflightVerdict } from "../flow/stages";
import { Icon } from "../components/icons";

const VERDICT_META: Record<PreflightVerdict, { cls: string; text: string }> = {
  idle: { cls: "", text: "待预检" },
  pass: { cls: "pass", text: "预检通过" },
  warn: { cls: "warn", text: "越界偏高" },
  verified: { cls: "pass", text: "实测通过" },
  fail: { cls: "fail", text: "实测超差" },
  stale: { cls: "warn", text: "预检过期" },
};

export function StatusBar() {
  const cursor = useEditor((s) => s.cursor);
  const units = useEditor((s) => s.units);
  const setUnits = useEditor((s) => s.setUnits);
  const zoom = useEditor((s) => s.camera.scale);
  const selected = useEditor((s) => s.layers.find((l) => l.id === s.selectionId) ?? null);
  const picked = useEditor((s) => s.picked);
  const setPicked = useEditor((s) => s.setPicked);
  const validation = useEditor((s) => s.validation);
  const verdict = useEditor(preflightVerdict);
  const tool = useEditor((s) => s.tool);
  const setStage = useEditor((s) => s.setStage);
  const setBackendOnline = useEditor((s) => s.setBackendOnline);

  const [health, setHealth] = useState<"ok" | "down" | "checking">("checking");

  const checkHealth = useCallback(() => {
    api
      .health()
      .then(() => {
        setHealth("ok");
        setBackendOnline(true);
      })
      .catch(() => {
        setHealth("down");
        setBackendOnline(false);
      });
  }, [setBackendOnline]);

  useEffect(() => {
    checkHealth();
  }, [checkHealth]);

  // 后端离线时每 5 秒自动探测重连；连上后停止轮询，零额外开销
  useEffect(() => {
    if (health !== "down") {
      return;
    }
    const timer = window.setInterval(checkHealth, 5000);
    return () => window.clearInterval(timer);
  }, [health, checkHealth]);

  const fmtPos = (mm: number) =>
    units === "pt" ? `${(mm * PT_PER_MM).toFixed(1)}pt` : `${mm.toFixed(1)}mm`;
  const vMeta = VERDICT_META[verdict];

  return (
    <footer className="statusbar">
      <button
        className="ghost"
        style={{ padding: "0 4px" }}
        title="点击立即重新检测后端服务状态"
        onClick={() => {
          setHealth("checking");
          checkHealth();
        }}
      >
        后端：
        <span style={{ color: health === "ok" ? "var(--ok)" : health === "down" ? "var(--bad)" : "var(--ink-2)" }}>
          {health === "ok" ? "已连接" : health === "down" ? "未连接（点击重连 :8001）" : "检测中…"}
        </span>
      </button>
      <span>
        光标：
        <span className="mono">
          {cursor ? `${fmtPos(cursor.x)}, ${fmtPos(cursor.y)}` : "—"}
        </span>
      </span>
      <button className="ghost" style={{ padding: "0 6px" }} onClick={() => setUnits(units === "mm" ? "pt" : "mm")}>
        单位：{units}
      </button>
      <span className="mono">{Math.round((zoom / 2.834645669) * 100)}%</span>
      {picked ? (
        <span
          className="picked-readout"
          title={`RGB ${picked.rgb.join(", ")}${
            picked.colorSpace === "CMYK" && picked.deviceValues?.length === 4
              ? ` | CMYK ${picked.deviceValues.map((v) => `${v.toFixed(1)}%`).join(" / ")}${
                  picked.tac != null ? ` (TAC ${picked.tac.toFixed(1)}%)` : ""
                }`
              : ""
          }${
            picked.lab
              ? ` | L*${picked.lab[0].toFixed(2)} a*${picked.lab[1].toFixed(2)} b*${picked.lab[2].toFixed(2)}`
              : ""
          }`}
        >
          <span
            className="swatch-mini"
            style={{ background: `rgb(${picked.rgb[0]},${picked.rgb[1]},${picked.rgb[2]})` }}
          />
          <span className="picked-values mono">
            RGB {picked.rgb.join(",")}
            {picked.colorSpace === "CMYK" && picked.deviceValues?.length === 4
              ? ` · CMYK ${picked.deviceValues.map((v) => v.toFixed(0)).join("/")}${
                  picked.tac != null ? ` (${picked.tac.toFixed(0)}%)` : ""
                }`
              : ""}
            {picked.lab
              ? ` · L*${picked.lab[0].toFixed(1)} a*${picked.lab[1].toFixed(1)} b*${picked.lab[2].toFixed(1)}`
              : " · 换算中…"}
          </span>
          <button
            className="icon-btn"
            style={{ padding: 1 }}
            title="清除取色读数"
            aria-label="清除取色读数"
            onClick={() => setPicked(null)}
          >
            <Icon name="close" size={11} />
          </button>
        </span>
      ) : null}
      <span className="spacer" />
      {selected ? (
        <span className="status-hint">
          选中：{selected.name}（{selected.w.toFixed(1)}×{selected.h.toFixed(1)}mm）
        </span>
      ) : !picked ? (
        <span className="status-hint">{TOOL_HINT[tool]}</span>
      ) : null}
      {validation ? (
        <button
          className={"status-pill clickable " + (validation.passed ? "pass" : "fail")}
          title="点击跳转到 ① 刀版结构查看机械校验"
          onClick={() => setStage("structure")}
        >
          校验{validation.passed ? "通过" : "未通过"}
        </button>
      ) : null}
      <button
        className={"status-pill clickable " + vMeta.cls}
        title="点击跳转到 ③ 色彩预检"
        onClick={() => setStage("preflight")}
      >
        {vMeta.text}
      </button>
    </footer>
  );
}

const TOOL_HINT: Record<string, string> = {
  select: "选择工具：点击图层选中并拖动；空格拖拽平移；右键删除附近参考线",
  pan: "平移工具：拖拽移动画布",
  measure: "度量工具：拖拽测量距离（mm）",
  eyedropper: "取色工具：点击画布读取原稿 RGB / 设备通道 / Lab",
};
