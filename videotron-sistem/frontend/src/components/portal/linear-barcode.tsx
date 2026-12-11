"use client";

import { useEffect, useRef } from "react";
import JsBarcode from "jsbarcode";

export interface LinearBarcodeProps {
  value: string;
  barWidth?: number;
  height?: number;
  displayValue?: boolean;
  fontSize?: number;
  margin?: number;
  className?: string;
}

export function LinearBarcode({
  value,
  barWidth = 1.4,
  height = 42,
  displayValue = true,
  fontSize = 11,
  margin = 10,
  className = "max-w-full",
}: LinearBarcodeProps) {
  const svgRef = useRef<SVGSVGElement | null>(null);

  useEffect(() => {
    const svg = svgRef.current;
    const cleanValue = value.trim();
    if (!svg || !cleanValue) return;

    try {
      JsBarcode(svg, cleanValue, {
        format: "CODE128",
        lineColor: "#000000",
        background: "#ffffff",
        width: barWidth,
        height,
        displayValue,
        font: "monospace",
        fontOptions: "bold",
        fontSize,
        textMargin: 3,
        margin,
      });
    } catch {
      // Fallback: biarkan SVG kosong jika karakter tidak didukung CODE128
    }
  }, [value, barWidth, height, displayValue, fontSize, margin]);

  return (
    <svg
      ref={svgRef}
      aria-label={`Barcode garis ${value}`}
      className={`block h-auto bg-white ${className}`}
    />
  );
}
