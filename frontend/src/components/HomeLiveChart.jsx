'use client';

import { useEffect, useRef, useState } from 'react';
import { CandlestickSeries, createChart } from 'lightweight-charts';
import { ChartSkeleton } from './Skeleton';

// Lightweight Charts formats Unix seconds as UTC; shifting by +05:30 displays authentic IST hours.
const IST_OFFSET_SEC = 5 * 3600 + 30 * 60;

function getHistoricalSessionStart(daysAgo) {
  const now = new Date();
  const base = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - daysAgo)
  );
  // Roll back to a weekday (Mon–Fri) so the replay date is a trading session.
  const day = base.getUTCDay();
  if (day === 0) base.setUTCDate(base.getUTCDate() - 2);
  if (day === 6) base.setUTCDate(base.getUTCDate() - 1);
  // 09:15 IST represented in shifted-UTC seconds for Lightweight Charts X-axis display.
  const sessionStartSec = Math.floor(base.getTime() / 1000) + 9 * 3600 + 15 * 60;
  const label = base.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });
  return { sessionStartSec, label };
}

/**
 * Interactive historical candlestick replay chart driven strictly by CMS `chartConfig` (no fallbacks).
 */
export default function HomeLiveChart({ chartConfig, className = '', onReplayDate }) {
  const containerRef = useRef(null);
  const [chartReady, setChartReady] = useState(false);

  const replayDaysAgo = chartConfig?.replayDaysAgo;
  const startPrice = chartConfig?.startPrice;
  const initialSeed = chartConfig?.seed;
  const barStepSec = chartConfig?.barStepSec;
  const sessionBars = chartConfig?.sessionBars;

  useEffect(() => {
    const el = containerRef.current;
    if (!el || !replayDaysAgo || !startPrice || !initialSeed || !barStepSec || !sessionBars) {
      return undefined;
    }

    const { sessionStartSec, label } = getHistoricalSessionStart(replayDaysAgo);
    if (typeof onReplayDate === 'function') {
      onReplayDate(label);
    }

    el.replaceChildren();
    const chart = createChart(el, {
      autoSize: true,
      layout: {
        background: { type: 'solid', color: '#180b12' },
        textColor: 'rgba(255,255,255,.58)',
        fontFamily: 'Manrope, system-ui, -apple-system, sans-serif',
      },
      grid: {
        vertLines: { color: 'rgba(255,255,255,.04)' },
        horzLines: { color: 'rgba(255,255,255,.04)' },
      },
      rightPriceScale: {
        borderVisible: false,
        scaleMargins: { top: 0.1, bottom: 0.16 },
      },
      timeScale: {
        borderVisible: false,
        timeVisible: true,
        secondsVisible: false,
        rightOffset: 4,
        barSpacing: 6,
        minBarSpacing: 3,
        fixLeftEdge: false,
        tickMarkFormatter: (time) => {
          const d = new Date((Number(time) || 0) * 1000);
          const hh = String(d.getUTCHours()).padStart(2, '0');
          const mm = String(d.getUTCMinutes()).padStart(2, '0');
          return `${hh}:${mm}`;
        },
      },
      localization: {
        timeFormatter: (time) => {
          const d = new Date((Number(time) || 0) * 1000);
          const hh = String(d.getUTCHours()).padStart(2, '0');
          const mm = String(d.getUTCMinutes()).padStart(2, '0');
          return `${label} · ${hh}:${mm} IST`;
        },
      },
      crosshair: { mode: 1 },
    });

    const series = chart.addSeries(CandlestickSeries, {
      upColor: '#14b57f',
      downColor: '#ef4a5b',
      borderUpColor: '#14b57f',
      borderDownColor: '#ef4a5b',
      wickUpColor: '#14b57f',
      wickDownColor: '#ef4a5b',
    });

    let seed = Number(initialSeed);
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    let price = Number(startPrice);
    let t = sessionStartSec;
    const data = [];
    for (let i = 0; i < Number(sessionBars); i += 1) {
      const open = price;
      const close = open + (rnd() - 0.48) * 38;
      const high = Math.max(open, close) + rnd() * 12;
      const low = Math.min(open, close) - rnd() * 12;
      data.push({ time: t, open, high, low, close });
      price = close;
      t += Number(barStepSec);
    }

    series.setData(data.map((bar) => ({ ...bar })));
    chart.timeScale().fitContent();
    setChartReady(true);

    let last = { ...data[data.length - 1] };
    const intervalId = window.setInterval(() => {
      const move = (rnd() - 0.5) * 9;
      const close = last.close + move;
      last = {
        time: last.time,
        open: last.open,
        close,
        high: Math.max(last.high, close),
        low: Math.min(last.low, close),
      };
      series.update({ ...last });
    }, 1200);

    return () => {
      window.clearInterval(intervalId);
      try {
        chart.remove();
      } catch {
        // Ignore HMR detach teardown safely
      }
      el.replaceChildren();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [replayDaysAgo, startPrice, initialSeed, barStepSec, sessionBars]);

  return (
    <div style={{ position: 'relative', width: '100%' }}>
      <div ref={containerRef} className={className} />
      {!chartReady && <ChartSkeleton />}
    </div>
  );
}

export { IST_OFFSET_SEC };
