"use client";

import { useState } from "react";
import { Factory, Leaf, Recycle, Refrigerator, Truck } from "lucide-react";

const stageIcons = [Leaf, Factory, Truck, Refrigerator, Recycle];
const number = new Intl.NumberFormat("en", { maximumFractionDigits: 3 });

export default function LifecycleChart({ stages }) {
  const [metric, setMetric] = useState("carbonGrams");
  const total = stages.reduce((sum, stage) => sum + stage[metric], 0);
  const unit = metric === "carbonGrams" ? "kg CO₂e" : "L water";
  return (
    <section className="lifecycle" aria-labelledby="lifecycle-title">
      <header>
        <h3 id="lifecycle-title">Pack lifecycle</h3>
        <span className="impact-chip">Simulated scenario</span>
      </header>
      <div className="filters" aria-label="Lifecycle metric">
        <button
          type="button"
          aria-pressed={metric === "carbonGrams"}
          onClick={() => setMetric("carbonGrams")}
        >
          Climate
        </button>
        <button
          type="button"
          aria-pressed={metric === "waterMl"}
          onClick={() => setMetric("waterMl")}
        >
          Water
        </button>
      </div>
      <ol>
        {stages.map((stage, index) => {
          const Icon = stageIcons[index];
          const share = total ? stage[metric] / total : 0;
          return (
            <li key={stage.name}>
              <Icon size={20} aria-hidden="true" />
              <div>
                <strong>{stage.name}</strong>
                <p>{stage.description}</p>
                <div className="life-track" aria-hidden="true">
                  <span style={{ width: `${share * 100}%` }} />
                </div>
              </div>
              <span>
                {number.format(stage[metric] / 1000)} {unit}
              </span>
            </li>
          );
        })}
      </ol>
      <p>
        <strong>Pack total</strong> · {number.format(total / 1000)} {unit}
      </p>
      <small>
        Illustrative allocation across five stages. No supplier or disposal data
        was used.
      </small>
    </section>
  );
}
