"""PackStudio ICC 色彩引擎（二进制解析与校验、CMM 转换、图像流水线、PDF 审计、CGATS 验证）。

包结构::

    packstudio.engines.color_engine/
      errors.py        公共异常层级（稳定机器码 code / detail）
      icc/             纯 struct 二进制解析与 19 条结构校验
      cmm/             ImageCms 封装引擎与系统 profile 扫描
      imaging/         图像 ICC 赋档/嵌档/剥离/转换流水线
      measurement/     CGATS.17 解析与 ΔE00 / ISO 12647-2 验证
      pdfaudit/        PDF 印前色彩审计
"""
from __future__ import annotations

__version__ = "0.3.30"

from packstudio.engines.color_engine.errors import IccToolkitError  # noqa: E402

__all__ = ["__version__", "IccToolkitError"]
