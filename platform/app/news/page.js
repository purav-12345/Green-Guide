"use client";

import { useState } from "react";
import { ArrowUpRight, BookOpen } from "lucide-react";
import { Header } from "../storefront";

const articles = [
  {
    topic: "Food waste",
    source: "UN Environment Programme",
    title: "Food Waste Index Report 2024",
    kind: "Research report",
    summary:
      "How researchers measure food waste at home, in stores and in food service, and where the gaps remain.",
    url: "https://wedocs.unep.org/items/dbe2cd4c-8384-4636-8359-5847f42b9711",
  },
  {
    topic: "Food waste",
    source: "US Environmental Protection Agency",
    title: "Preventing Wasted Food at Home",
    kind: "Practical guide",
    summary:
      "Ways to plan meals, store fresh food and use what you already have.",
    url: "https://www.epa.gov/recycle/preventing-wasted-food-home",
  },
  {
    topic: "Packaging",
    source: "European Environment Agency",
    title: "The role of plastics in Europe’s circular economy",
    kind: "Agency briefing",
    summary:
      "An overview of plastics production, packaging demand and what happens to plastic at end of life.",
    url: "https://www.eea.europa.eu/en/analysis/publications/the-role-of-plastics-in-europes",
  },
  {
    topic: "Climate",
    source: "Intergovernmental Panel on Climate Change",
    title: "Demand, services and social aspects of mitigation",
    kind: "Assessment chapter",
    summary:
      "How household choices, infrastructure and public policy interact, with a section on food systems.",
    url: "https://www.ipcc.ch/report/ar6/wg3/chapter/chapter-5/",
  },
];
const topics = [
  "All articles",
  ...new Set(articles.map((article) => article.topic)),
];

export default function News() {
  const [topic, setTopic] = useState(topics[0]);
  return (
    <>
      <Header />
      <main className="wrap personal-page">
        <h1>Sustainability reading room</h1>
        <p>
          Browse practical guides, research and public reports on food waste,
          packaging and climate.
        </p>
        <div className="filters" aria-label="Article topics">
          {topics.map((item) => (
            <button
              type="button"
              aria-pressed={topic === item}
              key={item}
              onClick={() => setTopic(item)}
            >
              {item}
            </button>
          ))}
        </div>
        <section className="goal-grid" aria-label="Articles">
          {articles
            .filter((article) => topic === topics[0] || topic === article.topic)
            .map((article) => (
              <article key={article.url} className="source-card">
                <BookOpen size={22} aria-hidden="true" />
                <p>
                  {article.topic} · {article.kind}
                </p>
                <h2>{article.title}</h2>
                <p>{article.summary}</p>
                <a href={article.url} target="_blank" rel="noreferrer">
                  {article.source} <ArrowUpRight size={16} />
                </a>
              </article>
            ))}
        </section>
      </main>
    </>
  );
}
