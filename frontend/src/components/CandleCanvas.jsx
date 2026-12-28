'use client';

import { useEffect, useRef } from 'react';

/**
 * Interactive Lightweight Charts candlestick canvas fed with 30-day+ historical data.
 * Draws optional horizontal price lines for support/resistance/entry/stop/target levels.
 */
export default function CandleCanvas({ candles = [], priceLines = [], height = 340 }) {
  const containerRef = useRef(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container || !candles?.length) return undefined;

    let disposed = false;
    let chart = null;
    let handleResize = null;

    import('lightweight-charts').then(({ CandlestickSeries, createChart, LineStyle }) => {
      if (disposed || !containerRef.current) return;

      chart = createChart(container, {
        width: container.clientWidth,
        height,
        layout: {
          background: { color: '#ffffff' },
          textColor: '#171b2e',
          fontFamily: 'Manrope, system-ui, -apple-system, sans-serif',
        },
        grid: {
          vertLines: { color: '#f1f2f7' },
          horzLines: { color: '#f1f2f7' },
        },
        rightPriceScale: {
          borderColor: '#e4e6ef',
        },
        timeScale: {
          borderColor: '#e4e6ef',
        },
      });

      const series = chart.addSeries(CandlestickSeries, {
        upColor: '#14b57f',
        downColor: '#ef4a5b',
        borderVisible: false,
        wickUpColor: '#14b57f',
        wickDownColor: '#ef4a5b',
      });

      series.setData(
        candles.map((c) => ({
          time: c.time,
          open: c.open,
          high: c.high,
          low: c.low,
          close: c.close,
        }))
      );

      for (const line of priceLines) {
        if (!line || !Number.isFinite(Number(line.price)) || Number(line.price) <= 0) continue;
        series.createPriceLine({
          price: Number(line.price),
          color: line.color || '#a83b54',
          lineWidth: 2,
          lineStyle: LineStyle?.Dashed ?? 2,
          axisLabelVisible: true,
          title: line.title || '',
        });
      }

      chart.timeScale().fitContent();

      handleResize = () => {
        if (containerRef.current && chart) {
          chart.applyOptions({ width: containerRef.current.clientWidth });
        }
      };

      window.addEventListener('resize', handleResize);
    });

    return () => {
      disposed = true;
      if (handleResize) window.removeEventListener('resize', handleResize);
      if (chart) {
        try {
          chart.remove();
        } catch {
          // Safe cleanup on Fast Refresh
        }
      }
    };
  }, [candles, priceLines, height]);

  return (
    <div
      ref={containerRef}
      style={{
        width: '100%',
        height: `${height}px`,
        border: '1px solid var(--color-outline-variant)',
        borderRadius: 'var(--radius-sm)',
        overflow: 'hidden',
      }}
      aria-label="30-day+ historical candlestick chart"
    />
  );
}
