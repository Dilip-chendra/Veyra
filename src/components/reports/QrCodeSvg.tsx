"use client";

import React, { useMemo } from "react";
import { generateQrMatrix } from "@/lib/reports/qrMatrix";

interface Props {
  value: string;
  size?: number;
  className?: string;
}

export function QrCodeSvg({ value, size = 96, className = "" }: Props) {
  const matrix = useMemo(() => generateQrMatrix(value), [value]);
  const n = matrix.length;
  const quiet = 2;
  const total = n + quiet * 2;

  const rects: React.ReactElement[] = [];
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      if (matrix[r][c]) {
        rects.push(<rect key={`${r}-${c}`} x={c + quiet} y={r + quiet} width={1} height={1} fill="#080C18" />);
      }
    }
  }

  return (
    <svg
      width={size}
      height={size}
      viewBox={`0 0 ${total} ${total}`}
      shapeRendering="crispEdges"
      role="img"
      aria-label={`Verification QR code for ${value}`}
      className={`rounded-lg bg-white p-1 shrink-0 ${className}`}
    >
      <rect x={0} y={0} width={total} height={total} fill="#FFFFFF" />
      {rects}
    </svg>
  );
}
